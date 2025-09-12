import OpenAI from "openai";
import { storage } from "../storage";
import { getDb } from "../db";
import { n8n_create_workflow } from "../tools/management";

// the newest OpenAI model is "gpt-5" which was released August 7, 2025. do not change this unless explicitly requested by the user
function getOpenAI() {
  const apiKey = (process.env.OPENAI_API_KEY ?? '').trim();
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY missing or empty');
  }
  
  // Log fingerprint for debugging (first 6 + last 6 chars)
  const fingerprint = apiKey.length > 12 ? 
    apiKey.slice(0, 6) + '...' + apiKey.slice(-6) : 
    'key-too-short';
  console.log(`Using OpenAI API key fingerprint: ${fingerprint}`);
  
  return new OpenAI({ apiKey });
}

// Helper function to call OpenAI with timeout and fallback
async function callWithLLMTimeout(
  openai: OpenAI, 
  params: any,
  options: { timeoutMs?: number; maxTokens?: number; fallbackModel?: string } = {}
) {
  const { timeoutMs = 30000, maxTokens = 1200, fallbackModel = 'gpt-4o-mini' } = options;
  
  // Add defaults to params
  const enhancedParams = {
    ...params,
    max_tokens: maxTokens,
    temperature: 0.2
  };
  
  // Create abort controller for timeout
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  
  try {
    // Try primary model
    const response = await openai.chat.completions.create({
      ...enhancedParams,
      signal: controller.signal
    });
    clearTimeout(timeoutId);
    return response;
  } catch (error: any) {
    clearTimeout(timeoutId);
    
    // If timeout or model error, try fallback
    if (error.name === 'AbortError' || error.message?.includes('model') || error.message?.includes('json')) {
      console.log(`Primary model failed (${error.message}), trying fallback model: ${fallbackModel}`);
      
      // Remove response_format if it caused issues and add strict JSON instruction
      const fallbackParams = { ...enhancedParams };
      if (fallbackParams.response_format?.type === 'json_object') {
        delete fallbackParams.response_format;
        fallbackParams.messages = [
          { role: 'system', content: 'You MUST respond with valid JSON only. No other text.' },
          ...fallbackParams.messages
        ];
      }
      fallbackParams.model = fallbackModel;
      
      const fallbackController = new AbortController();
      const fallbackTimeoutId = setTimeout(() => fallbackController.abort(), timeoutMs);
      
      try {
        const response = await openai.chat.completions.create({
          ...fallbackParams,
          signal: fallbackController.signal
        });
        clearTimeout(fallbackTimeoutId);
        return response;
      } catch (fallbackError) {
        clearTimeout(fallbackTimeoutId);
        throw fallbackError;
      }
    }
    
    throw error;
  }
}

// Health check for OpenAI connection
export async function testOpenAIConnection(): Promise<{ success: boolean; message: string }> {
  try {
    const openai = getOpenAI();
    const models = await openai.models.list();
    return { 
      success: true, 
      message: `Connected successfully. Available models: ${models.data.length}` 
    };
  } catch (error: any) {
    return { 
      success: false, 
      message: `OpenAI connection failed: ${error.message}` 
    };
  }
}

export interface WorkflowRequest {
  description: string;
  userId?: string;
}

export interface WorkflowAnalysis {
  summary: string;
  requiredNodes: string[];
  estimatedComplexity: 'simple' | 'medium' | 'complex';
  suggestedTriggers: string[];
  dataFlow: string[];
  potentialIssues: string[];
}

export interface GeneratedWorkflow {
  name: string;
  description: string;
  nodes: WorkflowNode[];
  connections: WorkflowConnection[];
  settings: WorkflowSettings;
}

export interface WorkflowNode {
  id: string;
  name: string;
  type: string;
  typeVersion: number;
  position: [number, number];
  parameters: Record<string, any>;
}

export interface WorkflowConnection {
  node: string;
  type: string;
  index: number;
}

export interface WorkflowSettings {
  executionOrder: 'v0' | 'v1';
  saveManualExecutions: boolean;
  callerPolicy: string;
}

export class AIWorkflowGenerator {
  // Build automation using MCP tools - this is the new main method
  async buildAutomationWithMCP(request: WorkflowRequest): Promise<{ success: boolean; workflowId?: string; message: string; workflow?: any }> {
    try {
      console.log('🤖 AI Assistant starting automation build using MCP...');
      
      // Step 1: Analyze the request
      const analysis = await this.analyzeWorkflowRequest(request);
      console.log('✅ Analysis complete:', analysis.summary);
      
      // Step 2: Generate the workflow
      const workflow = await this.generateWorkflow(request, analysis);
      console.log('✅ Workflow generated:', workflow.name);
      
      // Step 3: Validate the workflow
      const validation = await this.validateWorkflow(workflow);
      if (!validation.isValid) {
        return {
          success: false,
          message: `Workflow validation failed: ${validation.issues.join(', ')}`
        };
      }
      console.log('✅ Workflow validated');
      
      // Step 4: Use MCP tool to create workflow in n8n
      console.log('🔧 Using MCP tool to create workflow in n8n...');
      const mcpResult = await n8n_create_workflow.handler({ 
        workflow: {
          name: workflow.name,
          nodes: workflow.nodes,
          connections: workflow.connections,
          settings: workflow.settings,
          active: false // Start inactive for safety
        }
      });
      
      // Parse MCP response
      const mcpResponse = JSON.parse(mcpResult.content[0].text || '{}');
      
      if (mcpResponse.success) {
        // Log activity
        await storage.logActivity({
          action: 'AI automation built via MCP',
          description: `AI assistant built automation "${workflow.name}" using MCP protocol`,
          timestamp: new Date().toISOString(),
          status: 'success'
        });
        
        console.log('🎉 Automation successfully built in n8n via MCP!');
        
        return {
          success: true,
          workflowId: mcpResponse.workflowId,
          message: `✅ Automation "${workflow.name}" successfully built and deployed to n8n!`,
          workflow: {
            ...workflow,
            id: mcpResponse.workflowId
          }
        };
      } else {
        return {
          success: false,
          message: `Failed to create workflow via MCP: ${mcpResponse.message || 'Unknown error'}`
        };
      }
      
    } catch (error: any) {
      console.error('❌ Error building automation with MCP:', error);
      return {
        success: false,
        message: `Failed to build automation: ${error.message}`
      };
    }
  }

  async analyzeWorkflowRequest(request: WorkflowRequest): Promise<WorkflowAnalysis> {
    try {
      // Get available nodes from SQLite database for context
      const db = getDb();
      const availableNodes = db.prepare('SELECT type, name, category FROM nodes LIMIT 50').all() as Array<{type: string, name: string, category: string}>;
      const nodeTypes = availableNodes.map(node => `${node.type}: ${node.name}`).join('\n');

      const prompt = `
You are an expert n8n workflow automation analyst. Analyze this automation request and provide detailed insights.

AUTOMATION REQUEST: "${request.description}"

AVAILABLE N8N NODES (sample):
${nodeTypes}

Analyze the request and respond with JSON in this exact format:
{
  "summary": "Clear summary of what the automation will do",
  "requiredNodes": ["list", "of", "specific", "node", "types", "needed"],
  "estimatedComplexity": "simple|medium|complex",
  "suggestedTriggers": ["trigger", "types", "that", "could", "start", "this"],
  "dataFlow": ["step-by-step", "description", "of", "data", "flow"],
  "potentialIssues": ["possible", "challenges", "or", "limitations"]
}

Consider:
- What triggers would start this automation
- What data transformations are needed
- Which n8n nodes can accomplish each step
- Authentication/API requirements
- Error handling needs
- Data validation requirements
`;

      console.log('🔍 analyze:start - Beginning workflow analysis...');
      const startTime = Date.now();
      const openai = getOpenAI();
      
      const response = await callWithLLMTimeout(openai, {
        model: "gpt-5",
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" }
      }, {
        timeoutMs: 30000,
        maxTokens: 800,
        fallbackModel: 'gpt-4o-mini'
      });
      
      const duration = Date.now() - startTime;
      console.log(`✅ analyze:done t=${duration}ms - Analysis completed successfully`);

      const analysis = JSON.parse(response.choices[0].message.content!);
      
      return {
        summary: analysis.summary,
        requiredNodes: analysis.requiredNodes || [],
        estimatedComplexity: analysis.estimatedComplexity || 'medium',
        suggestedTriggers: analysis.suggestedTriggers || [],
        dataFlow: analysis.dataFlow || [],
        potentialIssues: analysis.potentialIssues || []
      };

    } catch (error: any) {
      throw new Error(`Failed to analyze workflow request: ${error.message}`);
    }
  }

  async generateWorkflow(request: WorkflowRequest, analysis: WorkflowAnalysis): Promise<GeneratedWorkflow> {
    try {
      // Get detailed node information for the required nodes
      const db = getDb();
      const nodeDetails = [];
      for (const nodeType of analysis.requiredNodes.slice(0, 10)) { // Limit to prevent token overflow
        try {
          const nodeInfo = db.prepare('SELECT * FROM nodes WHERE type = ?').get(nodeType) as any;
          const nodeProperties = db.prepare('SELECT * FROM node_properties WHERE node_type = ? LIMIT 5').all(nodeType) as any[];
          const nodeOperations = db.prepare('SELECT * FROM node_operations WHERE node_type = ? LIMIT 3').all(nodeType) as any[];
          
          if (nodeInfo) {
            nodeDetails.push({
              type: nodeType,
              name: nodeInfo.name,
              category: nodeInfo.category,
              properties: nodeProperties || [],
              operations: nodeOperations || []
            });
          }
        } catch (e) {
          // Node not found, skip
          continue;
        }
      }

      const prompt = `
You are an expert n8n workflow builder. Create a complete, functional n8n workflow based on this analysis.

ORIGINAL REQUEST: "${request.description}"
ANALYSIS SUMMARY: "${analysis.summary}"
COMPLEXITY: ${analysis.estimatedComplexity}
REQUIRED NODES: ${analysis.requiredNodes.join(', ')}

DETAILED NODE INFORMATION:
${JSON.stringify(nodeDetails, null, 2)}

Create a complete n8n workflow in JSON format with this structure:
{
  "name": "Descriptive workflow name",
  "description": "What this workflow does",
  "nodes": [
    {
      "id": "unique-id",
      "name": "Human readable name",
      "type": "n8n-node-type",
      "typeVersion": 1,
      "position": [x, y],
      "parameters": {
        // Node-specific configuration
      }
    }
  ],
  "connections": {
    "Node1": {
      "main": [
        [
          {
            "node": "Node2",
            "type": "main",
            "index": 0
          }
        ]
      ]
    }
  },
  "settings": {
    "executionOrder": "v1",
    "saveManualExecutions": true,
    "callerPolicy": "workflowsFromSameOwner"
  }
}

REQUIREMENTS:
1. Include proper trigger node based on the automation type
2. Use realistic node configurations with proper parameters
3. Ensure logical flow between nodes
4. Position nodes in a readable layout (start at [240, 300], space by 220 horizontally)
5. Include error handling where appropriate
6. Use actual n8n node types that exist
7. Keep the workflow focused and efficient

Generate a working workflow that can be imported directly into n8n.
`;

      console.log('🔧 generate:start - Beginning workflow generation...');
      const startTime = Date.now();
      const openai = getOpenAI();
      
      const response = await callWithLLMTimeout(openai, {
        model: "gpt-5",
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" }
      }, {
        timeoutMs: 35000,
        maxTokens: 1500,
        fallbackModel: 'gpt-4o-mini'
      });
      
      const duration = Date.now() - startTime;
      console.log(`✅ generate:done t=${duration}ms - Workflow generation completed successfully`);

      const workflowData = JSON.parse(response.choices[0].message.content!);
      
      return {
        name: workflowData.name || `Generated Workflow - ${new Date().toLocaleDateString()}`,
        description: workflowData.description || analysis.summary,
        nodes: workflowData.nodes || [],
        connections: workflowData.connections || {},
        settings: {
          executionOrder: 'v1',
          saveManualExecutions: true,
          callerPolicy: 'workflowsFromSameOwner',
          ...workflowData.settings
        }
      };

    } catch (error: any) {
      throw new Error(`Failed to generate workflow: ${error.message}`);
    }
  }

  async validateWorkflow(workflow: GeneratedWorkflow): Promise<{ isValid: boolean; issues: string[] }> {
    try {
      const issues: string[] = [];

      // Basic validation
      if (!workflow.name || workflow.name.trim().length === 0) {
        issues.push("Workflow must have a name");
      }

      if (!workflow.nodes || workflow.nodes.length === 0) {
        issues.push("Workflow must have at least one node");
      }

      // Validate nodes
      for (const node of workflow.nodes || []) {
        if (!node.id || !node.type) {
          issues.push(`Node missing required id or type: ${JSON.stringify(node)}`);
        }

        // Check if node type exists in our database
        try {
          const db = getDb();
          const nodeInfo = db.prepare('SELECT type FROM nodes WHERE type = ?').get(node.type);
          if (!nodeInfo) {
            issues.push(`Unknown node type: ${node.type}`);
          }
        } catch (e) {
          issues.push(`Unknown node type: ${node.type}`);
        }
      }

      // Check for trigger node
      const hasTrigger = workflow.nodes?.some(node => 
        node.type.includes('trigger') || 
        node.type.includes('webhook') ||
        node.type.includes('cron') ||
        node.type.includes('manual')
      );

      if (!hasTrigger) {
        issues.push("Workflow should have a trigger node to start execution");
      }

      return {
        isValid: issues.length === 0,
        issues
      };

    } catch (error: any) {
      return {
        isValid: false,
        issues: [`Validation error: ${error.message}`]
      };
    }
  }
}

export const aiWorkflowGenerator = new AIWorkflowGenerator();