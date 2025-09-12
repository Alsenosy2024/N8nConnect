import type { Tool } from '@modelcontextprotocol/sdk/types';
import { getDb } from '../db/index.js';
import { asJsonContent, asTextContent } from '../utils/mcp.js';

export const tools_documentation: Tool = {
  name: 'tools_documentation',
  description: 'Overview of available MCP tools and how to use them effectively (START HERE).',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  handler: async () => ({
    content: asTextContent(
`Start with:
1) search_nodes({query}) or list_nodes({category})
2) get_node_essentials(nodeType) to see only 10–20 key properties
3) validate_node_minimal(nodeType, config) before building
4) validate_node_operation(nodeType, config, profile) for deeper checks
5) Build workflow JSON, then validate_workflow()

Tips:
- Prefer standard nodes over Code node.
- Validate early & often.
- Use diff-based updates for efficiency.`)
  })
};

export const list_nodes: Tool = {
  name: 'list_nodes',
  description: 'List n8n nodes with optional filtering.',
  inputSchema: {
    type: 'object',
    properties: {
      category: { type: 'string' },
      is_ai_tool: { type: 'boolean' },
      limit: { type: 'integer', minimum: 1, default: 50 },
      offset: { type: 'integer', minimum: 0, default: 0 }
    },
    additionalProperties: false
  },
  handler: async ({ category, is_ai_tool = undefined, limit = 50, offset = 0 }) => {
    const db = getDb();
    const where: string[] = [];
    const params: any[] = [];
    if (category) { where.push('category = ?'); params.push(category); }
    if (is_ai_tool !== undefined) { where.push('is_ai_tool = ?'); params.push(is_ai_tool ? 1 : 0); }
    const sql = `
      SELECT type, name, category, version, source, is_ai_tool
      FROM nodes
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY name ASC
      LIMIT ? OFFSET ?`;
    params.push(limit, offset);
    const rows = db.prepare(sql).all(...params);
    return { content: asJsonContent({ count: rows.length, items: rows }) };
  }
};

export const search_nodes: Tool = {
  name: 'search_nodes',
  description: 'Full-text search across node names, categories, and docs.',
  inputSchema: {
    type: 'object',
    properties: {
      query: { type: 'string' },
      limit: { type: 'integer', default: 50 },
      offset: { type: 'integer', default: 0 }
    },
    required: ['query'],
    additionalProperties: false
  },
  handler: async ({ query, limit = 50, offset = 0 }) => {
    const db = getDb();
    const rows = db.prepare(`
      SELECT n.type, n.name, n.category, snippet(node_search, 0, '<b>', '</b>', '…', 10) AS snippet
      FROM node_search s
      JOIN nodes n ON n.type = s.node_type
      WHERE node_search MATCH ?
      LIMIT ? OFFSET ?`).all(query, limit, offset);
    return { content: asJsonContent({ count: rows.length, items: rows }) };
  }
};

export const get_node_info: Tool = {
  name: 'get_node_info',
  description: 'Get comprehensive information about a specific node.',
  inputSchema: {
    type: 'object',
    properties: { nodeType: { type: 'string' } },
    required: ['nodeType'],
    additionalProperties: false
  },
  handler: async ({ nodeType }) => {
    const db = getDb();
    const node = db.prepare('SELECT * FROM nodes WHERE type = ?').get(nodeType);
    if (!node) return { content: asJsonContent({ error: `Unknown nodeType: ${nodeType}` }) };

    const props = db.prepare('SELECT schema_json, essentials_json FROM node_properties WHERE node_type = ?').get(nodeType);
    const ops = db.prepare('SELECT resource, operation, description, schema_json FROM node_operations WHERE node_type = ?').all(nodeType);
    const doc = db.prepare('SELECT markdown FROM node_docs WHERE node_type = ?').get(nodeType);

    return {
      content: asJsonContent({
        node,
        properties: props ? { schema: JSON.parse(props.schema_json), essentials: props.essentials_json ? JSON.parse(props.essentials_json) : null } : null,
        operations: ops.map(o => ({ ...o, schema_json: o.schema_json ? JSON.parse(o.schema_json) : null })),
        documentation: doc?.markdown ?? null
      })
    };
  }
};

export const get_node_essentials: Tool = {
  name: 'get_node_essentials',
  description: 'Return the 10–20 "essentials" properties for quick configuration.',
  inputSchema: {
    type: 'object',
    properties: { nodeType: { type: 'string' } },
    required: ['nodeType'],
    additionalProperties: false
  },
  handler: async ({ nodeType }) => {
    const db = getDb();
    const row = db.prepare('SELECT essentials_json FROM node_properties WHERE node_type = ?').get(nodeType);
    if (!row) return { content: asJsonContent({ error: `No essentials for ${nodeType}` }) };
    return { content: asJsonContent(JSON.parse(row.essentials_json)) };
  }
};

export const get_database_statistics: Tool = {
  name: 'get_database_statistics',
  description: 'Coverage and size metrics.',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  handler: async () => {
    const db = getDb();
    const total = db.prepare('SELECT COUNT(*) AS c FROM nodes').get().c as number;
    const withProps = db.prepare('SELECT COUNT(*) AS c FROM node_properties').get().c as number;
    const withDocs = db.prepare('SELECT COUNT(*) AS c FROM node_docs').get().c as number;
    const aiCount = db.prepare('SELECT COUNT(*) AS c FROM nodes WHERE is_ai_tool = 1').get().c as number;
    return { content: asJsonContent({
      nodes: total,
      nodes_with_properties: withProps,
      nodes_with_docs: withDocs,
      ai_tools: aiCount
    }) };
  }
};
