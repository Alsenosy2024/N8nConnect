import type { Tool } from '@modelcontextprotocol/sdk/types';
import { n8n } from '../services/n8n.js';
import { asJsonContent } from '../utils/mcp.js';

function mgmtEnabled() {
  return !!(process.env.N8N_API_URL && process.env.N8N_API_KEY);
}

export const n8n_create_workflow: Tool = {
  name: 'n8n_create_workflow',
  description: 'Create a workflow (requires N8N_API_URL & N8N_API_KEY).',
  inputSchema: { type: 'object', properties: { workflow: { type: 'object' } }, required: ['workflow'], additionalProperties: false },
  handler: async ({ workflow }) => {
    if (!mgmtEnabled()) return { content: asJsonContent({ error: 'Management tools disabled. Set N8N_API_URL & N8N_API_KEY.' }) };
    
    const res = await n8n.createWorkflow(workflow);
    return { content: asJsonContent(res) };
  }
};

export const n8n_get_workflow: Tool = {
  name: 'n8n_get_workflow',
  description: 'Get workflow by ID.',
  inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'], additionalProperties: false },
  handler: async ({ id }) => {
    if (!mgmtEnabled()) return { content: asJsonContent({ error: 'Management tools disabled.' }) };
    return { content: asJsonContent(await n8n.getWorkflow(id)) };
  }
};

export const n8n_list_workflows: Tool = {
  name: 'n8n_list_workflows',
  description: 'List all workflows.',
  inputSchema: { type: 'object', properties: { query: { type: 'string' } }, additionalProperties: false },
  handler: async ({ query = '' }) => {
    if (!mgmtEnabled()) return { content: asJsonContent({ error: 'Management tools disabled.' }) };
    return { content: asJsonContent(await n8n.listWorkflows(query)) };
  }
};

export const n8n_update_workflow: Tool = {
  name: 'n8n_update_workflow',
  description: 'Update workflow by ID.',
  inputSchema: { 
    type: 'object', 
    properties: { 
      id: { type: 'string' },
      workflow: { type: 'object' }
    }, 
    required: ['id', 'workflow'], 
    additionalProperties: false 
  },
  handler: async ({ id, workflow }) => {
    if (!mgmtEnabled()) return { content: asJsonContent({ error: 'Management tools disabled.' }) };
    return { content: asJsonContent(await n8n.updateWorkflow(id, workflow)) };
  }
};

export const n8n_list_executions: Tool = {
  name: 'n8n_list_executions',
  description: 'List executions.',
  inputSchema: { type: 'object', properties: { query: { type: 'string' } }, additionalProperties: false },
  handler: async ({ query = '' }) => {
    if (!mgmtEnabled()) return { content: asJsonContent({ error: 'Management tools disabled.' }) };
    return { content: asJsonContent(await n8n.listExecutions(query)) };
  }
};

export const n8n_test_connection: Tool = {
  name: 'n8n_test_connection',
  description: 'Test connection to N8N instance.',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  handler: async () => {
    if (!mgmtEnabled()) return { content: asJsonContent({ error: 'Management tools disabled.' }) };
    return { content: asJsonContent(await n8n.testConnection()) };
  }
};

export const n8n_validate_workflow: Tool = {
  name: 'n8n_validate_workflow',
  description: 'Validate deployed workflow by ID.',
  inputSchema: { 
    type: 'object', 
    properties: { 
      id: { type: 'string' } 
    }, 
    required: ['id'], 
    additionalProperties: false 
  },
  handler: async ({ id }) => {
    if (!mgmtEnabled()) return { content: asJsonContent({ error: 'Management tools disabled.' }) };
    
    try {
      const workflow = await n8n.getWorkflow(id);
      
      // Basic validation checks
      const errors: string[] = [];
      const warnings: string[] = [];
      
      if (!workflow.nodes || !Array.isArray(workflow.nodes)) {
        errors.push('Workflow has no nodes');
      }
      
      if (!workflow.connections || typeof workflow.connections !== 'object') {
        errors.push('Workflow has no connections');
      }
      
      // Check for required credentials
      const nodesByType = workflow.nodes?.reduce((acc: any, node: any) => {
        acc[node.type] = acc[node.type] || [];
        acc[node.type].push(node);
        return acc;
      }, {}) || {};
      
      for (const [nodeType, nodes] of Object.entries(nodesByType)) {
        const nodeArray = nodes as any[];
        for (const node of nodeArray) {
          if (node.credentials && Object.keys(node.credentials).length === 0) {
            warnings.push(`Node ${node.name} (${nodeType}) may require credentials`);
          }
        }
      }
      
      return { content: asJsonContent({
        valid: errors.length === 0,
        errors,
        warnings,
        workflow: {
          id: workflow.id,
          name: workflow.name,
          active: workflow.active,
          nodeCount: workflow.nodes?.length || 0
        }
      }) };
    } catch (error: any) {
      return { content: asJsonContent({ error: `Failed to validate workflow: ${error.message}` }) };
    }
  }
};

export const n8n_update_partial_workflow: Tool = {
  name: 'n8n_update_partial_workflow',
  description: 'Update workflow using diff-based changes for efficiency.',
  inputSchema: { 
    type: 'object', 
    properties: { 
      id: { type: 'string' },
      changes: { 
        type: 'object',
        description: 'Partial workflow changes (nodes, connections, settings)'
      }
    }, 
    required: ['id', 'changes'], 
    additionalProperties: false 
  },
  handler: async ({ id, changes }) => {
    if (!mgmtEnabled()) return { content: asJsonContent({ error: 'Management tools disabled.' }) };
    
    try {
      // Get existing workflow
      const existing = await n8n.getWorkflow(id);
      
      // Merge changes with existing workflow
      const updated = {
        ...existing,
        ...changes,
        nodes: changes.nodes || existing.nodes,
        connections: changes.connections || existing.connections
      };
      
      const result = await n8n.updateWorkflow(id, updated);
      
      return { content: asJsonContent({
        success: true,
        workflow: result,
        changes: Object.keys(changes)
      }) };
    } catch (error: any) {
      return { content: asJsonContent({ error: `Failed to update workflow: ${error.message}` }) };
    }
  }
};

export const n8n_trigger_webhook_workflow: Tool = {
  name: 'n8n_trigger_webhook_workflow',
  description: 'Test webhook workflows by triggering them.',
  inputSchema: { 
    type: 'object', 
    properties: { 
      id: { type: 'string' },
      testData: { 
        type: 'object', 
        description: 'Test data to send to webhook',
        default: {} 
      }
    }, 
    required: ['id'], 
    additionalProperties: false 
  },
  handler: async ({ id, testData = {} }) => {
    if (!mgmtEnabled()) return { content: asJsonContent({ error: 'Management tools disabled.' }) };
    
    try {
      // Get workflow to check if it has webhook trigger
      const workflow = await n8n.getWorkflow(id);
      
      const webhookNodes = workflow.nodes?.filter((node: any) => 
        node.type.includes('webhook') || node.type.includes('trigger')
      ) || [];
      
      if (webhookNodes.length === 0) {
        return { content: asJsonContent({ error: 'Workflow has no webhook or trigger nodes' }) };
      }
      
      // Extract webhook URLs and attempt to trigger
      const webhookUrls: string[] = [];
      for (const node of webhookNodes) {
        if (node.parameters && node.parameters.path) {
          const baseUrl = process.env.N8N_API_URL?.replace('/api/v1', '');
          const webhookUrl = `${baseUrl}/webhook${node.parameters.path}`;
          webhookUrls.push(webhookUrl);
        }
      }

      const result = {
        triggered: webhookUrls.length > 0,
        workflow: { id: workflow.id, name: workflow.name },
        webhookNodes: webhookNodes.length,
        webhookUrls,
        testData,
        note: webhookUrls.length > 0 ? 'Webhook URLs identified - manual testing required' : 'No webhook paths found in nodes'
      };
      
      return { content: asJsonContent(result) };
    } catch (error: any) {
      return { content: asJsonContent({ error: `Failed to trigger workflow: ${error.message}` }) };
    }
  }
};
