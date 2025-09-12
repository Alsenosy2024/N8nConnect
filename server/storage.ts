import { 
  type McpServerStatus, type InsertMcpServerStatus, 
  type N8nConfig, type InsertN8nConfig, 
  type McpToolUsage, type InsertMcpToolUsage, 
  type ActivityLog, type InsertActivityLog,
  type WorkflowExecution, type InsertWorkflowExecution,
  type NodeExecution, type InsertNodeExecution,
  type WorkflowMetrics, type InsertWorkflowMetrics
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
}

export class MemStorage implements IStorage {
  private workflowExecutions: Map<string, WorkflowExecution> = new Map();
  private nodeExecutions: Map<string, NodeExecution> = new Map();
  private workflowMetrics: Map<string, WorkflowMetrics> = new Map();
  private activities: ActivityLog[] = [];
  private toolUsage: McpToolUsage[] = [];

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
}

// Import PostgreSQL implementation
import { PostgresStorage } from './storage-postgres';

export const storage = new PostgresStorage();
