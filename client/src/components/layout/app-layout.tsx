import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import {
  SidebarProvider,
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarFooter,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar';
import { Button } from '@/components/ui/button';
import { Menu, X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface AppLayoutProps {
  children: React.ReactNode;
}

function AppSidebar() {
  const [location] = useLocation();
  const { state } = useSidebar();
  const isCollapsed = state === 'collapsed';

  const navItems = [
    { href: '/', label: 'Dashboard', icon: 'fas fa-tachometer-alt', testId: 'nav-dashboard' },
    { href: '/configuration', label: 'Configuration', icon: 'fas fa-cog', testId: 'nav-configuration' },
    { href: '/node-library', label: 'Node Library', icon: 'fas fa-puzzle-piece', testId: 'nav-node-library' },
    { href: '/mcp-tools', label: 'MCP Tools', icon: 'fas fa-tools', testId: 'nav-mcp-tools' },
    { href: '/documentation', label: 'Documentation', icon: 'fas fa-book', testId: 'nav-documentation' },
    { href: '/analytics', label: 'Analytics', icon: 'fas fa-chart-line', testId: 'nav-analytics' },
    { href: '/ai-assistant', label: 'AI Assistant', icon: 'fas fa-robot', testId: 'nav-ai-assistant' },
    { href: '/canvas', label: 'Canvas', icon: 'fas fa-project-diagram', testId: 'nav-canvas' },
  ];

  return (
    <Sidebar variant="sidebar" collapsible="icon" data-testid="sidebar">
      {/* Header */}
      <SidebarHeader className="border-b border-border">
        <div className="flex items-center gap-3 p-6">
          <div className="w-10 h-10 bg-primary rounded-lg flex items-center justify-center">
            <i className="fas fa-network-wired text-primary-foreground text-lg"></i>
          </div>
          {!isCollapsed && (
            <div>
              <h1 className="font-bold text-lg" data-testid="app-title">N8N MCP</h1>
              <p className="text-sm text-muted-foreground" data-testid="app-version">v2.8.0</p>
            </div>
          )}
        </div>
      </SidebarHeader>

      {/* Navigation */}
      <SidebarContent>
        <SidebarMenu className="px-4 py-4 space-y-2" data-testid="sidebar-nav">
          {navItems.map((item) => (
            <SidebarMenuItem key={item.href}>
              <SidebarMenuButton 
                asChild
                isActive={location === item.href || (item.href === '/' && location === '/dashboard')}
                tooltip={isCollapsed ? item.label : undefined}
              >
                <Link 
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2 rounded-md transition-colors w-full",
                    location === item.href || (item.href === '/' && location === '/dashboard')
                      ? 'bg-primary text-primary-foreground' 
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  )}
                  data-testid={item.testId}
                >
                  <i className={item.icon}></i>
                  {!isCollapsed && <span>{item.label}</span>}
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarContent>

      {/* Footer */}
      <SidebarFooter className="border-t border-border">
        <div className="p-4" data-testid="sidebar-footer">
          <div className="flex items-center gap-2 text-sm">
            <div className="w-2 h-2 bg-accent rounded-full" data-testid="connection-indicator"></div>
            {!isCollapsed && (
              <span className="text-muted-foreground" data-testid="connection-status">
                Connected to alsenosy.app.n8n.cloud
              </span>
            )}
          </div>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}

function SidebarToggleButton() {
  const { toggleSidebar, state } = useSidebar();
  const isCollapsed = state === 'collapsed';

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={toggleSidebar}
      className="h-8 w-8"
      data-testid="sidebar-toggle"
    >
      {isCollapsed ? <Menu className="h-4 w-4" /> : <X className="h-4 w-4" />}
    </Button>
  );
}

export default function AppLayout({ children }: AppLayoutProps) {
  return (
    <SidebarProvider defaultOpen={true}>
      <div className="flex h-screen bg-background">
        <AppSidebar />
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Top bar with toggle button */}
          <div className="flex items-center gap-2 p-2 border-b border-border bg-card">
            <SidebarTrigger className="h-8 w-8" data-testid="sidebar-trigger" />
            <div className="flex-1" />
          </div>
          
          {/* Main content */}
          <main className="flex-1 overflow-auto">
            {children}
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}