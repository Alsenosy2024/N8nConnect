import { storage } from '../storage';
import { webSocketService } from './websocket';
import { n8n } from './n8n';

// Type definitions for n8n API responses
// Improved n8n API types
interface N8nNode {
  id: string;
  name: string;
  type: string;
  position: [number, number];
  parameters: Record<string, any>;
  credentials?: Record<string, string>;
}

interface N8nWorkflowData {
  id?: string;
  name?: string;
  nodes?: N8nNode[];
  connections?: Record<string, any>;
  active?: boolean;
  settings?: Record<string, any>;
}

interface N8nExecutionData {
  id: string;
  workflowId: string;
  workflowData?: N8nWorkflowData;
  mode?: 'manual' | 'trigger' | 'webhook' | 'retry';
  finished: boolean;
  startedAt: string;
  stoppedAt?: string;
  status?: 'new' | 'running' | 'success' | 'error' | 'waiting' | 'canceled';
  retryOf?: string;
  retrySuccessId?: string;
  waitTill?: string;
}

export class ExecutionMonitorService {
  private pollingInterval: NodeJS.Timeout | null = null;
  private isPolling = false;
  private processedExecutions = new Set<string>(); // Track processed executions

  // Start monitoring n8n executions
  async startMonitoring() {
    if (this.isPolling) return;
    
    this.isPolling = true;
    console.log('Starting workflow execution monitoring...');
    
    // Poll n8n for executions every 5 seconds
    this.pollingInterval = setInterval(async () => {
      await this.pollN8nExecutions();
    }, 5000);

    // Log activity
    await storage.logActivity({
      action: 'Execution monitoring started',
      description: 'Real-time workflow execution monitoring service started',
      source: 'system',
      timestamp: new Date().toISOString(),
      status: 'success'
    });
  }

  // Stop monitoring
  async stopMonitoring() {
    if (this.pollingInterval) {
      clearInterval(this.pollingInterval);
      this.pollingInterval = null;
    }
    this.isPolling = false;
    console.log('Workflow execution monitoring stopped.');

    await storage.logActivity({
      action: 'Execution monitoring stopped',
      description: 'Real-time workflow execution monitoring service stopped',
      source: 'system',
      timestamp: new Date().toISOString(),
      status: 'success'
    });
  }

  // Poll n8n for recent executions with deduplication
  private async pollN8nExecutions() {
    try {
      // Get recent executions from n8n
      const executions = await n8n.listExecutions('?limit=50') as { data?: N8nExecutionData[] };
      
      if (!executions.data || !Array.isArray(executions.data)) return;

      // Filter out already processed executions using watermarking
      const newExecutions = executions.data.filter(execution => {
        const executionKey = `${execution.id}-${execution.stoppedAt || execution.startedAt}`;
        return !this.processedExecutions.has(executionKey);
      });

      if (newExecutions.length === 0) return;

      console.log(`Processing ${newExecutions.length} new/updated executions`);

      for (const execution of newExecutions) {
        await this.processExecution(execution);
      }

      // Clean up old processed execution keys to prevent memory leaks (keep last 1000)
      if (this.processedExecutions.size > 1000) {
        const keysArray = Array.from(this.processedExecutions);
        const toDelete = keysArray.slice(0, this.processedExecutions.size - 1000);
        toDelete.forEach(key => this.processedExecutions.delete(key));
      }
    } catch (error) {
      console.error('Error polling n8n executions:', error);
      await storage.logActivity({
        action: 'Execution polling error',
        description: `Failed to poll n8n executions: ${error instanceof Error ? error.message : 'Unknown error'}`,
        source: 'system',
        timestamp: new Date().toISOString(),
        status: 'error'
      });
    }
  }

  // Process individual execution from n8n
  private async processExecution(n8nExecution: N8nExecutionData) {
    try {
      // Create watermark key for this execution
      const executionKey = `${n8nExecution.id}-${n8nExecution.stoppedAt || n8nExecution.startedAt}`;
      
      // Check if we already have this execution
      const existing = await storage.getWorkflowExecutionByN8nId(n8nExecution.id);
      
      // Derive proper status from n8n execution state
      const currentStatus = this.deriveExecutionStatus(n8nExecution);
      
      let wasUpdated = false;
      
      if (existing) {
        // Update existing execution if status actually changed
        if (existing.status !== currentStatus) {
          const updatedExecution = await storage.updateWorkflowExecution(existing.id, {
            status: currentStatus,
            finishedAt: n8nExecution.stoppedAt || null,
            duration: n8nExecution.stoppedAt && existing.startedAt ? 
              new Date(n8nExecution.stoppedAt).getTime() - new Date(existing.startedAt).getTime() : null,
            data: JSON.stringify(n8nExecution),
            error: this.deriveExecutionError(n8nExecution)
          });

          if (updatedExecution) {
            // Broadcast status update with proper message type
            const statusUpdateType = updatedExecution.status === 'success' ? 'execution_completed' : 
                                   updatedExecution.status === 'error' ? 'execution_failed' : 
                                   'execution_started';
                                   
            webSocketService.broadcastExecutionUpdate({
              type: statusUpdateType,
              executionId: updatedExecution.id,
              workflowId: updatedExecution.workflowId,
              workflowName: updatedExecution.workflowName || '',
              status: updatedExecution.status,
              timestamp: new Date().toISOString()
            });

            // Update metrics if execution finished
            if (updatedExecution.finishedAt) {
              await this.updateWorkflowMetrics(updatedExecution);
            }
            
            wasUpdated = true;
          }
        }
      } else {
        // Create new execution record
        const newExecution = await storage.createWorkflowExecution({
          n8nExecutionId: n8nExecution.id,
          workflowId: n8nExecution.workflowId,
          workflowName: n8nExecution.workflowData?.name || 'Unknown Workflow',
          status: currentStatus,
          mode: n8nExecution.mode || 'manual',
          startedAt: n8nExecution.startedAt,
          finishedAt: n8nExecution.stoppedAt || null,
          duration: n8nExecution.stoppedAt ? 
            new Date(n8nExecution.stoppedAt).getTime() - new Date(n8nExecution.startedAt).getTime() : null,
          nodeCount: n8nExecution.workflowData?.nodes?.length || 0,
          successNodes: null,
          errorNodes: null,
          data: JSON.stringify(n8nExecution),
          error: this.deriveExecutionError(n8nExecution)
        });

        // Broadcast new execution
        webSocketService.broadcastExecutionUpdate({
          type: 'execution_started',
          executionId: newExecution.id,
          workflowId: newExecution.workflowId,
          workflowName: newExecution.workflowName || '',
          status: newExecution.status,
          timestamp: new Date().toISOString()
        });

        // If execution is finished, update metrics
        if (newExecution.finishedAt) {
          await this.updateWorkflowMetrics(newExecution);
        }
        
        wasUpdated = true;
      }
      
      // Mark execution as processed only if we actually updated something
      if (wasUpdated) {
        this.processedExecutions.add(executionKey);
      }
    } catch (error) {
      console.error('Error processing execution:', error);
      // Log the error for debugging
      await storage.logActivity({
        action: 'Execution processing error',
        description: `Failed to process execution ${n8nExecution.id}: ${error instanceof Error ? error.message : 'Unknown error'}`,
        source: 'system',
        timestamp: new Date().toISOString(),
        status: 'error'
      });
    }
  }

  // Helper method to derive proper execution status from n8n data
  private deriveExecutionStatus(n8nExecution: N8nExecutionData): string {
    if (n8nExecution.finished) {
      return 'success';
    } else if (n8nExecution.stoppedAt) {
      return 'error';
    } else if (n8nExecution.status === 'waiting') {
      return 'waiting';
    } else {
      return 'running';
    }
  }

  // Helper method to derive execution error message
  private deriveExecutionError(n8nExecution: N8nExecutionData): string | null {
    if (n8nExecution.stoppedAt && !n8nExecution.finished) {
      return n8nExecution.status || 'Execution failed';
    }
    return null;
  }

  // Update workflow metrics based on execution
  private async updateWorkflowMetrics(execution: WorkflowExecution) {
    try {
      const date = new Date(execution.startedAt).toISOString().split('T')[0];
      const existingMetrics = await storage.getWorkflowMetrics(execution.workflowId, date);
      
      const isSuccess = execution.status === 'success';
      const duration = execution.duration || 0;

      if (existingMetrics) {
        // Update existing metrics
        const currentExecutionCount = existingMetrics.executionCount || 0;
        const currentSuccessCount = existingMetrics.successCount || 0;
        const currentErrorCount = existingMetrics.errorCount || 0;
        const currentTotalDuration = existingMetrics.totalDuration || 0;
        
        const newExecutionCount = currentExecutionCount + 1;
        const newSuccessCount = currentSuccessCount + (isSuccess ? 1 : 0);
        const newErrorCount = currentErrorCount + (!isSuccess ? 1 : 0);
        const newTotalDuration = currentTotalDuration + duration;
        const newAvgDuration = newTotalDuration / newExecutionCount;

        await storage.createOrUpdateWorkflowMetrics({
          workflowId: execution.workflowId,
          workflowName: execution.workflowName,
          date,
          executionCount: newExecutionCount,
          successCount: newSuccessCount,
          errorCount: newErrorCount,
          avgDuration: newAvgDuration,
          maxDuration: Math.max(existingMetrics.maxDuration || 0, duration),
          minDuration: Math.min(existingMetrics.minDuration || duration, duration),
          totalDuration: newTotalDuration
        });
      } else {
        // Create new metrics
        await storage.createOrUpdateWorkflowMetrics({
          workflowId: execution.workflowId,
          workflowName: execution.workflowName,
          date,
          executionCount: 1,
          successCount: isSuccess ? 1 : 0,
          errorCount: !isSuccess ? 1 : 0,
          avgDuration: duration,
          maxDuration: duration,
          minDuration: duration,
          totalDuration: duration
        });
      }

      // Broadcast metrics update
      const metrics = await storage.getWorkflowMetrics(execution.workflowId, date);
      webSocketService.broadcastMetricsUpdate(execution.workflowId, metrics);
    } catch (error) {
      console.error('Error updating workflow metrics:', error);
    }
  }

  // Get monitoring status
  isMonitoring(): boolean {
    return this.isPolling;
  }

  // Get execution statistics
  async getExecutionStats(workflowId?: string, period = 'day') {
    try {
      const executions = await storage.listWorkflowExecutions(workflowId, 1000);
      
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
        case 'month':
          periodStart.setMonth(now.getMonth() - 1);
          break;
      }

      const periodExecutions = executions.filter(e => 
        new Date(e.startedAt) >= periodStart
      );

      const totalExecutions = periodExecutions.length;
      const successExecutions = periodExecutions.filter(e => e.status === 'success').length;
      const errorExecutions = periodExecutions.filter(e => e.status === 'error').length;
      const runningExecutions = periodExecutions.filter(e => e.status === 'running').length;

      const durations = periodExecutions
        .filter(e => e.duration)
        .map(e => e.duration!);

      const avgDuration = durations.length > 0 ? durations.reduce((a, b) => a + b, 0) / durations.length : 0;
      const maxDuration = durations.length > 0 ? Math.max(...durations) : 0;
      const minDuration = durations.length > 0 ? Math.min(...durations) : 0;

      return {
        period,
        totalExecutions,
        successExecutions,
        errorExecutions,
        runningExecutions,
        successRate: totalExecutions > 0 ? (successExecutions / totalExecutions) * 100 : 0,
        avgDuration,
        maxDuration,
        minDuration,
        executionsOverTime: this.groupExecutionsByTime(periodExecutions, period)
      };
    } catch (error) {
      console.error('Error getting execution stats:', error);
      throw error;
    }
  }

  // Group executions by time for charting
  private groupExecutionsByTime(executions: WorkflowExecution[], period: string) {
    const groups: Record<string, { success: number, error: number, total: number }> = {};
    
    executions.forEach(execution => {
      const date = new Date(execution.startedAt);
      let key: string;
      
      switch(period) {
        case 'hour':
          key = `${date.getHours()}:00`;
          break;
        case 'day':
          key = `${date.getHours()}:00`;
          break;
        case 'week':
          key = date.toISOString().split('T')[0]; // YYYY-MM-DD
          break;
        case 'month':
          key = date.toISOString().split('T')[0]; // YYYY-MM-DD
          break;
        default:
          key = date.toISOString().split('T')[0];
      }
      
      if (!groups[key]) {
        groups[key] = { success: 0, error: 0, total: 0 };
      }
      
      groups[key].total++;
      if (execution.status === 'success') groups[key].success++;
      if (execution.status === 'error') groups[key].error++;
    });
    
    return Object.entries(groups).map(([time, stats]) => ({
      time,
      ...stats
    })).sort((a, b) => a.time.localeCompare(b.time));
  }
}

export const executionMonitor = new ExecutionMonitorService();