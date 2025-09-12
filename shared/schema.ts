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

// Workflow Execution Tracking
export const workflowExecutions = pgTable("workflow_executions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  n8nExecutionId: text("n8n_execution_id").notNull().unique(),
  workflowId: text("workflow_id").notNull(),
  workflowName: text("workflow_name"),
  status: text("status").notNull(), // 'running', 'success', 'error', 'waiting', 'canceled'
  mode: text("mode"), // 'manual', 'trigger', 'webhook', 'retry'
  startedAt: text("started_at").notNull(),
  finishedAt: text("finished_at"),
  duration: integer("duration"), // milliseconds
  nodeCount: integer("node_count"),
  successNodes: integer("success_nodes"),
  errorNodes: integer("error_nodes"),
  data: text("data"), // JSON string of execution data
  error: text("error"), // Error message if failed
});

// Node Execution Details
export const nodeExecutions = pgTable("node_executions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  executionId: varchar("execution_id").references(() => workflowExecutions.id, { onDelete: "cascade" }),
  nodeId: text("node_id").notNull(),
  nodeName: text("node_name").notNull(),
  nodeType: text("node_type").notNull(),
  status: text("status").notNull(), // 'success', 'error', 'disabled'
  startedAt: text("started_at"),
  finishedAt: text("finished_at"),
  duration: integer("duration"), // milliseconds
  inputData: text("input_data"), // JSON string
  outputData: text("output_data"), // JSON string
  error: text("error"),
});

// Workflow Performance Metrics
export const workflowMetrics = pgTable("workflow_metrics", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  workflowId: text("workflow_id").notNull(),
  workflowName: text("workflow_name"),
  date: text("date").notNull(), // YYYY-MM-DD format
  executionCount: integer("execution_count").default(0),
  successCount: integer("success_count").default(0),
  errorCount: integer("error_count").default(0),
  avgDuration: real("avg_duration"), // average duration in milliseconds
  maxDuration: integer("max_duration"),
  minDuration: integer("min_duration"),
  totalDuration: integer("total_duration"),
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

export const insertWorkflowExecutionSchema = createInsertSchema(workflowExecutions).pick({
  n8nExecutionId: true,
  workflowId: true,
  workflowName: true,
  status: true,
  mode: true,
  startedAt: true,
  finishedAt: true,
  duration: true,
  nodeCount: true,
  successNodes: true,
  errorNodes: true,
  data: true,
  error: true,
});

export const insertNodeExecutionSchema = createInsertSchema(nodeExecutions).pick({
  executionId: true,
  nodeId: true,
  nodeName: true,
  nodeType: true,
  status: true,
  startedAt: true,
  finishedAt: true,
  duration: true,
  inputData: true,
  outputData: true,
  error: true,
});

export const insertWorkflowMetricsSchema = createInsertSchema(workflowMetrics).pick({
  workflowId: true,
  workflowName: true,
  date: true,
  executionCount: true,
  successCount: true,
  errorCount: true,
  avgDuration: true,
  maxDuration: true,
  minDuration: true,
  totalDuration: true,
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

export type WorkflowExecution = typeof workflowExecutions.$inferSelect;
export type InsertWorkflowExecution = z.infer<typeof insertWorkflowExecutionSchema>;

export type NodeExecution = typeof nodeExecutions.$inferSelect;
export type InsertNodeExecution = z.infer<typeof insertNodeExecutionSchema>;

export type WorkflowMetrics = typeof workflowMetrics.$inferSelect;
export type InsertWorkflowMetrics = z.infer<typeof insertWorkflowMetricsSchema>;
