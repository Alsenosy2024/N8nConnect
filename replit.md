# Overview

This is an MCP (Model Context Protocol) server application that provides AI assistants (like Claude, ChatGPT, etc.) with deep access to n8n workflow automation platform. The system exposes n8n node documentation, properties, operations, and optionally workflow management capabilities through both STDIO and HTTP interfaces. It features a React-based dashboard for monitoring and configuration, comprehensive node validation tools, and SQLite database for caching n8n metadata.

# User Preferences

Preferred communication style: Simple, everyday language.

# System Architecture

## Frontend Architecture
- **React Single Page Application**: Built with Vite, TypeScript, and modern React patterns
- **Component Library**: Shadcn/ui components with Radix UI primitives for accessibility
- **Styling**: Tailwind CSS with custom design system variables and dark mode support
- **State Management**: TanStack Query for server state, local React state for UI
- **Routing**: Wouter for lightweight client-side routing
- **Dashboard Interface**: Comprehensive monitoring interface with real-time workflow execution monitoring, WebSocket connectivity, execution statistics, and performance metrics
- **Real-time Updates**: WebSocket integration for live workflow execution status and metrics broadcasting

## Backend Architecture
- **Express.js Server**: Main application server with middleware for logging and error handling
- **MCP Protocol Implementation**: Dual-mode server supporting both STDIO (Claude Desktop) and HTTP (remote clients) protocols
- **Tool Architecture**: Modular tool system with three categories:
  - Documentation tools (search, list, info retrieval)
  - Validation tools (node configuration validation)
  - Management tools (workflow CRUD operations - optional)
- **Database Layer**: SQLite with Better-sqlite3 for node metadata, properties, operations, and full-text search
- **Service Layer**: N8n API integration service with connection testing and error handling
- **Real-time Monitoring**: WebSocket service for live workflow execution updates with automatic polling and broadcasting
- **Execution Tracking**: PostgreSQL-based comprehensive execution monitoring with workflow metrics and performance analytics

## Data Storage Solutions
- **SQLite Database**: Primary storage for n8n node metadata with FTS (Full-Text Search) capabilities
- **Database Schema**: Tables for nodes, node_properties, node_operations, node_docs, and search indices
- **Seeding System**: Automated database population with comprehensive n8n node data
- **In-Memory Storage**: MemStorage implementation for user management (development/demo purposes)

## Authentication and Authorization
- **Environment-Based Configuration**: N8N_API_URL and N8N_API_KEY for n8n instance connection
- **Optional Management Tools**: Management capabilities only enabled when API credentials are provided
- **Session Management**: Express session handling with memory store for development

## External Service Integrations
- **N8n API Integration**: Full workflow management capabilities including create, read, update, delete operations
- **MCP Protocol**: Standards-compliant implementation for AI assistant integration
- **Connection Testing**: Automated health checks for n8n instance connectivity
- **Error Handling**: Comprehensive error handling with fallback mechanisms for offline operation

## Build and Development
- **TypeScript Configuration**: Strict type checking with ESNext modules and bundler resolution
- **Vite Development**: Hot module replacement with source maps and development overlays
- **Production Build**: Optimized builds with esbuild for server bundling and Vite for client
- **Database Migration**: Drizzle ORM configuration for PostgreSQL with automatic schema management