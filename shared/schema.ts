import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, real } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// MCP Server Status
export const mcpServerStatus = pgTable("mcp_server_status", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  mode: text("mode").notNull(), // 'stdio' or 'http'
  status: text("status").notNull(), // 'online', 'offline', 'error'
  lastActive: text("last_active"),
  port: integer("port"),
  connectedClients: integer("connected_clients").default(0),
});

// N8N Connection Configuration
export const n8nConfig = pgTable("n8n_config", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  url: text("url").notNull(),
  apiKey: text("api_key"),
  status: text("status").notNull(), // 'connected', 'disconnected', 'error'
  lastSync: text("last_sync"),
  nodeCount: integer("node_count").default(0),
});

// MCP Tool Usage Analytics
export const mcpToolUsage = pgTable("mcp_tool_usage", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  toolName: text("tool_name").notNull(),
  clientType: text("client_type"), // 'claude', 'chatgpt', 'other'
  executedAt: text("executed_at").notNull(),
  success: integer("success").notNull(), // 0 or 1
  executionTime: real("execution_time"), // milliseconds
});

// Activity Log
export const activityLog = pgTable("activity_log", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  action: text("action").notNull(),
  description: text("description"),
  source: text("source"), // 'claude', 'http', 'system'
  timestamp: text("timestamp").notNull(),
  status: text("status").notNull(), // 'success', 'error', 'warning'
});

// Insert schemas
export const insertMcpServerStatusSchema = createInsertSchema(mcpServerStatus).pick({
  mode: true,
  status: true,
  lastActive: true,
  port: true,
  connectedClients: true,
});

export const insertN8nConfigSchema = createInsertSchema(n8nConfig).pick({
  url: true,
  apiKey: true,
  status: true,
  lastSync: true,
  nodeCount: true,
});

export const insertMcpToolUsageSchema = createInsertSchema(mcpToolUsage).pick({
  toolName: true,
  clientType: true,
  executedAt: true,
  success: true,
  executionTime: true,
});

export const insertActivityLogSchema = createInsertSchema(activityLog).pick({
  action: true,
  description: true,
  source: true,
  timestamp: true,
  status: true,
});

// Types
export type McpServerStatus = typeof mcpServerStatus.$inferSelect;
export type InsertMcpServerStatus = z.infer<typeof insertMcpServerStatusSchema>;

export type N8nConfig = typeof n8nConfig.$inferSelect;
export type InsertN8nConfig = z.infer<typeof insertN8nConfigSchema>;

export type McpToolUsage = typeof mcpToolUsage.$inferSelect;
export type InsertMcpToolUsage = z.infer<typeof insertMcpToolUsageSchema>;

export type ActivityLog = typeof activityLog.$inferSelect;
export type InsertActivityLog = z.infer<typeof insertActivityLogSchema>;
