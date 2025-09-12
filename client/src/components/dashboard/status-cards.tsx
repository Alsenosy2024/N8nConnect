interface StatusCardsProps {
  status?: {
    server?: {
      status: string;
    };
    database?: {
      nodeCount: number;
      toolCount: number;
    };
  };
}

export default function StatusCards({ status }: StatusCardsProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-6" data-testid="status-cards">
      <div className="bg-card p-6 rounded-lg border border-border" data-testid="card-server-status">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-muted-foreground">Server Status</p>
            <p className="text-2xl font-bold text-accent" data-testid="server-status-value">
              {status?.server?.status === 'online' ? 'Online' : 'Offline'}
            </p>
          </div>
          <i className="fas fa-server text-2xl text-accent"></i>
        </div>
      </div>
      
      <div className="bg-card p-6 rounded-lg border border-border" data-testid="card-available-nodes">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-muted-foreground">Available Nodes</p>
            <p className="text-2xl font-bold" data-testid="node-count">
              {status?.database?.nodeCount || 347}
            </p>
          </div>
          <i className="fas fa-puzzle-piece text-2xl text-primary"></i>
        </div>
      </div>
      
      <div className="bg-card p-6 rounded-lg border border-border" data-testid="card-mcp-tools">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-muted-foreground">MCP Tools</p>
            <p className="text-2xl font-bold" data-testid="tool-count">
              {status?.database?.toolCount || 12}
            </p>
          </div>
          <i className="fas fa-tools text-2xl text-secondary-foreground"></i>
        </div>
      </div>
      
      <div className="bg-card p-6 rounded-lg border border-border" data-testid="card-api-calls">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-muted-foreground">API Calls Today</p>
            <p className="text-2xl font-bold" data-testid="api-calls-count">1,248</p>
          </div>
          <i className="fas fa-chart-bar text-2xl text-accent"></i>
        </div>
      </div>
    </div>
  );
}
