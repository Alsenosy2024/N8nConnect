import { IStorage } from "../storage";
import { InsertMcpCommand, McpCommand, McpNote, InsertMcpNote } from "@shared/schema";

export interface ParsedCommand {
  commandType: string;
  targetType: string;
  targetId?: string;
  parameters: Record<string, any>;
  rawCommand: string;
}

export interface CommandExecutionResult {
  success: boolean;
  result?: any;
  error?: string;
  rollbackData?: any;
}

export class McpCommandProcessor {
  constructor(private storage: IStorage) {}

  /**
   * Parse a command string into a structured command object
   * Supports commands like:
   * - /add note "Task Title" content:"Task description" type:task priority:high
   * - /update note:NOTE_ID title:"New title" status:completed
   * - /delete note:NOTE_ID
   * - /link notes:NOTE_ID1,NOTE_ID2 
   * - /reorganize note:NOTE_ID position:100,200
   * - /relabel note:NOTE_ID title:"New Title"
   */
  parseCommand(commandText: string): ParsedCommand {
    const trimmed = commandText.trim();
    
    if (!trimmed.startsWith('/')) {
      throw new Error('Commands must start with /');
    }

    // Split command into parts, preserving quoted strings
    const parts = this.splitCommandText(trimmed);
    const commandType = parts[0].substring(1); // Remove the /
    
    let targetType = 'note'; // default
    let targetId: string | undefined;
    const parameters: Record<string, any> = {};

    // Process remaining parts
    for (let i = 1; i < parts.length; i++) {
      const part = parts[i];
      
      if (part.includes(':')) {
        const [key, value] = part.split(':', 2);
        
        // Handle special target identifiers
        if (key === 'note' || key === 'notes') {
          targetType = 'note';
          if (value && value !== '') {
            targetId = value.includes(',') ? value : value;
          }
        } else if (key === 'session') {
          targetType = 'session';
          targetId = value;
        } else {
          // Regular parameters
          parameters[key] = this.parseParameterValue(value);
        }
      } else if (i === 1 && !part.includes(':')) {
        // First non-command part without colon is often the title or content
        if (commandType === 'add') {
          parameters.title = this.removeQuotes(part);
        }
      }
    }

    return {
      commandType: this.normalizeCommandType(commandType),
      targetType,
      targetId,
      parameters,
      rawCommand: commandText
    };
  }

  /**
   * Execute a parsed command
   */
  async executeCommand(sessionId: string, parsedCommand: ParsedCommand): Promise<CommandExecutionResult> {
    try {
      const commandRecord: InsertMcpCommand = {
        sessionId,
        command: parsedCommand.rawCommand,
        commandType: parsedCommand.commandType,
        targetType: parsedCommand.targetType,
        targetId: parsedCommand.targetId,
        parameters: JSON.stringify(parsedCommand.parameters),
        status: 'processing',
        executedAt: new Date().toISOString(),
        isRollbackable: 1
      };

      // Create command record
      const command = await this.storage.createMcpCommand(commandRecord);

      // Execute based on command type
      let result: CommandExecutionResult;

      switch (parsedCommand.commandType) {
        case 'add_note':
          result = await this.executeAddNote(sessionId, parsedCommand);
          break;
        case 'update_note':
          result = await this.executeUpdateNote(parsedCommand);
          break;
        case 'delete_note':
          result = await this.executeDeleteNote(parsedCommand);
          break;
        case 'link_notes':
          result = await this.executeLinkNotes(parsedCommand);
          break;
        case 'reorganize':
          result = await this.executeReorganize(parsedCommand);
          break;
        case 'relabel':
          result = await this.executeRelabel(parsedCommand);
          break;
        case 'change_status':
          result = await this.executeChangeStatus(parsedCommand);
          break;
        default:
          throw new Error(`Unknown command type: ${parsedCommand.commandType}`);
      }

      // Update command record with result
      await this.storage.updateMcpCommand(command.id, {
        status: result.success ? 'completed' : 'failed',
        completedAt: new Date().toISOString(),
        result: JSON.stringify(result.result),
        error: result.error,
        rollbackData: JSON.stringify(result.rollbackData)
      });

      return result;
    } catch (error: any) {
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Execute /add note command
   */
  private async executeAddNote(sessionId: string, command: ParsedCommand): Promise<CommandExecutionResult> {
    const { parameters } = command;
    
    const noteData: Partial<InsertMcpNote> = {
      sessionId,
      title: parameters.title || 'New Note',
      content: parameters.content || '',
      type: parameters.type || 'task',
      status: parameters.status || 'active',
      priority: this.parsePriority(parameters.priority),
      tags: JSON.stringify(parameters.tags || []),
      position: JSON.stringify(parameters.position || { x: 0, y: 0 }),
      size: JSON.stringify(parameters.size || { width: 200, height: 100 }),
      style: JSON.stringify(parameters.style || {}),
      actionable: parameters.actionable ? 1 : 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const note = await this.storage.createMcpNote(noteData as InsertMcpNote);
    
    return {
      success: true,
      result: { note },
      rollbackData: { action: 'delete', noteId: note.id }
    };
  }

  /**
   * Execute /update note command
   */
  private async executeUpdateNote(command: ParsedCommand): Promise<CommandExecutionResult> {
    const { targetId, parameters } = command;
    
    if (!targetId) {
      return { success: false, error: 'Note ID is required for update command' };
    }

    // Get existing note for rollback data
    const existingNote = await this.storage.getMcpNote(targetId);
    if (!existingNote) {
      return { success: false, error: `Note ${targetId} not found` };
    }

    const updates: Partial<InsertMcpNote> = {
      updatedAt: new Date().toISOString()
    };

    if (parameters.title !== undefined) updates.title = parameters.title;
    if (parameters.content !== undefined) updates.content = parameters.content;
    if (parameters.type !== undefined) updates.type = parameters.type;
    if (parameters.status !== undefined) updates.status = parameters.status;
    if (parameters.priority !== undefined) updates.priority = this.parsePriority(parameters.priority);
    if (parameters.tags !== undefined) updates.tags = JSON.stringify(parameters.tags);
    if (parameters.position !== undefined) updates.position = JSON.stringify(parameters.position);
    if (parameters.size !== undefined) updates.size = JSON.stringify(parameters.size);
    if (parameters.style !== undefined) updates.style = JSON.stringify(parameters.style);

    const updatedNote = await this.storage.updateMcpNote(targetId, updates);
    
    return {
      success: true,
      result: { note: updatedNote },
      rollbackData: { 
        action: 'update',
        noteId: targetId,
        previousValues: {
          title: existingNote.title,
          content: existingNote.content,
          type: existingNote.type,
          status: existingNote.status,
          priority: existingNote.priority,
          tags: existingNote.tags,
          position: existingNote.position,
          size: existingNote.size,
          style: existingNote.style
        }
      }
    };
  }

  /**
   * Execute /delete note command
   */
  private async executeDeleteNote(command: ParsedCommand): Promise<CommandExecutionResult> {
    const { targetId } = command;
    
    if (!targetId) {
      return { success: false, error: 'Note ID is required for delete command' };
    }

    // Get existing note for rollback data
    const existingNote = await this.storage.getMcpNote(targetId);
    if (!existingNote) {
      return { success: false, error: `Note ${targetId} not found` };
    }

    // Soft delete by updating status
    const updatedNote = await this.storage.updateMcpNote(targetId, {
      status: 'deleted',
      updatedAt: new Date().toISOString()
    });

    return {
      success: true,
      result: { note: updatedNote },
      rollbackData: { 
        action: 'restore',
        noteId: targetId,
        previousStatus: existingNote.status
      }
    };
  }

  /**
   * Execute /link notes command
   */
  private async executeLinkNotes(command: ParsedCommand): Promise<CommandExecutionResult> {
    const { targetId, parameters } = command;
    
    if (!targetId) {
      return { success: false, error: 'Note IDs are required for link command' };
    }

    const noteIds = targetId.split(',').map(id => id.trim());
    if (noteIds.length < 2) {
      return { success: false, error: 'At least 2 note IDs are required for linking' };
    }

    const rollbackData: any = { action: 'unlink', linkages: [] };
    const results = [];

    // Link each note to all others
    for (const noteId of noteIds) {
      const note = await this.storage.getMcpNote(noteId);
      if (!note) {
        continue;
      }

      const currentLinkedNotes = JSON.parse(note.linkedNotes || '[]');
      const linkSet = new Set([...currentLinkedNotes, ...noteIds.filter(id => id !== noteId)]);
      const newLinkedNotes = Array.from(linkSet);

      rollbackData.linkages.push({
        noteId,
        previousLinkedNotes: currentLinkedNotes
      });

      const updatedNote = await this.storage.updateMcpNote(noteId, {
        linkedNotes: JSON.stringify(newLinkedNotes),
        updatedAt: new Date().toISOString()
      });

      results.push(updatedNote);
    }

    return {
      success: true,
      result: { linkedNotes: results },
      rollbackData
    };
  }

  /**
   * Execute /reorganize command (move notes)
   */
  private async executeReorganize(command: ParsedCommand): Promise<CommandExecutionResult> {
    const { targetId, parameters } = command;
    
    if (!targetId) {
      return { success: false, error: 'Note ID is required for reorganize command' };
    }

    const existingNote = await this.storage.getMcpNote(targetId);
    if (!existingNote) {
      return { success: false, error: `Note ${targetId} not found` };
    }

    const updates: Partial<InsertMcpNote> = {
      updatedAt: new Date().toISOString()
    };

    if (parameters.position) {
      updates.position = JSON.stringify(parameters.position);
    }
    if (parameters.size) {
      updates.size = JSON.stringify(parameters.size);
    }

    const updatedNote = await this.storage.updateMcpNote(targetId, updates);
    
    return {
      success: true,
      result: { note: updatedNote },
      rollbackData: {
        action: 'move',
        noteId: targetId,
        previousPosition: existingNote.position,
        previousSize: existingNote.size
      }
    };
  }

  /**
   * Execute /relabel command (rename note)
   */
  private async executeRelabel(command: ParsedCommand): Promise<CommandExecutionResult> {
    const { targetId, parameters } = command;
    
    if (!targetId) {
      return { success: false, error: 'Note ID is required for relabel command' };
    }

    if (!parameters.title) {
      return { success: false, error: 'New title is required for relabel command' };
    }

    const existingNote = await this.storage.getMcpNote(targetId);
    if (!existingNote) {
      return { success: false, error: `Note ${targetId} not found` };
    }

    const updatedNote = await this.storage.updateMcpNote(targetId, {
      title: parameters.title,
      updatedAt: new Date().toISOString()
    });
    
    return {
      success: true,
      result: { note: updatedNote },
      rollbackData: {
        action: 'rename',
        noteId: targetId,
        previousTitle: existingNote.title
      }
    };
  }

  /**
   * Execute /change_status command
   */
  private async executeChangeStatus(command: ParsedCommand): Promise<CommandExecutionResult> {
    const { targetId, parameters } = command;
    
    if (!targetId) {
      return { success: false, error: 'Note ID is required for status change command' };
    }

    if (!parameters.status) {
      return { success: false, error: 'New status is required for status change command' };
    }

    const existingNote = await this.storage.getMcpNote(targetId);
    if (!existingNote) {
      return { success: false, error: `Note ${targetId} not found` };
    }

    const updatedNote = await this.storage.updateMcpNote(targetId, {
      status: parameters.status,
      updatedAt: new Date().toISOString()
    });
    
    return {
      success: true,
      result: { note: updatedNote },
      rollbackData: {
        action: 'status_change',
        noteId: targetId,
        previousStatus: existingNote.status
      }
    };
  }

  /**
   * Rollback a command using its rollback data
   */
  async rollbackCommand(commandId: string): Promise<CommandExecutionResult> {
    const command = await this.storage.getMcpCommand(commandId);
    if (!command) {
      return { success: false, error: 'Command not found' };
    }

    if (!command.isRollbackable) {
      return { success: false, error: 'Command is not rollbackable' };
    }

    const rollbackData = JSON.parse(command.rollbackData || '{}');
    
    try {
      switch (rollbackData.action) {
        case 'delete':
          // Rollback note creation by deleting it
          await this.storage.deleteMcpNote(rollbackData.noteId);
          break;
        case 'update':
          // Rollback note update by restoring previous values
          await this.storage.updateMcpNote(rollbackData.noteId, rollbackData.previousValues);
          break;
        case 'restore':
          // Rollback note deletion by restoring status
          await this.storage.updateMcpNote(rollbackData.noteId, {
            status: rollbackData.previousStatus,
            updatedAt: new Date().toISOString()
          });
          break;
        // Add more rollback cases as needed
      }

      // Mark command as reverted
      await this.storage.updateMcpCommand(commandId, {
        status: 'reverted'
      });

      return { success: true, result: { rolledBack: true } };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }

  // Helper methods

  private splitCommandText(text: string): string[] {
    const parts: string[] = [];
    let current = '';
    let inQuotes = false;
    let quoteChar = '';

    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      
      if ((char === '"' || char === "'") && !inQuotes) {
        inQuotes = true;
        quoteChar = char;
        current += char;
      } else if (char === quoteChar && inQuotes) {
        inQuotes = false;
        current += char;
        quoteChar = '';
      } else if (char === ' ' && !inQuotes) {
        if (current.trim()) {
          parts.push(current.trim());
          current = '';
        }
      } else {
        current += char;
      }
    }
    
    if (current.trim()) {
      parts.push(current.trim());
    }
    
    return parts;
  }

  private parseParameterValue(value: string): any {
    if (!value) return value;

    // Remove quotes
    const unquoted = this.removeQuotes(value);
    
    // Try to parse as number
    if (/^\d+$/.test(unquoted)) {
      return parseInt(unquoted, 10);
    }
    
    // Try to parse as coordinate pair (x,y)
    if (/^\d+,\d+$/.test(unquoted)) {
      const [x, y] = unquoted.split(',').map(n => parseInt(n, 10));
      return { x, y };
    }
    
    // Try to parse as array
    if (unquoted.startsWith('[') && unquoted.endsWith(']')) {
      try {
        return JSON.parse(unquoted);
      } catch {
        // Fall back to string
      }
    }
    
    return unquoted;
  }

  private removeQuotes(str: string): string {
    if ((str.startsWith('"') && str.endsWith('"')) || (str.startsWith("'") && str.endsWith("'"))) {
      return str.slice(1, -1);
    }
    return str;
  }

  private parsePriority(priority: any): number {
    if (typeof priority === 'number') return priority;
    if (typeof priority === 'string') {
      switch (priority.toLowerCase()) {
        case 'low': return 0;
        case 'medium': return 1;
        case 'high': return 2;
        case 'critical': return 3;
        default: return parseInt(priority, 10) || 0;
      }
    }
    return 0;
  }

  private normalizeCommandType(commandType: string): string {
    const typeMap: Record<string, string> = {
      'add': 'add_note',
      'create': 'add_note',
      'new': 'add_note',
      'update': 'update_note',
      'edit': 'update_note',
      'modify': 'update_note',
      'delete': 'delete_note',
      'remove': 'delete_note',
      'link': 'link_notes',
      'connect': 'link_notes',
      'move': 'reorganize',
      'reorganize': 'reorganize',
      'rename': 'relabel',
      'relabel': 'relabel',
      'title': 'relabel',
      'status': 'change_status'
    };
    
    return typeMap[commandType.toLowerCase()] || commandType;
  }
}