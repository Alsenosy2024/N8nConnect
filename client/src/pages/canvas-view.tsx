import { useState, useRef, useCallback, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import AppLayout from '@/components/layout/app-layout';
import { 
  Play, 
  Plus, 
  Save, 
  Settings, 
  Trash2, 
  Link2, 
  Code, 
  MessageCircle, 
  Zap,
  GitBranch,
  Database,
  Mail,
  Webhook,
  Calendar,
  FileText,
  Search,
  Filter,
  Move
} from 'lucide-react';

// Types for Canvas and Nodes
interface CanvasNode {
  id: string;
  type: string;
  name: string;
  position: { x: number; y: number };
  size: { width: number; height: number };
  config: Record<string, any>;
  instructions?: string; // Natural language instructions
  status: 'active' | 'inactive' | 'error';
  connections: string[]; // Connected node IDs
}

interface CanvasLayout {
  id: string;
  sessionId: string;
  name: string;
  nodes: CanvasNode[];
  connections: Array<{ from: string; to: string; }>;
  viewSettings: {
    zoom: number;
    pan: { x: number; y: number };
  };
}

interface N8nNodeType {
  type: string;
  name: string;
  category: string;
  version: string;
  icon?: string;
  description?: string;
}

// Node type icons mapping
const getNodeIcon = (nodeType: string) => {
  const iconMap: Record<string, any> = {
    'n8n-nodes-base.start': Play,
    'n8n-nodes-base.httpRequest': Webhook,
    'n8n-nodes-base.gmail': Mail,
    'n8n-nodes-base.googleSheets': Database,
    'n8n-nodes-base.slack': MessageCircle,
    'n8n-nodes-base.webhook': Zap,
    'n8n-nodes-base.cron': Calendar,
    'n8n-nodes-base.if': GitBranch,
    'n8n-nodes-base.function': Code,
    'n8n-nodes-base.merge': Link2,
    'n8n-nodes-base.write': FileText,
  };
  return iconMap[nodeType] || Play;
};

// Canvas Node Component
const CanvasNodeComponent: React.FC<{
  node: CanvasNode;
  onMove: (id: string, position: { x: number; y: number }) => void;
  onSelect: (node: CanvasNode) => void;
  onConnect: (fromId: string, toId: string) => void;
  isSelected: boolean;
  isConnecting: boolean;
  scale: number;
}> = ({ node, onMove, onSelect, onConnect, isSelected, isConnecting, scale }) => {
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const nodeRef = useRef<HTMLDivElement>(null);

  const Icon = getNodeIcon(node.type);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (isConnecting) {
      onConnect('', node.id);
      return;
    }

    setIsDragging(true);
    const rect = nodeRef.current?.getBoundingClientRect();
    if (rect) {
      setDragOffset({
        x: (e.clientX - rect.left) / scale,
        y: (e.clientY - rect.top) / scale
      });
    }
    onSelect(node);
  };

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (!isDragging) return;
    
    const parentRect = nodeRef.current?.parentElement?.getBoundingClientRect();
    if (parentRect) {
      const newX = (e.clientX - parentRect.left) / scale - dragOffset.x;
      const newY = (e.clientY - parentRect.top) / scale - dragOffset.y;
      onMove(node.id, { x: newX, y: newY });
    }
  }, [isDragging, dragOffset, onMove, node.id, scale]);

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  useEffect(() => {
    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      return () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [isDragging, handleMouseMove, handleMouseUp]);

  const statusColor = {
    'active': 'bg-green-500',
    'inactive': 'bg-gray-400',
    'error': 'bg-red-500'
  }[node.status];

  return (
    <div
      ref={nodeRef}
      data-testid={`canvas-node-${node.id}`}
      className={`absolute select-none cursor-move transition-all ${
        isSelected ? 'ring-2 ring-blue-500 shadow-lg' : 'hover:shadow-md'
      } ${isDragging ? 'z-50' : 'z-10'}`}
      style={{
        left: node.position.x,
        top: node.position.y,
        width: node.size.width,
        height: node.size.height,
        transform: `scale(${scale})`
      }}
      onMouseDown={handleMouseDown}
    >
      <Card className={`h-full w-full ${isConnecting ? 'ring-2 ring-yellow-400' : ''}`}>
        <CardHeader className="p-2 pb-1">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1">
              <Icon className="w-4 h-4" />
              <span className="text-xs font-medium truncate">{node.name}</span>
            </div>
            <div className={`w-2 h-2 rounded-full ${statusColor}`} />
          </div>
        </CardHeader>
        <CardContent className="p-2 pt-0">
          <div className="text-xs text-gray-600 truncate">{node.type}</div>
          {node.instructions && (
            <div className="text-xs text-blue-600 mt-1 truncate" title={node.instructions}>
              💬 {node.instructions}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

// Connection Line Component
const ConnectionLine: React.FC<{
  from: CanvasNode;
  to: CanvasNode;
  scale: number;
}> = ({ from, to, scale }) => {
  const fromCenter = {
    x: from.position.x + (from.size.width * scale) / 2,
    y: from.position.y + (from.size.height * scale) / 2
  };
  const toCenter = {
    x: to.position.x + (to.size.width * scale) / 2,
    y: to.position.y + (to.size.height * scale) / 2
  };

  return (
    <line
      x1={fromCenter.x}
      y1={fromCenter.y}
      x2={toCenter.x}
      y2={toCenter.y}
      stroke="#3b82f6"
      strokeWidth="2"
      markerEnd="url(#arrowhead)"
      className="pointer-events-none"
    />
  );
};

// Main Canvas View Component
function CanvasViewContent() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [sessionId, setSessionId] = useState<string>('');
  const [selectedNode, setSelectedNode] = useState<CanvasNode | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [connectingFromId, setConnectingFromId] = useState<string>('');
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [showNodeLibrary, setShowNodeLibrary] = useState(false);
  const [currentLayout, setCurrentLayout] = useState<CanvasLayout>({
    id: '',
    sessionId: '',
    name: 'New Canvas',
    nodes: [],
    connections: [],
    viewSettings: { zoom: 1, pan: { x: 0, y: 0 } }
  });

  // Fetch MCP sessions for session selection
  const { data: sessions } = useQuery<{ sessions: any[] }>({
    queryKey: ['/api/mcp/sessions'],
    enabled: true
  });

  // Fetch available n8n node types for the node library
  const { data: nodeTypes } = useQuery<{ nodes: N8nNodeType[] }>({
    queryKey: ['/api/nodes'],
    enabled: true
  });

  // Fetch canvas layout for selected session
  const { data: layouts } = useQuery<{ layouts: any[] }>({
    queryKey: ['/api/mcp/sessions', sessionId, 'canvas'],
    enabled: !!sessionId
  });

  // Mutation to save canvas layout
  const saveLayoutMutation = useMutation({
    mutationFn: async (layoutData: Partial<CanvasLayout>) => {
      console.log('Saving canvas layout:', { 
        layoutData, 
        currentLayout, 
        sessionId, 
        hasExistingId: !!currentLayout.id,
        nodeCount: currentLayout.nodes.length 
      });
      
      const layoutPayload = {
        name: layoutData.name || currentLayout.name || 'New Canvas',
        layout: JSON.stringify({
          nodes: layoutData.nodes || currentLayout.nodes,
          connections: layoutData.connections || currentLayout.connections
        }),
        viewSettings: JSON.stringify(layoutData.viewSettings || { zoom: scale, pan })
      };
      
      if (currentLayout.id && currentLayout.id !== '') {
        // Update existing layout
        console.log('Updating existing layout:', currentLayout.id);
        return apiRequest('PUT', `/api/mcp/canvas/${currentLayout.id}`, layoutPayload);
      } else {
        // Create new layout
        console.log('Creating new layout for session:', sessionId);
        const response = await apiRequest('POST', `/api/mcp/sessions/${sessionId}/canvas`, {
          ...layoutPayload,
          isDefault: 1
        });
        
        // Update currentLayout.id with the newly created layout ID
        const responseData = await response.json();
        if (responseData.layout?.id) {
          setCurrentLayout(prev => ({ ...prev, id: responseData.layout.id }));
        }
        
        return response;
      }
    },
    onSuccess: (data) => {
      console.log('Canvas saved successfully:', data);
      toast({ title: "Canvas saved successfully!" });
      queryClient.invalidateQueries({ queryKey: ['/api/mcp/sessions', sessionId, 'canvas'] });
    },
    onError: (error) => {
      console.error('Failed to save canvas:', error);
      toast({ 
        title: "Failed to save canvas", 
        description: error.message || 'Unknown error occurred',
        variant: "destructive"
      });
    }
  });

  // Generate n8n workflow from canvas
  const generateWorkflowMutation = useMutation({
    mutationFn: async () => {
      // Create a description that includes the canvas layout info
      const nodeDescriptions = currentLayout.nodes.map(node => {
        const baseDesc = `${node.name} (${node.type})`;
        return node.instructions ? `${baseDesc}: ${node.instructions}` : baseDesc;
      }).join(', ');
      
      const description = `Generate n8n workflow from Canvas "${currentLayout.name}" with nodes: ${nodeDescriptions}`;

      const response = await fetch('/api/ai/build', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ description }),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      return await response.json();
    },
    onSuccess: (data: any) => {
      if (data.success) {
        toast({ 
          title: "🎉 n8n Workflow Generated!", 
          description: `Your workflow "${data.workflow?.name || 'Canvas Workflow'}" has been created in n8n successfully.`
        });
        // Optionally refresh activities to show new workflow
        queryClient.invalidateQueries({ queryKey: ['/api/activity'] });
      } else {
        throw new Error(data.message || 'Workflow generation failed');
      }
    },
    onError: (error: any) => {
      toast({
        title: "❌ Workflow Generation Failed",
        description: error.message || "Failed to generate n8n workflow from canvas.",
        variant: "destructive",
      });
    }
  });

  // Node operations
  const addNode = useCallback((nodeType: N8nNodeType, position: { x: number; y: number }) => {
    const newNode: CanvasNode = {
      id: `node_${Date.now()}`,
      type: nodeType.type,
      name: nodeType.name,
      position,
      size: { width: 180, height: 80 },
      config: {},
      status: 'inactive',
      connections: []
    };

    setCurrentLayout(prev => ({
      ...prev,
      nodes: [...prev.nodes, newNode]
    }));
    setShowNodeLibrary(false);
  }, []);

  const moveNode = useCallback((nodeId: string, newPosition: { x: number; y: number }) => {
    setCurrentLayout(prev => ({
      ...prev,
      nodes: prev.nodes.map(node => 
        node.id === nodeId ? { ...node, position: newPosition } : node
      )
    }));
  }, []);

  const connectNodes = useCallback((fromId: string, toId: string) => {
    if (isConnecting && connectingFromId) {
      const newConnection = { from: connectingFromId, to: toId };
      setCurrentLayout(prev => ({
        ...prev,
        connections: [...prev.connections, newConnection]
      }));
      setIsConnecting(false);
      setConnectingFromId('');
      toast({ title: "Nodes connected successfully!" });
    } else {
      setIsConnecting(true);
      setConnectingFromId(fromId);
    }
  }, [isConnecting, connectingFromId, toast]);

  const deleteNode = useCallback((nodeId: string) => {
    setCurrentLayout(prev => ({
      ...prev,
      nodes: prev.nodes.filter(n => n.id !== nodeId),
      connections: prev.connections.filter(c => c.from !== nodeId && c.to !== nodeId)
    }));
    setSelectedNode(null);
  }, []);

  const updateNodeInstructions = useCallback((nodeId: string, instructions: string) => {
    setCurrentLayout(prev => ({
      ...prev,
      nodes: prev.nodes.map(node =>
        node.id === nodeId ? { ...node, instructions } : node
      )
    }));
  }, []);

  // Load layout when session changes
  useEffect(() => {
    if (sessionId) {
      if (layouts?.layouts && layouts.layouts.length > 0) {
        const defaultLayout = layouts.layouts.find((l: any) => l.isDefault) || layouts.layouts[0];
        if (defaultLayout) {
          const layoutData = JSON.parse(defaultLayout.layout || '{}');
          const viewSettings = JSON.parse(defaultLayout.viewSettings || '{}');
          
          console.log('Loading existing layout:', { defaultLayout, layoutData });
          
          setCurrentLayout({
            id: defaultLayout.id,
            sessionId: defaultLayout.sessionId,
            name: defaultLayout.name,
            nodes: layoutData.nodes || [],
            connections: layoutData.connections || [],
            viewSettings: viewSettings
          });

          if (viewSettings.zoom) setScale(viewSettings.zoom);
          if (viewSettings.pan) setPan(viewSettings.pan);
        }
      } else {
        // No existing layout, create new one
        console.log('Creating new layout for session:', sessionId);
        setCurrentLayout({
          id: '',  // Empty ID means new layout
          sessionId,
          name: 'New Canvas',
          nodes: [],
          connections: [],
          viewSettings: { zoom: 1, pan: { x: 0, y: 0 } }
        });
      }
    }
  }, [layouts, sessionId]);

  return (
    <div className="h-full bg-gray-50 flex flex-col" data-testid="canvas-view">
      {/* Header */}
      <div className="bg-white border-b p-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <h1 className="text-xl font-semibold">Automation Canvas</h1>
          <Select value={sessionId} onValueChange={setSessionId}>
            <SelectTrigger className="w-64" data-testid="select-session">
              <SelectValue placeholder="Select MCP Session" />
            </SelectTrigger>
            <SelectContent>
              {sessions?.sessions?.map((session: any) => (
                <SelectItem key={session.id} value={session.id}>
                  {session.userRequest}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-xs">
            Nodes: {currentLayout.nodes.length}
          </Badge>
          <Badge variant="outline" className="text-xs">
            Connections: {currentLayout.connections.length}
          </Badge>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowNodeLibrary(true)}
            data-testid="button-add-node"
          >
            <Plus className="w-4 h-4 mr-1" />
            Add Node
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              console.log('Save Canvas clicked:', { sessionId, currentLayout });
              saveLayoutMutation.mutate(currentLayout);
            }}
            disabled={!sessionId || currentLayout.nodes.length === 0 || saveLayoutMutation.isPending}
            data-testid="button-save-canvas"
          >
            <Save className="w-4 h-4 mr-1" />
            Save Canvas
          </Button>
          <Button
            size="sm"
            onClick={() => generateWorkflowMutation.mutate()}
            disabled={!sessionId || currentLayout.nodes.length === 0 || generateWorkflowMutation.isPending}
            data-testid="button-generate-workflow"
          >
            <Zap className="w-4 h-4 mr-1" />
            Generate n8n Workflow
          </Button>
        </div>
      </div>

      {/* Main Canvas Area */}
      <div className="flex flex-1 overflow-hidden">
        {/* Canvas */}
        <div className="flex-1 relative overflow-hidden bg-gray-100">
          <div 
            className="relative w-full h-full"
            style={{
              backgroundImage: 'radial-gradient(circle, #e5e7eb 1px, transparent 1px)',
              backgroundSize: '20px 20px',
              transform: `translate(${pan.x}px, ${pan.y}px)`
            }}
            onWheel={(e) => {
              e.preventDefault();
              const delta = e.deltaY > 0 ? 0.9 : 1.1;
              setScale(prev => Math.min(Math.max(prev * delta, 0.1), 3));
            }}
            data-testid="canvas-area"
          >
            {/* SVG for connections */}
            <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{ zIndex: 1 }}>
              <defs>
                <marker
                  id="arrowhead"
                  markerWidth="10"
                  markerHeight="7"
                  refX="9"
                  refY="3.5"
                  orient="auto"
                >
                  <polygon points="0 0, 10 3.5, 0 7" fill="#3b82f6" />
                </marker>
              </defs>
              {currentLayout.connections.map((conn, index) => {
                const fromNode = currentLayout.nodes.find(n => n.id === conn.from);
                const toNode = currentLayout.nodes.find(n => n.id === conn.to);
                if (fromNode && toNode) {
                  return (
                    <ConnectionLine
                      key={`${conn.from}-${conn.to}-${index}`}
                      from={fromNode}
                      to={toNode}
                      scale={scale}
                    />
                  );
                }
                return null;
              })}
            </svg>

            {/* Canvas Nodes */}
            {currentLayout.nodes.map((node) => (
              <CanvasNodeComponent
                key={node.id}
                node={node}
                onMove={moveNode}
                onSelect={setSelectedNode}
                onConnect={connectNodes}
                isSelected={selectedNode?.id === node.id}
                isConnecting={isConnecting}
                scale={scale}
              />
            ))}

            {/* Empty State */}
            {currentLayout.nodes.length === 0 && (
              <div className="absolute inset-0 flex items-center justify-center">
                <Card className="p-8 text-center max-w-md">
                  <div className="mb-4">
                    <Zap className="w-12 h-12 mx-auto text-gray-400" />
                  </div>
                  <h3 className="text-lg font-medium mb-2">Start Building Your Automation</h3>
                  <p className="text-gray-600 mb-4">
                    Add nodes from the library to create your visual automation workflow
                  </p>
                  <Button onClick={() => setShowNodeLibrary(true)}>
                    <Plus className="w-4 h-4 mr-2" />
                    Add Your First Node
                  </Button>
                </Card>
              </div>
            )}
          </div>

          {/* Canvas Controls */}
          <div className="absolute bottom-4 left-4 flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setScale(prev => Math.min(prev * 1.2, 3))}
              data-testid="button-zoom-in"
            >
              +
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setScale(prev => Math.max(prev * 0.8, 0.1))}
              data-testid="button-zoom-out"
            >
              -
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setScale(1);
                setPan({ x: 0, y: 0 });
              }}
              data-testid="button-reset-view"
            >
              Reset View
            </Button>
          </div>

          {/* Connection Mode Indicator */}
          {isConnecting && (
            <div className="absolute top-4 left-1/2 transform -translate-x-1/2">
              <Badge className="bg-yellow-500">
                <Link2 className="w-4 h-4 mr-1" />
                Click target node to connect
              </Badge>
            </div>
          )}
        </div>

        {/* Right Panel - Node Properties */}
        {selectedNode && (
          <div className="w-80 bg-white border-l p-4 overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-medium">Node Properties</h3>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => deleteNode(selectedNode.id)}
                data-testid="button-delete-node"
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium">Name</label>
                <Input
                  value={selectedNode.name}
                  onChange={(e) => {
                    setCurrentLayout(prev => ({
                      ...prev,
                      nodes: prev.nodes.map(node =>
                        node.id === selectedNode.id ? { ...node, name: e.target.value } : node
                      )
                    }));
                    setSelectedNode({ ...selectedNode, name: e.target.value });
                  }}
                  data-testid="input-node-name"
                />
              </div>

              <div>
                <label className="text-sm font-medium">Type</label>
                <Input value={selectedNode.type} disabled />
              </div>

              <div>
                <label className="text-sm font-medium">Natural Language Instructions</label>
                <Textarea
                  placeholder="Describe what this node should do in plain English..."
                  value={selectedNode.instructions || ''}
                  onChange={(e) => updateNodeInstructions(selectedNode.id, e.target.value)}
                  className="h-24"
                  data-testid="textarea-node-instructions"
                />
                <p className="text-xs text-gray-500 mt-1">
                  AI will use these instructions to configure the node parameters
                </p>
              </div>

              <div>
                <label className="text-sm font-medium">Status</label>
                <Select
                  value={selectedNode.status}
                  onValueChange={(value: 'active' | 'inactive' | 'error') => {
                    setCurrentLayout(prev => ({
                      ...prev,
                      nodes: prev.nodes.map(node =>
                        node.id === selectedNode.id ? { ...node, status: value } : node
                      )
                    }));
                    setSelectedNode({ ...selectedNode, status: value });
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                    <SelectItem value="error">Error</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="pt-2 border-t">
                <h4 className="font-medium mb-2">Actions</h4>
                <div className="space-y-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full justify-start"
                    onClick={() => connectNodes(selectedNode.id, '')}
                    data-testid="button-connect-from-node"
                  >
                    <Link2 className="w-4 h-4 mr-2" />
                    Connect From This Node
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full justify-start"
                    data-testid="button-duplicate-node"
                  >
                    <Move className="w-4 h-4 mr-2" />
                    Duplicate Node
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Node Library Modal */}
      <Dialog open={showNodeLibrary} onOpenChange={setShowNodeLibrary}>
        <DialogContent className="max-w-4xl max-h-[80vh]" data-testid="modal-node-library">
          <DialogHeader>
            <DialogTitle>Add Automation Node</DialogTitle>
          </DialogHeader>
          
          <Tabs defaultValue="common" className="w-full">
            <TabsList>
              <TabsTrigger value="common">Common</TabsTrigger>
              <TabsTrigger value="triggers">Triggers</TabsTrigger>
              <TabsTrigger value="actions">Actions</TabsTrigger>
              <TabsTrigger value="all">All Nodes</TabsTrigger>
            </TabsList>

            <div className="mt-4">
              <div className="flex gap-2 mb-4">
                <Input
                  placeholder="Search nodes..."
                  className="flex-1"
                  data-testid="input-search-nodes"
                />
                <Button variant="outline" size="icon">
                  <Search className="w-4 h-4" />
                </Button>
              </div>
            </div>

            <TabsContent value="common">
              <ScrollArea className="h-96">
                <div className="grid grid-cols-3 gap-3 p-2">
                  {nodeTypes?.nodes?.slice(0, 12).map((nodeType) => {
                    const Icon = getNodeIcon(nodeType.type);
                    return (
                      <Card 
                        key={nodeType.type} 
                        className="p-3 hover:bg-gray-50 cursor-pointer transition-colors"
                        onClick={() => addNode(nodeType, { x: 100, y: 100 })}
                        data-testid={`node-type-${nodeType.type}`}
                      >
                        <div className="flex items-start gap-2">
                          <Icon className="w-5 h-5 mt-1 flex-shrink-0" />
                          <div className="min-w-0">
                            <div className="font-medium text-sm truncate">{nodeType.name}</div>
                            <div className="text-xs text-gray-500 truncate">{nodeType.category}</div>
                          </div>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </ScrollArea>
            </TabsContent>

            <TabsContent value="triggers">
              <ScrollArea className="h-96">
                <div className="grid grid-cols-3 gap-3 p-2">
                  {nodeTypes?.nodes?.filter(n => n.category?.toLowerCase().includes('trigger'))
                    .map((nodeType) => {
                      const Icon = getNodeIcon(nodeType.type);
                      return (
                        <Card 
                          key={nodeType.type} 
                          className="p-3 hover:bg-gray-50 cursor-pointer transition-colors"
                          onClick={() => addNode(nodeType, { x: 100, y: 100 })}
                          data-testid={`trigger-node-${nodeType.type}`}
                        >
                          <div className="flex items-start gap-2">
                            <Icon className="w-5 h-5 mt-1 flex-shrink-0" />
                            <div className="min-w-0">
                              <div className="font-medium text-sm truncate">{nodeType.name}</div>
                              <div className="text-xs text-gray-500 truncate">{nodeType.category}</div>
                            </div>
                          </div>
                        </Card>
                      );
                    })}
                </div>
              </ScrollArea>
            </TabsContent>

            <TabsContent value="actions">
              <ScrollArea className="h-96">
                <div className="grid grid-cols-3 gap-3 p-2">
                  {nodeTypes?.nodes?.filter(n => !n.category?.toLowerCase().includes('trigger'))
                    .slice(0, 15)
                    .map((nodeType) => {
                      const Icon = getNodeIcon(nodeType.type);
                      return (
                        <Card 
                          key={nodeType.type} 
                          className="p-3 hover:bg-gray-50 cursor-pointer transition-colors"
                          onClick={() => addNode(nodeType, { x: 100, y: 100 })}
                          data-testid={`action-node-${nodeType.type}`}
                        >
                          <div className="flex items-start gap-2">
                            <Icon className="w-5 h-5 mt-1 flex-shrink-0" />
                            <div className="min-w-0">
                              <div className="font-medium text-sm truncate">{nodeType.name}</div>
                              <div className="text-xs text-gray-500 truncate">{nodeType.category}</div>
                            </div>
                          </div>
                        </Card>
                      );
                    })}
                </div>
              </ScrollArea>
            </TabsContent>

            <TabsContent value="all">
              <ScrollArea className="h-96">
                <div className="grid grid-cols-3 gap-3 p-2">
                  {nodeTypes?.nodes?.map((nodeType) => {
                    const Icon = getNodeIcon(nodeType.type);
                    return (
                      <Card 
                        key={nodeType.type} 
                        className="p-3 hover:bg-gray-50 cursor-pointer transition-colors"
                        onClick={() => addNode(nodeType, { x: 100, y: 100 })}
                        data-testid={`all-node-${nodeType.type}`}
                      >
                        <div className="flex items-start gap-2">
                          <Icon className="w-5 h-5 mt-1 flex-shrink-0" />
                          <div className="min-w-0">
                            <div className="font-medium text-sm truncate">{nodeType.name}</div>
                            <div className="text-xs text-gray-500 truncate">{nodeType.category}</div>
                          </div>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </ScrollArea>
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// Wrapper component with layout
export default function CanvasView() {
  return (
    <AppLayout>
      <CanvasViewContent />
    </AppLayout>
  );
}