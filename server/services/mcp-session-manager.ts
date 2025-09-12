import { 
  McpSession, InsertMcpSession, McpTimelineStep, InsertMcpTimelineStep, 
  McpNote, InsertMcpNote, McpSyncEvent, InsertMcpSyncEvent 
} from '@shared/schema';

export interface SessionStep {
  name: string;
  description: string;
  estimatedDuration: number; // milliseconds
}

export const MCP_AUTOMATION_STEPS: SessionStep[] = [
  {
    name: 'analysis',
    description: 'Analyzing user request and determining automation requirements',
    estimatedDuration: 5000
  },
  {
    name: 'planning',
    description: 'Creating detailed plan and selecting required n8n nodes',
    estimatedDuration: 3000
  },
  {
    name: 'node_selection',
    description: 'Identifying and validating n8n node types and configurations',
    estimatedDuration: 2000
  },
  {
    name: 'workflow_generation',
    description: 'Generating complete n8n workflow with proper connections',
    estimatedDuration: 8000
  },
  {
    name: 'validation',
    description: 'Validating workflow structure and node configurations',
    estimatedDuration: 2000
  },
  {
    name: 'deployment',
    description: 'Deploying workflow to n8n instance using MCP protocol',
    estimatedDuration: 3000
  }
];

import { IStorage } from '../storage';

export class McpSessionManager {
  private storage: IStorage;

  constructor(storage: IStorage) {
    this.storage = storage;
  }

  /**
   * Create a new MCP automation session
   */
  async createSession(userRequest: string): Promise<McpSession> {
    const session: InsertMcpSession = {
      userRequest,
      status: 'analyzing',
      currentStep: 0,
      totalSteps: MCP_AUTOMATION_STEPS.length,
      startedAt: new Date().toISOString(),
      metadata: JSON.stringify({
        estimatedTotalDuration: MCP_AUTOMATION_STEPS.reduce((sum, step) => sum + step.estimatedDuration, 0),
        userAgent: 'MCP Dashboard',
        version: '1.0.0'
      })
    };

    const createdSession = await this.storage.createMcpSession(session);

    // Create timeline steps for this session
    await this.initializeTimelineSteps(createdSession.id);

    // Create initial analysis note
    await this.createNote(createdSession.id, {
      title: 'User Request',
      content: userRequest,
      type: 'analysis',
      priority: 2,
      position: JSON.stringify({ x: 50, y: 50 }),
      size: JSON.stringify({ width: 300, height: 120 }),
      style: JSON.stringify({ 
        backgroundColor: '#f8f9fa', 
        borderColor: '#007bff',
        borderWidth: 2
      }),
      actionable: 1,
      actionConfig: JSON.stringify({
        actions: [
          { type: 'start_analysis', label: 'Start Analysis', icon: 'play' },
          { type: 'modify_request', label: 'Edit Request', icon: 'edit' }
        ]
      })
    });

    // Emit sync event
    await this.emitSyncEvent(createdSession.id, 'session_created', 'session', createdSession.id, {
      session: createdSession,
      timeline_initialized: true
    });

    return createdSession;
  }

  /**
   * Initialize timeline steps for a session
   */
  async initializeTimelineSteps(sessionId: string): Promise<void> {
    const steps: InsertMcpTimelineStep[] = MCP_AUTOMATION_STEPS.map((step, index) => ({
      sessionId,
      stepNumber: index + 1,
      stepName: step.name,
      status: index === 0 ? 'pending' : 'pending',
      input: JSON.stringify({ description: step.description, estimatedDuration: step.estimatedDuration }),
      notes: `Step ${index + 1}: ${step.description}`
    }));

    for (const step of steps) {
      await this.storage.createMcpTimelineStep(step);
    }
  }

  /**
   * Start a specific step in the timeline
   */
  async startStep(sessionId: string, stepName: string, input?: any): Promise<McpTimelineStep> {
    const step = await this.storage.getMcpTimelineStepByName(sessionId, stepName);
    if (!step) {
      throw new Error(`Timeline step '${stepName}' not found for session ${sessionId}`);
    }

    const updatedStep = await this.storage.updateMcpTimelineStep(step.id, {
      status: 'running',
      startedAt: new Date().toISOString(),
      input: input ? JSON.stringify(input) : step.input
    });
    
    if (!updatedStep) {
      throw new Error(`Failed to update timeline step '${stepName}' for session ${sessionId}`);
    }

    // Update session current step and status consistently
    const stepNumber = MCP_AUTOMATION_STEPS.findIndex(s => s.name === stepName) + 1;
    const statusMap: Record<string, string> = {
      'analysis': 'analyzing',
      'planning': 'planning', 
      'node_selection': 'building',
      'workflow_generation': 'building',
      'validation': 'validating',
      'deployment': 'deploying'
    };
    
    await this.storage.updateMcpSession(sessionId, { 
      currentStep: stepNumber,
      status: statusMap[stepName] || stepName 
    });

    // Create step progress note
    await this.createNote(sessionId, {
      title: `Step ${stepNumber}: ${stepName.charAt(0).toUpperCase() + stepName.slice(1)}`,
      content: `Started ${stepName} at ${new Date().toLocaleTimeString()}`,
      type: 'task',
      priority: 1,
      position: JSON.stringify({ x: 50 + (stepNumber * 160), y: 200 }),
      size: JSON.stringify({ width: 140, height: 80 }),
      style: JSON.stringify({ 
        backgroundColor: '#fff3cd', 
        borderColor: '#ffc107',
        borderWidth: 1
      })
    });

    // Emit sync event
    await this.emitSyncEvent(sessionId, 'timeline_updated', 'timeline_step', step.id, {
      step: updatedStep,
      started: true
    });

    return updatedStep;
  }

  /**
   * Complete a timeline step with results
   */
  async completeStep(sessionId: string, stepName: string, output: any, notes?: string): Promise<McpTimelineStep> {
    const step = await this.storage.getMcpTimelineStepByName(sessionId, stepName);
    if (!step) {
      throw new Error(`Timeline step '${stepName}' not found for session ${sessionId}`);
    }

    const duration = step.startedAt ? Date.now() - new Date(step.startedAt).getTime() : 0;

    const updatedStep = await this.storage.updateMcpTimelineStep(step.id, {
      status: 'completed',
      completedAt: new Date().toISOString(),
      duration,
      output: JSON.stringify(output),
      notes: notes || step.notes
    });
    
    if (!updatedStep) {
      throw new Error(`Failed to update timeline step '${stepName}' for session ${sessionId}`);
    }

    // Create completion note with insights
    await this.createNote(sessionId, {
      title: `✅ ${stepName.charAt(0).toUpperCase() + stepName.slice(1)} Complete`,
      content: `Completed in ${Math.round(duration / 1000)}s\n\n${notes || 'Step completed successfully.'}`,
      type: stepName === 'analysis' ? 'insight' : 'validation',
      priority: 1,
      position: JSON.stringify({ 
        x: 50 + (step.stepNumber * 160), 
        y: 300 
      }),
      size: JSON.stringify({ width: 140, height: 100 }),
      style: JSON.stringify({ 
        backgroundColor: '#d4edda', 
        borderColor: '#28a745',
        borderWidth: 1
      }),
      actionable: stepName === 'analysis' ? 1 : 0,
      actionConfig: stepName === 'analysis' ? JSON.stringify({
        actions: [
          { type: 'view_analysis', label: 'View Analysis', icon: 'eye' },
          { type: 'modify_analysis', label: 'Refine', icon: 'edit' }
        ]
      }) : undefined
    });

    // Emit sync event
    await this.emitSyncEvent(sessionId, 'timeline_updated', 'timeline_step', step.id, {
      step: updatedStep,
      completed: true,
      duration
    });

    return updatedStep;
  }

  /**
   * Fail a timeline step with error details
   */
  async failStep(sessionId: string, stepName: string, error: string): Promise<McpTimelineStep> {
    const step = await this.storage.getMcpTimelineStepByName(sessionId, stepName);
    if (!step) {
      throw new Error(`Timeline step '${stepName}' not found for session ${sessionId}`);
    }

    const duration = step.startedAt ? Date.now() - new Date(step.startedAt).getTime() : 0;

    const updatedStep = await this.storage.updateMcpTimelineStep(step.id, {
      status: 'failed',
      completedAt: new Date().toISOString(),
      duration,
      error
    });
    
    if (!updatedStep) {
      throw new Error(`Failed to update timeline step '${stepName}' for session ${sessionId}`);
    }

    // Update session status
    await this.storage.updateMcpSession(sessionId, { status: 'failed' });

    // Create error note
    await this.createNote(sessionId, {
      title: `❌ ${stepName.charAt(0).toUpperCase() + stepName.slice(1)} Failed`,
      content: `Failed after ${Math.round(duration / 1000)}s\n\nError: ${error}`,
      type: 'warning',
      priority: 3,
      position: JSON.stringify({ 
        x: 50 + (step.stepNumber * 160), 
        y: 400 
      }),
      size: JSON.stringify({ width: 140, height: 120 }),
      style: JSON.stringify({ 
        backgroundColor: '#f8d7da', 
        borderColor: '#dc3545',
        borderWidth: 2
      }),
      actionable: 1,
      actionConfig: JSON.stringify({
        actions: [
          { type: 'retry_step', label: 'Retry Step', icon: 'refresh' },
          { type: 'view_error', label: 'View Error', icon: 'alert-circle' }
        ]
      })
    });

    // Emit sync event
    await this.emitSyncEvent(sessionId, 'timeline_updated', 'timeline_step', step.id, {
      step: updatedStep,
      failed: true,
      error
    });

    return updatedStep;
  }

  /**
   * Complete entire session with final workflow
   */
  async completeSession(sessionId: string, workflowId: string, workflowName: string): Promise<McpSession> {
    const updatedSession = await this.storage.updateMcpSession(sessionId, {
      status: 'completed',
      completedAt: new Date().toISOString(),
      workflowId,
      workflowName
    });

    if (!updatedSession) {
      throw new Error(`Failed to complete session ${sessionId}`);
    }

    // Create final success note
    await this.createNote(sessionId, {
      title: '🎉 Automation Complete!',
      content: `Successfully created workflow: "${workflowName}"\n\nWorkflow ID: ${workflowId}\n\nReady for execution in n8n.`,
      type: 'insight',
      priority: 3,
      position: JSON.stringify({ x: 50 + (MCP_AUTOMATION_STEPS.length * 160), y: 200 }),
      size: JSON.stringify({ width: 200, height: 150 }),
      style: JSON.stringify({ 
        backgroundColor: '#d4edda', 
        borderColor: '#28a745',
        borderWidth: 3
      }),
      actionable: 1,
      actionConfig: JSON.stringify({
        actions: [
          { type: 'open_workflow', label: 'Open in n8n', icon: 'external-link' },
          { type: 'test_workflow', label: 'Test Run', icon: 'play' },
          { type: 'share_workflow', label: 'Share', icon: 'share' }
        ]
      })
    });

    // Emit sync event
    await this.emitSyncEvent(sessionId, 'session_completed', 'session', sessionId, {
      session: updatedSession,
      workflow: { id: workflowId, name: workflowName }
    });

    return updatedSession;
  }

  /**
   * Create a note in the session
   */
  async createNote(sessionId: string, noteData: Partial<InsertMcpNote>): Promise<McpNote> {
    const note: InsertMcpNote = {
      sessionId,
      title: noteData.title || 'Untitled Note',
      content: noteData.content || '',
      type: noteData.type || 'analysis',
      status: noteData.status || 'active',
      priority: noteData.priority || 0,
      tags: noteData.tags || JSON.stringify([]),
      position: noteData.position || JSON.stringify({ x: 0, y: 0 }),
      size: noteData.size || JSON.stringify({ width: 200, height: 100 }),
      style: noteData.style || JSON.stringify({}),
      linkedNotes: noteData.linkedNotes || JSON.stringify([]),
      actionable: noteData.actionable || 0,
      actionConfig: noteData.actionConfig,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      version: 1
    };

    const createdNote = await this.storage.createMcpNote(note);

    // Emit sync event
    await this.emitSyncEvent(sessionId, 'note_created', 'note', createdNote.id, {
      note: createdNote
    });

    return createdNote;
  }

  /**
   * Emit a real-time sync event
   */
  async emitSyncEvent(sessionId: string, eventType: string, entityType: string, entityId: string, data: any): Promise<void> {
    const syncEvent: InsertMcpSyncEvent = {
      sessionId,
      eventType,
      entityType,
      entityId,
      data: JSON.stringify(data),
      timestamp: new Date().toISOString(),
      processed: 0
    };

    await this.storage.createMcpSyncEvent(syncEvent);
    
    // TODO: Emit to WebSocket clients
    // This will be implemented in the WebSocket integration task
  }

  /**
   * Get session with full timeline
   */
  async getSessionWithTimeline(sessionId: string): Promise<{
    session: McpSession;
    timeline: McpTimelineStep[];
    notes: McpNote[];
  }> {
    const [session, timeline, notes] = await Promise.all([
      this.storage.getMcpSession(sessionId),
      this.storage.getMcpTimelineSteps(sessionId),
      this.storage.getMcpNotes(sessionId)
    ]);

    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }

    return { session, timeline, notes };
  }

  /**
   * Get all active sessions
   */
  async getActiveSessions(): Promise<McpSession[]> {
    return await this.storage.getMcpSessionsByStatus(['analyzing', 'planning', 'building', 'validating']);
  }

  /**
   * Get session statistics
   */
  async getSessionStats(sessionId: string): Promise<{
    totalSteps: number;
    completedSteps: number;
    failedSteps: number;
    currentStep: number;
    estimatedTimeRemaining: number;
    actualDuration: number;
  }> {
    const session = await this.storage.getMcpSession(sessionId);
    const timeline = await this.storage.getMcpTimelineSteps(sessionId);

    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }

    const completedSteps = timeline.filter((s: McpTimelineStep) => s.status === 'completed').length;
    const failedSteps = timeline.filter((s: McpTimelineStep) => s.status === 'failed').length;
    const runningStep = timeline.find((s: McpTimelineStep) => s.status === 'running');

    const actualDuration = session.startedAt ? 
      (session.completedAt ? new Date(session.completedAt).getTime() : Date.now()) - new Date(session.startedAt).getTime() : 0;

    const remainingSteps = MCP_AUTOMATION_STEPS.slice(session.currentStep || 0);
    const estimatedTimeRemaining = remainingSteps.reduce((sum, step) => sum + step.estimatedDuration, 0);

    return {
      totalSteps: timeline.length,
      completedSteps,
      failedSteps,
      currentStep: session.currentStep || 0,
      estimatedTimeRemaining,
      actualDuration
    };
  }
}