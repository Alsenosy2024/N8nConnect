import { WebSocketServer, WebSocket } from 'ws';
import { IncomingMessage } from 'http';

// Base message interface
interface BaseWebSocketMessage {
  type: string;
  timestamp: string;
}

// Connection established message
export interface ConnectionMessage extends BaseWebSocketMessage {
  type: 'connection_established';
  message: string;
}

// Execution update messages
export interface ExecutionUpdateMessage extends BaseWebSocketMessage {
  type: 'execution_started' | 'execution_completed' | 'execution_failed' | 'execution_waiting';
  executionId: string;
  workflowId: string;
  workflowName: string;
  status: 'running' | 'success' | 'error' | 'waiting';
  error?: string;
}

// Node execution messages
export interface NodeExecutionMessage extends BaseWebSocketMessage {
  type: 'node_started' | 'node_completed' | 'node_failed';
  executionId: string;
  workflowId: string;
  nodeId: string;
  nodeName: string;
  status: 'running' | 'success' | 'error';
  error?: string;
  duration?: number;
}

// Metrics update messages
export interface MetricsUpdateMessage extends BaseWebSocketMessage {
  type: 'metrics_updated';
  workflowId: string;
  workflowName?: string;
  metrics: {
    executionCount: number;
    successCount: number;
    errorCount: number;
    avgDuration: number;
    successRate: number;
  };
}

// Union type for all message types
export type WebSocketMessage = 
  | ConnectionMessage 
  | ExecutionUpdateMessage 
  | NodeExecutionMessage 
  | MetricsUpdateMessage;

// Legacy interface for backward compatibility
export interface WorkflowExecutionUpdate {
  type: 'execution_started' | 'execution_completed' | 'execution_failed' | 'node_completed' | 'node_failed';
  executionId: string;
  workflowId: string;
  workflowName?: string;
  status: string;
  nodeId?: string;
  nodeName?: string;
  timestamp: string;
  data?: Record<string, unknown>;
  error?: string;
}

class WebSocketService {
  private wss: WebSocketServer | null = null;
  private clients: Set<WebSocket> = new Set();

  initialize(server: import('http').Server) {
    this.wss = new WebSocketServer({ 
      server,
      path: '/ws/workflow-monitoring',
      verifyClient: (info: { origin: string; secure: boolean; req: IncomingMessage }) => {
        // Basic verification - in production, add proper authentication
        return true;
      }
    });

    this.wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
      console.log('WebSocket client connected for workflow monitoring');
      this.clients.add(ws);

      // Send initial connection confirmation
      const connectionMessage: ConnectionMessage = {
        type: 'connection_established',
        timestamp: new Date().toISOString(),
        message: 'Connected to workflow monitoring'
      };
      ws.send(JSON.stringify(connectionMessage));

      ws.on('close', () => {
        console.log('WebSocket client disconnected');
        this.clients.delete(ws);
      });

      ws.on('error', (error) => {
        console.error('WebSocket error:', error);
        this.clients.delete(ws);
      });

      // Handle ping/pong for connection health
      ws.on('ping', () => {
        ws.pong();
      });
    });

    // Health check - remove dead connections
    setInterval(() => {
      this.clients.forEach((ws) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.ping();
        } else {
          this.clients.delete(ws);
        }
      });
    }, 30000); // Every 30 seconds
  }

  // Broadcast execution updates to all connected clients
  broadcastExecutionUpdate(update: ExecutionUpdateMessage | WorkflowExecutionUpdate) {
    if (this.clients.size === 0) return;

    // Convert legacy WorkflowExecutionUpdate to ExecutionUpdateMessage format if needed
    let message: string;
    if ('workflowName' in update && update.workflowName !== undefined) {
      // This is a WorkflowExecutionUpdate, convert to ExecutionUpdateMessage format
      const executionMessage: ExecutionUpdateMessage = {
        type: update.type as 'execution_started' | 'execution_completed' | 'execution_failed' | 'execution_waiting',
        executionId: update.executionId,
        workflowId: update.workflowId,
        workflowName: update.workflowName || 'Unknown Workflow',
        status: update.status === 'running' ? 'running' : 
               update.status === 'success' ? 'success' : 
               update.status === 'error' ? 'error' : 'waiting',
        timestamp: update.timestamp || new Date().toISOString(),
        error: update.error
      };
      message = JSON.stringify(executionMessage);
    } else {
      message = JSON.stringify({
        ...update,
        timestamp: update.timestamp || new Date().toISOString()
      });
    }

    this.clients.forEach((ws) => {
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(message);
        } catch (error) {
          console.error('Error sending WebSocket message:', error);
          this.clients.delete(ws);
        }
      }
    });
  }

  // Send metrics update with proper message type
  broadcastMetricsUpdate(workflowId: string, metrics: {
    workflowName?: string;
    executionCount?: number;
    successCount?: number;
    errorCount?: number;
    avgDuration?: number;
    maxDuration?: number;
    minDuration?: number;
    totalDuration?: number;
  }) {
    if (this.clients.size === 0) return;

    const metricsMessage: MetricsUpdateMessage = {
      type: 'metrics_updated',
      timestamp: new Date().toISOString(),
      workflowId,
      workflowName: metrics.workflowName,
      metrics: {
        executionCount: metrics.executionCount || 0,
        successCount: metrics.successCount || 0,
        errorCount: metrics.errorCount || 0,
        avgDuration: metrics.avgDuration || 0,
        successRate: (metrics.executionCount ?? 0) > 0 ? ((metrics.successCount || 0) / (metrics.executionCount ?? 0)) * 100 : 0
      }
    };

    const message = JSON.stringify(metricsMessage);
    this.clients.forEach((ws) => {
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(message);
        } catch (error) {
          console.error('Error sending WebSocket message:', error);
          this.clients.delete(ws);
        }
      }
    });
  }

  // Send node execution updates
  broadcastNodeUpdate(nodeMessage: NodeExecutionMessage) {
    if (this.clients.size === 0) return;

    const message = JSON.stringify({
      ...nodeMessage,
      timestamp: new Date().toISOString()
    });

    this.clients.forEach((ws) => {
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(message);
        } catch (error) {
          console.error('Error sending WebSocket message:', error);
          this.clients.delete(ws);
        }
      }
    });
  }

  // Get connected clients count
  getConnectedClientsCount(): number {
    return this.clients.size;
  }

  // Close all connections
  close() {
    if (this.wss) {
      this.wss.close();
      this.clients.clear();
    }
  }
}

export const webSocketService = new WebSocketService();