import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { 
  PlayIcon, 
  CheckCircle2Icon, 
  XCircleIcon, 
  ClockIcon, 
  PlusIcon,
  RefreshCwIcon,
  EyeIcon,
  AlertCircleIcon,
  BarChart3Icon,
  ActivityIcon
} from "lucide-react";

// Type definitions for MCP entities
interface McpSession {
  id: string;
  userRequest: string;
  status: 'analyzing' | 'planning' | 'building' | 'validating' | 'deploying' | 'completed' | 'failed';
  currentStep: number;
  totalSteps: number;
  workflowId?: string;
  workflowName?: string;
  startedAt: string;
  completedAt?: string;
  metadata?: string;
}

interface McpTimelineStep {
  id: string;
  sessionId: string;
  stepNumber: number;
  stepName: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  startedAt?: string;
  completedAt?: string;
  duration?: number;
  input?: string;
  output?: string;
  error?: string;
  notes?: string;
}

interface SessionStats {
  totalSessions: number;
  activeSessions: number;
  completedSessions: number;
  failedSessions: number;
  avgCompletionTime: number;
}

export default function McpDashboard() {
  const [selectedSession, setSelectedSession] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [newRequest, setNewRequest] = useState('');
  const { toast } = useToast();

  // Fetch all sessions with optional status filtering
  const { data: sessions = [], isLoading: sessionsLoading, refetch: refetchSessions } = useQuery({
    queryKey: ['/api/mcp/sessions', statusFilter],
    queryFn: async () => {
      const response = await fetch(
        statusFilter === 'all' 
          ? '/api/mcp/sessions' 
          : `/api/mcp/sessions?status=${statusFilter}`
      );
      if (!response.ok) throw new Error('Failed to fetch sessions');
      const data = await response.json();
      return data.sessions || [];
    },
  });

  // Fetch selected session details with timeline
  const { data: sessionDetails } = useQuery({
    queryKey: ['/api/mcp/sessions', selectedSession, 'timeline'],
    queryFn: async () => {
      if (!selectedSession) return null;
      const response = await fetch(`/api/mcp/sessions/${selectedSession}?include=timeline`);
      if (!response.ok) throw new Error('Failed to fetch session details');
      return response.json();
    },
    enabled: !!selectedSession,
  });

  // Calculate dashboard stats from sessions data
  const stats = sessions ? {
    totalSessions: sessions.length,
    activeSessions: sessions.filter((s: McpSession) => ['analyzing', 'planning', 'building', 'validating', 'deploying'].includes(s.status)).length,
    completedSessions: sessions.filter((s: McpSession) => s.status === 'completed').length,
    failedSessions: sessions.filter((s: McpSession) => s.status === 'failed').length,
    avgCompletionTime: 45000
  } as SessionStats : null;

  // Create new session mutation
  const createSessionMutation = useMutation({
    mutationFn: async (userRequest: string) => {
      const response = await fetch('/api/mcp/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userRequest }),
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Failed to create session');
      }
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Session Created",
        description: "New MCP automation session started successfully",
      });
      setNewRequest('');
      queryClient.invalidateQueries({ queryKey: ['/api/mcp/sessions'] });
      refetchSessions();
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create session",
        variant: "destructive",
      });
    },
  });

  // Auto-refresh sessions every 5 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      refetchSessions();
    }, 5000);
    return () => clearInterval(interval);
  }, [refetchSessions]);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'bg-green-500';
      case 'failed': return 'bg-red-500';
      case 'analyzing': case 'planning': case 'building': case 'validating': case 'deploying': return 'bg-blue-500';
      default: return 'bg-gray-500';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed': return <CheckCircle2Icon className="h-4 w-4" />;
      case 'failed': return <XCircleIcon className="h-4 w-4" />;
      case 'analyzing': case 'planning': case 'building': case 'validating': case 'deploying': 
        return <ActivityIcon className="h-4 w-4 animate-pulse" />;
      default: return <ClockIcon className="h-4 w-4" />;
    }
  };

  const formatDuration = (ms: number) => {
    if (!ms) return 'N/A';
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    return minutes > 0 ? `${minutes}m ${seconds % 60}s` : `${seconds}s`;
  };

  return (
    <div className="flex h-screen bg-gray-50 dark:bg-gray-900" data-testid="mcp-dashboard">
      {/* Sidebar */}
      <div className="w-80 bg-white dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700 flex flex-col">
        {/* Header */}
        <div className="p-6 border-b border-gray-200 dark:border-gray-700">
          <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100" data-testid="text-title">
            MCP Automation Dashboard
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Step-by-step automation workflow tracking
          </p>
        </div>

        {/* Stats Cards */}
        {stats && (
          <div className="p-4 grid grid-cols-2 gap-3">
            <Card className="p-3" data-testid="card-stats-total">
              <div className="flex items-center">
                <BarChart3Icon className="h-4 w-4 text-blue-500 mr-2" />
                <div>
                  <p className="text-xs text-gray-600 dark:text-gray-400">Total</p>
                  <p className="text-sm font-medium" data-testid="text-stats-total">{stats.totalSessions}</p>
                </div>
              </div>
            </Card>
            <Card className="p-3" data-testid="card-stats-active">
              <div className="flex items-center">
                <ActivityIcon className="h-4 w-4 text-green-500 mr-2" />
                <div>
                  <p className="text-xs text-gray-600 dark:text-gray-400">Active</p>
                  <p className="text-sm font-medium" data-testid="text-stats-active">{stats.activeSessions}</p>
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* Status Filter */}
        <div className="px-4 py-2">
          <select 
            value={statusFilter} 
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            data-testid="select-status-filter"
          >
            <option value="all">All Sessions</option>
            <option value="analyzing">Analyzing</option>
            <option value="building">Building</option>
            <option value="completed">Completed</option>
            <option value="failed">Failed</option>
          </select>
        </div>

        {/* Sessions List */}
        <ScrollArea className="flex-1">
          <div className="p-4 space-y-3">
            {sessionsLoading ? (
              <div className="text-center text-gray-500 py-8" data-testid="text-loading">
                Loading sessions...
              </div>
            ) : sessions.length === 0 ? (
              <div className="text-center text-gray-500 py-8" data-testid="text-no-sessions">
                No sessions found
              </div>
            ) : (
              sessions.map((session: McpSession) => (
                <Card 
                  key={session.id}
                  className={`cursor-pointer transition-colors ${
                    selectedSession === session.id 
                      ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20' 
                      : 'hover:bg-gray-50 dark:hover:bg-gray-700'
                  }`}
                  onClick={() => setSelectedSession(session.id)}
                  data-testid={`card-session-${session.id}`}
                >
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between mb-2">
                      <Badge variant="outline" className={`${getStatusColor(session.status)} text-white text-xs`}>
                        {session.status}
                      </Badge>
                      <div className="text-xs text-gray-500">
                        Step {session.currentStep}/{session.totalSteps}
                      </div>
                    </div>
                    <p className="text-sm font-medium mb-2 line-clamp-2" data-testid={`text-session-request-${session.id}`}>
                      {session.userRequest}
                    </p>
                    <div className="flex items-center justify-between text-xs text-gray-500">
                      <span data-testid={`text-session-time-${session.id}`}>
                        {new Date(session.startedAt).toLocaleTimeString()}
                      </span>
                      <Progress 
                        value={(session.currentStep / session.totalSteps) * 100} 
                        className="w-16 h-2"
                        data-testid={`progress-session-${session.id}`}
                      />
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </ScrollArea>

        {/* Create New Session */}
        <div className="p-4 border-t border-gray-200 dark:border-gray-700">
          <div className="space-y-3">
            <Textarea
              placeholder="Describe your automation request..."
              value={newRequest}
              onChange={(e) => setNewRequest(e.target.value)}
              className="text-sm"
              rows={3}
              data-testid="input-new-request"
            />
            <Button
              onClick={() => createSessionMutation.mutate(newRequest)}
              disabled={!newRequest.trim() || createSessionMutation.isPending}
              className="w-full"
              data-testid="button-create-session"
            >
              <PlusIcon className="h-4 w-4 mr-2" />
              {createSessionMutation.isPending ? 'Creating...' : 'Create Session'}
            </Button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col">
        {selectedSession && sessionDetails ? (
          <SessionDetailView session={sessionDetails.session} timeline={sessionDetails.timeline} />
        ) : (
          <div className="flex-1 flex items-center justify-center text-gray-500" data-testid="text-select-session">
            <div className="text-center">
              <ActivityIcon className="h-12 w-12 mx-auto mb-4 text-gray-400" />
              <h3 className="text-lg font-medium mb-2">Select a Session</h3>
              <p className="text-sm">Choose a session from the sidebar to view its detailed progress timeline.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Session Detail Component
function SessionDetailView({ session, timeline }: { session: McpSession; timeline: McpTimelineStep[] }) {
  return (
    <div className="flex-1 flex flex-col">
      {/* Session Header */}
      <div className="p-6 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-lg font-semibold mb-2" data-testid="text-session-title">
              {session.userRequest}
            </h2>
            <div className="flex items-center space-x-4 text-sm text-gray-600 dark:text-gray-400">
              <Badge variant="outline" className={`${getStatusColor(session.status)} text-white`}>
                {session.status}
              </Badge>
              <span data-testid="text-session-progress">
                Progress: {session.currentStep}/{session.totalSteps}
              </span>
              <span data-testid="text-session-started">
                Started: {new Date(session.startedAt).toLocaleString()}
              </span>
            </div>
          </div>
          <Button variant="outline" size="sm" data-testid="button-refresh-session">
            <RefreshCwIcon className="h-4 w-4 mr-2" />
            Refresh
          </Button>
        </div>
        
        <Progress 
          value={(session.currentStep / session.totalSteps) * 100} 
          className="mt-4"
          data-testid="progress-session-detail"
        />
      </div>

      {/* Timeline Steps */}
      <ScrollArea className="flex-1 p-6">
        <div className="space-y-4">
          {timeline && timeline.map((step, index) => (
            <TimelineStepCard key={step.id} step={step} isLast={index === timeline.length - 1} />
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}

// Timeline Step Component
function TimelineStepCard({ step, isLast }: { step: McpTimelineStep; isLast: boolean }) {
  const getStepStatusIcon = (status: string) => {
    switch (status) {
      case 'completed': return <CheckCircle2Icon className="h-5 w-5 text-green-500" />;
      case 'failed': return <XCircleIcon className="h-5 w-5 text-red-500" />;
      case 'running': return <ActivityIcon className="h-5 w-5 text-blue-500 animate-pulse" />;
      default: return <ClockIcon className="h-5 w-5 text-gray-400" />;
    }
  };

  const formatStepName = (name: string) => {
    return name.charAt(0).toUpperCase() + name.slice(1).replace(/_/g, ' ');
  };

  return (
    <div className="flex items-start space-x-4" data-testid={`step-card-${step.stepName}`}>
      {/* Timeline connector */}
      <div className="flex flex-col items-center">
        {getStepStatusIcon(step.status)}
        {!isLast && <div className="w-px h-16 bg-gray-300 dark:bg-gray-600 mt-2" />}
      </div>

      {/* Step content */}
      <Card className="flex-1">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base" data-testid={`text-step-title-${step.stepName}`}>
              Step {step.stepNumber}: {formatStepName(step.stepName)}
            </CardTitle>
            <div className="flex items-center space-x-2 text-sm text-gray-500">
              {step.duration && (
                <span data-testid={`text-step-duration-${step.stepName}`}>
                  {formatDuration(step.duration)}
                </span>
              )}
              <Badge variant="outline" className={step.status === 'completed' ? 'text-green-600' : step.status === 'failed' ? 'text-red-600' : 'text-blue-600'}>
                {step.status}
              </Badge>
            </div>
          </div>
        </CardHeader>
        
        {(step.notes || step.output || step.error) && (
          <CardContent className="pt-0">
            {step.notes && (
              <div className="mb-3">
                <p className="text-sm font-medium mb-1">Notes:</p>
                <p className="text-sm text-gray-600 dark:text-gray-400" data-testid={`text-step-notes-${step.stepName}`}>
                  {step.notes}
                </p>
              </div>
            )}
            
            {step.output && step.status === 'completed' && (
              <div className="mb-3">
                <p className="text-sm font-medium mb-1">Output:</p>
                <div className="text-xs bg-gray-100 dark:bg-gray-700 p-2 rounded border" data-testid={`text-step-output-${step.stepName}`}>
                  <pre>{step.output}</pre>
                </div>
              </div>
            )}
            
            {step.error && step.status === 'failed' && (
              <div className="mb-3">
                <p className="text-sm font-medium mb-1 text-red-600">Error:</p>
                <div className="text-xs bg-red-50 dark:bg-red-900/20 p-2 rounded border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400" data-testid={`text-step-error-${step.stepName}`}>
                  {step.error}
                </div>
              </div>
            )}
          </CardContent>
        )}
      </Card>
    </div>
  );
}

function getStatusColor(status: string) {
  switch (status) {
    case 'completed': return 'bg-green-500';
    case 'failed': return 'bg-red-500';
    case 'analyzing': case 'planning': case 'building': case 'validating': case 'deploying': return 'bg-blue-500';
    default: return 'bg-gray-500';
  }
}

function formatDuration(ms: number) {
  if (!ms) return 'N/A';
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  return minutes > 0 ? `${minutes}m ${seconds % 60}s` : `${seconds}s`;
}