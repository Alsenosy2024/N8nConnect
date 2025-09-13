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
    const withOps = db.prepare('SELECT COUNT(DISTINCT node_type) AS c FROM node_operations').get().c as number;
    const aiCount = db.prepare('SELECT COUNT(*) AS c FROM nodes WHERE is_ai_tool = 1').get().c as number;
    
    const propCoverage = total > 0 ? ((withProps / total) * 100).toFixed(1) : '0.0';
    const opCoverage = total > 0 ? ((withOps / total) * 100).toFixed(1) : '0.0';
    const docCoverage = total > 0 ? ((withDocs / total) * 100).toFixed(1) : '0.0';
    
    return { content: asJsonContent({
      nodes: total,
      nodes_with_properties: withProps,
      nodes_with_docs: withDocs,
      nodes_with_operations: withOps,
      ai_tools: aiCount,
      coverage: {
        properties: `${withProps}/${total} (${propCoverage}%)`,
        operations: `${withOps}/${total} (${opCoverage}%)`,
        documentation: `${withDocs}/${total} (${docCoverage}%)`
      }
    }) };
  }
};

export const list_ai_tools: Tool = {
  name: 'list_ai_tools',
  description: 'List AI-capable nodes (those that can be used as AI tools).',
  inputSchema: { 
    type: 'object', 
    properties: {
      limit: { type: 'integer', minimum: 1, default: 50 },
      offset: { type: 'integer', minimum: 0, default: 0 }
    }, 
    additionalProperties: false 
  },
  handler: async ({ limit = 50, offset = 0 }) => {
    const db = getDb();
    const rows = db.prepare(`
      SELECT type, name, category, version, source
      FROM nodes 
      WHERE is_ai_tool = 1 
      ORDER BY name ASC 
      LIMIT ? OFFSET ?
    `).all(limit, offset);
    
    const total = db.prepare('SELECT COUNT(*) as count FROM nodes WHERE is_ai_tool = 1').get() as { count: number };
    
    return { content: asJsonContent({ 
      count: rows.length, 
      total: total.count, 
      items: rows 
    }) };
  }
};

export const get_node_for_task: Tool = {
  name: 'get_node_for_task',
  description: 'Get pre-configured node templates for common tasks.',
  inputSchema: { 
    type: 'object', 
    properties: {
      task: { type: 'string', description: 'Task description (e.g., "send_email", "webhook_trigger", "ai_chat")' }
    }, 
    required: ['task'], 
    additionalProperties: false 
  },
  handler: async ({ task }) => {
    const db = getDb();
    
    // Search for nodes matching the task description
    const searchResults = db.prepare(`
      SELECT n.type, n.name, n.category, p.schema_json, d.markdown
      FROM nodes n
      LEFT JOIN node_properties p ON n.type = p.node_type
      LEFT JOIN node_docs d ON n.type = d.node_type
      WHERE n.name LIKE ? OR n.category LIKE ? OR d.markdown LIKE ?
      ORDER BY 
        CASE 
          WHEN n.name LIKE ? THEN 1
          WHEN n.category LIKE ? THEN 2
          ELSE 3
        END
      LIMIT 5
    `).all(`%${task}%`, `%${task}%`, `%${task}%`, `%${task}%`, `%${task}%`);

    const templates = searchResults.map((node: any) => {
      const template = {
        type: node.type,
        name: `${node.name} Template`,
        parameters: {}
      };

      // Add some basic pre-configured parameters based on task type
      if (task.includes('email') && node.type.includes('gmail')) {
        template.parameters = {
          operation: 'send',
          resource: 'message',
          subject: '{{$json.subject || "Subject"}}',
          message: '{{$json.message || "Message content"}}'
        };
      } else if (task.includes('webhook') && node.type.includes('webhook')) {
        template.parameters = {
          httpMethod: 'POST',
          path: '/webhook',
          responseMode: 'onReceived'
        };
      } else if (task.includes('ai') && node.type.includes('openAi')) {
        template.parameters = {
          operation: 'chat',
          model: 'gpt-3.5-turbo',
          messages: [{ role: 'user', content: '{{$json.prompt || "Hello!"}}' }]
        };
      }

      return template;
    });

    return { content: asJsonContent({ 
      task, 
      count: templates.length, 
      templates 
    }) };
  }
};

export const search_node_properties: Tool = {
  name: 'search_node_properties',
  description: 'Search for specific properties within a node type.',
  inputSchema: { 
    type: 'object', 
    properties: {
      nodeType: { type: 'string' },
      propertyName: { type: 'string', description: 'Property name to search for (e.g., "auth", "credentials", "url")' }
    }, 
    required: ['nodeType', 'propertyName'], 
    additionalProperties: false 
  },
  handler: async ({ nodeType, propertyName }) => {
    const db = getDb();
    const row = db.prepare('SELECT schema_json, essentials_json FROM node_properties WHERE node_type = ?').get(nodeType);
    
    if (!row) {
      return { content: asJsonContent({ error: `No properties found for ${nodeType}` }) };
    }

    const schema = JSON.parse(row.schema_json || '{}');
    const essentials = row.essentials_json ? JSON.parse(row.essentials_json) : null;
    
    const matchingProperties: any = {};
    
    // Search in schema properties
    if (schema.properties) {
      for (const [key, value] of Object.entries(schema.properties)) {
        if (key.toLowerCase().includes(propertyName.toLowerCase())) {
          matchingProperties[key] = value;
        }
      }
    }

    return { content: asJsonContent({ 
      nodeType, 
      propertyName, 
      found: Object.keys(matchingProperties).length > 0,
      properties: matchingProperties,
      essentials: essentials || {}
    }) };
  }
};
