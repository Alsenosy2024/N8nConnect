// API response types for the dashboard
export interface ServerStatus {
  status: string;
  version: string;
  mode: string;
  port: string | number;
}

export interface N8nConfig {
  url: string;
  status: string;
  hasApiKey: boolean;
}

export interface DatabaseInfo {
  nodeCount: number;
  toolCount: number;
  size: string;
}

export interface StatusResponse {
  server: ServerStatus;
  n8n: N8nConfig;
  database: DatabaseInfo;
}

export interface Activity {
  id: string;
  action: string;
  description: string;
  source: string;
  timestamp: string;
  status: string;
}

export interface ActivitiesResponse {
  activities: Activity[];
}

export interface WorkflowExecution {
  id: string;
  n8nExecutionId: string;
  workflowId: string;
  workflowName: string | null;
  status: string;
  mode: string | null;
  startedAt: string;
  finishedAt: string | null;
  duration: number | null;
  nodeCount: number | null;
  successNodes: number | null;
  errorNodes: number | null;
  data: string | null;
  error: string | null;
}

export interface ExecutionsResponse {
  executions: WorkflowExecution[];
  count: number;
}

export interface ExecutionStats {
  period: string;
  totalExecutions: number;
  successExecutions: number;
  errorExecutions: number;
  runningExecutions: number;
  successRate: number;
  avgDuration: number;
  maxDuration: number;
  minDuration: number;
  executionsOverTime: Array<{
    time: string;
    success: number;
    error: number;
    total: number;
  }>;
}

export interface WorkflowMetrics {
  id: string;
  workflowId: string;
  workflowName: string | null;
  date: string;
  executionCount: number | null;
  successCount: number | null;
  errorCount: number | null;
  avgDuration: number | null;
  maxDuration: number | null;
  minDuration: number | null;
  totalDuration: number | null;
}

export interface MonitoringStatus {
  monitoring: 'running' | 'stopped';
  connectedClients: number;
  uptime: number;
  lastUpdate: string;
}