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

// ===== ENHANCED MCP FEATURES =====

// MCP Automation Sessions with Timeline Tracking
export const mcpSessions = pgTable("mcp_sessions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userRequest: text("user_request").notNull(),
  status: text("status").notNull(), // 'analyzing', 'planning', 'building', 'validating', 'completed', 'failed'
  currentStep: integer("current_step").default(0),
  totalSteps: integer("total_steps").default(0),
  startedAt: text("started_at").notNull(),
  completedAt: text("completed_at"),
  workflowId: text("workflow_id"), // n8n workflow ID if created
  workflowName: text("workflow_name"),
  metadata: text("metadata"), // JSON string with additional session data
});

// Timeline Steps for MCP Process Visualization
export const mcpTimelineSteps = pgTable("mcp_timeline_steps", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sessionId: varchar("session_id").references(() => mcpSessions.id, { onDelete: "cascade" }),
  stepNumber: integer("step_number").notNull(),
  stepName: text("step_name").notNull(), // 'analysis', 'planning', 'node_selection', 'workflow_generation', 'validation', 'deployment'
  status: text("status").notNull(), // 'pending', 'running', 'completed', 'failed', 'skipped'
  startedAt: text("started_at"),
  completedAt: text("completed_at"),
  duration: integer("duration"), // milliseconds
  input: text("input"), // JSON string of step input data
  output: text("output"), // JSON string of step output data
  error: text("error"), // Error message if failed
  notes: text("notes"), // Additional notes or intermediate results
});

// Notes System for Canvas View
export const mcpNotes = pgTable("mcp_notes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sessionId: varchar("session_id").references(() => mcpSessions.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  content: text("content").notNull(),
  type: text("type").notNull(), // 'analysis', 'plan', 'task', 'validation', 'insight', 'warning', 'action_item'
  status: text("status").default('active'), // 'active', 'completed', 'archived', 'deleted'
  priority: integer("priority").default(0), // 0=low, 1=medium, 2=high, 3=critical
  tags: text("tags"), // JSON array of tags
  position: text("position"), // JSON with x, y coordinates for canvas
  size: text("size"), // JSON with width, height for canvas
  style: text("style"), // JSON with styling information
  linkedNotes: text("linked_notes"), // JSON array of linked note IDs
  actionable: integer("actionable").default(0), // 0=false, 1=true - can trigger automation steps
  actionConfig: text("action_config"), // JSON configuration for actions if actionable
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  version: integer("version").default(1),
});

// Version History for Notes
export const mcpNoteHistory = pgTable("mcp_note_history", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  noteId: varchar("note_id").references(() => mcpNotes.id, { onDelete: "cascade" }),
  version: integer("version").notNull(),
  title: text("title").notNull(),
  content: text("content").notNull(),
  changeType: text("change_type").notNull(), // 'created', 'updated', 'moved', 'linked', 'status_changed', 'deleted'
  changes: text("changes"), // JSON describing what changed
  changeReason: text("change_reason"), // User-provided reason or command that caused the change
  createdAt: text("created_at").notNull(),
});

// Command System for In-Place Editing
export const mcpCommands = pgTable("mcp_commands", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sessionId: varchar("session_id").references(() => mcpSessions.id, { onDelete: "cascade" }),
  command: text("command").notNull(), // The raw command text
  commandType: text("command_type").notNull(), // 'add_note', 'update_note', 'delete_note', 'link_notes', 'reorganize', 'relabel', 'change_status', 'trigger_action'
  targetType: text("target_type"), // 'note', 'session', 'workflow', 'canvas'
  targetId: text("target_id"), // ID of the target entity
  parameters: text("parameters"), // JSON with command parameters
  status: text("status").default('pending'), // 'pending', 'processing', 'completed', 'failed', 'reverted'
  executedAt: text("executed_at"),
  completedAt: text("completed_at"),
  result: text("result"), // JSON with execution result
  error: text("error"), // Error message if failed
  isRollbackable: integer("is_rollbackable").default(1), // 0=false, 1=true
  rollbackData: text("rollback_data"), // JSON with data needed to rollback this command
});

// Canvas Layout Configurations
export const mcpCanvasLayouts = pgTable("mcp_canvas_layouts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sessionId: varchar("session_id").references(() => mcpSessions.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  isDefault: integer("is_default").default(0), // 0=false, 1=true
  layout: text("layout").notNull(), // JSON with complete canvas layout configuration
  viewSettings: text("view_settings"), // JSON with zoom, pan, filters, etc.
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

// Real-time Sync Events for WebSocket
export const mcpSyncEvents = pgTable("mcp_sync_events", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sessionId: varchar("session_id").references(() => mcpSessions.id, { onDelete: "cascade" }),
  eventType: text("event_type").notNull(), // 'note_created', 'note_updated', 'note_deleted', 'timeline_updated', 'command_executed', 'layout_changed'
  entityType: text("entity_type").notNull(), // 'note', 'timeline_step', 'command', 'layout', 'session'
  entityId: text("entity_id").notNull(),
  data: text("data"), // JSON with event data
  timestamp: text("timestamp").notNull(),
  processed: integer("processed").default(0), // 0=false, 1=true - for cleanup
});

// Enhanced Insert Schemas
export const insertMcpSessionSchema = createInsertSchema(mcpSessions).pick({
  userRequest: true,
  status: true,
  currentStep: true,
  totalSteps: true,
  startedAt: true,
  completedAt: true,
  workflowId: true,
  workflowName: true,
  metadata: true,
});

export const insertMcpTimelineStepSchema = createInsertSchema(mcpTimelineSteps).pick({
  sessionId: true,
  stepNumber: true,
  stepName: true,
  status: true,
  startedAt: true,
  completedAt: true,
  duration: true,
  input: true,
  output: true,
  error: true,
  notes: true,
});

export const insertMcpNoteSchema = createInsertSchema(mcpNotes).pick({
  sessionId: true,
  title: true,
  content: true,
  type: true,
  status: true,
  priority: true,
  tags: true,
  position: true,
  size: true,
  style: true,
  linkedNotes: true,
  actionable: true,
  actionConfig: true,
  createdAt: true,
  updatedAt: true,
  version: true,
});

export const insertMcpNoteHistorySchema = createInsertSchema(mcpNoteHistory).pick({
  noteId: true,
  version: true,
  title: true,
  content: true,
  changeType: true,
  changes: true,
  changeReason: true,
  createdAt: true,
});

export const insertMcpCommandSchema = createInsertSchema(mcpCommands).pick({
  sessionId: true,
  command: true,
  commandType: true,
  targetType: true,
  targetId: true,
  parameters: true,
  status: true,
  executedAt: true,
  completedAt: true,
  result: true,
  error: true,
  isRollbackable: true,
  rollbackData: true,
});

export const insertMcpCanvasLayoutSchema = createInsertSchema(mcpCanvasLayouts).pick({
  sessionId: true,
  name: true,
  isDefault: true,
  layout: true,
  viewSettings: true,
  createdAt: true,
  updatedAt: true,
});

export const insertMcpSyncEventSchema = createInsertSchema(mcpSyncEvents).pick({
  sessionId: true,
  eventType: true,
  entityType: true,
  entityId: true,
  data: true,
  timestamp: true,
  processed: true,
});

// Enhanced Types
export type McpSession = typeof mcpSessions.$inferSelect;
export type InsertMcpSession = z.infer<typeof insertMcpSessionSchema>;

export type McpTimelineStep = typeof mcpTimelineSteps.$inferSelect;
export type InsertMcpTimelineStep = z.infer<typeof insertMcpTimelineStepSchema>;

export type McpNote = typeof mcpNotes.$inferSelect;
export type InsertMcpNote = z.infer<typeof insertMcpNoteSchema>;

export type McpNoteHistory = typeof mcpNoteHistory.$inferSelect;
export type InsertMcpNoteHistory = z.infer<typeof insertMcpNoteHistorySchema>;

export type McpCommand = typeof mcpCommands.$inferSelect;
export type InsertMcpCommand = z.infer<typeof insertMcpCommandSchema>;

export type McpCanvasLayout = typeof mcpCanvasLayouts.$inferSelect;
export type InsertMcpCanvasLayout = z.infer<typeof insertMcpCanvasLayoutSchema>;

export type McpSyncEvent = typeof mcpSyncEvents.$inferSelect;
export type InsertMcpSyncEvent = z.infer<typeof insertMcpSyncEventSchema>;
