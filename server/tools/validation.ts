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
            (COALESCE(resource,'') = COALESCE(?,'') OR ? IS NULL) AND
            (COALESCE(operation,'') = COALESCE(?,'') OR ? IS NULL)
      LIMIT 1
    `).get(nodeType, config.resource, config.resource, config.operation, config.operation);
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

export const validate_workflow_connections: Tool = {
  name: 'validate_workflow_connections',
  description: 'Validate workflow connections structure and AI tool connections.',
  inputSchema: {
    type: 'object',
    properties: {
      workflow: { type: 'object' }
    },
    required: ['workflow'],
    additionalProperties: false
  },
  handler: async ({ workflow }) => {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!workflow.connections || typeof workflow.connections !== 'object') {
      errors.push('Workflow must have a connections object');
      return { content: asJsonContent({ valid: false, errors, warnings }) };
    }

    if (!workflow.nodes || !Array.isArray(workflow.nodes)) {
      errors.push('Workflow must have a nodes array');
      return { content: asJsonContent({ valid: false, errors, warnings }) };
    }

    const nodeNames = new Set(workflow.nodes.map((n: any) => n.name));
    
    // Validate connections structure
    for (const [sourceNode, connections] of Object.entries(workflow.connections)) {
      if (!nodeNames.has(sourceNode)) {
        errors.push(`Connection source node '${sourceNode}' does not exist in workflow`);
        continue;
      }

      if (connections && typeof connections === 'object' && connections.main) {
        const mainConnections = connections.main;
        
        if (Array.isArray(mainConnections)) {
          for (let i = 0; i < mainConnections.length; i++) {
            const outputBranch = mainConnections[i];
            
            if (Array.isArray(outputBranch)) {
              for (const connection of outputBranch) {
                if (!connection.node || !nodeNames.has(connection.node)) {
                  errors.push(`Connection from '${sourceNode}' output ${i} references non-existent node '${connection.node}'`);
                }
                
                if (typeof connection.type !== 'string') {
                  errors.push(`Connection from '${sourceNode}' output ${i} missing valid connection type`);
                }
                
                if (typeof connection.index !== 'number') {
                  errors.push(`Connection from '${sourceNode}' output ${i} missing valid index`);
                }
              }
            }
          }
        }
      }
    }

    // Check for orphaned nodes (nodes with no incoming connections except triggers)
    const db = getDb();
    for (const node of workflow.nodes) {
      const nodeInfo = db.prepare('SELECT * FROM nodes WHERE type = ?').get(node.type);
      const isTrigger = nodeInfo && (
        node.type.includes('trigger') || 
        node.type.includes('webhook') || 
        node.type.includes('manual')
      );

      if (!isTrigger) {
        let hasIncoming = false;
        for (const [_, connections] of Object.entries(workflow.connections)) {
          if (connections && connections.main && Array.isArray(connections.main)) {
            for (const outputBranch of connections.main) {
              if (Array.isArray(outputBranch)) {
                for (const connection of outputBranch) {
                  if (connection.node === node.name) {
                    hasIncoming = true;
                    break;
                  }
                }
              }
            }
          }
        }
        
        if (!hasIncoming) {
          warnings.push(`Node '${node.name}' has no incoming connections`);
        }
      }
    }

    return { content: asJsonContent({
      valid: errors.length === 0,
      errors,
      warnings,
      connectionCount: Object.keys(workflow.connections).length
    }) };
  }
};

export const validate_workflow_expressions: Tool = {
  name: 'validate_workflow_expressions',
  description: 'Validate all n8n expressions in workflow parameters.',
  inputSchema: {
    type: 'object',
    properties: {
      workflow: { type: 'object' }
    },
    required: ['workflow'],
    additionalProperties: false
  },
  handler: async ({ workflow }) => {
    const errors: string[] = [];
    const warnings: string[] = [];
    const expressions: string[] = [];

    if (!workflow.nodes || !Array.isArray(workflow.nodes)) {
      errors.push('Workflow must have a nodes array');
      return { content: asJsonContent({ valid: false, errors, warnings }) };
    }

    // Common n8n expression patterns
    const expressionPatterns = [
      /\{\{[^}]*\}\}/g,  // {{ expression }}
      /\$json/g,         // $json references
      /\$node\[/g,       // $node["NodeName"] references
      /\$input/g,        // $input references
      /\$parameter/g,    // $parameter references
      /\$workflow/g,     // $workflow references
      /\$execution/g,    // $execution references
      /\$vars/g,         // $vars references
      /\$now/g,          // $now references
      /\$today/g,        // $today references
      /\$binary/g        // $binary references
    ];

    function findExpressions(obj: any, path: string = ''): void {
      if (typeof obj === 'string') {
        for (const pattern of expressionPatterns) {
          const matches = obj.match(pattern);
          if (matches) {
            expressions.push(...matches.map(m => `${path}: ${m}`));
          }
        }

        // Basic syntax validation
        const braceMatches = obj.match(/\{\{[^}]*\}\}/g);
        if (braceMatches) {
          for (const match of braceMatches) {
            // Check for unclosed braces
            const openBraces = (match.match(/\{/g) || []).length;
            const closeBraces = (match.match(/\}/g) || []).length;
            if (openBraces !== closeBraces) {
              errors.push(`Malformed expression at ${path}: ${match}`);
            }

            // Check for invalid characters or patterns
            if (match.includes('undefined') || match.includes('null')) {
              warnings.push(`Potentially problematic expression at ${path}: ${match}`);
            }
          }
        }
      } else if (Array.isArray(obj)) {
        obj.forEach((item, index) => findExpressions(item, `${path}[${index}]`));
      } else if (typeof obj === 'object' && obj !== null) {
        for (const [key, value] of Object.entries(obj)) {
          findExpressions(value, path ? `${path}.${key}` : key);
        }
      }
    }

    // Validate expressions in each node
    for (const node of workflow.nodes) {
      if (node.parameters) {
        findExpressions(node.parameters, `nodes.${node.name}.parameters`);
      }
    }

    return { content: asJsonContent({
      valid: errors.length === 0,
      errors,
      warnings,
      expressionCount: expressions.length,
      expressions: expressions.slice(0, 10) // Show first 10 for brevity
    }) };
  }
};
