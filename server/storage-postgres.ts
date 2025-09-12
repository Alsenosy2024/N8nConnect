import { 
  type McpServerStatus, type InsertMcpServerStatus, 
  type N8nConfig, type InsertN8nConfig, 
  type McpToolUsage, type InsertMcpToolUsage, 
  type ActivityLog, type InsertActivityLog,
  type WorkflowExecution, type InsertWorkflowExecution,
  type NodeExecution, type InsertNodeExecution,
  type WorkflowMetrics, type InsertWorkflowMetrics,
  workflowExecutions,
  nodeExecutions,
  workflowMetrics,
  activityLog,
  mcpToolUsage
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
}