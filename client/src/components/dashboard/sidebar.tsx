export default function Sidebar() {
  return (
    <aside className="w-64 bg-card border-r border-border flex flex-col" data-testid="sidebar">
      <div className="p-6 border-b border-border">
        <div className="flex items-center gap-3" data-testid="sidebar-header">
          <div className="w-10 h-10 bg-primary rounded-lg flex items-center justify-center">
            <i className="fas fa-network-wired text-primary-foreground text-lg"></i>
          </div>
          <div>
            <h1 className="font-bold text-lg" data-testid="app-title">N8N MCP</h1>
            <p className="text-sm text-muted-foreground" data-testid="app-version">v2.8.0</p>
          </div>
        </div>
      </div>

      <nav className="flex-1 p-4 space-y-2" data-testid="sidebar-nav">
        <a href="#" className="flex items-center gap-3 px-3 py-2 rounded-md bg-primary text-primary-foreground" data-testid="nav-dashboard">
          <i className="fas fa-tachometer-alt"></i>
          <span>Dashboard</span>
        </a>
        <a href="#" className="flex items-center gap-3 px-3 py-2 rounded-md text-muted-foreground hover:bg-muted" data-testid="nav-configuration">
          <i className="fas fa-cog"></i>
          <span>Configuration</span>
        </a>
        <a href="#" className="flex items-center gap-3 px-3 py-2 rounded-md text-muted-foreground hover:bg-muted" data-testid="nav-node-library">
          <i className="fas fa-puzzle-piece"></i>
          <span>Node Library</span>
        </a>
        <a href="#" className="flex items-center gap-3 px-3 py-2 rounded-md text-muted-foreground hover:bg-muted" data-testid="nav-mcp-tools">
          <i className="fas fa-tools"></i>
          <span>MCP Tools</span>
        </a>
        <a href="#" className="flex items-center gap-3 px-3 py-2 rounded-md text-muted-foreground hover:bg-muted" data-testid="nav-documentation">
          <i className="fas fa-book"></i>
          <span>Documentation</span>
        </a>
        <a href="#" className="flex items-center gap-3 px-3 py-2 rounded-md text-muted-foreground hover:bg-muted" data-testid="nav-analytics">
          <i className="fas fa-chart-line"></i>
          <span>Analytics</span>
        </a>
      </nav>

      <div className="p-4 border-t border-border" data-testid="sidebar-footer">
        <div className="flex items-center gap-2 text-sm">
          <div className="w-2 h-2 bg-accent rounded-full" data-testid="connection-indicator"></div>
          <span className="text-muted-foreground" data-testid="connection-status">Connected to alsenosy.app.n8n.cloud</span>
        </div>
      </div>
    </aside>
  );
}
