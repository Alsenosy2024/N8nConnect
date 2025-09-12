import Sidebar from "@/components/dashboard/sidebar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Wrench, Search, FileText, CheckCircle, Database, Activity } from "lucide-react";

const mcpTools = [
  {
    id: "search_nodes",
    name: "Search Nodes",
    description: "Search through n8n node documentation and properties",
    category: "Documentation",
    icon: Search,
    status: "active",
    usage: "High"
  },
  {
    id: "list_nodes", 
    name: "List Nodes",
    description: "Get a comprehensive list of available n8n nodes",
    category: "Documentation", 
    icon: FileText,
    status: "active",
    usage: "Medium"
  },
  {
    id: "get_node_info",
    name: "Get Node Info",
    description: "Retrieve detailed information about specific n8n nodes",
    category: "Documentation",
    icon: FileText, 
    status: "active",
    usage: "High"
  },
  {
    id: "validate_node_config",
    name: "Validate Node Config", 
    description: "Validate n8n node configuration and parameters",
    category: "Validation",
    icon: CheckCircle,
    status: "active", 
    usage: "Medium"
  },
  {
    id: "create_workflow",
    name: "Create Workflow",
    description: "Create new n8n workflows programmatically",
    category: "Management",
    icon: Wrench,
    status: "conditional",
    usage: "Low"
  },
  {
    id: "update_workflow", 
    name: "Update Workflow",
    description: "Modify existing n8n workflows",
    category: "Management",
    icon: Wrench,
    status: "conditional",
    usage: "Low"
  },
  {
    id: "execute_workflow",
    name: "Execute Workflow", 
    description: "Trigger workflow execution in n8n",
    category: "Management",
    icon: Activity,
    status: "conditional",
    usage: "Medium"
  },
  {
    id: "get_executions",
    name: "Get Executions",
    description: "Retrieve workflow execution history and status",
    category: "Monitoring",
    icon: Database,
    status: "active",
    usage: "High"
  },
  {
    id: "get_workflows",
    name: "Get Workflows", 
    description: "List all workflows in the n8n instance",
    category: "Management",
    icon: FileText,
    status: "conditional",
    usage: "Medium"
  },
  {
    id: "delete_workflow",
    name: "Delete Workflow",
    description: "Remove workflows from n8n instance", 
    category: "Management",
    icon: Wrench,
    status: "conditional", 
    usage: "Low"
  }
];

export default function McpTools() {
  const getStatusColor = (status: string) => {
    switch (status) {
      case "active": return "bg-green-100 text-green-800 border-green-200";
      case "conditional": return "bg-yellow-100 text-yellow-800 border-yellow-200";
      case "inactive": return "bg-red-100 text-red-800 border-red-200";
      default: return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  const getUsageColor = (usage: string) => {
    switch (usage) {
      case "High": return "bg-blue-100 text-blue-800 border-blue-200";
      case "Medium": return "bg-purple-100 text-purple-800 border-purple-200"; 
      case "Low": return "bg-gray-100 text-gray-800 border-gray-200";
      default: return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  const groupedTools = mcpTools.reduce((groups, tool) => {
    const category = tool.category;
    if (!groups[category]) {
      groups[category] = [];
    }
    groups[category].push(tool);
    return groups;
  }, {} as Record<string, typeof mcpTools>);

  return (
    <div className="flex h-screen bg-background" data-testid="mcp-tools-container">
      <Sidebar />
      
      <main className="flex-1 flex flex-col overflow-hidden">
        <header className="bg-card border-b border-border px-6 py-4" data-testid="mcp-tools-header">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold" data-testid="header-title">MCP Tools</h2>
              <p className="text-muted-foreground" data-testid="header-subtitle">
                Available Model Context Protocol tools for n8n integration ({mcpTools.length} tools)
              </p>
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-auto p-6" data-testid="mcp-tools-content">
          {/* Tools Overview */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
            <Card data-testid="card-total-tools">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Total Tools</p>
                    <p className="text-2xl font-bold">{mcpTools.length}</p>
                  </div>
                  <Wrench className="h-8 w-8 text-muted-foreground" />
                </div>
              </CardContent>
            </Card>

            <Card data-testid="card-active-tools">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Active</p>
                    <p className="text-2xl font-bold text-green-600">
                      {mcpTools.filter(t => t.status === "active").length}
                    </p>
                  </div>
                  <CheckCircle className="h-8 w-8 text-green-600" />
                </div>
              </CardContent>
            </Card>

            <Card data-testid="card-conditional-tools">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Conditional</p>
                    <p className="text-2xl font-bold text-yellow-600">
                      {mcpTools.filter(t => t.status === "conditional").length}
                    </p>
                  </div>
                  <Activity className="h-8 w-8 text-yellow-600" />
                </div>
              </CardContent>
            </Card>

            <Card data-testid="card-high-usage-tools">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">High Usage</p>
                    <p className="text-2xl font-bold text-blue-600">
                      {mcpTools.filter(t => t.usage === "High").length}
                    </p>
                  </div>
                  <Database className="h-8 w-8 text-blue-600" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Tools by Category */}
          {Object.entries(groupedTools).map(([category, tools]) => (
            <div key={category} className="mb-8">
              <h3 className="text-xl font-semibold mb-4" data-testid={`category-${category.toLowerCase()}`}>
                {category} Tools
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {tools.map((tool) => {
                  const IconComponent = tool.icon;
                  return (
                    <Card key={tool.id} className="cursor-pointer hover:shadow-md transition-shadow" data-testid={`tool-card-${tool.id}`}>
                      <CardHeader className="pb-3">
                        <div className="flex items-start justify-between">
                          <div className="flex items-center gap-3">
                            <div className="p-2 bg-primary/10 rounded-md">
                              <IconComponent className="h-5 w-5 text-primary" />
                            </div>
                            <div>
                              <CardTitle className="text-base" data-testid={`tool-name-${tool.id}`}>
                                {tool.name}
                              </CardTitle>
                            </div>
                          </div>
                        </div>
                      </CardHeader>
                      <CardContent className="pt-0">
                        <CardDescription className="mb-4 text-sm leading-relaxed">
                          {tool.description}
                        </CardDescription>
                        
                        <div className="flex items-center justify-between">
                          <div className="flex gap-2">
                            <Badge 
                              variant="outline" 
                              className={getStatusColor(tool.status)}
                              data-testid={`tool-status-${tool.id}`}
                            >
                              {tool.status}
                            </Badge>
                            <Badge 
                              variant="outline"
                              className={getUsageColor(tool.usage)}
                              data-testid={`tool-usage-${tool.id}`}
                            >
                              {tool.usage}
                            </Badge>
                          </div>
                          
                          <Button 
                            variant="ghost" 
                            size="sm"
                            data-testid={`button-view-${tool.id}`}
                          >
                            View Details
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}