import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Activity, Play, Square, Eye, TrendingUp } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { MonitoringStatus, ExecutionStats, WorkflowExecution } from "@/types/api";

export default function ExecutionMonitor() {
  const [wsConnected, setWsConnected] = useState(false);
  const [realtimeExecutions, setRealtimeExecutions] = useState<WorkflowExecution[]>([]);

  // Query monitoring status
  const { data: monitoringStatus } = useQuery<MonitoringStatus>({
    queryKey: ['/api/monitoring/status'],
    refetchInterval: 5000, // Check every 5 seconds
  });

  // Query execution stats  
  const { data: execStats } = useQuery<ExecutionStats>({
    queryKey: ['/api/executions/stats/day'],
    refetchInterval: 30000, // Refresh every 30 seconds
  });

  // Start monitoring mutation
  const startMonitoring = useMutation({
    mutationFn: () => fetch('/api/monitoring/start', { method: 'POST' }).then(res => res.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/monitoring/status'] });
    },
  });

  // Stop monitoring mutation
  const stopMonitoring = useMutation({
    mutationFn: () => fetch('/api/monitoring/stop', { method: 'POST' }).then(res => res.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/monitoring/status'] });
    },
  });

  // WebSocket connection for real-time updates
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/workflow-monitoring`;
    
    let ws: WebSocket | null = null;
    
    const connectWebSocket = () => {
      try {
        ws = new WebSocket(wsUrl);
        
        ws.onopen = () => {
          setWsConnected(true);
          console.log('Connected to workflow monitoring WebSocket');
        };
        
        ws.onmessage = (event) => {
          try {
            const update = JSON.parse(event.data);
            
            if (update.type === 'execution_started' || update.type === 'execution_completed' || update.type === 'execution_failed') {
              // Invalidate queries to refresh data
              queryClient.invalidateQueries({ queryKey: ['/api/executions'] });
              queryClient.invalidateQueries({ queryKey: ['/api/executions/stats/day'] });
            }
          } catch (error) {
            console.error('Error parsing WebSocket message:', error);
          }
        };
        
        ws.onclose = () => {
          setWsConnected(false);
          console.log('WebSocket connection closed, attempting to reconnect...');
          setTimeout(connectWebSocket, 3000); // Reconnect after 3 seconds
        };
        
        ws.onerror = (error) => {
          console.error('WebSocket error:', error);
          setWsConnected(false);
        };
      } catch (error) {
        console.error('Failed to connect WebSocket:', error);
        setTimeout(connectWebSocket, 3000);
      }
    };

    connectWebSocket();

    return () => {
      if (ws) {
        ws.close();
      }
    };
  }, []);

  const isMonitoring = monitoringStatus?.monitoring === 'running';
  const connectedClients = monitoringStatus?.connectedClients || 0;

  return (
    <div className="space-y-6" data-testid="execution-monitor">
      {/* Monitoring Control Panel */}
      <Card data-testid="card-monitoring-control">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-accent" />
            Real-time Execution Monitoring
          </CardTitle>
          <CardDescription>
            Monitor n8n workflow executions in real-time with WebSocket updates
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <div className={`w-3 h-3 rounded-full ${isMonitoring ? 'bg-green-500' : 'bg-gray-400'}`} />
                <span className="text-sm font-medium">
                  Status: {isMonitoring ? 'Monitoring Active' : 'Monitoring Stopped'}
                </span>
              </div>
              
              <div className="flex items-center gap-2">
                <div className={`w-3 h-3 rounded-full ${wsConnected ? 'bg-blue-500' : 'bg-gray-400'}`} />
                <span className="text-sm font-medium">
                  WebSocket: {wsConnected ? 'Connected' : 'Disconnected'}
                </span>
              </div>

              <Badge variant="outline" data-testid="badge-connected-clients">
                {connectedClients} Client{connectedClients !== 1 ? 's' : ''} Connected
              </Badge>
            </div>

            <div className="flex gap-2">
              {!isMonitoring ? (
                <Button 
                  onClick={() => startMonitoring.mutate()}
                  disabled={startMonitoring.isPending}
                  size="sm"
                  data-testid="button-start-monitoring"
                >
                  <Play className="h-4 w-4 mr-2" />
                  Start Monitoring
                </Button>
              ) : (
                <Button 
                  onClick={() => stopMonitoring.mutate()}
                  disabled={stopMonitoring.isPending}
                  variant="outline"
                  size="sm"
                  data-testid="button-stop-monitoring"
                >
                  <Square className="h-4 w-4 mr-2" />
                  Stop Monitoring
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Execution Statistics */}
      {execStats && (
        <Card data-testid="card-execution-stats">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-accent" />
              Execution Statistics (Last 24 Hours)
            </CardTitle>
            <CardDescription>
              Overview of workflow execution performance and success rates
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
              <div className="text-center">
                <div className="text-2xl font-bold text-foreground" data-testid="stat-total-executions">
                  {execStats.totalExecutions}
                </div>
                <div className="text-sm text-muted-foreground">Total Executions</div>
              </div>
              
              <div className="text-center">
                <div className="text-2xl font-bold text-green-600" data-testid="stat-success-executions">
                  {execStats.successExecutions}
                </div>
                <div className="text-sm text-muted-foreground">Successful</div>
              </div>
              
              <div className="text-center">
                <div className="text-2xl font-bold text-red-600" data-testid="stat-error-executions">
                  {execStats.errorExecutions}
                </div>
                <div className="text-sm text-muted-foreground">Failed</div>
              </div>
              
              <div className="text-center">
                <div className="text-2xl font-bold text-blue-600" data-testid="stat-running-executions">
                  {execStats.runningExecutions}
                </div>
                <div className="text-sm text-muted-foreground">Running</div>
              </div>
            </div>

            {/* Success Rate Progress Bar */}
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span>Success Rate</span>
                <span className="font-medium" data-testid="text-success-rate">
                  {execStats.successRate.toFixed(1)}%
                </span>
              </div>
              <Progress 
                value={execStats.successRate} 
                className="h-2" 
                data-testid="progress-success-rate"
              />
            </div>

            {/* Performance Metrics */}
            <div className="grid grid-cols-3 gap-4 mt-6 pt-4 border-t">
              <div className="text-center">
                <div className="text-lg font-semibold" data-testid="stat-avg-duration">
                  {execStats.avgDuration > 0 ? `${(execStats.avgDuration / 1000).toFixed(1)}s` : 'N/A'}
                </div>
                <div className="text-xs text-muted-foreground">Avg Duration</div>
              </div>
              
              <div className="text-center">
                <div className="text-lg font-semibold" data-testid="stat-max-duration">
                  {execStats.maxDuration > 0 ? `${(execStats.maxDuration / 1000).toFixed(1)}s` : 'N/A'}
                </div>
                <div className="text-xs text-muted-foreground">Max Duration</div>
              </div>
              
              <div className="text-center">
                <div className="text-lg font-semibold" data-testid="stat-min-duration">
                  {execStats.minDuration > 0 ? `${(execStats.minDuration / 1000).toFixed(1)}s` : 'N/A'}
                </div>
                <div className="text-xs text-muted-foreground">Min Duration</div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}