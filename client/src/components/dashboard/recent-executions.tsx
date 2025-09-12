import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Clock, CheckCircle, XCircle, PlayCircle, Eye } from "lucide-react";
import type { ExecutionsResponse } from "@/types/api";

export default function RecentExecutions() {
  const { data: executions, isLoading } = useQuery<ExecutionsResponse>({
    queryKey: ['/api/executions'],
    refetchInterval: 10000, // Refresh every 10 seconds for real-time updates
  });

  if (isLoading) {
    return (
      <Card data-testid="card-recent-executions">
        <CardHeader>
          <CardTitle>Recent Workflow Executions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="animate-pulse space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-16 bg-muted rounded" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'success':
        return <CheckCircle className="h-4 w-4 text-green-600" />;
      case 'error':
        return <XCircle className="h-4 w-4 text-red-600" />;
      case 'running':
        return <PlayCircle className="h-4 w-4 text-blue-600" />;
      default:
        return <Clock className="h-4 w-4 text-gray-600" />;
    }
  };

  const getStatusBadge = (status: string) => {
    const variants = {
      success: 'bg-green-100 text-green-800 border-green-200',
      error: 'bg-red-100 text-red-800 border-red-200',
      running: 'bg-blue-100 text-blue-800 border-blue-200',
    };
    
    return (
      <Badge 
        variant="outline" 
        className={variants[status as keyof typeof variants] || 'bg-gray-100 text-gray-800'}
        data-testid={`badge-status-${status}`}
      >
        {status.charAt(0).toUpperCase() + status.slice(1)}
      </Badge>
    );
  };

  const formatDuration = (duration: number | null) => {
    if (!duration) return 'N/A';
    const seconds = Math.floor(duration / 1000);
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    
    if (minutes > 0) {
      return `${minutes}m ${remainingSeconds}s`;
    }
    return `${remainingSeconds}s`;
  };

  const formatTimestamp = (timestamp: string) => {
    return new Date(timestamp).toLocaleString();
  };

  return (
    <Card data-testid="card-recent-executions">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Clock className="h-5 w-5 text-accent" />
          Recent Workflow Executions
        </CardTitle>
        <CardDescription>
          Latest workflow execution activity from n8n
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!executions?.executions?.length ? (
          <div className="text-center py-8 text-muted-foreground" data-testid="text-no-executions">
            <PlayCircle className="h-12 w-12 mx-auto mb-4 opacity-50" />
            <p>No workflow executions found</p>
            <p className="text-sm">Execute a workflow in n8n to see activity here</p>
          </div>
        ) : (
          <div className="space-y-3" data-testid="list-executions">
            {executions.executions.slice(0, 10).map((execution) => (
              <div 
                key={execution.id} 
                className="flex items-center justify-between p-3 bg-muted/50 rounded-lg border"
                data-testid={`execution-${execution.id}`}
              >
                <div className="flex items-center gap-3 flex-1">
                  {getStatusIcon(execution.status)}
                  
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <h4 className="font-medium text-sm truncate" data-testid={`execution-name-${execution.id}`}>
                        {execution.workflowName || 'Unnamed Workflow'}
                      </h4>
                      {getStatusBadge(execution.status)}
                    </div>
                    
                    <div className="flex items-center gap-4 text-xs text-muted-foreground">
                      <span data-testid={`execution-started-${execution.id}`}>
                        Started: {formatTimestamp(execution.startedAt)}
                      </span>
                      
                      {execution.duration && (
                        <span data-testid={`execution-duration-${execution.id}`}>
                          Duration: {formatDuration(execution.duration)}
                        </span>
                      )}
                      
                      {execution.nodeCount && (
                        <span data-testid={`execution-nodes-${execution.id}`}>
                          Nodes: {execution.nodeCount}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="text-right text-xs text-muted-foreground">
                    <div data-testid={`execution-workflow-id-${execution.id}`}>
                      ID: {execution.n8nExecutionId.slice(0, 8)}...
                    </div>
                    <div>
                      Mode: {execution.mode || 'manual'}
                    </div>
                  </div>
                  
                  <Button 
                    variant="ghost" 
                    size="sm"
                    className="h-8 w-8 p-0"
                    data-testid={`button-view-execution-${execution.id}`}
                  >
                    <Eye className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
            
            {executions.executions.length > 10 && (
              <div className="text-center pt-2">
                <Button variant="outline" size="sm" data-testid="button-view-all-executions">
                  View All Executions ({executions.count} total)
                </Button>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}