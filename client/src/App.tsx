import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import Dashboard from "@/pages/dashboard";
import Configuration from "@/pages/configuration";
import NodeLibrary from "@/pages/node-library";
import McpTools from "@/pages/mcp-tools";
import Documentation from "@/pages/documentation";
import Analytics from "@/pages/analytics";
import AiAssistant from "@/pages/ai-assistant";
import McpDashboard from "@/pages/mcp-dashboard";
import CanvasView from "@/pages/canvas-view";
import NotFound from "@/pages/not-found";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Dashboard} />
      <Route path="/dashboard" component={Dashboard} />
      <Route path="/configuration" component={Configuration} />
      <Route path="/node-library" component={NodeLibrary} />
      <Route path="/mcp-tools" component={McpTools} />
      <Route path="/documentation" component={Documentation} />
      <Route path="/analytics" component={Analytics} />
      <Route path="/ai-assistant" component={AiAssistant} />
      <Route path="/mcp-dashboard" component={McpDashboard} />
      <Route path="/canvas" component={CanvasView} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Router />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
