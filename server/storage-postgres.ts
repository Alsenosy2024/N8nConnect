import { 
  type McpServerStatus, type InsertMcpServerStatus, 
  type N8nConfig, type InsertN8nConfig, 
  type McpToolUsage, type InsertMcpToolUsage, 
  type ActivityLog, type InsertActivityLog,
  type WorkflowExecution, type InsertWorkflowExecution,
  type NodeExecution, type InsertNodeExecution,
  type WorkflowMetrics, type InsertWorkflowMetrics,
  // Enhanced MCP Feature Types
  type McpSession, type InsertMcpSession,
  type McpTimelineStep, type InsertMcpTimelineStep,
  type McpNote, type InsertMcpNote,
  type McpNoteHistory, type InsertMcpNoteHistory,
  type McpCommand, type InsertMcpCommand,
  type McpCanvasLayout, type InsertMcpCanvasLayout,
  type McpSyncEvent, type InsertMcpSyncEvent,
  workflowExecutions,
  nodeExecutions,
  workflowMetrics,
  activityLog,
  mcpToolUsage,
  mcpSessions,
  mcpTimelineSteps,
  mcpNotes,
  mcpNoteHistory,
  mcpCommands,
  mcpCanvasLayouts,
  mcpSyncEvents
} from "@shared/schema";
import { drizzle } from 'drizzle-orm/neon-http';
import { neon } from '@neondatabase/serverless';
import { eq, desc, and, sql } from 'drizzle-orm';
import type { IStorage } from "./storage";

// Initialize database connection
const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL environment variable is required');
}
const connection = neon(connectionString);
const db = drizzle(connection);

export class PostgresStorage implements IStorage {
  // Workflow Execution Methods
  async createWorkflowExecution(execution: InsertWorkflowExecution): Promise<WorkflowExecution> {
    const [result] = await db.insert(workflowExecutions).values(execution).returning();
    return result;
  }

  async updateWorkflowExecution(id: string, updates: Partial<InsertWorkflowExecution>): Promise<WorkflowExecution | undefined> {
    const [result] = await db.update(workflowExecutions)
      .set(updates)
      .where(eq(workflowExecutions.id, id))
      .returning();
    return result;
  }

  async getWorkflowExecution(id: string): Promise<WorkflowExecution | undefined> {
    const [result] = await db.select()
      .from(workflowExecutions)
      .where(eq(workflowExecutions.id, id))
      .limit(1);
    return result;
  }

  async getWorkflowExecutionByN8nId(n8nExecutionId: string): Promise<WorkflowExecution | undefined> {
    const [result] = await db.select()
      .from(workflowExecutions)
      .where(eq(workflowExecutions.n8nExecutionId, n8nExecutionId))
      .limit(1);
    return result;
  }

  async listWorkflowExecutions(workflowId?: string, limit = 50): Promise<WorkflowExecution[]> {
    if (workflowId) {
      return await db.select()
        .from(workflowExecutions)
        .where(eq(workflowExecutions.workflowId, workflowId))
        .orderBy(desc(workflowExecutions.startedAt))
        .limit(limit);
    }
    
    return await db.select()
      .from(workflowExecutions)
      .orderBy(desc(workflowExecutions.startedAt))
      .limit(limit);
  }

  // Node Execution Methods  
  async createNodeExecution(execution: InsertNodeExecution): Promise<NodeExecution> {
    const [result] = await db.insert(nodeExecutions).values(execution).returning();
    return result;
  }

  async updateNodeExecution(id: string, updates: Partial<InsertNodeExecution>): Promise<NodeExecution | undefined> {
    const [result] = await db.update(nodeExecutions)
      .set(updates)
      .where(eq(nodeExecutions.id, id))
      .returning();
    return result;
  }

  async getNodeExecutionsByWorkflowExecution(executionId: string): Promise<NodeExecution[]> {
    return await db.select()
      .from(nodeExecutions)
      .where(eq(nodeExecutions.executionId, executionId));
  }

  // Workflow Metrics Methods
  async createOrUpdateWorkflowMetrics(metrics: InsertWorkflowMetrics): Promise<WorkflowMetrics> {
    const existing = await db.select()
      .from(workflowMetrics)
      .where(and(
        eq(workflowMetrics.workflowId, metrics.workflowId),
        eq(workflowMetrics.date, metrics.date)
      ))
      .limit(1);

    if (existing.length > 0) {
      const [result] = await db.update(workflowMetrics)
        .set(metrics)
        .where(eq(workflowMetrics.id, existing[0].id))
        .returning();
      return result;
    } else {
      const [result] = await db.insert(workflowMetrics).values(metrics).returning();
      return result;
    }
  }

  async getWorkflowMetrics(workflowId: string, date?: string): Promise<WorkflowMetrics | undefined> {
    const searchDate = date || new Date().toISOString().split('T')[0];
    const [result] = await db.select()
      .from(workflowMetrics)
      .where(and(
        eq(workflowMetrics.workflowId, workflowId),
        eq(workflowMetrics.date, searchDate)
      ))
      .limit(1);
    return result;
  }

  async getWorkflowMetricsHistory(workflowId: string, days = 30): Promise<WorkflowMetrics[]> {
    return await db.select()
      .from(workflowMetrics)
      .where(eq(workflowMetrics.workflowId, workflowId))
      .orderBy(desc(workflowMetrics.date))
      .limit(days);
  }

  // Activity Logging
  async logActivity(activity: InsertActivityLog): Promise<ActivityLog> {
    const [result] = await db.insert(activityLog).values(activity).returning();
    return result;
  }

  async getRecentActivities(limit = 50): Promise<ActivityLog[]> {
    return await db.select()
      .from(activityLog)
      .orderBy(desc(activityLog.timestamp))
      .limit(limit);
  }

  // Tool Usage Analytics
  async logToolUsage(usage: InsertMcpToolUsage): Promise<McpToolUsage> {
    const [result] = await db.insert(mcpToolUsage).values(usage).returning();
    return result;
  }

  async getToolUsageStats(toolName?: string, period?: string): Promise<McpToolUsage[]> {
    const now = new Date();
    const periodStart = new Date();
    
    // Calculate period start if provided
    if (period) {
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
          periodStart.setDate(now.getDate() - 1);
      }
    }
    
    // Build conditions array
    const conditions = [];
    if (toolName) {
      conditions.push(eq(mcpToolUsage.toolName, toolName));
    }
    if (period) {
      conditions.push(sql`${mcpToolUsage.executedAt} >= ${periodStart.toISOString()}`);
    }
    
    // Execute query based on conditions
    if (conditions.length === 0) {
      return await db.select()
        .from(mcpToolUsage)
        .orderBy(desc(mcpToolUsage.executedAt));
    } else if (conditions.length === 1) {
      return await db.select()
        .from(mcpToolUsage)
        .where(conditions[0])
        .orderBy(desc(mcpToolUsage.executedAt));
    } else {
      return await db.select()
        .from(mcpToolUsage)
        .where(and(...conditions))
        .orderBy(desc(mcpToolUsage.executedAt));
    }
  }

  // ===== ENHANCED MCP FEATURES IMPLEMENTATION =====
  
  // MCP Session Management
  async createMcpSession(session: InsertMcpSession): Promise<McpSession> {
    const [result] = await db.insert(mcpSessions).values(session).returning();
    return result;
  }

  async updateMcpSession(id: string, updates: Partial<InsertMcpSession>): Promise<McpSession | undefined> {
    const [result] = await db.update(mcpSessions)
      .set(updates)
      .where(eq(mcpSessions.id, id))
      .returning();
    return result;
  }

  async getMcpSession(id: string): Promise<McpSession | undefined> {
    const [result] = await db.select()
      .from(mcpSessions)
      .where(eq(mcpSessions.id, id))
      .limit(1);
    return result;
  }

  async getMcpSessionsByStatus(statuses: string[]): Promise<McpSession[]> {
    return await db.select()
      .from(mcpSessions)
      .where(sql`${mcpSessions.status} = ANY(${statuses})`);
  }

  async listMcpSessions(limit = 50): Promise<McpSession[]> {
    return await db.select()
      .from(mcpSessions)
      .orderBy(desc(mcpSessions.startedAt))
      .limit(limit);
  }

  // Timeline Step Management
  async createMcpTimelineStep(step: InsertMcpTimelineStep): Promise<McpTimelineStep> {
    const [result] = await db.insert(mcpTimelineSteps).values(step).returning();
    return result;
  }

  async updateMcpTimelineStep(id: string, updates: Partial<InsertMcpTimelineStep>): Promise<McpTimelineStep | undefined> {
    const [result] = await db.update(mcpTimelineSteps)
      .set(updates)
      .where(eq(mcpTimelineSteps.id, id))
      .returning();
    return result;
  }

  async getMcpTimelineStep(id: string): Promise<McpTimelineStep | undefined> {
    const [result] = await db.select()
      .from(mcpTimelineSteps)
      .where(eq(mcpTimelineSteps.id, id))
      .limit(1);
    return result;
  }

  async getMcpTimelineStepByName(sessionId: string, stepName: string): Promise<McpTimelineStep | undefined> {
    const [result] = await db.select()
      .from(mcpTimelineSteps)
      .where(and(
        eq(mcpTimelineSteps.sessionId, sessionId),
        eq(mcpTimelineSteps.stepName, stepName)
      ))
      .limit(1);
    return result;
  }

  async getMcpTimelineSteps(sessionId: string): Promise<McpTimelineStep[]> {
    return await db.select()
      .from(mcpTimelineSteps)
      .where(eq(mcpTimelineSteps.sessionId, sessionId))
      .orderBy(mcpTimelineSteps.stepNumber);
  }

  // Notes Management
  async createMcpNote(note: InsertMcpNote): Promise<McpNote> {
    const [result] = await db.insert(mcpNotes).values(note).returning();
    return result;
  }

  async updateMcpNote(id: string, updates: Partial<InsertMcpNote>): Promise<McpNote | undefined> {
    const updatesWithVersion = {
      ...updates,
      updatedAt: new Date().toISOString()
    };
    
    const [result] = await db.update(mcpNotes)
      .set(updatesWithVersion)
      .where(eq(mcpNotes.id, id))
      .returning();
    return result;
  }

  async getMcpNote(id: string): Promise<McpNote | undefined> {
    const [result] = await db.select()
      .from(mcpNotes)
      .where(eq(mcpNotes.id, id))
      .limit(1);
    return result;
  }

  async getMcpNotes(sessionId: string): Promise<McpNote[]> {
    return await db.select()
      .from(mcpNotes)
      .where(and(
        eq(mcpNotes.sessionId, sessionId),
        sql`${mcpNotes.status} != 'deleted'`
      ))
      .orderBy(desc(mcpNotes.createdAt));
  }

  async getMcpNotesByType(sessionId: string, type: string): Promise<McpNote[]> {
    return await db.select()
      .from(mcpNotes)
      .where(and(
        eq(mcpNotes.sessionId, sessionId),
        eq(mcpNotes.type, type),
        sql`${mcpNotes.status} != 'deleted'`
      ));
  }

  async deleteMcpNote(id: string): Promise<boolean> {
    const [result] = await db.update(mcpNotes)
      .set({ 
        status: 'deleted',
        updatedAt: new Date().toISOString()
      })
      .where(eq(mcpNotes.id, id))
      .returning();
    return !!result;
  }

  // Note History Management
  async createMcpNoteHistory(history: InsertMcpNoteHistory): Promise<McpNoteHistory> {
    const [result] = await db.insert(mcpNoteHistory).values(history).returning();
    return result;
  }

  async getMcpNoteHistory(noteId: string): Promise<McpNoteHistory[]> {
    return await db.select()
      .from(mcpNoteHistory)
      .where(eq(mcpNoteHistory.noteId, noteId))
      .orderBy(desc(mcpNoteHistory.createdAt));
  }

  // Command Management
  async createMcpCommand(command: InsertMcpCommand): Promise<McpCommand> {
    const [result] = await db.insert(mcpCommands).values(command).returning();
    return result;
  }

  async updateMcpCommand(id: string, updates: Partial<InsertMcpCommand>): Promise<McpCommand | undefined> {
    const [result] = await db.update(mcpCommands)
      .set(updates)
      .where(eq(mcpCommands.id, id))
      .returning();
    return result;
  }

  async getMcpCommand(id: string): Promise<McpCommand | undefined> {
    const [result] = await db.select()
      .from(mcpCommands)
      .where(eq(mcpCommands.id, id))
      .limit(1);
    return result;
  }

  async getMcpCommands(sessionId: string): Promise<McpCommand[]> {
    return await db.select()
      .from(mcpCommands)
      .where(eq(mcpCommands.sessionId, sessionId))
      .orderBy(desc(mcpCommands.executedAt));
  }

  async getPendingMcpCommands(sessionId?: string): Promise<McpCommand[]> {
    const conditions = [eq(mcpCommands.status, 'pending')];
    if (sessionId) {
      conditions.push(eq(mcpCommands.sessionId, sessionId));
    }
    
    return await db.select()
      .from(mcpCommands)
      .where(and(...conditions));
  }

  // Canvas Layout Management
  async createMcpCanvasLayout(layout: InsertMcpCanvasLayout): Promise<McpCanvasLayout> {
    const [result] = await db.insert(mcpCanvasLayouts).values(layout).returning();
    return result;
  }

  async updateMcpCanvasLayout(id: string, updates: Partial<InsertMcpCanvasLayout>): Promise<McpCanvasLayout | undefined> {
    const updatesWithTimestamp = {
      ...updates,
      updatedAt: new Date().toISOString()
    };
    
    const [result] = await db.update(mcpCanvasLayouts)
      .set(updatesWithTimestamp)
      .where(eq(mcpCanvasLayouts.id, id))
      .returning();
    return result;
  }

  async getMcpCanvasLayout(id: string): Promise<McpCanvasLayout | undefined> {
    const [result] = await db.select()
      .from(mcpCanvasLayouts)
      .where(eq(mcpCanvasLayouts.id, id))
      .limit(1);
    return result;
  }

  async getMcpCanvasLayouts(sessionId: string): Promise<McpCanvasLayout[]> {
    return await db.select()
      .from(mcpCanvasLayouts)
      .where(eq(mcpCanvasLayouts.sessionId, sessionId));
  }

  async getDefaultMcpCanvasLayout(sessionId: string): Promise<McpCanvasLayout | undefined> {
    const [result] = await db.select()
      .from(mcpCanvasLayouts)
      .where(and(
        eq(mcpCanvasLayouts.sessionId, sessionId),
        eq(mcpCanvasLayouts.isDefault, 1)
      ))
      .limit(1);
    return result;
  }

  // Sync Event Management
  async createMcpSyncEvent(event: InsertMcpSyncEvent): Promise<McpSyncEvent> {
    const [result] = await db.insert(mcpSyncEvents).values(event).returning();
    return result;
  }

  async getUnprocessedMcpSyncEvents(sessionId?: string, limit = 100): Promise<McpSyncEvent[]> {
    const conditions = [eq(mcpSyncEvents.processed, 0)];
    if (sessionId) {
      conditions.push(eq(mcpSyncEvents.sessionId, sessionId));
    }
    
    return await db.select()
      .from(mcpSyncEvents)
      .where(and(...conditions))
      .orderBy(mcpSyncEvents.timestamp)
      .limit(limit);
  }

  async markMcpSyncEventProcessed(id: string): Promise<boolean> {
    const [result] = await db.update(mcpSyncEvents)
      .set({ processed: 1 })
      .where(eq(mcpSyncEvents.id, id))
      .returning();
    return !!result;
  }

  async cleanupMcpSyncEvents(olderThanHours = 24): Promise<number> {
    const cutoffTime = new Date(Date.now() - olderThanHours * 60 * 60 * 1000).toISOString();
    
    const results = await db.delete(mcpSyncEvents)
      .where(and(
        eq(mcpSyncEvents.processed, 1),
        sql`${mcpSyncEvents.timestamp} < ${cutoffTime}`
      ))
      .returning();
    
    return results.length;
  }
}