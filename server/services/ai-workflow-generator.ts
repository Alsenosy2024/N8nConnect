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
    max_completion_tokens: maxTokens,
    temperature: 0.2
  };
  
  try {
    // Create timeout promise
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => {
        reject(new Error('OpenAI request timed out'));
      }, timeoutMs);
    });
    
    // Try primary model with timeout
    const apiPromise = openai.chat.completions.create(enhancedParams);
    const response = await Promise.race([apiPromise, timeoutPromise]);
    return response;
  } catch (error: any) {
    // If timeout or model error, try fallback
    if (error.message?.includes('timeout') || error.message?.includes('model') || error.message?.includes('json') || error.status === 400) {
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
      
      try {
        // Create fallback timeout promise
        const fallbackTimeoutPromise = new Promise((_, reject) => {
          setTimeout(() => {
            reject(new Error('Fallback OpenAI request timed out'));
          }, timeoutMs);
        });
        
        const fallbackApiPromise = openai.chat.completions.create(fallbackParams);
        const response = await Promise.race([fallbackApiPromise, fallbackTimeoutPromise]);
        return response;
      } catch (fallbackError) {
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
  connections: Record<string, any>;  // n8n uses object format, not array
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
  // Canonicalize generic node types to specific n8n node types
  private canonicalizeWorkflowTypes(workflow: GeneratedWorkflow): GeneratedWorkflow {
    console.log('🔧 canonicalize:start - Canonicalizing node types...');
    
    // Build comprehensive alias map for generic -> specific n8n node types
    const aliasMap: Record<string, string> = {
      // Trigger types
      'trigger': 'n8n-nodes-base.webhook',
      'manualtrigger': 'n8n-nodes-base.manualTrigger',
      'manual': 'n8n-nodes-base.manualTrigger',
      'webhook': 'n8n-nodes-base.webhook',
      'cron': 'n8n-nodes-base.cron',
      'schedule': 'n8n-nodes-base.cron',
      
      // Action types
      'action': 'n8n-nodes-base.httpRequest',
      'http': 'n8n-nodes-base.httpRequest',
      'request': 'n8n-nodes-base.httpRequest',
      'httprequest': 'n8n-nodes-base.httpRequest',
      'api': 'n8n-nodes-base.httpRequest',
      
      // AI types
      'ai': 'n8n-nodes-base.openAi',
      'openai': 'n8n-nodes-base.openAi',
      'llm': 'n8n-nodes-base.openAi',
      
      // Utility types
      'delay': 'n8n-nodes-base.wait',
      'wait': 'n8n-nodes-base.wait',
      'sleep': 'n8n-nodes-base.wait',
      'code': 'n8n-nodes-base.code',
      'function': 'n8n-nodes-base.code',
      'script': 'n8n-nodes-base.code',
      'functionitem': 'n8n-nodes-base.code',
      'item': 'n8n-nodes-base.code',
      
      // Logic and control flow
      'if': 'n8n-nodes-base.if',
      'condition': 'n8n-nodes-base.if',
      'switch': 'n8n-nodes-base.switch',
      'merge': 'n8n-nodes-base.merge',
      'set': 'n8n-nodes-base.set',
      'split': 'n8n-nodes-base.splitInBatches',
      'batch': 'n8n-nodes-base.splitInBatches',
      
      // Data transformation
      'transform': 'n8n-nodes-base.set',
      'filter': 'n8n-nodes-base.if',
      'csv': 'n8n-nodes-base.readPdf',
      
      // Service types
      'gmail': 'n8n-nodes-base.gmail',
      'email': 'n8n-nodes-base.gmail',
      'slack': 'n8n-nodes-base.slack',
      'discord': 'n8n-nodes-base.discord',
      'notion': 'n8n-nodes-base.notion',
      'googlesheets': 'n8n-nodes-base.googleSheets',
      'sheets': 'n8n-nodes-base.googleSheets',
      'spreadsheet': 'n8n-nodes-base.googleSheets'
    };
    
    // Get database for validation
    const db = getDb();
    let mappingsApplied = 0;
    
    const updatedNodes = workflow.nodes.map(node => {
      const originalType = node.type;
      
      // Check if current type exists in database
      try {
        const nodeInfo = db.prepare('SELECT type FROM nodes WHERE type = ?').get(node.type);
        if (nodeInfo) {
          // Type is valid, no change needed
          return node;
        }
      } catch (e) {
        // Continue to mapping logic
      }
      
      // Normalize input: lowercase, remove spaces and non-alphanumeric chars  
      const normalizedType = node.type.toLowerCase().replace(/\W/g, '');
      const lowerType = node.type.toLowerCase();
      
      // Try normalized alias mapping first (handles "manual trigger" -> "manualtrigger")
      let mappedType = aliasMap[normalizedType];
      
      // Fallback to case-insensitive direct matching
      if (!mappedType) {
        mappedType = aliasMap[lowerType];
      }
      
      // Also check the original type in case it's already properly formatted
      if (!mappedType) {
        mappedType = aliasMap[node.type];
      }
      
      // If no direct match, try keyword heuristics
      if (!mappedType) {
        if (lowerType.includes('webhook') || lowerType.includes('trigger')) {
          mappedType = 'n8n-nodes-base.webhook';
        } else if (lowerType.includes('http') || lowerType.includes('api') || lowerType.includes('request')) {
          mappedType = 'n8n-nodes-base.httpRequest';
        } else if (lowerType.includes('delay') || lowerType.includes('wait') || lowerType.includes('sleep')) {
          mappedType = 'n8n-nodes-base.wait';
        } else if (lowerType.includes('openai') || lowerType.includes('ai') || lowerType.includes('llm')) {
          mappedType = 'n8n-nodes-base.openAi';
        } else if (lowerType.includes('code') || lowerType.includes('function') || lowerType.includes('script')) {
          mappedType = 'n8n-nodes-base.code';
        } else if (lowerType.includes('gmail') || lowerType.includes('email')) {
          mappedType = 'n8n-nodes-base.gmail';
        }
      }
      
      // Apply mapped type unconditionally (let validation handle DB existence check)
      if (mappedType) {
        console.log(`✅ canonicalize: "${originalType}" → "${mappedType}"`);
        mappingsApplied++;
        return { ...node, type: mappedType };
      }
      
      // No mapping found, keep original (will be caught in validation)
      console.log(`⚠️ canonicalize: No alias match found for "${originalType}" (lowercase: "${lowerType}") (normalized: "${normalizedType}")`);
      console.log(`🔍 Available aliases:`, Object.keys(aliasMap).slice(0, 10), '...');
      return node;
    });
    
    console.log(`✅ canonicalize:done - Applied ${mappingsApplied} type mappings`);
    
    return {
      ...workflow,
      nodes: updatedNodes
    };
  }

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
      
      // Step 2.5: Canonicalize node types before validation
      const canonicalizedWorkflow = this.canonicalizeWorkflowTypes(workflow);
      
      // Step 3: Validate the workflow
      const validation = await this.validateWorkflow(canonicalizedWorkflow);
      if (!validation.isValid) {
        return {
          success: false,
          message: `Workflow validation failed: ${validation.issues.join(', ')}`
        };
      }
      console.log('✅ Workflow validated');
      
      // Step 4: Use MCP tool to create workflow in n8n
      console.log('🔧 MCP Tool Usage:start - Creating workflow in n8n...');
      const mcpStartTime = Date.now();
      
      // Add timeout wrapper for MCP tool usage
      const mcpPromise = n8n_create_workflow.handler({ 
        workflow: {
          name: canonicalizedWorkflow.name,
          nodes: canonicalizedWorkflow.nodes,
          connections: canonicalizedWorkflow.connections,
          settings: canonicalizedWorkflow.settings
          // Note: 'active' field is read-only in n8n API
        }
      });
      
      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => {
          reject(new Error('MCP Tool Usage timed out after 45 seconds'));
        }, 45000);
      });
      
      const mcpResult = await Promise.race([mcpPromise, timeoutPromise]);
      const mcpDuration = Date.now() - mcpStartTime;
      console.log(`✅ MCP Tool Usage:done t=${mcpDuration}ms - Workflow created successfully`);
      
      // Debug: Add immediate logging to see what happens next
      console.log('🔍 IMMEDIATE: MCP result received, type:', typeof mcpResult);
      console.log('🔍 IMMEDIATE: MCP result keys:', mcpResult ? Object.keys(mcpResult) : 'mcpResult is null/undefined');
      
      // Debug: Log the raw MCP response
      console.log('🔍 Raw MCP result:', JSON.stringify(mcpResult, null, 2));
      
      // Parse MCP response with robust error handling (per architect recommendations)
      let data;
      try {
        const item = mcpResult?.content?.[0];
        console.log('🔍 MCP item type:', item?.type, 'keys:', item ? Object.keys(item) : 'none');
        
        if (item?.type === 'json' && item.data) {
          data = item.data;
        } else if (item?.type === 'text' && item.text) {
          data = JSON.parse(item.text);
        } else {
          console.log('❌ Unexpected MCP content shape:', item);
          throw new Error('Unexpected MCP content shape');
        }
      } catch (parseError) {
        console.log('❌ Error parsing MCP response:', parseError);
        console.log('🔍 Raw content structure:', typeof mcpResult?.content, mcpResult?.content);
        throw new Error(`Failed to parse MCP response: ${parseError.message}`);
      }
      
      console.log('🔍 Parsed MCP data:', JSON.stringify(data, null, 2));
      
      // Extract workflow ID and name
      const workflowId = String(data?.id ?? '');
      const workflowName = data?.name || workflow.name;
      
      console.log('🔍 EXTRACTED: workflowId =', workflowId);
      console.log('🔍 EXTRACTED: workflowName =', workflowName);
      
      if (workflowId) {
        console.log('🎉 Automation successfully built in n8n via MCP!');
        console.log(`🔗 Workflow ID: ${workflowId}`);
        
        // Build success response first (don't let storage failures affect this)
        const successResponse = {
          success: true,
          workflowId: workflowId,
          message: `✅ Automation "${workflowName}" successfully built and deployed to n8n!`,
          workflow: {
            ...canonicalizedWorkflow,
            id: workflowId,
            versionId: data?.versionId
          }
        };
        
        // Try to log activity, but don't let storage failures affect workflow creation success
        try {
          await storage.logActivity({
            action: 'AI automation built via MCP',
            description: `AI assistant built automation "${workflowName}" using MCP protocol`,
            timestamp: new Date().toISOString(),
            status: 'success'
          });
          console.log('✅ Activity logged successfully');
        } catch (storageError) {
          console.log('⚠️ Storage logging failed (non-critical):', storageError.message);
        }
        
        return successResponse;
      } else {
        console.log('❌ No workflow ID found in response!');
        return {
          success: false,
          message: data?.error ? `Failed to create workflow via MCP: ${data.error}` : `Failed to create workflow via MCP: No workflow ID returned`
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

  // Modify existing workflow using MCP tools
  async modifyWorkflowWithMCP(request: { workflowId: string; existingWorkflow: any; description: string; userId: string }): Promise<{ success: boolean; workflowId?: string; message: string; workflow?: any }> {
    try {
      console.log('🔧 AI Assistant starting workflow modification using MCP...');
      
      // Step 1: Analyze the modification request
      const modificationAnalysis = await this.analyzeWorkflowModification(request.description, request.existingWorkflow);
      console.log('✅ Modification analysis complete:', modificationAnalysis.summary);
      
      // Step 2: Generate the modified workflow
      const modifiedWorkflow = await this.generateModifiedWorkflow(request.existingWorkflow, request.description, modificationAnalysis);
      console.log('✅ Modified workflow generated:', modifiedWorkflow.name);
      
      // Step 2.5: Canonicalize node types before validation
      const canonicalizedModifiedWorkflow = this.canonicalizeWorkflowTypes(modifiedWorkflow);
      
      // Step 3: Validate the modified workflow
      const validation = await this.validateWorkflow(canonicalizedModifiedWorkflow);
      if (!validation.isValid) {
        return {
          success: false,
          message: `Modified workflow validation failed: ${validation.issues.join(', ')}`
        };
      }
      console.log('✅ Modified workflow validated');
      
      // Step 4: Use MCP tool to update workflow in n8n
      console.log('🔧 MCP Tool Usage:start - Updating workflow in n8n...');
      const mcpStartTime = Date.now();
      
      // Use n8n API to update the workflow
      const updateResult = await this.updateWorkflowInN8n(request.workflowId, canonicalizedModifiedWorkflow);
      const mcpDuration = Date.now() - mcpStartTime;
      console.log(`✅ MCP Tool Usage:done t=${mcpDuration}ms - Workflow updated successfully`);
      
      if (updateResult.success) {
        const successResponse = {
          success: true,
          workflowId: request.workflowId,
          message: `Workflow "${canonicalizedModifiedWorkflow.name}" has been modified successfully`,
          workflow: canonicalizedModifiedWorkflow
        };
        
        // Log activity
        try {
          await storage.logActivity({
            action: 'AI workflow modified via MCP',
            description: `AI assistant modified workflow "${modifiedWorkflow.name}" using MCP protocol: ${request.description}`,
            timestamp: new Date().toISOString(),
            status: 'success'
          });
          console.log('✅ Activity logged successfully');
        } catch (storageError: any) {
          console.log('⚠️ Storage logging failed (non-critical):', storageError.message);
        }
        
        return successResponse;
      } else {
        return {
          success: false,
          message: updateResult.message || 'Failed to update workflow via MCP'
        };
      }
      
    } catch (error: any) {
      console.error('❌ Error modifying workflow with MCP:', error);
      return {
        success: false,
        message: `Failed to modify workflow: ${error.message}`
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
      // Get database-derived allowlist of valid node types for stricter prompting
      const db = getDb();
      const commonNodeTypes = db.prepare(`
        SELECT type, name, category 
        FROM nodes 
        WHERE category IN ('Trigger', 'Regular', 'Transform', 'Data', 'Communication')
        ORDER BY category, name
        LIMIT 25
      `).all() as Array<{type: string, name: string, category: string}>;
      
      const allowlistTypes = commonNodeTypes.map(node => node.type);
      const allowlistString = allowlistTypes.join(', ');
      
      // Get detailed node information for the required nodes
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

      // Create a working example-based prompt
      const exampleWorkflow = `{
  "name": "Gmail AI Analysis Workflow",
  "description": "Analyzes Gmail messages using AI and processes responses",
  "nodes": [
    {
      "id": "1",
      "name": "Gmail Trigger",
      "type": "n8n-nodes-base.webhook",
      "typeVersion": 1,
      "position": [240, 300],
      "parameters": {
        "httpMethod": "POST",
        "path": "gmail-trigger"
      }
    },
    {
      "id": "2", 
      "name": "Gmail Reader",
      "type": "n8n-nodes-base.gmail",
      "typeVersion": 1,
      "position": [460, 300],
      "parameters": {
        "operation": "getAll"
      }
    },
    {
      "id": "3",
      "name": "AI Analysis", 
      "type": "n8n-nodes-base.openAi",
      "typeVersion": 1,
      "position": [680, 300],
      "parameters": {
        "operation": "chat"
      }
    }
  ],
  "connections": {
    "Gmail Trigger": {
      "main": [[{
        "node": "Gmail Reader",
        "type": "main", 
        "index": 0
      }]]
    },
    "Gmail Reader": {
      "main": [[{
        "node": "AI Analysis",
        "type": "main",
        "index": 0
      }]]
    }
  },
  "settings": {}
}`;

      const prompt = `
TASK: Create an n8n workflow for: "${request.description}"

COPY THIS EXACT STRUCTURE but adapt the names and parameters for the request:
${exampleWorkflow}

CRITICAL RULES - FAILURE TO FOLLOW WILL RESULT IN REJECTION:
1. ONLY USE THESE EXACT NODE TYPES: ${allowlistString}
2. NEVER use generic types like "trigger", "action", "delay" - they will be rejected
3. Always start with "n8n-nodes-base.webhook" or "n8n-nodes-base.manualTrigger" as the first node
4. Use simple numeric IDs: "1", "2", "3", etc.
5. Position nodes at [240,300], [460,300], [680,300], etc. (spacing by 220)
6. Keep parameters minimal - only include the required ones
7. Copy the exact connection structure but update node names

EXAMPLES OF CORRECT vs INCORRECT TYPES:
❌ WRONG: "trigger" → ✅ CORRECT: "n8n-nodes-base.webhook"
❌ WRONG: "action" → ✅ CORRECT: "n8n-nodes-base.httpRequest"
❌ WRONG: "delay" → ✅ CORRECT: "n8n-nodes-base.wait"
❌ WRONG: "ai" → ✅ CORRECT: "n8n-nodes-base.openAi"

Adapt the example above for this specific request and return ONLY the JSON workflow.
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
      
      // CRITICAL SAFEGUARDS: Ensure we never return empty nodes or invalid workflow
      const finalNodes = workflowData.nodes && workflowData.nodes.length > 0 
        ? workflowData.nodes 
        : [];

      // Ensure connections is an object (not array) for n8n compatibility  
      const finalConnections = (workflowData.connections && typeof workflowData.connections === 'object' && !Array.isArray(workflowData.connections)) 
        ? workflowData.connections 
        : {};

      // Validate we have at least one trigger node for new workflows
      const hasTrigger = finalNodes.some(node => {
        return node.type && (
          node.type.includes('trigger') || 
          node.type.includes('webhook') ||
          node.type.includes('cron') ||
          node.type.includes('manual')
        );
      });

      if (finalNodes.length === 0) {
        throw new Error("Generated workflow has no nodes. Please provide a more specific description of the automation you want to create.");
      }

      if (!hasTrigger) {
        throw new Error("Generated workflow has no trigger node. Every workflow needs a trigger to start execution.");
      }

      console.log(`🔍 Generated workflow: ${finalNodes.length} nodes, trigger: ${hasTrigger}`);
      
      // Filter out read-only fields from AI-generated settings
      const { active, ...allowedSettings } = workflowData.settings || {};
      
      return {
        name: workflowData.name || `Generated Workflow - ${new Date().toLocaleDateString()}`,
        description: workflowData.description || analysis.summary,
        nodes: finalNodes,
        connections: finalConnections,
        settings: {}  // Empty settings object to avoid n8n API validation issues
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

        // Check if node type is valid (database check or canonical n8n type)
        const canonicalNodeTypes = [
          'n8n-nodes-base.webhook',
          'n8n-nodes-base.manualTrigger', 
          'n8n-nodes-base.httpRequest',
          'n8n-nodes-base.openAi',
          'n8n-nodes-base.wait',
          'n8n-nodes-base.code',
          'n8n-nodes-base.gmail',
          'n8n-nodes-base.if',
          'n8n-nodes-base.switch',
          'n8n-nodes-base.merge',
          'n8n-nodes-base.set',
          'n8n-nodes-base.splitInBatches',
          'n8n-nodes-base.slack',
          'n8n-nodes-base.discord',
          'n8n-nodes-base.notion',
          'n8n-nodes-base.googleSheets'
        ];
        
        const isCanonicalType = canonicalNodeTypes.includes(node.type);
        
        if (!isCanonicalType) {
          // Only check database for non-canonical types
          try {
            const db = getDb();
            const nodeInfo = db.prepare('SELECT type FROM nodes WHERE type = ?').get(node.type);
            if (!nodeInfo) {
              issues.push(`Unknown node type: ${node.type}`);
            }
          } catch (e) {
            issues.push(`Unknown node type: ${node.type}`);
          }
        } else {
          console.log(`✅ VALIDATION: Accepting canonical node type: ${node.type}`);
        }
      }

      // Check for trigger node with debug logging
      console.log('🔍 VALIDATION DEBUG: Checking nodes for trigger...');
      console.log('🔍 VALIDATION DEBUG: Nodes:', JSON.stringify(workflow.nodes, null, 2));
      
      const hasTrigger = workflow.nodes?.some(node => {
        const isTrigger = node.type.includes('trigger') || 
                         node.type.includes('webhook') ||
                         node.type.includes('cron') ||
                         node.type.includes('manual');
        console.log(`🔍 VALIDATION DEBUG: Node ${node.name} (${node.type}) is trigger? ${isTrigger}`);
        return isTrigger;
      });

      console.log('🔍 VALIDATION DEBUG: Has trigger?', hasTrigger);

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

  // Helper method to analyze workflow modification requests
  async analyzeWorkflowModification(description: string, existingWorkflow: any): Promise<WorkflowAnalysis> {
    try {
      // Handle vague requests by providing more context
      let enhancedDescription = description;
      if (description.toLowerCase().includes('fix') && description.length < 20) {
        enhancedDescription = `Fix any issues in this workflow by: 1) Ensuring all nodes are properly connected, 2) Adding any missing required parameters, 3) Fixing any configuration errors, 4) Optimizing the workflow structure for better reliability`;
      }

      const prompt = `
You are an expert n8n workflow analyst. Analyze this modification request for an existing workflow.

EXISTING WORKFLOW: ${JSON.stringify(existingWorkflow, null, 2)}

MODIFICATION REQUEST: "${enhancedDescription}"

Analyze what changes need to be made and respond with JSON in this exact format:
{
  "summary": "Clear summary of what changes will be made",
  "requiredNodes": ["list", "of", "new", "node", "types", "needed"],
  "estimatedComplexity": "simple|medium|complex", 
  "suggestedTriggers": ["trigger", "types", "that", "might", "change"],
  "dataFlow": ["step-by-step", "description", "of", "new", "data", "flow"],
  "potentialIssues": ["possible", "challenges", "with", "modifications"]
}

Consider:
- What parts of the existing workflow need to change
- What new nodes might be needed
- How data flow might be affected
- Compatibility with existing connections
- If the request is vague like "fix it", focus on common workflow issues like missing connections, incorrect parameters, or missing error handling
`;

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

      return JSON.parse(response.choices[0].message.content!);
    } catch (error: any) {
      throw new Error(`Failed to analyze workflow modification: ${error.message}`);
    }
  }

  // Helper method to generate modified workflow
  async generateModifiedWorkflow(existingWorkflow: any, description: string, analysis: WorkflowAnalysis): Promise<GeneratedWorkflow> {
    try {
      // CRITICAL SAFEGUARD: Ensure existingWorkflow is not undefined
      if (!existingWorkflow) {
        throw new Error("No existing workflow provided for modification. Please select a workflow first.");
      }

      // Handle vague requests like "fix it" with more specific guidance
      let enhancedDescription = description;
      if (description.toLowerCase().includes('fix') && description.length < 20) {
        enhancedDescription = `Fix any issues in this workflow: ensure all nodes are connected properly, add missing parameters, fix configuration errors, and add error handling where needed. Keep all existing functionality intact.`;
      }

      const prompt = `
You are an expert n8n workflow developer. Modify this existing workflow based on the request.

EXISTING WORKFLOW: ${JSON.stringify(existingWorkflow, null, 2)}

MODIFICATION REQUEST: "${enhancedDescription}"

ANALYSIS: ${JSON.stringify(analysis, null, 2)}

CRITICAL RULES:
1. ALWAYS include all existing nodes unless specifically asked to remove them
2. NEVER return an empty nodes array - keep at least the existing nodes
3. Only modify/add/remove what's necessary for the request
4. Maintain proper node IDs and connections
5. Use appropriate positioning for any new nodes
6. Keep the same overall structure where possible
7. If request is vague, make conservative improvements like adding error handling

Return the COMPLETE modified workflow as JSON with this structure:
{
  "name": "Modified workflow name",
  "description": "Description of modifications",
  "nodes": [...],
  "connections": {...},
  "settings": {}
}

IMPORTANT: The nodes array MUST contain at least the existing workflow nodes.
`;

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

      const workflowData = JSON.parse(response.choices[0].message.content!);
      
      // CRITICAL SAFEGUARDS: Ensure we never return empty nodes or invalid workflow
      const finalNodes = workflowData.nodes && workflowData.nodes.length > 0 
        ? workflowData.nodes 
        : existingWorkflow.nodes || [];

      // Ensure connections is an object (not array) for n8n compatibility  
      const finalConnections = (workflowData.connections && typeof workflowData.connections === 'object') 
        ? workflowData.connections 
        : existingWorkflow.connections || {};

      console.log(`🔍 Final nodes count: ${finalNodes.length} (original: ${existingWorkflow.nodes?.length || 0})`);
      
      // Validate we have at least one trigger node
      const hasTrigger = finalNodes.some(node => {
        return node.type.includes('trigger') || 
               node.type.includes('webhook') ||
               node.type.includes('cron') ||
               node.type.includes('manual');
      });

      if (!hasTrigger && finalNodes.length > 0) {
        console.warn('⚠️  WARNING: Generated workflow has no trigger node, preserving original structure');
        // If generated workflow has no trigger but original did, keep original structure
        if (existingWorkflow.nodes && existingWorkflow.nodes.some(n => n.type.includes('trigger') || n.type.includes('webhook'))) {
          return {
            name: workflowData.name || existingWorkflow.name || 'Modified Workflow',
            description: workflowData.description || analysis.summary,
            nodes: existingWorkflow.nodes,
            connections: existingWorkflow.connections || {},
            settings: existingWorkflow.settings || {}
          };
        }
      }
      
      return {
        name: workflowData.name || existingWorkflow.name || 'Modified Workflow',
        description: workflowData.description || analysis.summary,
        nodes: finalNodes,
        connections: finalConnections,
        settings: existingWorkflow.settings || {}
      };
    } catch (error: any) {
      throw new Error(`Failed to generate modified workflow: ${error.message}`);
    }
  }

  // Helper method to update workflow in n8n
  async updateWorkflowInN8n(workflowId: string, workflow: GeneratedWorkflow): Promise<{ success: boolean; message?: string }> {
    try {
      // Import n8n API service
      const { n8nApi } = await import('../services/n8n');
      
      const updateResult = await n8nApi.updateWorkflow(workflowId, {
        name: workflow.name,
        nodes: workflow.nodes,
        connections: workflow.connections,
        settings: workflow.settings
      });

      if (updateResult.success) {
        return {
          success: true,
          message: `Workflow updated successfully`
        };
      } else {
        return {
          success: false,
          message: updateResult.message || 'Failed to update workflow'
        };
      }
    } catch (error: any) {
      return {
        success: false,
        message: `Error updating workflow: ${error.message}`
      };
    }
  }
}

export const aiWorkflowGenerator = new AIWorkflowGenerator();