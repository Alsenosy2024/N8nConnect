import Sidebar from "@/components/dashboard/sidebar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BookOpen, ExternalLink, Download, Search, Code, FileText } from "lucide-react";

const documentationSections = [
  {
    id: "getting-started",
    title: "Getting Started",
    description: "Quick start guide for setting up and using the MCP server",
    type: "Guide",
    difficulty: "Beginner",
    readTime: "5 min"
  },
  {
    id: "api-reference", 
    title: "API Reference",
    description: "Complete reference for all available MCP tools and endpoints",
    type: "Reference",
    difficulty: "Intermediate", 
    readTime: "15 min"
  },
  {
    id: "node-documentation",
    title: "Node Documentation", 
    description: "Comprehensive documentation for all n8n nodes and their parameters",
    type: "Reference",
    difficulty: "Intermediate",
    readTime: "Variable"
  },
  {
    id: "workflow-examples",
    title: "Workflow Examples",
    description: "Example workflows and use cases for common automation scenarios",
    type: "Examples",
    difficulty: "Intermediate",
    readTime: "10 min"
  },
  {
    id: "configuration",
    title: "Configuration Guide", 
    description: "Detailed configuration options and environment setup",
    type: "Guide",
    difficulty: "Advanced",
    readTime: "8 min"
  },
  {
    id: "troubleshooting",
    title: "Troubleshooting",
    description: "Common issues and solutions for MCP server setup and usage", 
    type: "Guide",
    difficulty: "Beginner",
    readTime: "6 min"
  },
  {
    id: "claude-integration",
    title: "Claude Desktop Integration",
    description: "Step-by-step guide for integrating with Claude Desktop application",
    type: "Guide", 
    difficulty: "Beginner",
    readTime: "7 min"
  },
  {
    id: "http-api",
    title: "HTTP API Usage",
    description: "Using the MCP server via HTTP endpoints for remote integration",
    type: "Reference",
    difficulty: "Advanced",
    readTime: "12 min"
  }
];

const quickLinks = [
  {
    title: "Claude Desktop Setup",
    description: "Configure Claude Desktop to use this MCP server",
    icon: Code,
    href: "#claude-integration"
  },
  {
    title: "n8n Node Reference", 
    description: "Browse all available n8n nodes and their documentation",
    icon: FileText,
    href: "#node-documentation"
  },
  {
    title: "API Endpoints",
    description: "Complete list of HTTP API endpoints and usage",
    icon: ExternalLink,
    href: "#http-api"
  },
  {
    title: "Example Workflows",
    description: "Ready-to-use workflow examples and templates",
    icon: Download,
    href: "#workflow-examples"
  }
];

export default function Documentation() {
  const getDifficultyColor = (difficulty: string) => {
    switch (difficulty) {
      case "Beginner": return "bg-green-100 text-green-800 border-green-200";
      case "Intermediate": return "bg-yellow-100 text-yellow-800 border-yellow-200";
      case "Advanced": return "bg-red-100 text-red-800 border-red-200";
      default: return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case "Guide": return "bg-blue-100 text-blue-800 border-blue-200";
      case "Reference": return "bg-purple-100 text-purple-800 border-purple-200";
      case "Examples": return "bg-orange-100 text-orange-800 border-orange-200";
      default: return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  return (
    <div className="flex h-screen bg-background" data-testid="documentation-container">
      <Sidebar />
      
      <main className="flex-1 flex flex-col overflow-hidden">
        <header className="bg-card border-b border-border px-6 py-4" data-testid="documentation-header">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold" data-testid="header-title">Documentation</h2>
              <p className="text-muted-foreground" data-testid="header-subtitle">
                Comprehensive guides and references for the MCP server
              </p>
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-auto p-6" data-testid="documentation-content">
          
          {/* Search */}
          <div className="mb-8">
            <div className="relative max-w-md">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search documentation..."
                className="pl-10"
                data-testid="input-search-docs"
              />
            </div>
          </div>

          {/* Quick Links */}
          <div className="mb-8">
            <h3 className="text-lg font-semibold mb-4">Quick Links</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {quickLinks.map((link) => {
                const IconComponent = link.icon;
                return (
                  <Card key={link.title} className="cursor-pointer hover:shadow-md transition-shadow" data-testid={`quick-link-${link.title.replace(/\s+/g, '-').toLowerCase()}`}>
                    <CardContent className="p-4">
                      <div className="flex items-start gap-3">
                        <div className="p-2 bg-primary/10 rounded-md">
                          <IconComponent className="h-5 w-5 text-primary" />
                        </div>
                        <div className="flex-1">
                          <h4 className="font-medium text-sm mb-1">{link.title}</h4>
                          <p className="text-xs text-muted-foreground leading-relaxed">{link.description}</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>

          {/* Documentation Sections */}
          <div>
            <h3 className="text-lg font-semibold mb-4">Documentation Sections</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {documentationSections.map((section) => (
                <Card key={section.id} className="cursor-pointer hover:shadow-md transition-shadow" data-testid={`doc-section-${section.id}`}>
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <BookOpen className="h-5 w-5 text-primary" />
                        <CardTitle className="text-base" data-testid={`section-title-${section.id}`}>
                          {section.title}
                        </CardTitle>
                      </div>
                      <ExternalLink className="h-4 w-4 text-muted-foreground" />
                    </div>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <CardDescription className="mb-4 text-sm leading-relaxed">
                      {section.description}
                    </CardDescription>
                    
                    <div className="flex items-center justify-between">
                      <div className="flex gap-2">
                        <Badge 
                          variant="outline" 
                          className={getTypeColor(section.type)}
                          data-testid={`section-type-${section.id}`}
                        >
                          {section.type}
                        </Badge>
                        <Badge 
                          variant="outline"
                          className={getDifficultyColor(section.difficulty)}
                          data-testid={`section-difficulty-${section.id}`}
                        >
                          {section.difficulty}
                        </Badge>
                      </div>
                      
                      <span className="text-xs text-muted-foreground" data-testid={`section-read-time-${section.id}`}>
                        {section.readTime}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>

          {/* Additional Resources */}
          <div className="mt-8 p-6 bg-muted/50 rounded-lg" data-testid="additional-resources">
            <h3 className="text-lg font-semibold mb-4">Additional Resources</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
              <div>
                <h4 className="font-medium mb-2">External Links</h4>
                <ul className="space-y-1 text-muted-foreground">
                  <li><a href="https://n8n.io/docs" className="hover:text-foreground transition-colors">n8n Official Documentation</a></li>
                  <li><a href="https://docs.anthropic.com/claude/docs/mcp" className="hover:text-foreground transition-colors">Model Context Protocol Specification</a></li>
                  <li><a href="https://github.com/n8n-io/n8n" className="hover:text-foreground transition-colors">n8n GitHub Repository</a></li>
                </ul>
              </div>
              <div>
                <h4 className="font-medium mb-2">Community</h4>
                <ul className="space-y-1 text-muted-foreground">
                  <li><a href="#" className="hover:text-foreground transition-colors">Discord Community</a></li>
                  <li><a href="#" className="hover:text-foreground transition-colors">GitHub Discussions</a></li>
                  <li><a href="#" className="hover:text-foreground transition-colors">Stack Overflow</a></li>
                </ul>
              </div>
              <div>
                <h4 className="font-medium mb-2">Support</h4>
                <ul className="space-y-1 text-muted-foreground">
                  <li><a href="#" className="hover:text-foreground transition-colors">Report Issues</a></li>
                  <li><a href="#" className="hover:text-foreground transition-colors">Feature Requests</a></li>
                  <li><a href="#" className="hover:text-foreground transition-colors">Contact Support</a></li>
                </ul>
              </div>
            </div>
          </div>

        </div>
      </main>
    </div>
  );
}