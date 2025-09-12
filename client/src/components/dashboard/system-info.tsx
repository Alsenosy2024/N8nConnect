interface SystemInfoProps {
  status?: {
    server?: {
      version: string;
      mode: string;
      port: number | string;
    };
    database?: {
      size: string;
      nodeCount: number;
    };
  };
}

export default function SystemInfo({ status }: SystemInfoProps) {
  const systemInfo = [
    { label: 'Server Version', value: status?.server?.version || '2.8.0' },
    { label: 'Database Size', value: status?.database?.size || '18.3 MB' },
    { label: 'Last Sync', value: '1 hour ago' },
    { label: 'Node.js Version', value: '20.11.0' },
    { label: 'Memory Usage', value: '142 MB' },
  ];

  return (
    <div className="bg-card p-6 rounded-lg border border-border" data-testid="system-info">
      <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
        <i className="fas fa-info-circle text-primary"></i>
        System Information
      </h3>
      
      <div className="space-y-3">
        {systemInfo.map((info, index) => (
          <div 
            key={index} 
            className="flex justify-between items-center py-2 border-b border-border"
            data-testid={`system-info-row-${index}`}
          >
            <span className="text-sm text-muted-foreground" data-testid={`system-info-label-${index}`}>
              {info.label}
            </span>
            <span className="text-sm font-medium" data-testid={`system-info-value-${index}`}>
              {info.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
