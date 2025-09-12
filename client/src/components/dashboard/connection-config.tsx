import { useState } from "react";

interface ConnectionConfigProps {
  status?: {
    n8n?: {
      url: string;
      status: string;
      hasApiKey: boolean;
    };
  };
}

export default function ConnectionConfig({ status }: ConnectionConfigProps) {
  const [showApiKey, setShowApiKey] = useState(false);

  const connectionStatus = status?.n8n?.status || 'disconnected';
  const isConnected = connectionStatus === 'connected';

  return (
    <div className="bg-card p-6 rounded-lg border border-border" data-testid="connection-config">
      <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
        <i className="fas fa-plug text-primary"></i>
        N8N Connection Details
      </h3>
      
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium mb-2" data-testid="label-url">N8N Instance URL</label>
          <div className="flex items-center gap-2">
            <input 
              type="url" 
              value={status?.n8n?.url || "https://alsenosy.app.n8n.cloud"} 
              className="flex-1 px-3 py-2 border border-input rounded-md bg-background" 
              readOnly
              data-testid="input-n8n-url"
            />
            <div 
              className={`w-3 h-3 rounded-full ${isConnected ? 'bg-accent' : 'bg-destructive'}`} 
              title={isConnected ? 'Connected' : 'Disconnected'}
              data-testid="connection-indicator-dot"
            ></div>
          </div>
        </div>
        
        <div>
          <label className="block text-sm font-medium mb-2" data-testid="label-api-key">API Key</label>
          <div className="flex items-center gap-2">
            <input 
              type={showApiKey ? "text" : "password"} 
              value={status?.n8n?.hasApiKey ? "••••••••••••••••••••••••••••••••" : "Not configured"} 
              className="flex-1 px-3 py-2 border border-input rounded-md bg-background" 
              readOnly
              data-testid="input-api-key"
            />
            <button 
              className="px-3 py-2 text-sm bg-secondary text-secondary-foreground rounded-md hover:bg-opacity-80"
              onClick={() => setShowApiKey(!showApiKey)}
              data-testid="button-toggle-api-key"
            >
              <i className={`fas ${showApiKey ? 'fa-eye-slash' : 'fa-eye'}`}></i>
            </button>
          </div>
        </div>

        <div className="bg-muted p-4 rounded-md" data-testid="connection-test-results">
          <h4 className="font-medium mb-2">Connection Test Results</h4>
          <div className="space-y-2 text-sm">
            <div className="flex items-center gap-2">
              <i className={`fas ${isConnected ? 'fa-check-circle text-accent' : 'fa-times-circle text-destructive'}`}></i>
              <span data-testid="auth-status">
                API Authentication: {isConnected ? 'Success' : 'Failed'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <i className={`fas ${isConnected ? 'fa-check-circle text-accent' : 'fa-times-circle text-destructive'}`}></i>
              <span data-testid="workflow-access">
                Workflow Access: {isConnected ? 'Verified' : 'Unavailable'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <i className={`fas ${isConnected ? 'fa-check-circle text-accent' : 'fa-times-circle text-destructive'}`}></i>
              <span data-testid="node-metadata">
                Node Metadata: {isConnected ? 'Synchronized' : 'Pending'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
