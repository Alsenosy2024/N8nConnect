import { 
  type McpServerStatus, type InsertMcpServerStatus, 
  type N8nConfig, type InsertN8nConfig, 
  type McpToolUsage, type InsertMcpToolUsage, 
  type ActivityLog, type InsertActivityLog,
  type WorkflowExecution, type InsertWorkflowExecution,
  type NodeExecution, type InsertNodeExecution,
  type WorkflowMetrics, type InsertWorkflowMetrics,
  type McpSession, type InsertMcpSession,
  type McpTimelineStep, type InsertMcpTimelineStep,
  type McpNote, type InsertMcpNote,
  type McpNoteHistory, type InsertMcpNoteHistory,
  type McpCommand, type InsertMcpCommand,
  type McpCanvasLayout, type InsertMcpCanvasLayout,
  type McpSyncEvent, type InsertMcpSyncEvent
} from "@shared/schema";
import { randomUUID } from "crypto";

// Storage interface for workflow execution monitoring
export interface IStorage {
  // Workflow Execution Methods
  createWorkflowExecution(execution: InsertWorkflowExecution): Promise<WorkflowExecution>;
  updateWorkflowExecution(id: string, updates: Partial<InsertWorkflowExecution>): Promise<WorkflowExecution | undefined>;
  getWorkflowExecution(id: string): Promise<WorkflowExecution | undefined>;
  getWorkflowExecutionByN8nId(n8nExecutionId: string): Promise<WorkflowExecution | undefined>;
  listWorkflowExecutions(workflowId?: string, limit?: number): Promise<WorkflowExecution[]>;
  
  // Node Execution Methods  
  createNodeExecution(execution: InsertNodeExecution): Promise<NodeExecution>;
  updateNodeExecution(id: string, updates: Partial<InsertNodeExecution>): Promise<NodeExecution | undefined>;
  getNodeExecutionsByWorkflowExecution(executionId: string): Promise<NodeExecution[]>;
  
  // Workflow Metrics Methods
  createOrUpdateWorkflowMetrics(metrics: InsertWorkflowMetrics): Promise<WorkflowMetrics>;
  getWorkflowMetrics(workflowId: string, date?: string): Promise<WorkflowMetrics | undefined>;
  getWorkflowMetricsHistory(workflowId: string, days?: number): Promise<WorkflowMetrics[]>;
  
  // Activity Logging
  logActivity(activity: InsertActivityLog): Promise<ActivityLog>;
  getRecentActivities(limit?: number): Promise<ActivityLog[]>;
  
  // Tool Usage Analytics
  logToolUsage(usage: InsertMcpToolUsage): Promise<McpToolUsage>;
  getToolUsageStats(toolName?: string, period?: string): Promise<McpToolUsage[]>;

  // ===== ENHANCED MCP FEATURES =====
  
  // MCP Session Management
  createMcpSession(session: InsertMcpSession): Promise<McpSession>;
  updateMcpSession(id: string, updates: Partial<InsertMcpSession>): Promise<McpSession | undefined>;
  getMcpSession(id: string): Promise<McpSession | undefined>;
  getMcpSessionsByStatus(statuses: string[]): Promise<McpSession[]>;
  listMcpSessions(limit?: number): Promise<McpSession[]>;
  
  // Timeline Step Management
  createMcpTimelineStep(step: InsertMcpTimelineStep): Promise<McpTimelineStep>;
  updateMcpTimelineStep(id: string, updates: Partial<InsertMcpTimelineStep>): Promise<McpTimelineStep | undefined>;
  getMcpTimelineStep(id: string): Promise<McpTimelineStep | undefined>;
  getMcpTimelineStepByName(sessionId: string, stepName: string): Promise<McpTimelineStep | undefined>;
  getMcpTimelineSteps(sessionId: string): Promise<McpTimelineStep[]>;
  
  // Notes Management
  createMcpNote(note: InsertMcpNote): Promise<McpNote>;
  updateMcpNote(id: string, updates: Partial<InsertMcpNote>): Promise<McpNote | undefined>;
  getMcpNote(id: string): Promise<McpNote | undefined>;
  getMcpNotes(sessionId: string): Promise<McpNote[]>;
  getMcpNotesByType(sessionId: string, type: string): Promise<McpNote[]>;
  deleteMcpNote(id: string): Promise<boolean>;
  
  // Note History Management
  createMcpNoteHistory(history: InsertMcpNoteHistory): Promise<McpNoteHistory>;
  getMcpNoteHistory(noteId: string): Promise<McpNoteHistory[]>;
  
  // Command Management
  createMcpCommand(command: InsertMcpCommand): Promise<McpCommand>;
  updateMcpCommand(id: string, updates: Partial<InsertMcpCommand>): Promise<McpCommand | undefined>;
  getMcpCommand(id: string): Promise<McpCommand | undefined>;
  getMcpCommands(sessionId: string): Promise<McpCommand[]>;
  getPendingMcpCommands(sessionId?: string): Promise<McpCommand[]>;
  
  // Canvas Layout Management
  createMcpCanvasLayout(layout: InsertMcpCanvasLayout): Promise<McpCanvasLayout>;
  updateMcpCanvasLayout(id: string, updates: Partial<InsertMcpCanvasLayout>): Promise<McpCanvasLayout | undefined>;
  getMcpCanvasLayout(id: string): Promise<McpCanvasLayout | undefined>;
  getMcpCanvasLayouts(sessionId: string): Promise<McpCanvasLayout[]>;
  getDefaultMcpCanvasLayout(sessionId: string): Promise<McpCanvasLayout | undefined>;
  
  // Sync Event Management
  createMcpSyncEvent(event: InsertMcpSyncEvent): Promise<McpSyncEvent>;
  getUnprocessedMcpSyncEvents(sessionId?: string, limit?: number): Promise<McpSyncEvent[]>;
  markMcpSyncEventProcessed(id: string): Promise<boolean>;
  cleanupMcpSyncEvents(olderThanHours?: number): Promise<number>;
}

export class MemStorage implements IStorage {
  private workflowExecutions: Map<string, WorkflowExecution> = new Map();
  private nodeExecutions: Map<string, NodeExecution> = new Map();
  private workflowMetrics: Map<string, WorkflowMetrics> = new Map();
  private activities: ActivityLog[] = [];
  private toolUsage: McpToolUsage[] = [];
  
  // Enhanced MCP Features Storage
  private mcpSessions: Map<string, McpSession> = new Map();
  private mcpTimelineSteps: Map<string, McpTimelineStep> = new Map();
  private mcpNotes: Map<string, McpNote> = new Map();
  private mcpNoteHistory: Map<string, McpNoteHistory> = new Map();
  private mcpCommands: Map<string, McpCommand> = new Map();
  private mcpCanvasLayouts: Map<string, McpCanvasLayout> = new Map();
  private mcpSyncEvents: Map<string, McpSyncEvent> = new Map();

  // Workflow Execution Methods
  async createWorkflowExecution(execution: InsertWorkflowExecution): Promise<WorkflowExecution> {
    const id = randomUUID();
    const workflowExecution: WorkflowExecution = {
      ...execution,
      id,
      data: execution.data ?? null,
      error: execution.error ?? null,
      workflowName: execution.workflowName ?? null,
      mode: execution.mode ?? null,
      finishedAt: execution.finishedAt ?? null,
      duration: execution.duration ?? null,
      nodeCount: execution.nodeCount ?? null,
      successNodes: execution.successNodes ?? null,
      errorNodes: execution.errorNodes ?? null
    };
    this.workflowExecutions.set(id, workflowExecution);
    return workflowExecution;
  }

  async updateWorkflowExecution(id: string, updates: Partial<InsertWorkflowExecution>): Promise<WorkflowExecution | undefined> {
    const existing = this.workflowExecutions.get(id);
    if (!existing) return undefined;
    
    const updated = { ...existing, ...updates };
    this.workflowExecutions.set(id, updated);
    return updated;
  }

  async getWorkflowExecution(id: string): Promise<WorkflowExecution | undefined> {
    return this.workflowExecutions.get(id);
  }

  async getWorkflowExecutionByN8nId(n8nExecutionId: string): Promise<WorkflowExecution | undefined> {
    return Array.from(this.workflowExecutions.values()).find(
      (execution) => execution.n8nExecutionId === n8nExecutionId
    );
  }

  async listWorkflowExecutions(workflowId?: string, limit = 50): Promise<WorkflowExecution[]> {
    let executions = Array.from(this.workflowExecutions.values());
    
    if (workflowId) {
      executions = executions.filter(e => e.workflowId === workflowId);
    }
    
    return executions
      .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
      .slice(0, limit);
  }

  // Node Execution Methods
  async createNodeExecution(execution: InsertNodeExecution): Promise<NodeExecution> {
    const id = randomUUID();
    const nodeExecution: NodeExecution = {
      ...execution,
      id,
      executionId: execution.executionId ?? null,
      startedAt: execution.startedAt ?? null,
      finishedAt: execution.finishedAt ?? null,
      duration: execution.duration ?? null,
      inputData: execution.inputData ?? null,
      outputData: execution.outputData ?? null,
      error: execution.error ?? null
    };
    this.nodeExecutions.set(id, nodeExecution);
    return nodeExecution;
  }

  async updateNodeExecution(id: string, updates: Partial<InsertNodeExecution>): Promise<NodeExecution | undefined> {
    const existing = this.nodeExecutions.get(id);
    if (!existing) return undefined;
    
    const updated = { ...existing, ...updates };
    this.nodeExecutions.set(id, updated);
    return updated;
  }

  async getNodeExecutionsByWorkflowExecution(executionId: string): Promise<NodeExecution[]> {
    return Array.from(this.nodeExecutions.values()).filter(
      ne => ne.executionId === executionId
    );
  }

  // Workflow Metrics Methods
  async createOrUpdateWorkflowMetrics(metrics: InsertWorkflowMetrics): Promise<WorkflowMetrics> {
    const key = `${metrics.workflowId}-${metrics.date}`;
    const existing = this.workflowMetrics.get(key);
    
    if (existing) {
      const updated: WorkflowMetrics = {
        ...existing,
        ...metrics,
        workflowName: metrics.workflowName ?? existing.workflowName,
        executionCount: metrics.executionCount ?? existing.executionCount,
        successCount: metrics.successCount ?? existing.successCount,
        errorCount: metrics.errorCount ?? existing.errorCount,
        avgDuration: metrics.avgDuration ?? existing.avgDuration,
        maxDuration: metrics.maxDuration ?? existing.maxDuration,
        minDuration: metrics.minDuration ?? existing.minDuration,
        totalDuration: metrics.totalDuration ?? existing.totalDuration
      };
      this.workflowMetrics.set(key, updated);
      return updated;
    } else {
      const id = randomUUID();
      const newMetrics: WorkflowMetrics = {
        ...metrics,
        id,
        workflowName: metrics.workflowName ?? null,
        executionCount: metrics.executionCount ?? null,
        successCount: metrics.successCount ?? null,
        errorCount: metrics.errorCount ?? null,
        avgDuration: metrics.avgDuration ?? null,
        maxDuration: metrics.maxDuration ?? null,
        minDuration: metrics.minDuration ?? null,
        totalDuration: metrics.totalDuration ?? null
      };
      this.workflowMetrics.set(key, newMetrics);
      return newMetrics;
    }
  }

  async getWorkflowMetrics(workflowId: string, date?: string): Promise<WorkflowMetrics | undefined> {
    const searchDate = date || new Date().toISOString().split('T')[0];
    const key = `${workflowId}-${searchDate}`;
    return this.workflowMetrics.get(key);
  }

  async getWorkflowMetricsHistory(workflowId: string, days = 30): Promise<WorkflowMetrics[]> {
    return Array.from(this.workflowMetrics.values())
      .filter(m => m.workflowId === workflowId)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, days);
  }

  // Activity Logging
  async logActivity(activity: InsertActivityLog): Promise<ActivityLog> {
    const id = randomUUID();
    const activityLog: ActivityLog = {
      ...activity,
      id,
      description: activity.description ?? null,
      source: activity.source ?? null
    };
    this.activities.unshift(activityLog); // Add to beginning for recent first
    
    // Keep only last 1000 activities
    if (this.activities.length > 1000) {
      this.activities = this.activities.slice(0, 1000);
    }
    
    return activityLog;
  }

  async getRecentActivities(limit = 50): Promise<ActivityLog[]> {
    return this.activities.slice(0, limit);
  }

  // Tool Usage Analytics
  async logToolUsage(usage: InsertMcpToolUsage): Promise<McpToolUsage> {
    const id = randomUUID();
    const toolUsage: McpToolUsage = {
      ...usage,
      id,
      clientType: usage.clientType ?? null,
      executionTime: usage.executionTime ?? null
    };
    this.toolUsage.push(toolUsage);
    
    // Keep only last 10000 usage records
    if (this.toolUsage.length > 10000) {
      this.toolUsage = this.toolUsage.slice(-10000);
    }
    
    return toolUsage;
  }

  async getToolUsageStats(toolName?: string, period?: string): Promise<McpToolUsage[]> {
    let stats = this.toolUsage;
    
    if (toolName) {
      stats = stats.filter(s => s.toolName === toolName);
    }
    
    if (period) {
      const now = new Date();
      const periodStart = new Date();
      
      switch(period) {
        case 'hour':
          periodStart.setHours(now.getHours() - 1);
          break;
        case 'day':
          periodStart.setDate(now.getDate() - 1);
          break;
        case 'week':
          periodStart.setDate(now.getDate() - 7);
          break;
        default:
          periodStart.setDate(now.getDate() - 1); // Default to day
      }
      
      stats = stats.filter(s => new Date(s.executedAt) >= periodStart);
    }
    
    return stats.sort((a, b) => new Date(b.executedAt).getTime() - new Date(a.executedAt).getTime());
  }

  // ===== ENHANCED MCP FEATURES IMPLEMENTATION =====
  
  // MCP Session Management
  async createMcpSession(session: InsertMcpSession): Promise<McpSession> {
    const id = randomUUID();
    const mcpSession: McpSession = {
      ...session,
      id,
      completedAt: session.completedAt ?? null,
      workflowId: session.workflowId ?? null,
      workflowName: session.workflowName ?? null,
      metadata: session.metadata ?? null,
      currentStep: session.currentStep ?? null,
      totalSteps: session.totalSteps ?? null
    };
    this.mcpSessions.set(id, mcpSession);
    return mcpSession;
  }

  async updateMcpSession(id: string, updates: Partial<InsertMcpSession>): Promise<McpSession | undefined> {
    const existing = this.mcpSessions.get(id);
    if (!existing) return undefined;
    
    const updated = { ...existing, ...updates };
    this.mcpSessions.set(id, updated);
    return updated;
  }

  async getMcpSession(id: string): Promise<McpSession | undefined> {
    return this.mcpSessions.get(id);
  }

  async getMcpSessionsByStatus(statuses: string[]): Promise<McpSession[]> {
    return Array.from(this.mcpSessions.values()).filter(
      session => statuses.includes(session.status)
    );
  }

  async listMcpSessions(limit = 50): Promise<McpSession[]> {
    return Array.from(this.mcpSessions.values())
      .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
      .slice(0, limit);
  }

  // Timeline Step Management
  async createMcpTimelineStep(step: InsertMcpTimelineStep): Promise<McpTimelineStep> {
    const id = randomUUID();
    const timelineStep: McpTimelineStep = {
      ...step,
      id,
      sessionId: step.sessionId ?? null,
      startedAt: step.startedAt ?? null,
      completedAt: step.completedAt ?? null,
      duration: step.duration ?? null,
      input: step.input ?? null,
      output: step.output ?? null,
      error: step.error ?? null,
      notes: step.notes ?? null
    };
    this.mcpTimelineSteps.set(id, timelineStep);
    return timelineStep;
  }

  async updateMcpTimelineStep(id: string, updates: Partial<InsertMcpTimelineStep>): Promise<McpTimelineStep | undefined> {
    const existing = this.mcpTimelineSteps.get(id);
    if (!existing) return undefined;
    
    const updated = { ...existing, ...updates };
    this.mcpTimelineSteps.set(id, updated);
    return updated;
  }

  async getMcpTimelineStep(id: string): Promise<McpTimelineStep | undefined> {
    return this.mcpTimelineSteps.get(id);
  }

  async getMcpTimelineStepByName(sessionId: string, stepName: string): Promise<McpTimelineStep | undefined> {
    return Array.from(this.mcpTimelineSteps.values()).find(
      step => step.sessionId === sessionId && step.stepName === stepName
    );
  }

  async getMcpTimelineSteps(sessionId: string): Promise<McpTimelineStep[]> {
    return Array.from(this.mcpTimelineSteps.values())
      .filter(step => step.sessionId === sessionId)
      .sort((a, b) => a.stepNumber - b.stepNumber);
  }

  // Notes Management
  async createMcpNote(note: InsertMcpNote): Promise<McpNote> {
    const id = randomUUID();
    const mcpNote: McpNote = {
      ...note,
      id,
      sessionId: note.sessionId ?? null,
      status: note.status ?? null,
      priority: note.priority ?? null,
      tags: note.tags ?? null,
      position: note.position ?? null,
      size: note.size ?? null,
      style: note.style ?? null,
      linkedNotes: note.linkedNotes ?? null,
      actionable: note.actionable ?? null,
      actionConfig: note.actionConfig ?? null,
      version: note.version ?? null
    };
    this.mcpNotes.set(id, mcpNote);
    return mcpNote;
  }

  async updateMcpNote(id: string, updates: Partial<InsertMcpNote>): Promise<McpNote | undefined> {
    const existing = this.mcpNotes.get(id);
    if (!existing) return undefined;
    
    const updated = { 
      ...existing, 
      ...updates,
      updatedAt: new Date().toISOString(),
      version: (existing.version || 0) + 1
    };
    this.mcpNotes.set(id, updated);
    return updated;
  }

  async getMcpNote(id: string): Promise<McpNote | undefined> {
    return this.mcpNotes.get(id);
  }

  async getMcpNotes(sessionId: string): Promise<McpNote[]> {
    return Array.from(this.mcpNotes.values())
      .filter(note => note.sessionId === sessionId && note.status !== 'deleted')
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  async getMcpNotesByType(sessionId: string, type: string): Promise<McpNote[]> {
    return Array.from(this.mcpNotes.values())
      .filter(note => note.sessionId === sessionId && note.type === type && note.status !== 'deleted');
  }

  async deleteMcpNote(id: string): Promise<boolean> {
    const existing = this.mcpNotes.get(id);
    if (!existing) return false;
    
    // Soft delete
    const updated = { 
      ...existing, 
      status: 'deleted',
      updatedAt: new Date().toISOString()
    };
    this.mcpNotes.set(id, updated);
    return true;
  }

  // Note History Management
  async createMcpNoteHistory(history: InsertMcpNoteHistory): Promise<McpNoteHistory> {
    const id = randomUUID();
    const noteHistory: McpNoteHistory = {
      ...history,
      id,
      noteId: history.noteId ?? null,
      changes: history.changes ?? null,
      changeReason: history.changeReason ?? null
    };
    this.mcpNoteHistory.set(id, noteHistory);
    return noteHistory;
  }

  async getMcpNoteHistory(noteId: string): Promise<McpNoteHistory[]> {
    return Array.from(this.mcpNoteHistory.values())
      .filter(history => history.noteId === noteId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  // Command Management
  async createMcpCommand(command: InsertMcpCommand): Promise<McpCommand> {
    const id = randomUUID();
    const mcpCommand: McpCommand = {
      ...command,
      id,
      sessionId: command.sessionId ?? null,
      targetType: command.targetType ?? null,
      targetId: command.targetId ?? null,
      parameters: command.parameters ?? null,
      status: command.status ?? null,
      executedAt: command.executedAt ?? null,
      completedAt: command.completedAt ?? null,
      result: command.result ?? null,
      error: command.error ?? null,
      isRollbackable: command.isRollbackable ?? null,
      rollbackData: command.rollbackData ?? null
    };
    this.mcpCommands.set(id, mcpCommand);
    return mcpCommand;
  }

  async updateMcpCommand(id: string, updates: Partial<InsertMcpCommand>): Promise<McpCommand | undefined> {
    const existing = this.mcpCommands.get(id);
    if (!existing) return undefined;
    
    const updated = { ...existing, ...updates };
    this.mcpCommands.set(id, updated);
    return updated;
  }

  async getMcpCommand(id: string): Promise<McpCommand | undefined> {
    return this.mcpCommands.get(id);
  }

  async getMcpCommands(sessionId: string): Promise<McpCommand[]> {
    return Array.from(this.mcpCommands.values())
      .filter(command => command.sessionId === sessionId)
      .sort((a, b) => new Date(b.executedAt || '').getTime() - new Date(a.executedAt || '').getTime());
  }

  async getPendingMcpCommands(sessionId?: string): Promise<McpCommand[]> {
    let commands = Array.from(this.mcpCommands.values()).filter(
      command => command.status === 'pending'
    );
    
    if (sessionId) {
      commands = commands.filter(command => command.sessionId === sessionId);
    }
    
    return commands;
  }

  // Canvas Layout Management
  async createMcpCanvasLayout(layout: InsertMcpCanvasLayout): Promise<McpCanvasLayout> {
    const id = randomUUID();
    const canvasLayout: McpCanvasLayout = {
      ...layout,
      id,
      sessionId: layout.sessionId ?? null,
      isDefault: layout.isDefault ?? null,
      viewSettings: layout.viewSettings ?? null
    };
    this.mcpCanvasLayouts.set(id, canvasLayout);
    return canvasLayout;
  }

  async updateMcpCanvasLayout(id: string, updates: Partial<InsertMcpCanvasLayout>): Promise<McpCanvasLayout | undefined> {
    const existing = this.mcpCanvasLayouts.get(id);
    if (!existing) return undefined;
    
    const updated = { 
      ...existing, 
      ...updates,
      updatedAt: new Date().toISOString()
    };
    this.mcpCanvasLayouts.set(id, updated);
    return updated;
  }

  async getMcpCanvasLayout(id: string): Promise<McpCanvasLayout | undefined> {
    return this.mcpCanvasLayouts.get(id);
  }

  async getMcpCanvasLayouts(sessionId: string): Promise<McpCanvasLayout[]> {
    return Array.from(this.mcpCanvasLayouts.values())
      .filter(layout => layout.sessionId === sessionId);
  }

  async getDefaultMcpCanvasLayout(sessionId: string): Promise<McpCanvasLayout | undefined> {
    return Array.from(this.mcpCanvasLayouts.values()).find(
      layout => layout.sessionId === sessionId && layout.isDefault === 1
    );
  }

  // Sync Event Management
  async createMcpSyncEvent(event: InsertMcpSyncEvent): Promise<McpSyncEvent> {
    const id = randomUUID();
    const syncEvent: McpSyncEvent = {
      ...event,
      id,
      sessionId: event.sessionId ?? null,
      data: event.data ?? null,
      processed: event.processed ?? null
    };
    this.mcpSyncEvents.set(id, syncEvent);
    return syncEvent;
  }

  async getUnprocessedMcpSyncEvents(sessionId?: string, limit = 100): Promise<McpSyncEvent[]> {
    let events = Array.from(this.mcpSyncEvents.values()).filter(
      event => event.processed === 0
    );
    
    if (sessionId) {
      events = events.filter(event => event.sessionId === sessionId);
    }
    
    return events
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
      .slice(0, limit);
  }

  async markMcpSyncEventProcessed(id: string): Promise<boolean> {
    const existing = this.mcpSyncEvents.get(id);
    if (!existing) return false;
    
    const updated = { ...existing, processed: 1 };
    this.mcpSyncEvents.set(id, updated);
    return true;
  }

  async cleanupMcpSyncEvents(olderThanHours = 24): Promise<number> {
    const cutoffTime = new Date(Date.now() - olderThanHours * 60 * 60 * 1000);
    let cleaned = 0;
    
    for (const [id, event] of Array.from(this.mcpSyncEvents.entries())) {
      if (event.processed === 1 && new Date(event.timestamp) < cutoffTime) {
        this.mcpSyncEvents.delete(id);
        cleaned++;
      }
    }
    
    return cleaned;
  }
}

// Initialize storage based on environment
// Use PostgreSQL if DATABASE_URL is available, otherwise use MemStorage
export let storage: IStorage;

if (process.env.DATABASE_URL) {
  try {
    const { PostgresStorage } = require('./storage-postgres');
    storage = new PostgresStorage();
    console.log('✅ Using PostgreSQL storage');
  } catch (error) {
    console.warn('⚠️ Failed to initialize PostgreSQL, falling back to MemStorage:', error);
    storage = new MemStorage();
  }
} else {
  console.log('ℹ️ DATABASE_URL not set, using MemStorage for development');
  storage = new MemStorage();
}
