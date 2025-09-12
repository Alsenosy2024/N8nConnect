import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import Sidebar from "@/components/dashboard/sidebar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Bot, Sparkles, CheckCircle, AlertCircle, Zap, Send, FileText, Settings } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

interface WorkflowAnalysis {
  summary: string;
  requiredNodes: string[];
  estimatedComplexity: 'simple' | 'medium' | 'complex';
  suggestedTriggers: string[];
  dataFlow: string[];
  potentialIssues: string[];
}

interface GeneratedWorkflow {
  name: string;
  description: string;
  nodes: any[];
  connections: any;
  settings: any;
}

interface ValidationResult {
  isValid: boolean;
  issues: string[];
}

export default function AiAssistant() {
  const [description, setDescription] = useState("");
  const [currentAnalysis, setCurrentAnalysis] = useState<WorkflowAnalysis | null>(null);
  const [currentWorkflow, setCurrentWorkflow] = useState<GeneratedWorkflow | null>(null);
  const [currentValidation, setCurrentValidation] = useState<ValidationResult | null>(null);
  const [step, setStep] = useState<'describe' | 'analyze' | 'generate' | 'deploy'>('describe');
  const { toast } = useToast();

  // Test n8n connection
  const { data: connectionStatus, isLoading: testingConnection } = useQuery({
    queryKey: ['/api/ai/test-connection'],
    refetchInterval: 30000,
  });

  // Analyze workflow description
  const analyzeMutation = useMutation({
    mutationFn: async (request: { description: string }) => {
      const response = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(request),
      });
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      return await response.json();
    },
    onSuccess: (data: any) => {
      if (data.success && data.analysis) {
        setCurrentAnalysis(data.analysis);
        setStep('analyze');
        toast({
          title: "Analysis Complete",
          description: "Your automation has been analyzed successfully.",
        });
      } else {
        throw new Error(data.message || 'Analysis failed');
      }
    },
    onError: (error: any) => {
      toast({
        title: "Analysis Failed",
        description: error.message || "Failed to analyze your automation request.",
        variant: "destructive",
      });
    },
  });

  // Generate workflow
  const generateMutation = useMutation({
    mutationFn: async ({ request, analysis }: { request: { description: string }, analysis: WorkflowAnalysis }) => {
      const response = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ request, analysis }),
      });
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      return await response.json();
    },
    onSuccess: (data: any) => {
      if (data.success && data.workflow) {
        setCurrentWorkflow(data.workflow);
        setCurrentValidation(data.validation);
        setStep('generate');
        toast({
          title: "Workflow Generated",
          description: "Your n8n workflow has been generated successfully.",
        });
      } else {
        throw new Error(data.message || 'Workflow generation failed');
      }
    },
    onError: (error: any) => {
      toast({
        title: "Generation Failed",
        description: error.message || "Failed to generate workflow.",
        variant: "destructive",
      });
    },
  });

  // Deploy workflow
  const deployMutation = useMutation({
    mutationFn: async (workflow: GeneratedWorkflow) => {
      const response = await fetch('/api/ai/deploy', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ workflow }),
      });
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      return await response.json();
    },
    onSuccess: (data: any) => {
      if (data.success && data.workflowId) {
        setStep('deploy');
        queryClient.invalidateQueries({ queryKey: ['/api/activity'] });
        toast({
          title: "Workflow Deployed",
          description: `Workflow "${data.workflow?.name || 'Generated workflow'}" has been created in your n8n account.`,
        });
      } else {
        throw new Error(data.message || 'Deployment failed');
      }
    },
    onError: (error: any) => {
      toast({
        title: "Deployment Failed",
        description: error.message || "Failed to deploy workflow to n8n.",
        variant: "destructive",
      });
    },
  });

  const handleAnalyze = () => {
    if (!description.trim()) {
      toast({
        title: "Description Required",
        description: "Please describe the automation you want to create.",
        variant: "destructive",
      });
      return;
    }
    analyzeMutation.mutate({ description });
  };

  const handleGenerate = () => {
    if (!currentAnalysis) return;
    generateMutation.mutate({ 
      request: { description }, 
      analysis: currentAnalysis 
    });
  };

  const handleDeploy = () => {
    if (!currentWorkflow) return;
    deployMutation.mutate(currentWorkflow);
  };

  const handleStartOver = () => {
    setDescription("");
    setCurrentAnalysis(null);
    setCurrentWorkflow(null);
    setCurrentValidation(null);
    setStep('describe');
  };

  const getComplexityColor = (complexity: string) => {
    switch (complexity) {
      case 'simple': return 'bg-green-100 text-green-800 border-green-200';
      case 'medium': return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'complex': return 'bg-red-100 text-red-800 border-red-200';
      default: return 'bg-gray-100 text-gray-800 border-gray-200';
    }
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
                Describe your automation and I'll create the n8n workflow for you
              </p>
            </div>
            
            {/* Connection Status */}
            <div className="flex items-center gap-2">
              {testingConnection ? (
                <Badge variant="outline" className="bg-blue-100 text-blue-800">Checking...</Badge>
              ) : (connectionStatus as any)?.success ? (
                <Badge variant="outline" className="bg-green-100 text-green-800 border-green-200">
                  <CheckCircle className="h-3 w-3 mr-1" />
                  n8n Connected
                </Badge>
              ) : (
                <Badge variant="outline" className="bg-red-100 text-red-800 border-red-200">
                  <AlertCircle className="h-3 w-3 mr-1" />
                  n8n Disconnected
                </Badge>
              )}
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-auto p-6" data-testid="ai-assistant-content">
          
          {/* Step 1: Describe Automation */}
          <Card className="mb-6" data-testid="card-describe">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                  step === 'describe' ? 'bg-primary text-primary-foreground' : 
                  ['analyze', 'generate', 'deploy'].includes(step) ? 'bg-green-600 text-white' : 'bg-muted'
                }`}>
                  1
                </div>
                Describe Your Automation
              </CardTitle>
              <CardDescription>
                Tell me what you want to automate. Be as detailed as possible about the process, triggers, and desired outcomes.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Textarea
                placeholder="Example: I want to automatically send a Slack message to my team channel whenever a new order is received in my Shopify store. The message should include the customer name, order total, and order items..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="min-h-32"
                disabled={step !== 'describe'}
                data-testid="textarea-description"
              />
              
              <div className="flex gap-2">
                <Button 
                  onClick={handleAnalyze}
                  disabled={!description.trim() || analyzeMutation.isPending || !(connectionStatus as any)?.success}
                  className="flex items-center gap-2"
                  data-testid="button-analyze"
                >
                  {analyzeMutation.isPending ? (
                    <>
                      <Sparkles className="h-4 w-4 animate-spin" />
                      Analyzing...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Analyze Automation
                    </>
                  )}
                </Button>
                
                {step !== 'describe' && (
                  <Button variant="outline" onClick={handleStartOver} data-testid="button-start-over">
                    Start Over
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Step 2: Analysis Results */}
          {currentAnalysis && (
            <Card className="mb-6" data-testid="card-analysis">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                    step === 'analyze' ? 'bg-primary text-primary-foreground' : 
                    ['generate', 'deploy'].includes(step) ? 'bg-green-600 text-white' : 'bg-muted'
                  }`}>
                    2
                  </div>
                  Analysis Results
                </CardTitle>
                <CardDescription>
                  Here's what I understand about your automation requirements.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div>
                  <h4 className="font-medium mb-2">Summary</h4>
                  <p className="text-sm text-muted-foreground leading-relaxed">{currentAnalysis.summary}</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <h4 className="font-medium mb-2">Required Nodes</h4>
                    <div className="flex flex-wrap gap-2">
                      {currentAnalysis.requiredNodes.map((node, index) => (
                        <Badge key={index} variant="outline" className="text-xs">
                          {node}
                        </Badge>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h4 className="font-medium mb-2">Complexity</h4>
                    <Badge 
                      variant="outline" 
                      className={getComplexityColor(currentAnalysis.estimatedComplexity)}
                      data-testid="badge-complexity"
                    >
                      {currentAnalysis.estimatedComplexity.charAt(0).toUpperCase() + currentAnalysis.estimatedComplexity.slice(1)}
                    </Badge>
                  </div>
                </div>

                <div>
                  <h4 className="font-medium mb-2">Suggested Triggers</h4>
                  <div className="space-y-1">
                    {currentAnalysis.suggestedTriggers.map((trigger, index) => (
                      <div key={index} className="text-sm text-muted-foreground flex items-center gap-2">
                        <Zap className="h-3 w-3" />
                        {trigger}
                      </div>
                    ))}
                  </div>
                </div>

                {currentAnalysis.potentialIssues.length > 0 && (
                  <div>
                    <h4 className="font-medium mb-2 text-amber-600">Potential Issues</h4>
                    <div className="space-y-1">
                      {currentAnalysis.potentialIssues.map((issue, index) => (
                        <div key={index} className="text-sm text-amber-600 flex items-center gap-2">
                          <AlertCircle className="h-3 w-3" />
                          {issue}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <Button 
                  onClick={handleGenerate}
                  disabled={generateMutation.isPending}
                  className="flex items-center gap-2"
                  data-testid="button-generate"
                >
                  {generateMutation.isPending ? (
                    <>
                      <Settings className="h-4 w-4 animate-spin" />
                      Generating Workflow...
                    </>
                  ) : (
                    <>
                      <FileText className="h-4 w-4" />
                      Generate n8n Workflow
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Step 3: Generated Workflow */}
          {currentWorkflow && currentValidation && (
            <Card className="mb-6" data-testid="card-workflow">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                    step === 'generate' ? 'bg-primary text-primary-foreground' : 
                    step === 'deploy' ? 'bg-green-600 text-white' : 'bg-muted'
                  }`}>
                    3
                  </div>
                  Generated Workflow
                </CardTitle>
                <CardDescription>
                  Your n8n workflow is ready for deployment.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div>
                  <h4 className="font-medium mb-2">Workflow Details</h4>
                  <div className="bg-muted/50 p-4 rounded-lg space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">Name:</span>
                      <span className="text-sm">{currentWorkflow.name}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">Nodes:</span>
                      <span className="text-sm">{currentWorkflow.nodes.length}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">Description:</span>
                      <span className="text-sm text-right max-w-64">{currentWorkflow.description}</span>
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="font-medium mb-2">Validation Results</h4>
                  <div className="flex items-center gap-2 mb-2">
                    {currentValidation.isValid ? (
                      <Badge variant="outline" className="bg-green-100 text-green-800 border-green-200">
                        <CheckCircle className="h-3 w-3 mr-1" />
                        Valid Workflow
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="bg-red-100 text-red-800 border-red-200">
                        <AlertCircle className="h-3 w-3 mr-1" />
                        Issues Found
                      </Badge>
                    )}
                  </div>
                  
                  {currentValidation.issues.length > 0 && (
                    <div className="space-y-1">
                      {currentValidation.issues.map((issue, index) => (
                        <div key={index} className="text-sm text-red-600 flex items-center gap-2">
                          <AlertCircle className="h-3 w-3" />
                          {issue}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <Button 
                  onClick={handleDeploy}
                  disabled={!currentValidation.isValid || deployMutation.isPending || !(connectionStatus as any)?.success}
                  className="flex items-center gap-2"
                  data-testid="button-deploy"
                >
                  {deployMutation.isPending ? (
                    <>
                      <Send className="h-4 w-4 animate-spin" />
                      Deploying to n8n...
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      Deploy to n8n
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Step 4: Deployment Success */}
          {step === 'deploy' && (
            <Card data-testid="card-deployed">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-full bg-green-600 text-white flex items-center justify-center text-xs font-bold">
                    ✓
                  </div>
                  Workflow Deployed Successfully!
                </CardTitle>
                <CardDescription>
                  Your automation is now available in your n8n account.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="bg-green-50 border border-green-200 p-4 rounded-lg">
                  <div className="flex items-center gap-2 mb-2">
                    <CheckCircle className="h-5 w-5 text-green-600" />
                    <span className="font-medium text-green-800">Deployment Complete</span>
                  </div>
                  <p className="text-sm text-green-700">
                    Your workflow "{currentWorkflow?.name}" has been created in your n8n account. 
                    You can now activate it and start automating your processes.
                  </p>
                </div>

                <div className="flex gap-2">
                  <Button onClick={handleStartOver} data-testid="button-create-another">
                    Create Another Workflow
                  </Button>
                  <Button variant="outline" onClick={() => window.open((connectionStatus as any)?.n8nUrl || 'https://alsenosy.app.n8n.cloud', '_blank')} data-testid="button-open-n8n">
                    Open n8n Dashboard
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

        </div>
      </main>
    </div>
  );
}