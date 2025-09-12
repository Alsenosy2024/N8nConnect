import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Sidebar from "@/components/dashboard/sidebar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, Package, Filter, Grid, List } from "lucide-react";

interface Node {
  type: string;
  name: string;
  category: string;
  version: string;
  source: string;
  is_ai_tool: boolean;
}

export default function NodeLibrary() {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  const { data: nodesData, isLoading } = useQuery<{ nodes: Node[]; count: number }>({
    queryKey: ['/api/nodes'],
    refetchInterval: 60000,
  });

  const nodes = nodesData?.nodes || [];
  const categories = [...new Set(nodes.map(node => node.category))];

  const filteredNodes = nodes.filter(node => {
    const matchesSearch = node.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         node.type.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = selectedCategory === "all" || node.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-background" data-testid="node-library-container">
      <Sidebar />
      
      <main className="flex-1 flex flex-col overflow-hidden">
        <header className="bg-card border-b border-border px-6 py-4" data-testid="node-library-header">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold" data-testid="header-title">Node Library</h2>
              <p className="text-muted-foreground" data-testid="header-subtitle">
                Browse and explore available n8n nodes ({filteredNodes.length} of {nodes.length})
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button 
                variant={viewMode === "grid" ? "default" : "outline"} 
                size="sm"
                onClick={() => setViewMode("grid")}
                data-testid="button-grid-view"
              >
                <Grid className="h-4 w-4" />
              </Button>
              <Button 
                variant={viewMode === "list" ? "default" : "outline"} 
                size="sm"
                onClick={() => setViewMode("list")}
                data-testid="button-list-view"
              >
                <List className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-auto p-6" data-testid="node-library-content">
          {/* Search and Filter Controls */}
          <div className="mb-6 space-y-4">
            <div className="flex gap-4">
              <div className="flex-1 relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search nodes by name or type..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                  data-testid="input-search-nodes"
                />
              </div>
              <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                <SelectTrigger className="w-48" data-testid="select-category">
                  <Filter className="h-4 w-4 mr-2" />
                  <SelectValue placeholder="Category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  {categories.map(category => (
                    <SelectItem key={category} value={category}>
                      {category}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Node Grid/List */}
          {filteredNodes.length === 0 ? (
            <div className="text-center py-12" data-testid="no-nodes-message">
              <Package className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <h3 className="text-lg font-semibold mb-2">No nodes found</h3>
              <p className="text-muted-foreground">
                {searchTerm || selectedCategory !== "all" 
                  ? "Try adjusting your search or filter criteria"
                  : "No nodes are currently loaded"
                }
              </p>
            </div>
          ) : (
            <div 
              className={
                viewMode === "grid" 
                  ? "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
                  : "space-y-3"
              }
              data-testid="nodes-container"
            >
              {filteredNodes.map((node, index) => (
                <Card 
                  key={`${node.type}-${index}`} 
                  className={`cursor-pointer hover:shadow-md transition-shadow ${
                    viewMode === "list" ? "p-4" : ""
                  }`}
                  data-testid={`node-card-${node.type}`}
                >
                  <CardHeader className={viewMode === "list" ? "pb-2" : ""}>
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <CardTitle className="text-base font-semibold truncate" data-testid={`node-name-${node.type}`}>
                          {node.name}
                        </CardTitle>
                        <CardDescription className="text-sm text-muted-foreground truncate">
                          {node.type}
                        </CardDescription>
                      </div>
                      {node.is_ai_tool && (
                        <Badge variant="secondary" className="ml-2 text-xs">
                          AI
                        </Badge>
                      )}
                    </div>
                  </CardHeader>
                  
                  {viewMode === "grid" && (
                    <CardContent className="pt-0">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-muted-foreground">Category:</span>
                          <Badge variant="outline" className="text-xs">
                            {node.category}
                          </Badge>
                        </div>
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-muted-foreground">Version:</span>
                          <span className="font-mono text-xs">{node.version}</span>
                        </div>
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-muted-foreground">Source:</span>
                          <span className="text-xs truncate max-w-24" title={node.source}>
                            {node.source}
                          </span>
                        </div>
                      </div>
                    </CardContent>
                  )}

                  {viewMode === "list" && (
                    <div className="flex items-center gap-4 text-sm">
                      <Badge variant="outline" className="text-xs">
                        {node.category}
                      </Badge>
                      <span className="font-mono text-xs">{node.version}</span>
                      <span className="text-xs text-muted-foreground truncate">
                        {node.source}
                      </span>
                    </div>
                  )}
                </Card>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}