import type { Express } from "express";
import { createServer, type Server } from "http";
import { readFileSync, existsSync, mkdirSync } from "fs";
import { resolve } from "path";
import { spawn } from "child_process";
import { n8n } from "./services/n8n.js";
import { getDb, initSchema, seedInitialData } from "./db/index.js";

export async function registerRoutes(app: Express): Promise<Server> {
  
  // Initialize database on startup
  initSchema();
  if (!existsSync(resolve(process.cwd(), 'data', 'n8n.db'))) {
    mkdirSync(resolve(process.cwd(), 'data'), { recursive: true });
    seedInitialData();
  }

  // API Routes
  app.get("/api/status", async (req, res) => {
    try {
      const db = getDb();
      const nodeCount = db.prepare('SELECT COUNT(*) AS count FROM nodes').get().count;
      const toolCount = 12; // Based on available MCP tools
      
      let n8nStatus = 'disconnected';
      let n8nUrl = process.env.N8N_API_URL || 'https://alsenosy.app.n8n.cloud';
      
      if (process.env.N8N_API_URL && process.env.N8N_API_KEY) {
        try {
          const testResult = await n8n.testConnection();
          n8nStatus = testResult.success ? 'connected' : 'error';
        } catch (error) {
          n8nStatus = 'error';
        }
      }

      res.json({
        server: {
          status: 'online',
          version: '2.8.0',
          mode: process.env.MCP_MODE || 'stdio',
          port: process.env.PORT || 5000
        },
        n8n: {
          url: n8nUrl,
          status: n8nStatus,
          hasApiKey: !!(process.env.N8N_API_KEY)
        },
        database: {
          nodeCount,
          toolCount,
          size: '18.3 MB'
        }
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  });

  app.get("/api/nodes", async (req, res) => {
    try {
      const db = getDb();
      const { category, limit = 50, offset = 0 } = req.query;
      
      let sql = 'SELECT type, name, category, version, source, is_ai_tool FROM nodes';
      const params: any[] = [];
      
      if (category) {
        sql += ' WHERE category = ?';
        params.push(category);
      }
      
      sql += ' ORDER BY name ASC LIMIT ? OFFSET ?';
      params.push(Number(limit), Number(offset));
      
      const nodes = db.prepare(sql).all(...params);
      res.json({ nodes, count: nodes.length });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  });

  app.get("/api/nodes/search", async (req, res) => {
    try {
      const { q: query, limit = 50 } = req.query;
      
      if (!query || typeof query !== 'string') {
        return res.status(400).json({ error: 'Query parameter "q" is required' });
      }

      const db = getDb();
      const results = db.prepare(`
        SELECT n.type, n.name, n.category, snippet(node_search, 0, '<b>', '</b>', '…', 10) AS snippet
        FROM node_search s
        JOIN nodes n ON n.type = s.node_type
        WHERE node_search MATCH ?
        LIMIT ?`).all(query, Number(limit));
      
      res.json({ results, count: results.length });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  });

  app.post("/api/mcp/start-http", async (req, res) => {
    try {
      // Start MCP HTTP server
      const mcpProcess = spawn('node', ['dist/server/mcp/http.js'], {
        env: { 
          ...process.env, 
          PORT: '3000',
          N8N_API_URL: process.env.N8N_API_URL || 'https://alsenosy.app.n8n.cloud',
          N8N_API_KEY: process.env.N8N_API_KEY || ''
        },
        detached: true,
        stdio: 'ignore'
      });
      
      mcpProcess.unref();
      
      res.json({ 
        success: true, 
        message: 'MCP HTTP server started on port 3000',
        endpoint: 'http://localhost:3000/mcp'
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to start MCP server' });
    }
  });

  app.get("/api/activity", async (req, res) => {
    // Sample activity data
    const activities = [
      {
        id: '1',
        action: 'Node search: "slack webhook"',
        description: 'Search performed via Claude Desktop',
        source: 'claude',
        timestamp: new Date(Date.now() - 2 * 60 * 1000).toISOString(),
        status: 'success'
      },
      {
        id: '2', 
        action: 'Workflow validation completed',
        description: 'Validation performed via HTTP API',
        source: 'http',
        timestamp: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
        status: 'success'
      },
      {
        id: '3',
        action: 'Database sync: 347 nodes updated',
        description: 'System performed node metadata sync',
        source: 'system',
        timestamp: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
        status: 'success'
      }
    ];
    
    res.json({ activities });
  });

  const httpServer = createServer(app);
  return httpServer;
}
