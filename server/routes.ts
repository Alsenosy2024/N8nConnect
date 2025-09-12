import type { Express } from "express";
import { createServer, type Server } from "http";
import { readFileSync, existsSync, mkdirSync } from "fs";
import { resolve } from "path";
import { spawn } from "child_process";
import { n8n } from "./services/n8n.js";
import { getDb, initSchema, checkAndSeedIfEmpty } from "./db/index.js";
import { webSocketService } from "./services/websocket.js";
import { executionMonitor } from "./services/execution-monitor.js";
import { storage } from "./storage.js";
import { n8nApi } from "./services/n8n-api";
import { aiWorkflowGenerator, type WorkflowRequest, testOpenAIConnection } from "./services/ai-workflow-generator";

export async function registerRoutes(app: Express): Promise<Server> {
  
  // Initialize database on startup
  initSchema();
  // Always check if database needs seeding (fixes empty database issue)
  checkAndSeedIfEmpty();

  // API Routes
  app.get("/api/status", async (req, res) => {
    try {
      const db = getDb();
      const nodeCount = (db.prepare('SELECT COUNT(*) AS count FROM nodes').get() as { count: number }).count;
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
    try {
      const { limit = 50 } = req.query;
      const activities = await storage.getRecentActivities(Number(limit));
      res.json({ activities });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to get activities' });
    }
  });

  // Workflow Execution Monitoring Routes
  app.get("/api/executions", async (req, res) => {
    try {
      const { workflowId, limit = 50 } = req.query;
      const executions = await storage.listWorkflowExecutions(
        workflowId as string, 
        Number(limit)
      );
      res.json({ executions, count: executions.length });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to get executions' });
    }
  });

  app.get("/api/executions/:id", async (req, res) => {
    try {
      const execution = await storage.getWorkflowExecution(req.params.id);
      if (!execution) {
        return res.status(404).json({ error: 'Execution not found' });
      }
      
      const nodeExecutions = await storage.getNodeExecutionsByWorkflowExecution(execution.id);
      res.json({ execution, nodeExecutions });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to get execution details' });
    }
  });

  app.get("/api/executions/stats/:period", async (req, res) => {
    try {
      const { period } = req.params;
      const { workflowId } = req.query;
      
      if (!['hour', 'day', 'week', 'month'].includes(period)) {
        return res.status(400).json({ error: 'Invalid period. Use: hour, day, week, month' });
      }
      
      const stats = await executionMonitor.getExecutionStats(workflowId as string, period);
      res.json(stats);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to get execution stats' });
    }
  });

  app.get("/api/workflows/metrics/:workflowId", async (req, res) => {
    try {
      const { workflowId } = req.params;
      const { days = 30 } = req.query;
      
      const metrics = await storage.getWorkflowMetricsHistory(workflowId, Number(days));
      res.json({ metrics, count: metrics.length });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to get workflow metrics' });
    }
  });

  // Execution Monitoring Control Routes
  app.post("/api/monitoring/start", async (req, res) => {
    try {
      if (executionMonitor.isMonitoring()) {
        return res.json({ message: 'Monitoring already running', status: 'running' });
      }
      
      await executionMonitor.startMonitoring();
      res.json({ message: 'Execution monitoring started', status: 'running' });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to start monitoring' });
    }
  });

  app.post("/api/monitoring/stop", async (req, res) => {
    try {
      await executionMonitor.stopMonitoring();
      res.json({ message: 'Execution monitoring stopped', status: 'stopped' });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to stop monitoring' });
    }
  });

  app.get("/api/monitoring/status", async (req, res) => {
    try {
      const isRunning = executionMonitor.isMonitoring();
      const connectedClients = webSocketService.getConnectedClientsCount();
      
      res.json({
        monitoring: isRunning ? 'running' : 'stopped',
        connectedClients,
        uptime: process.uptime(),
        lastUpdate: new Date().toISOString()
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to get monitoring status' });
    }
  });

  // AI Test Connection Route
  app.get('/api/ai/test-connection', async (req, res) => {
    try {
      const result = await testOpenAIConnection();
      res.json(result);
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to test OpenAI connection'
      });
    }
  });

  // AI Automation Building with MCP - NEW MAIN METHOD
  app.post('/api/ai/build', async (req, res) => {
    try {
      const { description } = req.body;
      
      if (!description || typeof description !== 'string') {
        return res.status(400).json({ 
          success: false, 
          message: 'Automation description is required' 
        });
      }

      console.log('🤖 Building automation with MCP for:', description);
      
      const result = await aiWorkflowGenerator.buildAutomationWithMCP({
        description,
        userId: req.session?.userId || 'anonymous'
      });

      res.json(result);
    } catch (error: any) {
      console.error('Error building automation with MCP:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to build automation'
      });
    }
  });

  // AI Workflow Generation Routes (Legacy - for analysis only)
  app.post('/api/ai/analyze', async (req, res) => {
    try {
      const request: WorkflowRequest = req.body;
      
      if (!request.description) {
        return res.status(400).json({ 
          success: false, 
          message: 'Description is required' 
        });
      }

      const analysis = await aiWorkflowGenerator.analyzeWorkflowRequest(request);
      
      res.json({
        success: true,
        analysis
      });
    } catch (error: any) {
      console.error('Error analyzing workflow request:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to analyze workflow request'
      });
    }
  });

  app.post('/api/ai/generate', async (req, res) => {
    try {
      const { request, analysis } = req.body;
      
      if (!request || !analysis) {
        return res.status(400).json({ 
          success: false, 
          message: 'Request and analysis are required' 
        });
      }

      const workflow = await aiWorkflowGenerator.generateWorkflow(request, analysis);
      const validation = await aiWorkflowGenerator.validateWorkflow(workflow);
      
      res.json({
        success: true,
        workflow,
        validation
      });
    } catch (error: any) {
      console.error('Error generating workflow:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to generate workflow'
      });
    }
  });

  app.post('/api/ai/deploy', async (req, res) => {
    try {
      const { workflow } = req.body;
      
      if (!workflow) {
        return res.status(400).json({ 
          success: false, 
          message: 'Workflow is required' 
        });
      }

      // First validate the workflow
      const validation = await aiWorkflowGenerator.validateWorkflow(workflow);
      if (!validation.isValid) {
        return res.status(400).json({
          success: false,
          message: 'Workflow validation failed',
          issues: validation.issues
        });
      }

      // Test n8n connection
      const connectionTest = await n8nApi.testConnection();
      if (!connectionTest.success) {
        return res.status(500).json({
          success: false,
          message: `Failed to connect to n8n: ${connectionTest.message}`
        });
      }

      // Create workflow in n8n
      const result = await n8nApi.createWorkflow({
        name: workflow.name,
        nodes: workflow.nodes,
        connections: workflow.connections,
        settings: workflow.settings,
        active: false // Start inactive for safety
      });

      if (result.success) {
        // Log activity
        await storage.logActivity({
          action: 'AI workflow created',
          description: `Generated workflow "${workflow.name}" deployed to n8n`,
          timestamp: new Date().toISOString(),
          status: 'success'
        });

        res.json({
          success: true,
          workflowId: result.workflowId,
          message: result.message,
          workflow: {
            ...workflow,
            id: result.workflowId
          }
        });
      } else {
        res.status(500).json({
          success: false,
          message: result.message
        });
      }
    } catch (error: any) {
      console.error('Error deploying workflow:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to deploy workflow'
      });
    }
  });

  app.get('/api/n8n/test-connection', async (req, res) => {
    try {
      const result = await n8nApi.testConnection();
      res.json(result);
    } catch (error: any) {
      console.error('Error testing n8n connection:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to test n8n connection'
      });
    }
  });

  const httpServer = createServer(app);
  
  // Initialize WebSocket service for real-time monitoring
  webSocketService.initialize(httpServer);
  
  // Start execution monitoring automatically if n8n is configured
  if (process.env.N8N_API_URL && process.env.N8N_API_KEY) {
    setTimeout(async () => {
      try {
        await executionMonitor.startMonitoring();
        console.log('Real-time workflow execution monitoring started');
      } catch (error) {
        console.error('Failed to start execution monitoring:', error);
      }
    }, 2000); // Start after 2 seconds to allow server initialization
  }
  
  return httpServer;
}
