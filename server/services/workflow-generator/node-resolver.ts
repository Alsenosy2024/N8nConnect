import { getDb } from "../../db";

export interface NodeMatch {
  type: string;
  displayName: string;
  description: string;
  operations: string[];
  isAvailable: boolean;
  confidence: number;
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

    const db = getDb();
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

    const results = await db
      .select()
      .from(nodes)
      .where(like(sql`lower(replace(${nodes.type}, '-', ''))`, `%${normalizedIntent}%`));

    return results.map(node => ({
      type: node.type,
      displayName: node.displayName,
      description: node.description || '',
      operations: [], // Will be populated later
      isAvailable: true,
      confidence: 0.9
    }));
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
    const keywords = intent.toLowerCase().split(/\s+/);

    const results = await db
      .select()
      .from(nodes)
      .where(
        sql`lower(${nodes.description}) LIKE ANY(${keywords.map(k => `%${k}%`)})`
      );

    return results.map(node => ({
      type: node.type,
      displayName: node.displayName,
      description: node.description || '',
      operations: [],
      isAvailable: true,
      confidence: 0.6
    }));
  }

  private async getNodesByType(nodeType: string): Promise<NodeMatch[]> {
    const db = getDb();

    const results = await db
      .select()
      .from(nodes)
      .where(like(nodes.type, `%${nodeType}%`));

    return results.map(node => ({
      type: node.type,
      displayName: node.displayName,
      description: node.description || '',
      operations: [],
      isAvailable: true,
      confidence: 0.7
    }));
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
      const operations = await db
        .select({ operation: nodeOperations.operation })
        .from(nodeOperations)
        .where(eq(nodeOperations.nodeType, nodeType));

      return operations.map(op => op.operation);
    } catch (error) {
      console.error(`Error getting operations for ${nodeType}:`, error);
      return [];
    }
  }

  async getNodeProperties(nodeType: string, operation?: string): Promise<Record<string, any>> {
    const db = getDb();

    try {
      let query = db
        .select()
        .from(nodeProperties)
        .where(eq(nodeProperties.nodeType, nodeType));

      if (operation) {
        query = query.where(eq(nodeProperties.operation, operation));
      }

      const properties = await query;
      
      const result: Record<string, any> = {};
      properties.forEach(prop => {
        result[prop.name] = {
          type: prop.type,
          required: prop.required,
          defaultValue: prop.defaultValue,
          description: prop.description
        };
      });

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