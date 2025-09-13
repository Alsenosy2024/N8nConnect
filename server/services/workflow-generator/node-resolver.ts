import { getDb } from "../../db";

export interface NodeMatch {
  type: string;
  displayName: string;
  description: string;
  operations: string[];
  isAvailable: boolean;
  confidence: number;
}

interface NodeRow {
  type: string;
  name: string;
  category: string | null;
  version: string | null;
  is_ai_tool: number;
  source: string;
}

interface NodeOperationRow {
  operation: string;
}

interface NodePropertyRow {
  node_type: string;
  schema_json: string;
  essentials_json: string | null;
}

interface NodeSearchRow {
  node_type: string;
  name: string;
  category: string | null;
  markdown: string | null;
}

export class NodeResolver {
  private nodeCache: Map<string, NodeMatch[]> = new Map();
  private aliasMap: Map<string, string[]> = new Map();

  constructor() {
    this.initializeAliases();
  }

  private initializeAliases() {
    // Common aliases for node types
    this.aliasMap.set('telegram', ['telegram', 'telegram-trigger', 'telegram-send', 'telegram-bot']);
    this.aliasMap.set('gmail', ['gmail', 'email', 'mail', 'send-email']);
    this.aliasMap.set('google-calendar', ['calendar', 'google-calendar', 'gcal', 'event', 'schedule']);
    this.aliasMap.set('google-drive', ['drive', 'google-drive', 'gdrive', 'file-storage', 'document']);
    this.aliasMap.set('google-sheets', ['sheets', 'google-sheets', 'spreadsheet', 'gsheets']);
    this.aliasMap.set('openai', ['ai', 'openai', 'chatgpt', 'gpt', 'llm', 'speech-to-text', 'stt', 'whisper']);
    this.aliasMap.set('webhook', ['trigger', 'webhook', 'http-trigger', 'api-endpoint']);
    this.aliasMap.set('http-request', ['http', 'api', 'request', 'rest-api', 'post', 'get']);
    this.aliasMap.set('switch', ['router', 'switch', 'conditional', 'if-else', 'branch']);
    this.aliasMap.set('set', ['transform', 'set', 'data-transform', 'map', 'format']);
  }

  async findNodesByIntent(intent: string, category?: string): Promise<NodeMatch[]> {
    const cacheKey = `${intent}-${category || 'all'}`;
    if (this.nodeCache.has(cacheKey)) {
      return this.nodeCache.get(cacheKey)!;
    }

    const matches: NodeMatch[] = [];

    try {
      // First, search by direct type match
      const directMatches = await this.findDirectMatches(intent);
      matches.push(...directMatches);

      // Then search by aliases
      const aliasMatches = await this.findAliaMatches(intent);
      matches.push(...aliasMatches);

      // Finally, fuzzy search in descriptions
      const fuzzyMatches = await this.findFuzzyMatches(intent);
      matches.push(...fuzzyMatches);

      // Remove duplicates and sort by confidence
      const uniqueMatches = this.deduplicateMatches(matches);
      const sortedMatches = uniqueMatches.sort((a, b) => b.confidence - a.confidence);

      this.nodeCache.set(cacheKey, sortedMatches);
      return sortedMatches;
    } catch (error) {
      console.error('Error finding nodes by intent:', error);
      return [];
    }
  }

  private async findDirectMatches(intent: string): Promise<NodeMatch[]> {
    const db = getDb();
    const normalizedIntent = intent.toLowerCase().replace(/[^a-z0-9]/g, '');

    try {
      const stmt = db.prepare(`
        SELECT type, name, category, version, is_ai_tool, source 
        FROM nodes 
        WHERE lower(replace(type, '-', '')) LIKE ?
      `);
      const results = stmt.all(`%${normalizedIntent}%`) as NodeRow[];

      return results.map(node => ({
        type: node.type,
        displayName: node.name,
        description: `${node.name} node for ${node.category || 'general'} operations`,
        operations: [], // Will be populated later if needed
        isAvailable: true,
        confidence: 0.9
      }));
    } catch (error) {
      console.error('Error in findDirectMatches:', error);
      return [];
    }
  }

  private async findAliaMatches(intent: string): Promise<NodeMatch[]> {
    const normalizedIntent = intent.toLowerCase();
    const matches: NodeMatch[] = [];

    for (const [nodeType, aliases] of this.aliasMap.entries()) {
      for (const alias of aliases) {
        if (normalizedIntent.includes(alias) || alias.includes(normalizedIntent)) {
          const nodeMatches = await this.getNodesByType(nodeType);
          nodeMatches.forEach(match => {
            match.confidence = 0.8;
            matches.push(match);
          });
        }
      }
    }

    return matches;
  }

  private async findFuzzyMatches(intent: string): Promise<NodeMatch[]> {
    const db = getDb();
    const keywords = intent.toLowerCase().split(/\s+/).filter(k => k.length > 2);

    if (keywords.length === 0) {
      return [];
    }

    try {
      // Try FTS search first
      const ftsStmt = db.prepare(`
        SELECT node_type, name, category, markdown 
        FROM node_search 
        WHERE node_search MATCH ? 
        LIMIT 10
      `);
      
      try {
        const searchQuery = keywords.join(' OR ');
        const ftsResults = ftsStmt.all(searchQuery) as NodeSearchRow[];
        
        if (ftsResults.length > 0) {
          return ftsResults.map(result => ({
            type: result.node_type,
            displayName: result.name,
            description: result.markdown?.substring(0, 200) || `${result.name} node`,
            operations: [],
            isAvailable: true,
            confidence: 0.7
          }));
        }
      } catch (ftsError) {
        // FTS might fail if index is not populated, fall back to LIKE search
        console.warn('FTS search failed, falling back to LIKE search:', ftsError);
      }

      // Fallback to LIKE search on nodes table
      const likeConditions = keywords.map(() => 'lower(name) LIKE ?').join(' OR ');
      const stmt = db.prepare(`
        SELECT type, name, category, version, is_ai_tool, source 
        FROM nodes 
        WHERE ${likeConditions}
        LIMIT 10
      `);
      
      const likeParams = keywords.map(k => `%${k}%`);
      const results = stmt.all(...likeParams) as NodeRow[];

      return results.map(node => ({
        type: node.type,
        displayName: node.name,
        description: `${node.name} node for ${node.category || 'general'} operations`,
        operations: [],
        isAvailable: true,
        confidence: 0.6
      }));
    } catch (error) {
      console.error('Error in findFuzzyMatches:', error);
      return [];
    }
  }

  private async getNodesByType(nodeType: string): Promise<NodeMatch[]> {
    const db = getDb();

    try {
      const stmt = db.prepare(`
        SELECT type, name, category, version, is_ai_tool, source 
        FROM nodes 
        WHERE type LIKE ?
      `);
      const results = stmt.all(`%${nodeType}%`) as NodeRow[];

      return results.map(node => ({
        type: node.type,
        displayName: node.name,
        description: `${node.name} node for ${node.category || 'general'} operations`,
        operations: [],
        isAvailable: true,
        confidence: 0.7
      }));
    } catch (error) {
      console.error('Error in getNodesByType:', error);
      return [];
    }
  }

  private deduplicateMatches(matches: NodeMatch[]): NodeMatch[] {
    const seen = new Set<string>();
    return matches.filter(match => {
      if (seen.has(match.type)) {
        return false;
      }
      seen.add(match.type);
      return true;
    });
  }

  async getNodeOperations(nodeType: string): Promise<string[]> {
    const db = getDb();

    try {
      const stmt = db.prepare(`
        SELECT DISTINCT operation 
        FROM node_operations 
        WHERE node_type = ?
      `);
      const operations = stmt.all(nodeType) as NodeOperationRow[];

      return operations.map(op => op.operation).filter(op => op); // Filter out null/empty operations
    } catch (error) {
      console.error(`Error getting operations for ${nodeType}:`, error);
      return [];
    }
  }

  async getNodeProperties(nodeType: string, operation?: string): Promise<Record<string, any>> {
    const db = getDb();

    try {
      const stmt = db.prepare(`
        SELECT node_type, schema_json, essentials_json 
        FROM node_properties 
        WHERE node_type = ?
      `);
      const properties = stmt.all(nodeType) as NodePropertyRow[];

      if (properties.length === 0) {
        return {};
      }

      const result: Record<string, any> = {};
      
      for (const prop of properties) {
        try {
          // Try to parse the essentials first, then schema_json as fallback
          const jsonData = prop.essentials_json || prop.schema_json;
          if (jsonData) {
            const parsed = JSON.parse(jsonData);
            Object.assign(result, parsed);
          }
        } catch (jsonError) {
          console.warn(`Failed to parse JSON for ${nodeType}:`, jsonError);
        }
      }

      return result;
    } catch (error) {
      console.error(`Error getting properties for ${nodeType}:`, error);
      return {};
    }
  }

  // Clear cache when nodes are updated
  clearCache() {
    this.nodeCache.clear();
  }
}