import type { Tool } from '@modelcontextprotocol/sdk/types';
import { getDb } from '../db/index.js';
import { asJsonContent } from '../utils/mcp.js';

function validateRequired(schema: any, config: any) {
  const required = Array.isArray(schema?.required) ? schema.required : [];
  const missing = required.filter((k: string) => !(k in config));
  return { missing, ok: missing.length === 0 };
}

export const validate_node_minimal: Tool = {
  name: 'validate_node_minimal',
  description: 'Quick validation: checks required fields only.',
  inputSchema: {
    type: 'object',
    properties: {
      nodeType: { type: 'string' },
      config: { type: 'object' }
    },
    required: ['nodeType', 'config'],
    additionalProperties: false
  },
  handler: async ({ nodeType, config }) => {
    const db = getDb();
    const row = db.prepare('SELECT schema_json FROM node_properties WHERE node_type = ?').get(nodeType);
    if (!row) return { content: asJsonContent({ error: `No schema for ${nodeType}` }) };
    const schema = JSON.parse(row.schema_json);
    const result = validateRequired(schema, config);
    return { content: asJsonContent({ nodeType, ...result }) };
  }
};

export const validate_node_operation: Tool = {
  name: 'validate_node_operation',
  description: 'Operation-aware validation (resource/operation).',
  inputSchema: {
    type: 'object',
    properties: {
      nodeType: { type: 'string' },
      config: { type: 'object' },
      profile: { type: 'string', enum: ['runtime','minimal','ai-friendly','strict'], default: 'runtime' }
    },
    required: ['nodeType', 'config'],
    additionalProperties: false
  },
  handler: async ({ nodeType, config, profile = 'runtime' }) => {
    const db = getDb();
    const op = db.prepare(`
      SELECT schema_json
      FROM node_operations
      WHERE node_type = ? AND
            (COALESCE(resource,'') = COALESCE(@resource,'') OR @resource IS NULL) AND
            (COALESCE(operation,'') = COALESCE(@operation,'') OR @operation IS NULL)
      LIMIT 1
    `).get({ resource: config.resource, operation: config.operation, 0: nodeType });
    const schema = op?.schema_json ? JSON.parse(op.schema_json) : null;
    const base = db.prepare('SELECT schema_json FROM node_properties WHERE node_type = ?').get(nodeType);
    const baseSchema = base ? JSON.parse(base.schema_json) : null;

    if (!baseSchema && !schema) return { content: asJsonContent({ warning: 'No schemas found; cannot deeply validate.', ok: true }) };

    const reqCheck = validateRequired(schema ?? baseSchema, config);
    return { content: asJsonContent({ profile, ...reqCheck }) };
  }
};

export const validate_workflow: Tool = {
  name: 'validate_workflow',
  description: 'Validate complete workflow structure and node configurations.',
  inputSchema: {
    type: 'object',
    properties: {
      workflow: { type: 'object' },
      profile: { type: 'string', enum: ['basic', 'detailed', 'strict'], default: 'basic' }
    },
    required: ['workflow'],
    additionalProperties: false
  },
  handler: async ({ workflow, profile = 'basic' }) => {
    const db = getDb();
    const errors: string[] = [];
    const warnings: string[] = [];

    // Basic structure validation
    if (!workflow.nodes || !Array.isArray(workflow.nodes)) {
      errors.push('Workflow must have a nodes array');
    }

    if (!workflow.connections || typeof workflow.connections !== 'object') {
      errors.push('Workflow must have a connections object');
    }

    // Validate each node
    if (workflow.nodes) {
      for (const node of workflow.nodes) {
        if (!node.type) {
          errors.push(`Node ${node.name || 'unnamed'} missing type`);
          continue;
        }

        const nodeInfo = db.prepare('SELECT * FROM nodes WHERE type = ?').get(node.type);
        if (!nodeInfo) {
          warnings.push(`Unknown node type: ${node.type}`);
          continue;
        }

        // Validate node parameters if available
        if (profile !== 'basic' && node.parameters) {
          const props = db.prepare('SELECT schema_json FROM node_properties WHERE node_type = ?').get(node.type);
          if (props) {
            const schema = JSON.parse(props.schema_json);
            const validation = validateRequired(schema, node.parameters);
            if (!validation.ok) {
              errors.push(`Node ${node.name}: missing required fields: ${validation.missing.join(', ')}`);
            }
          }
        }
      }
    }

    return { content: asJsonContent({
      valid: errors.length === 0,
      errors,
      warnings,
      profile,
      nodeCount: workflow.nodes?.length || 0
    }) };
  }
};
