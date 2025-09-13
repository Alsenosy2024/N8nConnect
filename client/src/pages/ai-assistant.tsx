import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import Sidebar from "@/components/dashboard/sidebar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Bot, Sparkles, CheckCircle, AlertCircle, Zap, Send, Loader, Edit } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

export default function AiAssistant() {
  const [description, setDescription] = useState("");
  const [builtWorkflow, setBuiltWorkflow] = useState<any | null>(null);
  const [step, setStep] = useState<'describe' | 'building' | 'complete'>('describe');
  const [mode, setMode] = useState<'create' | 'modify'>('create');
  const [selectedWorkflow, setSelectedWorkflow] = useState<any | null>(null);
  const [modificationDescription, setModificationDescription] = useState("");
  const { toast } = useToast();

  // Test OpenAI connection
  const { data: connectionStatus, isLoading: testingConnection } = useQuery({
    queryKey: ['/api/ai/test-connection'],
    refetchInterval: 30000,
  });

  // Fetch existing workflows for modification
  const { data: workflows, isLoading: loadingWorkflows } = useQuery({
    queryKey: ['/api/workflows'],
    enabled: mode === 'modify',
  });

  // Build automation with MCP - NEW MAIN METHOD
  const buildAutomationMutation = useMutation({
    mutationFn: async (request: { description: string }) => {
      const response = await apiRequest('POST', '/api/ai/build', request);
      return await response.json();
    },
    onSuccess: (data: any) => {
      if (data.success) {
        setBuiltWorkflow(data);
        setStep('complete');
        queryClient.invalidateQueries({ queryKey: ['/api/activity'] });
        toast({
          title: "🎉 Automation Built Successfully!",
          description: `Your automation "${data.workflow?.name || 'Untitled'}" has been created in n8n using MCP protocol.`,
        });
      } else {
        throw new Error(data.message || 'Automation building failed');
      }
    },
    onError: (error: any) => {
      setStep('describe');
      toast({
        title: "❌ Automation Building Failed",
        description: error.message || "Failed to build your automation.",
        variant: "destructive",
      });
    },
  });

  // Modify workflow with MCP
  const modifyWorkflowMutation = useMutation({
    mutationFn: async (request: { workflowId: string; description: string }) => {
      const response = await apiRequest('POST', '/api/ai/modify', request);
      return await response.json();
    },
    onSuccess: (data: any) => {
      if (data.success) {
        setBuiltWorkflow(data);
        setStep('complete');
        queryClient.invalidateQueries({ queryKey: ['/api/activity'] });
        toast({
          title: "🎉 Workflow Modified Successfully!",
          description: `Your workflow "${data.workflow?.name || 'Untitled'}" has been modified using MCP protocol.`,
        });
      } else {
        throw new Error(data.message || 'Workflow modification failed');
      }
    },
    onError: (error: any) => {
      setStep('describe');
      toast({
        title: "❌ Workflow Modification Failed",
        description: error.message || "Failed to modify your workflow.",
        variant: "destructive",
      });
    },
  });

  // Helper functions
  const handleBuildAutomation = () => {
    if (!description.trim()) {
      toast({
        title: "Description Required",
        description: "Please describe the automation you want to build.",
        variant: "destructive",
      });
      return;
    }
    
    setStep('building');
    buildAutomationMutation.mutate({ description });
  };

  const handleModifyWorkflow = () => {
    console.log('🔧 handleModifyWorkflow called - selectedWorkflow:', selectedWorkflow);
    console.log('🔧 handleModifyWorkflow called - modificationDescription:', modificationDescription);
    
    if (!selectedWorkflow || !modificationDescription.trim()) {
      console.log('❌ Validation failed - selectedWorkflow:', selectedWorkflow, 'description:', modificationDescription);
      toast({
        title: "Information Required",
        description: "Please select a workflow and describe the modifications you want to make.",
        variant: "destructive",
      });
      return;
    }
    
    console.log('✅ Starting workflow modification for workflow ID:', selectedWorkflow.id);
    setStep('building');
    modifyWorkflowMutation.mutate({ 
      workflowId: selectedWorkflow.id, 
      description: modificationDescription 
    });
  };

  const handleStartOver = () => {
    setDescription("");
    setModificationDescription("");
    setSelectedWorkflow(null);
    setBuiltWorkflow(null);
    setStep('describe');
    setMode('create');
  };

  return (
    <div className="flex h-screen bg-background" data-testid="ai-assistant-container">
      <Sidebar />
      
      <main className="flex-1 flex flex-col overflow-hidden">
        <header className="bg-card border-b border-border px-6 py-4" data-testid="ai-assistant-header">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold flex items-center gap-2" data-testid="header-title">
                <Bot className="h-8 w-8 text-primary" />
                AI Workflow Assistant
              </h2>
              <p className="text-muted-foreground" data-testid="header-subtitle">
                Describe your automation and I'll build it directly in your n8n instance using MCP
              </p>
            </div>
            
            {/* Connection Status */}
            <div className="flex items-center gap-2">
              {testingConnection ? (
                <Badge variant="outline" className="bg-blue-100 text-blue-800">Checking...</Badge>
              ) : (connectionStatus as any)?.success ? (
                <Badge variant="outline" className="bg-green-100 text-green-800 border-green-200">
                  <CheckCircle className="h-3 w-3 mr-1" />
                  AI Ready ({(connectionStatus as any)?.message?.match(/\d+/)?.[0] || 0} models)
                </Badge>
              ) : (
                <Badge variant="outline" className="bg-red-100 text-red-800 border-red-200">
                  <AlertCircle className="h-3 w-3 mr-1" />
                  AI Offline
                </Badge>
              )}
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-auto p-6">
          <div className="max-w-4xl mx-auto space-y-6">
            
            {/* Mode Selector */}
            {step === 'describe' && (
              <Card data-testid="mode-selector">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Bot className="h-5 w-5 text-primary" />
                    Choose Action
                  </CardTitle>
                  <CardDescription>
                    Would you like to create a new automation or modify an existing one?
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex gap-4">
                    <Button 
                      variant={mode === 'create' ? 'default' : 'outline'}
                      onClick={() => setMode('create')}
                      className="flex-1"
                      data-testid="button-create-mode"
                    >
                      <Sparkles className="h-4 w-4 mr-2" />
                      Create New Automation
                    </Button>
                    <Button 
                      variant={mode === 'modify' ? 'default' : 'outline'}
                      onClick={() => setMode('modify')}
                      className="flex-1"
                      data-testid="button-modify-mode"
                    >
                      <Edit className="h-4 w-4 mr-2" />
                      Modify Existing Workflow
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
            
            {/* Create New Automation */}
            {step === 'describe' && mode === 'create' && (
              <Card data-testid="describe-step">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Sparkles className="h-5 w-5 text-primary" />
                    Describe Your Automation
                  </CardTitle>
                  <CardDescription>
                    Tell me what automation you want to create and I'll build it for you using MCP protocol
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <Textarea
                    data-testid="input-description"
                    placeholder="Example: Send a Slack notification when a new email arrives in Gmail..."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="min-h-32"
                  />
                  
                  <div className="flex gap-2">
                    <Button 
                      data-testid="button-build-automation"
                      onClick={handleBuildAutomation}
                      disabled={!description.trim() || !(connectionStatus as any)?.success}
                      className="flex items-center gap-2"
                    >
                      <Zap className="h-4 w-4" />
                      Build Automation with MCP
                    </Button>
                  </div>
                  
                  {!(connectionStatus as any)?.success && (
                    <div className="text-sm text-muted-foreground bg-yellow-50 p-3 rounded-md border border-yellow-200">
                      <AlertCircle className="h-4 w-4 inline mr-2" />
                      AI service is not available. Please check the connection.
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Modify Existing Workflow */}
            {step === 'describe' && mode === 'modify' && (
              <Card data-testid="modify-step">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Edit className="h-5 w-5 text-primary" />
                    Modify Existing Workflow
                  </CardTitle>
                  <CardDescription>
                    Select a workflow to modify and describe the changes you want to make
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* Workflow Selection */}
                  <div>
                    <label className="text-sm font-medium mb-2 block">
                      Select Workflow to Modify
                    </label>
                    {loadingWorkflows ? (
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Loader className="h-4 w-4 animate-spin" />
                        Loading workflows...
                      </div>
                    ) : workflows?.success && workflows.workflows?.length > 0 ? (
                      <Select 
                        value={selectedWorkflow?.id || ""}
                        onValueChange={(value) => {
                          const workflow = workflows.workflows.find((w: any) => w.id === value);
                          setSelectedWorkflow(workflow);
                        }}
                        data-testid="select-workflow"
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Choose a workflow to modify..." />
                        </SelectTrigger>
                        <SelectContent>
                          {workflows.workflows.map((workflow: any) => (
                            <SelectItem key={workflow.id} value={workflow.id}>
                              {workflow.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <div className="text-sm text-muted-foreground p-3 bg-yellow-50 rounded-md border border-yellow-200">
                        <AlertCircle className="h-4 w-4 inline mr-2" />
                        No workflows found. Create some workflows first, then come back to modify them.
                      </div>
                    )}
                  </div>

                  {/* Modification Description */}
                  <div>
                    <label className="text-sm font-medium mb-2 block">
                      Describe Your Modifications
                    </label>
                    <Textarea
                      data-testid="input-modification-description"
                      placeholder="Example: Add a delay of 5 minutes before sending the email..."
                      value={modificationDescription}
                      onChange={(e) => setModificationDescription(e.target.value)}
                      className="min-h-32"
                    />
                  </div>
                  
                  <div className="flex gap-2">
                    <Button 
                      data-testid="button-modify-workflow"
                      onClick={handleModifyWorkflow}
                      disabled={!selectedWorkflow || !modificationDescription.trim() || !(connectionStatus as any)?.success}
                      className="flex items-center gap-2"
                    >
                      <Edit className="h-4 w-4" />
                      Modify Workflow with MCP
                    </Button>
                  </div>
                  
                  {selectedWorkflow && (
                    <div className="p-3 bg-blue-50 rounded-md border border-blue-200">
                      <p className="text-sm text-blue-800">
                        <strong>Selected:</strong> {selectedWorkflow.name}
                      </p>
                    </div>
                  )}

                  {!(connectionStatus as any)?.success && (
                    <div className="text-sm text-muted-foreground bg-yellow-50 p-3 rounded-md border border-yellow-200">
                      <AlertCircle className="h-4 w-4 inline mr-2" />
                      AI service is not available. Please check the connection.
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
            
            {/* Building Step */}
            {step === 'building' && (
              <Card data-testid="building-step">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Loader className="h-5 w-5 text-primary animate-spin" />
                    Building Your Automation...
                  </CardTitle>
                  <CardDescription>
                    AI is analyzing your request and creating the workflow using MCP protocol
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-sm">
                      <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse"></div>
                      Analyzing automation requirements...
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse"></div>
                      Generating n8n workflow...
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse"></div>
                      Creating workflow in n8n via MCP...
                    </div>
                  </div>
                  
                  <div className="mt-4 p-3 bg-blue-50 rounded-md border border-blue-200">
                    <p className="text-sm text-blue-800">
                      <strong>Request:</strong> {description}
                    </p>
                  </div>
                </CardContent>
              </Card>
            )}
            
            {/* Complete Step */}
            {step === 'complete' && builtWorkflow && (
              <Card data-testid="complete-step">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-green-700">
                    <CheckCircle className="h-5 w-5" />
                    Automation Built Successfully!
                  </CardTitle>
                  <CardDescription>
                    Your automation has been created and deployed to your n8n instance
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-4">
                    <div className="p-4 bg-green-50 border border-green-200 rounded-md">
                      <h4 className="font-semibold text-green-800">
                        🎉 {builtWorkflow.workflow?.name || 'Automation Created'}
                      </h4>
                      <p className="text-sm text-green-700 mt-1">
                        {builtWorkflow.message}
                      </p>
                      {builtWorkflow.workflowId && (
                        <p className="text-xs text-green-600 mt-2">
                          Workflow ID: {builtWorkflow.workflowId}
                        </p>
                      )}
                    </div>
                    
                    <div className="p-3 bg-blue-50 rounded-md border border-blue-200">
                      <p className="text-sm text-blue-800">
                        <strong>Original Request:</strong> {description}
                      </p>
                    </div>
                  </div>
                  
                  <Separator />
                  
                  <div className="flex gap-2">
                    <Button 
                      data-testid="button-start-over"
                      variant="outline" 
                      onClick={handleStartOver}
                    >
                      Build Another Automation
                    </Button>
                    
                    <Button 
                      data-testid="button-view-n8n"
                      onClick={() => window.open('https://alsenosy.app.n8n.cloud', '_blank')}
                      className="flex items-center gap-2"
                    >
                      <Send className="h-4 w-4" />
                      View in n8n
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
            
            {/* How it Works */}
            <Card data-testid="how-it-works">
              <CardHeader>
                <CardTitle className="text-lg">How MCP-Based Automation Works</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid gap-3 text-sm">
                  <div className="flex items-start gap-2">
                    <div className="w-6 h-6 bg-primary/10 rounded-full flex items-center justify-center text-xs font-semibold">1</div>
                    <div>
                      <strong>AI Analysis:</strong> Analyzes your description and determines required n8n nodes
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <div className="w-6 h-6 bg-primary/10 rounded-full flex items-center justify-center text-xs font-semibold">2</div>
                    <div>
                      <strong>Workflow Generation:</strong> Creates a complete n8n workflow with proper configurations
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <div className="w-6 h-6 bg-primary/10 rounded-full flex items-center justify-center text-xs font-semibold">3</div>
                    <div>
                      <strong>MCP Deployment:</strong> Uses Model Context Protocol to create the workflow directly in your n8n instance
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}