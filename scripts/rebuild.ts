import { resolve } from 'node:path';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import Database from 'better-sqlite3';

const out = resolve(process.cwd(), 'data', 'n8n.db');
mkdirSync(resolve(process.cwd(), 'data'), { recursive: true });

const db = new Database(out);
const schema = readFileSync(resolve(process.cwd(), 'server/db/schema.sql'), 'utf-8');
db.exec(schema);

// Sample n8n nodes data - replace with actual data extraction
const seedNodes = [
  { type: 'n8n-nodes-base.httpRequest', name: 'HTTP Request', category: 'core', version: '1.0.0', source: 'n8n-nodes-base', is_ai_tool: 0 },
  { type: 'n8n-nodes-base.slack', name: 'Slack', category: 'communication', version: '1.0.0', source: 'n8n-nodes-base', is_ai_tool: 0 },
  { type: 'n8n-nodes-base.gmail', name: 'Gmail', category: 'communication', version: '1.0.0', source: 'n8n-nodes-base', is_ai_tool: 0 },
  { type: 'n8n-nodes-base.openAi', name: 'OpenAI', category: 'ai', version: '1.0.0', source: 'n8n-nodes-base', is_ai_tool: 1 },
  { type: 'n8n-nodes-base.webhook', name: 'Webhook', category: 'trigger', version: '1.0.0', source: 'n8n-nodes-base', is_ai_tool: 0 },
  { type: 'n8n-nodes-base.code', name: 'Code', category: 'development', version: '1.0.0', source: 'n8n-nodes-base', is_ai_tool: 0 },
  { type: 'n8n-nodes-base.googleSheets', name: 'Google Sheets', category: 'productivity', version: '1.0.0', source: 'n8n-nodes-base', is_ai_tool: 0 },
  { type: 'n8n-nodes-base.github', name: 'GitHub', category: 'development', version: '1.0.0', source: 'n8n-nodes-base', is_ai_tool: 0 },
  { type: 'n8n-nodes-base.postgres', name: 'PostgreSQL', category: 'database', version: '1.0.0', source: 'n8n-nodes-base', is_ai_tool: 0 },
  { type: 'n8n-nodes-base.mysql', name: 'MySQL', category: 'database', version: '1.0.0', source: 'n8n-nodes-base', is_ai_tool: 0 },
];

const insNode = db.prepare('INSERT INTO nodes(type,name,category,version,source,is_ai_tool) VALUES (?,?,?,?,?,?)');
const insProp = db.prepare('INSERT INTO node_properties(node_type,schema_json,essentials_json) VALUES (?,?,?)');
const insOp = db.prepare('INSERT INTO node_operations(node_type,resource,operation,description,schema_json,coverage_hint) VALUES (?,?,?,?,?,?)');
const insDoc = db.prepare('INSERT INTO node_docs(node_type,markdown) VALUES (?,?)');

const tx = db.transaction(() => {
  for (const node of seedNodes) {
    insNode.run(node.type, node.name, node.category, node.version, node.source, node.is_ai_tool);
    
    // Add sample properties and operations
    const essentials = {
      required: ['url'],
      properties: {
        url: { type: 'string', description: 'URL to make request to' },
        method: { type: 'string', enum: ['GET', 'POST', 'PUT', 'DELETE'] }
      }
    };
    insProp.run(node.type, JSON.stringify(essentials), JSON.stringify(essentials));
    insOp.run(node.type, 'request', 'execute', `Execute ${node.name} operation`, JSON.stringify(essentials), 0.8);
    insDoc.run(node.type, `# ${node.name}\n\nThis is the ${node.name} node for n8n workflows.\n\n## Usage\n\nUse this node to integrate with ${node.name} services.`);
  }
});
tx();

// Build FTS index
db.exec(`DELETE FROM node_search`);
db.exec(`
INSERT INTO node_search(node_type, name, category, markdown)
  SELECT n.type, n.name, n.category, d.markdown
  FROM nodes n LEFT JOIN node_docs d ON d.node_type = n.type
`);

console.log('Rebuilt data/n8n.db ✔');
db.close();
