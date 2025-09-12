import { useQuery } from "@tanstack/react-query";
import Sidebar from "@/components/dashboard/sidebar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TrendingUp, TrendingDown, Activity, Clock, BarChart3, PieChart } from "lucide-react";
import type { ExecutionStats, MonitoringStatus } from "@/types/api";

export default function Analytics() {
  const { data: dayStats } = useQuery<ExecutionStats>({
    queryKey: ['/api/executions/stats/day'],
    refetchInterval: 30000,
  });

  const { data: weekStats } = useQuery<ExecutionStats>({
    queryKey: ['/api/executions/stats/week'],
    refetchInterval: 60000,
  });

  const { data: monthStats } = useQuery<ExecutionStats>({
    queryKey: ['/api/executions/stats/month'], 
    refetchInterval: 300000,
  });

  const { data: monitoringStatus } = useQuery<MonitoringStatus>({
    queryKey: ['/api/monitoring/status'],
    refetchInterval: 10000,
  });

  const formatDuration = (duration: number) => {
    if (duration < 1000) return `${duration}ms`;
    if (duration < 60000) return `${(duration / 1000).toFixed(1)}s`;
    return `${(duration / 60000).toFixed(1)}m`;
  };

  const formatUptime = (uptime: number) => {
    const hours = Math.floor(uptime / 3600);
    const minutes = Math.floor((uptime % 3600) / 60);
    return `${hours}h ${minutes}m`;
  };

  const getSuccessRateColor = (rate: number) => {
    if (rate >= 95) return "text-green-600";
    if (rate >= 80) return "text-yellow-600";
    return "text-red-600";
  };

  const getSuccessRateBadgeColor = (rate: number) => {
    if (rate >= 95) return "bg-green-100 text-green-800 border-green-200";
    if (rate >= 80) return "bg-yellow-100 text-yellow-800 border-yellow-200";
    return "bg-red-100 text-red-800 border-red-200";
  };

  return (
    <div className="flex h-screen bg-background" data-testid="analytics-container">
      <Sidebar />
      
      <main className="flex-1 flex flex-col overflow-hidden">
        <header className="bg-card border-b border-border px-6 py-4" data-testid="analytics-header">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold" data-testid="header-title">Analytics</h2>
              <p className="text-muted-foreground" data-testid="header-subtitle">
                Workflow execution analytics and performance metrics
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Select defaultValue="day">
                <SelectTrigger className="w-32" data-testid="select-time-period">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="day">Last 24h</SelectItem>
                  <SelectItem value="week">Last 7d</SelectItem>
                  <SelectItem value="month">Last 30d</SelectItem>
                </SelectContent>
              </Select>
              <Button variant="outline" size="sm" data-testid="button-export">
                Export Data
              </Button>
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-auto p-6" data-testid="analytics-content">
          
          {/* System Status Overview */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
            <Card data-testid="card-monitoring-status">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Monitoring</p>
                    <Badge 
                      variant="outline"
                      className={monitoringStatus?.monitoring === 'running' ? 'bg-green-100 text-green-800 border-green-200' : 'bg-red-100 text-red-800 border-red-200'}
                    >
                      {monitoringStatus?.monitoring === 'running' ? 'Active' : 'Stopped'}
                    </Badge>
                  </div>
                  <Activity className={`h-8 w-8 ${monitoringStatus?.monitoring === 'running' ? 'text-green-600' : 'text-red-600'}`} />
                </div>
              </CardContent>
            </Card>

            <Card data-testid="card-connected-clients">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Connected Clients</p>
                    <p className="text-2xl font-bold">{monitoringStatus?.connectedClients || 0}</p>
                  </div>
                  <BarChart3 className="h-8 w-8 text-blue-600" />
                </div>
              </CardContent>
            </Card>

            <Card data-testid="card-uptime">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">System Uptime</p>
                    <p className="text-lg font-semibold">{formatUptime(monitoringStatus?.uptime || 0)}</p>
                  </div>
                  <Clock className="h-8 w-8 text-green-600" />
                </div>
              </CardContent>
            </Card>

            <Card data-testid="card-success-rate">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Success Rate (24h)</p>
                    <p className={`text-2xl font-bold ${getSuccessRateColor(dayStats?.successRate || 0)}`}>
                      {dayStats?.successRate?.toFixed(1) || '0.0'}%
                    </p>
                  </div>
                  <TrendingUp className={`h-8 w-8 ${getSuccessRateColor(dayStats?.successRate || 0)}`} />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Period Comparison */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            
            {/* Last 24 Hours */}
            <Card data-testid="card-day-stats">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BarChart3 className="h-5 w-5 text-accent" />
                  Last 24 Hours
                </CardTitle>
                <CardDescription>Execution statistics for the past day</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="text-center">
                    <div className="text-2xl font-bold" data-testid="day-total-executions">
                      {dayStats?.totalExecutions || 0}
                    </div>
                    <div className="text-sm text-muted-foreground">Total</div>
                  </div>
                  <div className="text-center">
                    <div className="text-2xl font-bold text-green-600" data-testid="day-success-executions">
                      {dayStats?.successExecutions || 0}
                    </div>
                    <div className="text-sm text-muted-foreground">Success</div>
                  </div>
                </div>
                
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>Average Duration:</span>
                    <span className="font-medium">{formatDuration(dayStats?.avgDuration || 0)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>Max Duration:</span>
                    <span className="font-medium">{formatDuration(dayStats?.maxDuration || 0)}</span>
                  </div>
                </div>
                
                <Badge 
                  variant="outline" 
                  className={getSuccessRateBadgeColor(dayStats?.successRate || 0)}
                  data-testid="day-success-rate-badge"
                >
                  {dayStats?.successRate?.toFixed(1) || '0.0'}% Success Rate
                </Badge>
              </CardContent>
            </Card>

            {/* Last 7 Days */}
            <Card data-testid="card-week-stats">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <TrendingUp className="h-5 w-5 text-accent" />
                  Last 7 Days
                </CardTitle>
                <CardDescription>Weekly execution performance</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="text-center">
                    <div className="text-2xl font-bold" data-testid="week-total-executions">
                      {weekStats?.totalExecutions || 0}
                    </div>
                    <div className="text-sm text-muted-foreground">Total</div>
                  </div>
                  <div className="text-center">
                    <div className="text-2xl font-bold text-green-600" data-testid="week-success-executions">
                      {weekStats?.successExecutions || 0}
                    </div>
                    <div className="text-sm text-muted-foreground">Success</div>
                  </div>
                </div>
                
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>Average Duration:</span>
                    <span className="font-medium">{formatDuration(weekStats?.avgDuration || 0)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>Max Duration:</span>
                    <span className="font-medium">{formatDuration(weekStats?.maxDuration || 0)}</span>
                  </div>
                </div>
                
                <Badge 
                  variant="outline" 
                  className={getSuccessRateBadgeColor(weekStats?.successRate || 0)}
                  data-testid="week-success-rate-badge"
                >
                  {weekStats?.successRate?.toFixed(1) || '0.0'}% Success Rate
                </Badge>
              </CardContent>
            </Card>

            {/* Last 30 Days */}
            <Card data-testid="card-month-stats">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <PieChart className="h-5 w-5 text-accent" />
                  Last 30 Days
                </CardTitle>
                <CardDescription>Monthly performance overview</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="text-center">
                    <div className="text-2xl font-bold" data-testid="month-total-executions">
                      {monthStats?.totalExecutions || 0}
                    </div>
                    <div className="text-sm text-muted-foreground">Total</div>
                  </div>
                  <div className="text-center">
                    <div className="text-2xl font-bold text-green-600" data-testid="month-success-executions">
                      {monthStats?.successExecutions || 0}
                    </div>
                    <div className="text-sm text-muted-foreground">Success</div>
                  </div>
                </div>
                
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>Average Duration:</span>
                    <span className="font-medium">{formatDuration(monthStats?.avgDuration || 0)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span>Max Duration:</span>
                    <span className="font-medium">{formatDuration(monthStats?.maxDuration || 0)}</span>
                  </div>
                </div>
                
                <Badge 
                  variant="outline" 
                  className={getSuccessRateBadgeColor(monthStats?.successRate || 0)}
                  data-testid="month-success-rate-badge"
                >
                  {monthStats?.successRate?.toFixed(1) || '0.0'}% Success Rate
                </Badge>
              </CardContent>
            </Card>

          </div>

          {/* Performance Insights */}
          <Card data-testid="card-performance-insights">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-accent" />
                Performance Insights
              </CardTitle>
              <CardDescription>Key performance indicators and trends</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <div className="text-center">
                  <div className="text-3xl font-bold text-blue-600" data-testid="insight-total-executions">
                    {(dayStats?.totalExecutions || 0) + (weekStats?.totalExecutions || 0) + (monthStats?.totalExecutions || 0)}
                  </div>
                  <div className="text-sm text-muted-foreground">Total Executions</div>
                  <div className="text-xs text-muted-foreground">All time</div>
                </div>
                
                <div className="text-center">
                  <div className="text-3xl font-bold text-green-600" data-testid="insight-best-success-rate">
                    {Math.max(dayStats?.successRate || 0, weekStats?.successRate || 0, monthStats?.successRate || 0).toFixed(1)}%
                  </div>
                  <div className="text-sm text-muted-foreground">Best Success Rate</div>
                  <div className="text-xs text-muted-foreground">Peak performance</div>
                </div>
                
                <div className="text-center">
                  <div className="text-3xl font-bold text-purple-600" data-testid="insight-fastest-execution">
                    {formatDuration(Math.min(dayStats?.minDuration || Infinity, weekStats?.minDuration || Infinity, monthStats?.minDuration || Infinity) || 0)}
                  </div>
                  <div className="text-sm text-muted-foreground">Fastest Execution</div>
                  <div className="text-xs text-muted-foreground">Best time</div>
                </div>
                
                <div className="text-center">
                  <div className="text-3xl font-bold text-orange-600" data-testid="insight-average-per-day">
                    {((monthStats?.totalExecutions || 0) / 30).toFixed(1)}
                  </div>
                  <div className="text-sm text-muted-foreground">Avg per Day</div>
                  <div className="text-xs text-muted-foreground">30-day average</div>
                </div>
              </div>
            </CardContent>
          </Card>

        </div>
      </main>
    </div>
  );
}