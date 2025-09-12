export default function McpTools() {
  const documentationTools = [
    { icon: 'fas fa-search', name: 'search_nodes' },
    { icon: 'fas fa-list', name: 'list_nodes' },
    { icon: 'fas fa-info', name: 'get_node_info' },
    { icon: 'fas fa-star', name: 'get_node_essentials' },
  ];

  const validationTools = [
    { icon: 'fas fa-check', name: 'validate_node_minimal' },
    { icon: 'fas fa-check-double', name: 'validate_node_operation' },
    { icon: 'fas fa-project-diagram', name: 'validate_workflow' },
    { icon: 'fas fa-code-branch', name: 'validate_workflow_diff' },
  ];

  const managementTools = [
    { icon: 'fas fa-plus', name: 'create_workflow' },
    { icon: 'fas fa-edit', name: 'update_workflow' },
    { icon: 'fas fa-play', name: 'trigger_webhook' },
    { icon: 'fas fa-history', name: 'list_executions' },
  ];

  return (
    <div className="bg-card p-6 rounded-lg border border-border lg:col-span-2" data-testid="mcp-tools">
      <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
        <i className="fas fa-toolbox text-primary"></i>
        Available MCP Tools
      </h3>
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Documentation Tools */}
        <div className="border border-border rounded-lg p-4" data-testid="documentation-tools">
          <h4 className="font-medium mb-2 text-accent">Documentation Tools</h4>
          <ul className="text-sm space-y-1">
            {documentationTools.map((tool, index) => (
              <li key={index} className="flex items-center gap-2" data-testid={`tool-${tool.name}`}>
                <i className={`${tool.icon} text-xs`}></i>
                <span>{tool.name}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Validation Tools */}
        <div className="border border-border rounded-lg p-4" data-testid="validation-tools">
          <h4 className="font-medium mb-2 text-primary">Validation Tools</h4>
          <ul className="text-sm space-y-1">
            {validationTools.map((tool, index) => (
              <li key={index} className="flex items-center gap-2" data-testid={`tool-${tool.name}`}>
                <i className={`${tool.icon} text-xs`}></i>
                <span>{tool.name}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Management Tools */}
        <div className="border border-border rounded-lg p-4" data-testid="management-tools">
          <h4 className="font-medium mb-2 text-orange-600">Management Tools</h4>
          <ul className="text-sm space-y-1">
            {managementTools.map((tool, index) => (
              <li key={index} className="flex items-center gap-2" data-testid={`tool-${tool.name}`}>
                <i className={`${tool.icon} text-xs`}></i>
                <span>{tool.name}</span>
              </li>
            ))}
          </ul>
          <div className="mt-2 text-xs text-muted-foreground" data-testid="management-tools-note">
            <i className="fas fa-info-circle mr-1"></i>
            Requires N8N_API_KEY
          </div>
        </div>
      </div>
    </div>
  );
}
