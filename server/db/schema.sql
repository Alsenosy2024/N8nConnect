-- Nodes table: basic identity and categorization
CREATE TABLE IF NOT EXISTS nodes (
  id INTEGER PRIMARY KEY,
  type TEXT NOT NULL,                  -- e.g. n8n-nodes-base.slack
  name TEXT NOT NULL,                  -- "Slack"
  category TEXT,                       -- "communication", "trigger", "ai", ...
  version TEXT,
  is_ai_tool INTEGER DEFAULT 0,        -- 0/1
  source TEXT NOT NULL                 -- "n8n-nodes-base" | "@n8n/n8n-nodes-langchain"
);

-- Properties (JSON schema chunk per node)
CREATE TABLE IF NOT EXISTS node_properties (
  node_type TEXT NOT NULL,
  schema_json TEXT NOT NULL,           -- JSON Schema for properties
  essentials_json TEXT,                -- Lightweight 10-20 "essentials" slice
  PRIMARY KEY (node_type),
  FOREIGN KEY (node_type) REFERENCES nodes(type)
);

-- Operations per node (resource/operation patterns)
CREATE TABLE IF NOT EXISTS node_operations (
  id INTEGER PRIMARY KEY,
  node_type TEXT NOT NULL,
  resource TEXT,
  operation TEXT,
  description TEXT,
  schema_json TEXT,                    -- JSON Schema for op-specific config
  coverage_hint REAL,                  -- optional: % coverage confidence
  FOREIGN KEY (node_type) REFERENCES nodes(type)
);

-- Documentation
CREATE TABLE IF NOT EXISTS node_docs (
  node_type TEXT PRIMARY KEY,
  markdown TEXT,                       -- parsed or raw MD
  FOREIGN KEY (node_type) REFERENCES nodes(type)
);

-- Fulltext search (optional but useful)
CREATE VIRTUAL TABLE IF NOT EXISTS node_search USING fts5(
  node_type, name, category, markdown, tokenize='porter'
);
