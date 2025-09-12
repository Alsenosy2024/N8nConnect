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
    
    // Debug: Log the workflow payload being sent to n8n
    console.log('🔍 Workflow payload being sent to n8n:', JSON.stringify(workflow, null, 2));
    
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
