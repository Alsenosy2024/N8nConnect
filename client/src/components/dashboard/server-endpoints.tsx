import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

export default function ServerEndpoints() {
  const [httpServerStarted, setHttpServerStarted] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const startHttpServer = useMutation({
    mutationFn: () => apiRequest('POST', '/api/mcp/start-http'),
    onSuccess: () => {
      setHttpServerStarted(true);
      toast({
        title: "HTTP Server Started",
        description: "MCP HTTP server is now running on port 3000",
      });
      queryClient.invalidateQueries({ queryKey: ['/api/status'] });
    },
    onError: (error) => {
      toast({
        title: "Failed to Start Server",
        description: error instanceof Error ? error.message : "Unknown error",
        variant: "destructive",
      });
    },
  });

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({
      title: "Copied to Clipboard",
      description: "Command copied successfully",
    });
  };

  return (
    <div className="bg-card p-6 rounded-lg border border-border" data-testid="server-endpoints">
      <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
        <i className="fas fa-link text-primary"></i>
        MCP Server Endpoints
      </h3>
      
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium mb-2" data-testid="label-stdio-mode">STDIO Mode (Claude Desktop)</label>
          <div 
            className="bg-muted p-3 rounded-md cursor-pointer hover:bg-opacity-80"
            onClick={() => copyToClipboard('node dist/server/mcp/index.js')}
            data-testid="code-stdio-command"
          >
            <code className="text-sm font-mono">node dist/server/mcp/index.js</code>
          </div>
          <p className="text-xs text-muted-foreground mt-1" data-testid="stdio-description">
            Use this command in Claude Desktop MCP configuration
          </p>
        </div>
        
        <div>
          <label className="block text-sm font-medium mb-2" data-testid="label-http-mode">HTTP Mode (ChatGPT MCP)</label>
          <div 
            className="bg-muted p-3 rounded-md cursor-pointer hover:bg-opacity-80"
            onClick={() => copyToClipboard('http://localhost:3000/mcp')}
            data-testid="code-http-endpoint"
          >
            <code className="text-sm font-mono">http://localhost:3000/mcp</code>
          </div>
          <p className="text-xs text-muted-foreground mt-1" data-testid="http-description">
            HTTP endpoint for remote MCP clients
          </p>
        </div>

        <div className="bg-blue-50 border border-blue-200 p-4 rounded-md" data-testid="chatgpt-setup-guide">
          <h4 className="font-medium text-blue-900 mb-2">
            <i className="fas fa-info-circle mr-1"></i>
            Quick Setup for ChatGPT
          </h4>
          <ol className="text-sm text-blue-800 space-y-1 ml-4">
            <li data-testid="setup-step-1">
              1. Run: <code className="bg-blue-100 px-1 rounded">npm run start:http</code>
            </li>
            <li data-testid="setup-step-2">
              2. Add MCP server: <code className="bg-blue-100 px-1 rounded">http://localhost:3000/mcp</code>
            </li>
            <li data-testid="setup-step-3">3. Test connection with any N8N workflow query</li>
          </ol>
          
          <button
            onClick={() => startHttpServer.mutate()}
            disabled={startHttpServer.isPending || httpServerStarted}
            className="mt-3 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
            data-testid="button-start-http-server"
          >
            {startHttpServer.isPending ? (
              <>
                <i className="fas fa-spinner fa-spin mr-2"></i>
                Starting...
              </>
            ) : httpServerStarted ? (
              <>
                <i className="fas fa-check mr-2"></i>
                HTTP Server Running
              </>
            ) : (
              <>
                <i className="fas fa-play mr-2"></i>
                Start HTTP Server
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
