import { useQuery } from "@tanstack/react-query";
import Sidebar from "@/components/dashboard/sidebar";
import StatusCards from "@/components/dashboard/status-cards";
import ConnectionConfig from "@/components/dashboard/connection-config";
import ServerEndpoints from "@/components/dashboard/server-endpoints";
import McpTools from "@/components/dashboard/mcp-tools";
import RecentActivity from "@/components/dashboard/recent-activity";
import SystemInfo from "@/components/dashboard/system-info";
import ExecutionMonitor from "@/components/dashboard/execution-monitor";
import RecentExecutions from "@/components/dashboard/recent-executions";
import type { StatusResponse, ActivitiesResponse } from "@/types/api";

export default function Dashboard() {
  const { data: status, isLoading } = useQuery<StatusResponse>({
    queryKey: ['/api/status'],
    refetchInterval: 30000, // Refresh every 30 seconds
  });

  const { data: activities } = useQuery<ActivitiesResponse>({
    queryKey: ['/api/activity'],
    refetchInterval: 60000, // Refresh every minute
  });

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-background" data-testid="dashboard-container">
      <Sidebar />
      
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <header className="bg-card border-b border-border px-6 py-4" data-testid="dashboard-header">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold" data-testid="header-title">MCP Server Dashboard</h2>
              <p className="text-muted-foreground" data-testid="header-subtitle">Model Context Protocol server for N8N integration</p>
            </div>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 bg-accent rounded-full animate-pulse" data-testid="status-indicator"></div>
                <span className="text-sm font-medium text-accent" data-testid="status-text">
                  {status?.server?.mode?.toUpperCase() || 'STDIO'} Mode Active
                </span>
              </div>
              <button 
                className="px-4 py-2 bg-primary text-primary-foreground rounded-md hover:opacity-90"
                data-testid="button-start-http"
              >
                <i className="fas fa-play mr-2"></i>Start HTTP Mode
              </button>
            </div>
          </div>
        </header>

        {/* Dashboard Content */}
        <div className="flex-1 overflow-auto p-6" data-testid="dashboard-content">
          <StatusCards status={status} />
          
          {/* Execution Monitoring Section */}
          <div className="mt-6">
            <ExecutionMonitor />
          </div>
          
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
            <RecentExecutions />
            <ConnectionConfig status={status} />
            <ServerEndpoints />
            <McpTools />
            <RecentActivity activities={activities?.activities} />
            <SystemInfo status={status} />
          </div>

          {/* Configuration Instructions */}
          <div className="mt-6 bg-card p-6 rounded-lg border border-border" data-testid="configuration-section">
            <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <i className="fas fa-cogs text-primary"></i>
              Claude Desktop Configuration
            </h3>
            
            <p className="text-muted-foreground mb-4" data-testid="config-description">
              Add this configuration to your Claude Desktop MCP settings:
            </p>
            
            <div className="bg-gray-900 p-4 rounded-lg overflow-x-auto" data-testid="config-code-block">
              <pre className="text-sm text-gray-100 font-mono"><code>{`{
  "mcpServers": {
    "n8n-mcp": {
      "command": "node",
      "args": ["/path/to/n8n-mcp/dist/server/mcp/index.js"],
      "env": {
        "N8N_API_URL": "${status?.n8n?.url || 'https://alsenosy.app.n8n.cloud'}",
        "N8N_API_KEY": "your-api-key-here",
        "LOG_LEVEL": "error",
        "DISABLE_CONSOLE_OUTPUT": "true"
      }
    }
  }
}`}</code></pre>
            </div>
            
            <div className="mt-4 p-4 bg-yellow-50 border border-yellow-200 rounded-md" data-testid="security-warning">
              <div className="flex items-start gap-2">
                <i className="fas fa-exclamation-triangle text-yellow-600 mt-0.5"></i>
                <div>
                  <h4 className="font-medium text-yellow-800">Security Reminder</h4>
                  <p className="text-sm text-yellow-700 mt-1">
                    Never edit production workflows directly via AI. Always duplicate, test in development, 
                    take backups, and validate before deploying to production environments.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
