import { useQuery } from "@tanstack/react-query";
import Sidebar from "@/components/dashboard/sidebar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Settings, Database, Wifi, Key } from "lucide-react";
import type { StatusResponse } from "@/types/api";

export default function Configuration() {
  const { data: status, isLoading } = useQuery<StatusResponse>({
    queryKey: ['/api/status'],
    refetchInterval: 30000,
  });

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-background" data-testid="configuration-container">
      <Sidebar />
      
      <main className="flex-1 flex flex-col overflow-hidden">
        <header className="bg-card border-b border-border px-6 py-4" data-testid="configuration-header">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold" data-testid="header-title">Configuration</h2>
              <p className="text-muted-foreground" data-testid="header-subtitle">Manage MCP server settings and connections</p>
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-auto p-6" data-testid="configuration-content">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            
            {/* N8n Connection Settings */}
            <Card data-testid="card-n8n-config">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Wifi className="h-5 w-5 text-accent" />
                  N8n Connection
                </CardTitle>
                <CardDescription>
                  Configure connection to your n8n instance
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="n8n-url">N8n Instance URL</Label>
                  <Input 
                    id="n8n-url" 
                    defaultValue={status?.n8n?.url || 'https://alsenosy.app.n8n.cloud'}
                    placeholder="https://your-n8n-instance.com"
                    data-testid="input-n8n-url"
                  />
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="n8n-api-key">API Key</Label>
                  <Input 
                    id="n8n-api-key" 
                    type="password"
                    placeholder="Enter your n8n API key"
                    data-testid="input-n8n-key"
                  />
                </div>
                
                <div className="flex items-center gap-2">
                  <Badge 
                    variant={status?.n8n?.status === 'connected' ? 'default' : 'destructive'}
                    data-testid="badge-n8n-status"
                  >
                    {status?.n8n?.status === 'connected' ? 'Connected' : 'Disconnected'}
                  </Badge>
                  <Button size="sm" data-testid="button-test-connection">
                    Test Connection
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Server Settings */}
            <Card data-testid="card-server-config">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Settings className="h-5 w-5 text-accent" />
                  Server Settings
                </CardTitle>
                <CardDescription>
                  MCP server configuration and runtime settings
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="server-mode">Server Mode</Label>
                  <Input 
                    id="server-mode" 
                    defaultValue={status?.server?.mode?.toUpperCase() || 'STDIO'}
                    disabled
                    data-testid="input-server-mode"
                  />
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="server-port">Port</Label>
                  <Input 
                    id="server-port" 
                    defaultValue={status?.server?.port?.toString() || '5000'}
                    placeholder="5000"
                    data-testid="input-server-port"
                  />
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="server-version">Version</Label>
                  <Input 
                    id="server-version" 
                    defaultValue={status?.server?.version || '2.8.0'}
                    disabled
                    data-testid="input-server-version"
                  />
                </div>
              </CardContent>
            </Card>

            {/* Database Configuration */}
            <Card data-testid="card-database-config">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Database className="h-5 w-5 text-accent" />
                  Database Configuration
                </CardTitle>
                <CardDescription>
                  Database connection and storage settings
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <Label className="text-sm">Node Count</Label>
                    <div className="text-lg font-semibold" data-testid="text-node-count">
                      {status?.database?.nodeCount || 0}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-sm">Tools Count</Label>
                    <div className="text-lg font-semibold" data-testid="text-tools-count">
                      {status?.database?.toolCount || 0}
                    </div>
                  </div>
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="db-size">Database Size</Label>
                  <Input 
                    id="db-size" 
                    defaultValue={status?.database?.size || 'Unknown'}
                    disabled
                    data-testid="input-db-size"
                  />
                </div>
                
                <Button variant="outline" size="sm" data-testid="button-refresh-db">
                  Refresh Database Stats
                </Button>
              </CardContent>
            </Card>

            {/* Security Settings */}
            <Card data-testid="card-security-config">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Key className="h-5 w-5 text-accent" />
                  Security Settings
                </CardTitle>
                <CardDescription>
                  Authentication and security configuration
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="session-secret">Session Secret</Label>
                  <Input 
                    id="session-secret" 
                    type="password"
                    placeholder="Enter session secret"
                    data-testid="input-session-secret"
                  />
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="api-auth">API Authentication</Label>
                  <Input 
                    id="api-auth" 
                    placeholder="Bearer token or API key"
                    data-testid="input-api-auth"
                  />
                </div>
                
                <div className="flex gap-2">
                  <Button size="sm" data-testid="button-generate-key">
                    Generate New Key
                  </Button>
                  <Button size="sm" variant="outline" data-testid="button-rotate-secret">
                    Rotate Secret
                  </Button>
                </div>
              </CardContent>
            </Card>

          </div>
        </div>
      </main>
    </div>
  );
}