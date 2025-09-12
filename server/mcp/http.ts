import { initSchema, seedInitialData } from '../db/index.js';
import { Server } from '@modelcontextprotocol/sdk/server/server';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse';
import type { Tool } from '@modelcontextprotocol/sdk/types';

import { tools_documentation, list_nodes, search_nodes, get_node_info, get_node_essentials, get_database_statistics } from '../tools/documentation.js';
import { validate_node_minimal, validate_node_operation, validate_workflow } from '../tools/validation.js';
import { n8n_create_workflow, n8n_get_workflow, n8n_list_workflows, n8n_update_workflow, n8n_list_executions, n8n_test_connection } from '../tools/management.js';

const PORT = Number(process.env.PORT || 3000);

const mgmtTools = async () => {
  if (process.env.N8N_API_URL && process.env.N8N_API_KEY) {
    return [n8n_create_workflow, n8n_get_workflow, n8n_list_workflows, n8n_update_workflow, n8n_list_executions, n8n_test_connection] as Tool[];
  }
  return [];
};

async function main() {
  initSchema();
  seedInitialData();

  const transport = new SSEServerTransport('/mcp', { port: PORT });
  const server = new Server({ name: 'n8n-mcp', version: '2.8.0' }, transport);

  const tools: Tool[] = [
    tools_documentation,
    list_nodes,
    search_nodes,
    get_node_info,
    get_node_essentials,
    get_database_statistics,
    validate_node_minimal,
    validate_node_operation,
    validate_workflow,
    ...(await mgmtTools())
  ];

  for (const t of tools) {
    server.tool(t.name, { description: t.description, inputSchema: t.inputSchema }, async (input) => t.handler(input));
  }

  await server.start();
  if (process.env.DISABLE_CONSOLE_OUTPUT !== 'true') console.log(`HTTP MCP server on :${PORT}/mcp`);
}

main().catch((e) => {
  if (process.env.DISABLE_CONSOLE_OUTPUT !== 'true') console.error(e);
  process.exit(1);
});
