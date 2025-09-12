interface Activity {
  id: string;
  action: string;
  description?: string;
  source: string;
  timestamp: string;
  status: string;
}

interface RecentActivityProps {
  activities?: Activity[];
}

export default function RecentActivity({ activities = [] }: RecentActivityProps) {
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'success': return 'bg-accent';
      case 'error': return 'bg-destructive';
      case 'warning': return 'bg-orange-500';
      default: return 'bg-primary';
    }
  };

  const getTimeAgo = (timestamp: string) => {
    const now = new Date();
    const then = new Date(timestamp);
    const diffInMinutes = Math.floor((now.getTime() - then.getTime()) / (1000 * 60));
    
    if (diffInMinutes < 1) return 'just now';
    if (diffInMinutes < 60) return `${diffInMinutes} minutes ago`;
    if (diffInMinutes < 1440) return `${Math.floor(diffInMinutes / 60)} hours ago`;
    return `${Math.floor(diffInMinutes / 1440)} days ago`;
  };

  const getSourceDisplay = (source: string) => {
    switch (source) {
      case 'claude': return 'Claude Desktop';
      case 'http': return 'HTTP API';
      case 'system': return 'System';
      default: return source;
    }
  };

  return (
    <div className="bg-card p-6 rounded-lg border border-border" data-testid="recent-activity">
      <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
        <i className="fas fa-clock text-primary"></i>
        Recent Activity
      </h3>
      
      <div className="space-y-3">
        {activities.length === 0 ? (
          <div className="text-muted-foreground text-sm text-center py-4" data-testid="no-activity">
            No recent activity
          </div>
        ) : (
          activities.map((activity) => (
            <div key={activity.id} className="flex items-start gap-3 p-3 bg-muted rounded-md" data-testid={`activity-${activity.id}`}>
              <div className={`w-2 h-2 ${getStatusColor(activity.status)} rounded-full mt-2`} data-testid={`status-dot-${activity.id}`}></div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium" data-testid={`activity-action-${activity.id}`}>{activity.action}</p>
                <p className="text-xs text-muted-foreground" data-testid={`activity-meta-${activity.id}`}>
                  {getTimeAgo(activity.timestamp)} • {getSourceDisplay(activity.source)}
                </p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
