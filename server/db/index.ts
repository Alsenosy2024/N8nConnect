import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

let db: Database.Database;

export function getDb() {
  if (db) return db;
  const file = resolve(process.cwd(), 'data', 'n8n.db');
  db = new Database(file, { readonly: false });
  db.pragma('journal_mode = WAL');
  return db;
}

export function initSchema() {
  const schema = readFileSync(resolve(process.cwd(), 'server/db/schema.sql'), 'utf-8');
  const db = getDb();
  db.exec(schema);
}

interface NodeSearchRow {
  node_type: string;
  name: string;
  category: string;
  markdown?: string;
}

export function seedSearchIndex() {
  const db = getDb();
  const rows = db.prepare('SELECT n.type AS node_type, n.name, n.category, d.markdown FROM nodes n LEFT JOIN node_docs d ON d.node_type = n.type').all() as NodeSearchRow[];
  const insert = db.prepare('INSERT INTO node_search(node_type, name, category, markdown) VALUES (?, ?, ?, ?)');
  const clear = db.prepare('DELETE FROM node_search');
  const tx = db.transaction(() => {
    clear.run();
    for (const r of rows) insert.run(r.node_type, r.name, r.category, r.markdown ?? '');
  });
  tx();
}

interface NodeCountResult {
  count: number;
}

export function checkAndSeedIfEmpty() {
  const db = getDb();
  const result = db.prepare('SELECT COUNT(*) as count FROM nodes').get() as NodeCountResult | undefined;
  const nodeCount = result?.count || 0;
  
  if (nodeCount === 0) {
    console.log('Database empty, seeding initial data...');
    seedInitialData();
  } else {
    console.log(`Database already has ${nodeCount} nodes, skipping seed.`);
  }
}

export function seedInitialData() {
  const db = getDb();
  
  // Comprehensive n8n nodes data
  const sampleNodes = [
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
    { type: 'n8n-nodes-base.trello', name: 'Trello', category: 'productivity', version: '1.0.0', source: 'n8n-nodes-base', is_ai_tool: 0 },
    { type: 'n8n-nodes-base.notion', name: 'Notion', category: 'productivity', version: '1.0.0', source: 'n8n-nodes-base', is_ai_tool: 0 },
    { type: 'n8n-nodes-base.discord', name: 'Discord', category: 'communication', version: '1.0.0', source: 'n8n-nodes-base', is_ai_tool: 0 },
    { type: 'n8n-nodes-base.telegram', name: 'Telegram', category: 'communication', version: '1.0.0', source: 'n8n-nodes-base', is_ai_tool: 0 },
    { type: 'n8n-nodes-base.redis', name: 'Redis', category: 'database', version: '1.0.0', source: 'n8n-nodes-base', is_ai_tool: 0 }
  ];

  const insertNode = db.prepare('INSERT OR IGNORE INTO nodes(type, name, category, version, source, is_ai_tool) VALUES (?, ?, ?, ?, ?, ?)');
  const insertProp = db.prepare('INSERT OR IGNORE INTO node_properties(node_type, schema_json, essentials_json) VALUES (?, ?, ?)');
  const insertOp = db.prepare('INSERT OR IGNORE INTO node_operations(node_type, resource, operation, description, schema_json, coverage_hint) VALUES (?, ?, ?, ?, ?, ?)');
  const insertDoc = db.prepare('INSERT OR IGNORE INTO node_docs(node_type, markdown) VALUES (?, ?)');

  const tx = db.transaction(() => {
    for (const node of sampleNodes) {
      insertNode.run(node.type, node.name, node.category, node.version, node.source, node.is_ai_tool);
      
      // Add sample properties
      const essentials = {
        required: ['url'],
        properties: {
          url: { type: 'string', description: 'URL to make request to' },
          method: { type: 'string', enum: ['GET', 'POST', 'PUT', 'DELETE'] }
        }
      };
      insertProp.run(node.type, JSON.stringify(essentials), JSON.stringify(essentials));
      
      // Add sample operation
      insertOp.run(node.type, 'request', 'execute', `Execute ${node.name} operation`, JSON.stringify(essentials), 0.8);
      
      // Add sample documentation
      insertDoc.run(node.type, `# ${node.name}\n\nThis is the ${node.name} node for n8n workflows.\n\n## Usage\n\nUse this node to integrate with ${node.name} services.`);
    }
  });
  tx();

  seedSearchIndex();
}
