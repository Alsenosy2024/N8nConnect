import type { Express, Request, Response, NextFunction } from "express";
import { createServer, type Server } from "http";
import { readFileSync, existsSync, mkdirSync } from "fs";
import { resolve } from "path";
import { n8n } from "./services/n8n.js";
import { getDb, initSchema, checkAndSeedIfEmpty } from "./db/index.js";
import { webSocketService } from "./services/websocket.js";
import { executionMonitor } from "./services/execution-monitor.js";
import { storage } from "./storage.js";
import { n8nApi } from "./services/n8n-api";
import { aiWorkflowGenerator, type WorkflowRequest, testOpenAIConnection } from "./services/ai-workflow-generator";
import { WorkflowOrchestrator } from "./services/workflow-generator/workflow-orchestrator";
import { McpSessionManager } from "./services/mcp-session-manager";
import { McpCommandProcessor } from "./services/mcp-command-processor";
import { z } from "zod";

// Initialize the new modular workflow orchestrator
const workflowOrchestrator = new WorkflowOrchestrator();
// Validation utilities for MCP API endpoints

// Security middleware for API authentication
const requireAuth = (req: Request, res: Response, next: NextFunction) => {
  const apiKey = req.headers.authorization?.replace('Bearer ', '') || 
                 req.headers['x-api-key'] as string ||
                 req.query.api_key as string;
  
  const expectedApiKey = process.env.API_KEY || process.env.N8N_API_KEY;
  
  // If no API key is configured, log warning but allow access (development mode)
  if (!expectedApiKey) {
    console.warn('⚠️  WARNING: No API key configured. Set API_KEY or N8N_API_KEY environment variable for security.');
    return next();
  }
  
  if (!apiKey || apiKey !== expectedApiKey) {
    return res.status(401).json({ 
      error: 'Unauthorized', 
      message: 'Valid API key required. Provide via Authorization header, x-api-key header, or api_key query parameter.' 
    });
  }
  
  next();
};

// Rate limiting for sensitive endpoints
const rateLimitMap = new Map<string, { count: number; resetTime: number }>();
const RATE_LIMIT_WINDOW = 60000; // 1 minute
const RATE_LIMIT_MAX_REQUESTS = 10;

const rateLimit = (req: Request, res: Response, next: NextFunction) => {
  const clientIP = req.ip || req.connection.remoteAddress || 'unknown';
  const now = Date.now();
  const clientData = rateLimitMap.get(clientIP);
  
  if (!clientData || now > clientData.resetTime) {
    rateLimitMap.set(clientIP, { count: 1, resetTime: now + RATE_LIMIT_WINDOW });
    return next();
  }
  
  if (clientData.count >= RATE_LIMIT_MAX_REQUESTS) {
    return res.status(429).json({ 
      error: 'Too Many Requests', 
      message: 'Rate limit exceeded. Please try again later.' 
    });
  }
  
  clientData.count++;
  next();
};

// Validation helpers
const validateStepName = (stepName: string) => {
  const validSteps = ['analysis', 'planning', 'node_selection', 'workflow_generation', 'validation', 'deployment'];
  return validSteps.includes(stepName);
};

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

  // SECURITY: Removed dangerous /api/mcp/start-http endpoint that spawned detached processes
  // with exposed API keys. This endpoint was a critical security vulnerability.
  // If MCP HTTP functionality is needed, it should be implemented with proper:
  // - Authentication and authorization
  // - Process management and lifecycle tracking
  // - Secure environment variable handling
  // - Input validation and rate limiting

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

  // List n8n workflows for modification
  app.get('/api/workflows', async (req, res) => {
    try {
      console.log('🔍 Calling n8nApi.listWorkflows()...');
      const result = await n8nApi.listWorkflows();
      console.log('🔍 Result from listWorkflows:', {
        success: result.success,
        workflowCount: result.workflows?.length || 0,
        message: result.message,
        workflowsType: typeof result.workflows,
        isArray: Array.isArray(result.workflows),
        firstFew: typeof result.workflows === 'string' ? result.workflows.substring(0, 100) : Array.isArray(result.workflows) ? JSON.stringify(result.workflows.slice(0, 2)) : 'Not an array'
      });
      res.json({
        success: true,
        workflows: result.workflows || []
      });
    } catch (error: any) {
      console.error('❌ Error fetching workflows:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to fetch workflows'
      });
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
  app.post("/api/monitoring/start", requireAuth, rateLimit, async (req, res) => {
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

  app.post("/api/monitoring/stop", requireAuth, rateLimit, async (req, res) => {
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
        userId: 'anonymous' // Session handling will be implemented later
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
  app.post('/api/ai/analyze', requireAuth, rateLimit, async (req, res) => {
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

  app.post('/api/ai/generate', requireAuth, rateLimit, async (req, res) => {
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

  // Modify existing workflow using AI
  app.post('/api/ai/modify', async (req, res) => {
    try {
      const { workflowId, description } = req.body;
      
      if (!workflowId || !description) {
        return res.status(400).json({ 
          success: false, 
          message: 'Workflow ID and modification description are required' 
        });
      }

      console.log('🔧 Modifying workflow with AI:', workflowId, description);
      
      // Step 1: Get the existing workflow
      const existingWorkflow = await n8nApi.getWorkflow(workflowId);
      if (!existingWorkflow.success) {
        return res.status(404).json({
          success: false,
          message: 'Workflow not found'
        });
      }

      // Step 2: Use AI to modify the workflow
      const result = await aiWorkflowGenerator.modifyWorkflowWithMCP({
        workflowId,
        existingWorkflow: existingWorkflow.workflow,
        description,
        userId: 'anonymous'
      });

      res.json(result);
    } catch (error: any) {
      console.error('Error modifying workflow with AI:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to modify workflow'
      });
    }
  });

  app.post('/api/ai/deploy', requireAuth, rateLimit, async (req, res) => {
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

  // Initialize MCP Session Manager
  const mcpSessionManager = new McpSessionManager(storage);
  const mcpCommandProcessor = new McpCommandProcessor(storage);

  // ===== MCP ENHANCED FEATURES API ENDPOINTS =====

  // MCP Session Management
  app.get('/api/mcp/sessions', async (req, res) => {
    try {
      const { status, limit = 50 } = req.query;
      
      let sessions;
      if (status && typeof status === 'string') {
        const statuses = status.split(',');
        sessions = await storage.getMcpSessionsByStatus(statuses);
      } else {
        sessions = await storage.listMcpSessions(Number(limit));
      }
      
      res.json({ sessions });
    } catch (error: any) {
      console.error('Error fetching MCP sessions:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to fetch MCP sessions'
      });
    }
  });

  app.get('/api/mcp/sessions/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const { include } = req.query;
      
      if (include === 'timeline') {
        const result = await mcpSessionManager.getSessionWithTimeline(id);
        res.json(result);
      } else {
        const session = await storage.getMcpSession(id);
        if (!session) {
          return res.status(404).json({
            success: false,
            message: 'Session not found'
          });
        }
        res.json({ session });
      }
    } catch (error: any) {
      console.error('Error fetching MCP session:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to fetch MCP session'
      });
    }
  });

  app.post('/api/mcp/sessions', requireAuth, rateLimit, async (req, res) => {
    try {
      const { userRequest } = req.body;
      
      if (!userRequest || typeof userRequest !== 'string' || userRequest.trim().length === 0) {
        return res.status(400).json({
          success: false,
          message: 'User request is required and must be a non-empty string'
        });
      }
      
      const session = await mcpSessionManager.createSession(userRequest);
      res.json({ success: true, session });
    } catch (error: any) {
      console.error('Error creating MCP session:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to create MCP session'
      });
    }
  });

  app.get('/api/mcp/sessions/:id/stats', async (req, res) => {
    try {
      const { id } = req.params;
      const stats = await mcpSessionManager.getSessionStats(id);
      res.json({ stats });
    } catch (error: any) {
      console.error('Error fetching session stats:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to fetch session stats'
      });
    }
  });

  // Timeline Step Management
  app.post('/api/mcp/sessions/:id/steps/:stepName/start', requireAuth, rateLimit, async (req, res) => {
    try {
      const { id, stepName } = req.params;
      
      if (!validateStepName(stepName)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid step name. Must be one of: analysis, planning, node_selection, workflow_generation, validation, deployment'
        });
      }
      
      const { input } = req.body;
      const step = await mcpSessionManager.startStep(id, stepName, input);
      res.json({ success: true, step });
    } catch (error: any) {
      console.error('Error starting MCP step:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to start MCP step'
      });
    }
  });

  app.post('/api/mcp/sessions/:id/steps/:stepName/complete', requireAuth, rateLimit, async (req, res) => {
    try {
      const { id, stepName } = req.params;
      
      if (!validateStepName(stepName)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid step name. Must be one of: analysis, planning, node_selection, workflow_generation, validation, deployment'
        });
      }
      
      const { output, notes } = req.body;
      const step = await mcpSessionManager.completeStep(id, stepName, output, notes);
      res.json({ success: true, step });
    } catch (error: any) {
      console.error('Error completing MCP step:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to complete MCP step'
      });
    }
  });

  app.post('/api/mcp/sessions/:id/steps/:stepName/fail', requireAuth, rateLimit, async (req, res) => {
    try {
      const { id, stepName } = req.params;
      
      if (!validateStepName(stepName)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid step name. Must be one of: analysis, planning, node_selection, workflow_generation, validation, deployment'
        });
      }
      
      const { error: stepError } = req.body;
      if (!stepError || typeof stepError !== 'string') {
        return res.status(400).json({
          success: false,
          message: 'Error message is required and must be a string'
        });
      }
      
      const step = await mcpSessionManager.failStep(id, stepName, stepError);
      res.json({ success: true, step });
    } catch (error: any) {
      console.error('Error failing MCP step:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to fail MCP step'
      });
    }
  });

  // Notes Management
  app.get('/api/mcp/sessions/:id/notes', async (req, res) => {
    try {
      const { id } = req.params;
      const { type } = req.query;
      
      let notes;
      if (type && typeof type === 'string') {
        notes = await storage.getMcpNotesByType(id, type);
      } else {
        notes = await storage.getMcpNotes(id);
      }
      
      res.json({ notes });
    } catch (error: any) {
      console.error('Error fetching notes:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to fetch notes'
      });
    }
  });

  app.post('/api/mcp/sessions/:id/notes', requireAuth, rateLimit, async (req, res) => {
    try {
      const { id } = req.params;
      const { title, content, type = 'analysis' } = req.body;
      
      if (!title || typeof title !== 'string') {
        return res.status(400).json({
          success: false,
          message: 'Title is required and must be a string'
        });
      }
      
      if (!content || typeof content !== 'string') {
        return res.status(400).json({
          success: false,
          message: 'Content is required and must be a string'
        });
      }
      
      const noteData = { 
        title, 
        content, 
        type,
        ...req.body 
      };
      
      const note = await mcpSessionManager.createNote(id, noteData);
      res.json({ success: true, note });
    } catch (error: any) {
      console.error('Error creating note:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to create note'
      });
    }
  });

  app.put('/api/mcp/notes/:id', requireAuth, rateLimit, async (req, res) => {
    try {
      const { id } = req.params;
      const updates = req.body;
      
      // Record version history before update
      const existingNote = await storage.getMcpNote(id);
      if (existingNote) {
        await storage.createMcpNoteHistory({
          noteId: id,
          version: (existingNote.version || 1) + 1,
          changeType: 'update',
          title: existingNote.title,
          content: existingNote.content,
          changes: JSON.stringify(updates),
          changeReason: updates.changeReason || 'Manual edit',
          createdAt: new Date().toISOString()
        });
      }
      
      const note = await storage.updateMcpNote(id, updates);
      if (!note) {
        return res.status(404).json({
          success: false,
          message: 'Note not found'
        });
      }
      
      res.json({ success: true, note });
    } catch (error: any) {
      console.error('Error updating note:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to update note'
      });
    }
  });

  app.delete('/api/mcp/notes/:id', requireAuth, rateLimit, async (req, res) => {
    try {
      const { id } = req.params;
      
      const success = await storage.deleteMcpNote(id);
      if (!success) {
        return res.status(404).json({
          success: false,
          message: 'Note not found'
        });
      }
      
      res.json({ success: true });
    } catch (error: any) {
      console.error('Error deleting note:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to delete note'
      });
    }
  });

  app.get('/api/mcp/notes/:id/history', async (req, res) => {
    try {
      const { id } = req.params;
      const history = await storage.getMcpNoteHistory(id);
      res.json({ history });
    } catch (error: any) {
      console.error('Error fetching note history:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to fetch note history'
      });
    }
  });

  // Command Management (for in-place editing)
  app.post('/api/mcp/commands', requireAuth, rateLimit, async (req, res) => {
    try {
      const { command, commandType, sessionId } = req.body;
      
      if (!command || typeof command !== 'string') {
        return res.status(400).json({
          success: false,
          message: 'Command is required and must be a string'
        });
      }
      
      if (!commandType || typeof commandType !== 'string') {
        return res.status(400).json({
          success: false,
          message: 'Command type is required and must be a string'
        });
      }
      
      const commandData = {
        command,
        commandType,
        sessionId,
        status: 'pending',
        executedAt: new Date().toISOString(),
        ...req.body
      };
      
      const createdCommand = await storage.createMcpCommand(commandData);
      res.json({ success: true, command: createdCommand });
    } catch (error: any) {
      console.error('Error creating command:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to create command'
      });
    }
  });

  app.get('/api/mcp/commands/pending', async (req, res) => {
    try {
      const { sessionId } = req.query;
      const commands = await storage.getPendingMcpCommands(
        sessionId ? String(sessionId) : undefined
      );
      res.json({ commands });
    } catch (error: any) {
      console.error('Error fetching pending commands:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to fetch pending commands'
      });
    }
  });

  app.put('/api/mcp/commands/:id/execute', requireAuth, rateLimit, async (req, res) => {
    try {
      const { id } = req.params;
      const { result } = req.body;
      
      const command = await storage.updateMcpCommand(id, {
        status: 'completed',
        executedAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
        result: JSON.stringify(result)
      });
      
      res.json({ success: true, command });
    } catch (error: any) {
      console.error('Error executing command:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to execute command'
      });
    }
  });

  // Command Processing - Parse and execute commands
  app.post('/api/mcp/sessions/:id/commands/execute', requireAuth, rateLimit, async (req, res) => {
    try {
      const { id: sessionId } = req.params;
      const { command } = req.body;
      
      if (!command || typeof command !== 'string') {
        return res.status(400).json({
          success: false,
          message: 'Command is required and must be a string'
        });
      }

      // Parse command
      const parsedCommand = mcpCommandProcessor.parseCommand(command);
      
      // Execute command
      const result = await mcpCommandProcessor.executeCommand(sessionId, parsedCommand);
      
      if (result.success) {
        res.json({ 
          success: true, 
          result: result.result,
          command: parsedCommand
        });
      } else {
        res.status(400).json({
          success: false,
          message: result.error || 'Command execution failed'
        });
      }
    } catch (error: any) {
      console.error('Error executing command:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to execute command'
      });
    }
  });

  // Command History - Get all commands for a session
  app.get('/api/mcp/sessions/:id/commands', async (req, res) => {
    try {
      const { id: sessionId } = req.params;
      const commands = await storage.getMcpCommands(sessionId);
      res.json({ commands });
    } catch (error: any) {
      console.error('Error fetching commands:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to fetch commands'
      });
    }
  });

  // Command Rollback - Undo a command
  app.post('/api/mcp/commands/:id/rollback', requireAuth, rateLimit, async (req, res) => {
    try {
      const { id: commandId } = req.params;
      const result = await mcpCommandProcessor.rollbackCommand(commandId);
      
      if (result.success) {
        res.json({ 
          success: true, 
          result: result.result
        });
      } else {
        res.status(400).json({
          success: false,
          message: result.error || 'Command rollback failed'
        });
      }
    } catch (error: any) {
      console.error('Error rolling back command:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to rollback command'
      });
    }
  });

  // Command Validation - Test command parsing without execution
  app.post('/api/mcp/commands/validate', async (req, res) => {
    try {
      const { command } = req.body;
      
      if (!command || typeof command !== 'string') {
        return res.status(400).json({
          success: false,
          message: 'Command is required and must be a string'
        });
      }

      const parsedCommand = mcpCommandProcessor.parseCommand(command);
      res.json({ 
        success: true, 
        parsedCommand,
        isValid: true
      });
    } catch (error: any) {
      res.json({
        success: false,
        message: error.message,
        isValid: false
      });
    }
  });

  // Canvas Layout Management
  app.get('/api/mcp/sessions/:id/canvas', async (req, res) => {
    try {
      const { id } = req.params;
      const layouts = await storage.getMcpCanvasLayouts(id);
      const defaultLayout = await storage.getDefaultMcpCanvasLayout(id);
      res.json({ layouts, defaultLayout });
    } catch (error: any) {
      console.error('Error fetching canvas layouts:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to fetch canvas layouts'
      });
    }
  });

  app.post('/api/mcp/sessions/:id/canvas', async (req, res) => {
    try {
      const { id } = req.params;
      const { name, layout, viewSettings, isDefault } = req.body;
      
      if (!name || typeof name !== 'string') {
        return res.status(400).json({
          success: false,
          message: 'Name is required and must be a string'
        });
      }
      
      if (!layout || typeof layout !== 'string') {
        return res.status(400).json({
          success: false,
          message: 'Layout is required and must be a string'
        });
      }
      
      const layoutData = {
        sessionId: id,
        name,
        layout,
        viewSettings: viewSettings || '{}',
        isDefault: isDefault ? 1 : 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      
      const createdLayout = await storage.createMcpCanvasLayout(layoutData);
      res.json({ success: true, layout: createdLayout });
    } catch (error: any) {
      console.error('Error creating canvas layout:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to create canvas layout'
      });
    }
  });

  // Update canvas layout
  app.put('/api/mcp/canvas/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const { name, layout, viewSettings } = req.body;
      
      // Validate required fields
      if (name && typeof name !== 'string') {
        return res.status(400).json({
          success: false,
          message: 'Name must be a string'
        });
      }
      
      if (layout && typeof layout !== 'string') {
        return res.status(400).json({
          success: false,
          message: 'Layout must be a string'
        });
      }
      
      // Add updated timestamp
      const updateData = {
        ...req.body,
        updatedAt: new Date().toISOString()
      };
      
      const updatedLayout = await storage.updateMcpCanvasLayout(id, updateData);
      
      if (!updatedLayout) {
        return res.status(404).json({
          success: false,
          message: 'Canvas layout not found'
        });
      }
      
      res.json({ success: true, layout: updatedLayout });
    } catch (error: any) {
      console.error('Error updating canvas layout:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to update canvas layout'
      });
    }
  });

  // Sync Events (for real-time updates)
  app.get('/api/mcp/sync/events', async (req, res) => {
    try {
      const { sessionId, limit = 100 } = req.query;
      const events = await storage.getUnprocessedMcpSyncEvents(
        sessionId ? String(sessionId) : undefined,
        Number(limit)
      );
      res.json({ events });
    } catch (error: any) {
      console.error('Error fetching sync events:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to fetch sync events'
      });
    }
  });

  app.post('/api/mcp/sync/events/:id/ack', async (req, res) => {
    try {
      const { id } = req.params;
      const success = await storage.markMcpSyncEventProcessed(id);
      res.json({ success });
    } catch (error: any) {
      console.error('Error acknowledging sync event:', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to acknowledge sync event'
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
