import OpenAI from "openai";
import { NodeResolver, NodeMatch } from "./node-resolver";
import { WorkflowPlan, PlanStep } from "./types";

export class WorkflowPlanner {
  private nodeResolver: NodeResolver;
  private openai: OpenAI;

  constructor() {
    this.nodeResolver = new NodeResolver();
    this.openai = new OpenAI({ 
      apiKey: process.env.OPENAI_API_KEY || '' 
    });
  }

  async createPlan(description: string, userId?: string): Promise<WorkflowPlan> {
    console.log('🔍 Planning workflow from description...');
    
    try {
      // Step 1: Analyze the user's intent
      const analysis = await this.analyzeIntent(description);
      
      // Step 2: Map intent to concrete steps
      const steps = await this.mapToSteps(analysis);
      
      // Step 3: Resolve node types for each step
      const resolvedSteps = await this.resolveNodeTypes(steps);
      
      // Step 4: Calculate positions and dependencies
      const positionedSteps = this.calculatePositions(resolvedSteps);
      
      return {
        id: this.generateId(),
        name: analysis.workflowName,
        description: analysis.summary,
        steps: positionedSteps,
        requiredCredentials: this.extractCredentials(positionedSteps),
        estimatedComplexity: this.assessComplexity(positionedSteps)
      };
    } catch (error: any) {
      console.error('Error creating workflow plan:', error);
      throw new Error(`Failed to create workflow plan: ${error.message}`);
    }
  }

  private async analyzeIntent(description: string): Promise<{
    workflowName: string;
    summary: string;
    mainServices: string[];
    flowSteps: string[];
    triggerType: string;
    responseType: string;
  }> {
    const response = await this.openai.chat.completions.create({
      model: "gpt-4o-mini",
      max_completion_tokens: 800,
      temperature: 0.1,
      messages: [
        {
          role: "system",
          content: `You are a workflow analysis expert. Analyze the user's automation description and extract:
1. A clear workflow name (max 50 chars)
2. A summary of what it does
3. Main services involved (e.g., telegram, gmail, google-calendar)
4. Flow steps in order
5. Trigger type (e.g., webhook, telegram, manual)
6. Response type (e.g., telegram-reply, email, notification)

Respond with JSON only.`
        },
        {
          role: "user", 
          content: description
        }
      ],
      response_format: { type: "json_object" }
    });

    const analysis = JSON.parse(response.choices[0].message.content || '{}');
    console.log('🎯 Intent analysis:', analysis);
    return analysis;
  }

  private async mapToSteps(analysis: any): Promise<Partial<PlanStep>[]> {
    const steps: Partial<PlanStep>[] = [];

    // Always start with trigger
    steps.push({
      id: 'trigger',
      type: 'trigger',
      displayName: this.getTriggerDisplayName(analysis.triggerType),
      requiredInputs: [],
      expectedOutputs: ['webhook_data', 'message_content'],
      dependencies: []
    });

    // Add processing steps based on services
    if (analysis.mainServices.includes('ai') || analysis.mainServices.includes('openai')) {
      // Check if we need STT first
      if (analysis.flowSteps.some((step: string) => step.includes('voice') || step.includes('audio'))) {
        steps.push({
          id: 'stt',
          type: 'processor',
          displayName: 'Speech to Text',
          requiredInputs: ['audio_data'],
          expectedOutputs: ['text_content'],
          dependencies: ['trigger']
        });
      }

      // Add AI classification/processing
      steps.push({
        id: 'ai_processing',
        type: 'processor',
        displayName: 'AI Classification',
        requiredInputs: ['text_content'],
        expectedOutputs: ['classification_result', 'processed_content'],
        dependencies: steps.length > 1 ? ['stt'] : ['trigger']
      });
    }

    // Add routing if multiple services
    if (analysis.mainServices.length > 2) {
      steps.push({
        id: 'router',
        type: 'router',
        displayName: 'Service Router', 
        requiredInputs: ['classification_result'],
        expectedOutputs: ['route_email', 'route_calendar', 'route_sheets', 'route_drive'],
        dependencies: ['ai_processing']
      });
    }

    // Add service actions
    const serviceActions = this.mapServicesToActions(analysis.mainServices);
    serviceActions.forEach((action, index) => {
      steps.push({
        id: `action_${index}`,
        type: 'action',
        displayName: action.displayName,
        requiredInputs: action.requiredInputs,
        expectedOutputs: action.expectedOutputs,
        dependencies: steps.find(s => s.type === 'router') ? ['router'] : ['ai_processing']
      });
    });

    // Add response step
    steps.push({
      id: 'response',
      type: 'responder',
      displayName: this.getResponseDisplayName(analysis.responseType),
      requiredInputs: ['action_result'],
      expectedOutputs: ['final_response'],
      dependencies: serviceActions.map((_, index) => `action_${index}`)
    });

    return steps;
  }

  private async resolveNodeTypes(steps: Partial<PlanStep>[]): Promise<PlanStep[]> {
    const resolvedSteps: PlanStep[] = [];

    for (const step of steps) {
      const intent = this.buildIntentFromStep(step);
      const nodeMatches = await this.nodeResolver.findNodesByIntent(intent);
      
      if (nodeMatches.length === 0) {
        console.warn(`⚠️ No node found for step: ${step.displayName}`);
        continue;
      }

      const bestMatch = nodeMatches[0];
      const operations = await this.nodeResolver.getNodeOperations(bestMatch.type);

      resolvedSteps.push({
        id: step.id!,
        type: step.type!,
        nodeType: bestMatch.type,
        displayName: step.displayName!,
        operation: this.selectBestOperation(operations, step.type!),
        requiredInputs: step.requiredInputs || [],
        expectedOutputs: step.expectedOutputs || [],
        dependencies: step.dependencies || [],
        position: [0, 0] // Will be calculated later
      });
    }

    return resolvedSteps;
  }

  private buildIntentFromStep(step: Partial<PlanStep>): string {
    const intents: Record<string, string> = {
      'trigger': step.displayName?.includes('Telegram') ? 'telegram' : 'webhook',
      'processor': step.displayName?.includes('Speech') ? 'openai whisper' : 'openai',
      'router': 'switch conditional',
      'action': this.mapActionToIntent(step.displayName || ''),
      'responder': step.displayName?.includes('Telegram') ? 'telegram' : 'webhook'
    };

    return intents[step.type || ''] || step.displayName || '';
  }

  private mapActionToIntent(displayName: string): string {
    const lower = displayName.toLowerCase();
    if (lower.includes('email') || lower.includes('gmail')) return 'gmail';
    if (lower.includes('calendar')) return 'google-calendar';
    if (lower.includes('sheet')) return 'google-sheets';
    if (lower.includes('drive')) return 'google-drive';
    return 'http-request';
  }

  private selectBestOperation(operations: string[], stepType: string): string {
    if (operations.length === 0) return '';
    
    const operationMap: Record<string, string[]> = {
      'trigger': ['webhook', 'listen', 'trigger'],
      'processor': ['chat', 'convert', 'process'],
      'router': ['switch', 'route'],
      'action': ['send', 'create', 'add', 'update', 'upload'],
      'responder': ['send', 'reply', 'respond']
    };

    const preferredOps = operationMap[stepType] || [];
    for (const preferred of preferredOps) {
      const found = operations.find(op => op.toLowerCase().includes(preferred));
      if (found) return found;
    }

    return operations[0];
  }

  private calculatePositions(steps: PlanStep[]): PlanStep[] {
    const SPACING_X = 220;
    const SPACING_Y = 180;
    let currentX = 240;
    let currentY = 300;

    return steps.map((step, index) => {
      // Position nodes in a flow
      if (step.type === 'action' && index > 0) {
        // Spread action nodes vertically for branching
        const actionIndex = steps.slice(0, index).filter(s => s.type === 'action').length;
        currentY = 200 + (actionIndex * SPACING_Y);
      }

      step.position = [currentX, currentY];
      
      if (step.type !== 'action' || index === steps.length - 1) {
        currentX += SPACING_X;
        currentY = 300; // Reset Y for main flow
      }

      return step;
    });
  }

  private getTriggerDisplayName(triggerType: string): string {
    if (triggerType.includes('telegram')) return 'Telegram Trigger';
    return 'Webhook Trigger';
  }

  private getResponseDisplayName(responseType: string): string {
    if (responseType.includes('telegram')) return 'Telegram Response';
    return 'HTTP Response';
  }

  private mapServicesToActions(services: string[]): Array<{
    displayName: string;
    requiredInputs: string[];
    expectedOutputs: string[];
  }> {
    return services
      .filter(service => !['telegram', 'ai', 'openai'].includes(service))
      .map(service => ({
        displayName: this.getServiceDisplayName(service),
        requiredInputs: ['processed_content'],
        expectedOutputs: ['action_result']
      }));
  }

  private getServiceDisplayName(service: string): string {
    const names: Record<string, string> = {
      'gmail': 'Gmail Action',
      'google-calendar': 'Calendar Action',
      'google-sheets': 'Sheets Action', 
      'google-drive': 'Drive Action'
    };
    return names[service] || 'Generic Action';
  }

  private extractCredentials(steps: PlanStep[]): string[] {
    const credentials = new Set<string>();
    
    steps.forEach(step => {
      if (step.nodeType.includes('telegram')) credentials.add('telegramApi');
      if (step.nodeType.includes('gmail')) credentials.add('gmailOAuth2');
      if (step.nodeType.includes('google')) credentials.add('googleOAuth2');
      if (step.nodeType.includes('openAi')) credentials.add('openAiApi');
    });

    return Array.from(credentials);
  }

  private assessComplexity(steps: PlanStep[]): 'simple' | 'medium' | 'complex' {
    const stepCount = steps.length;
    const serviceCount = new Set(steps.map(s => s.nodeType.split('.')[0])).size;
    
    if (stepCount <= 3 && serviceCount <= 2) return 'simple';
    if (stepCount <= 6 && serviceCount <= 4) return 'medium';
    return 'complex';
  }

  private generateId(): string {
    return 'plan_' + Math.random().toString(36).substr(2, 9);
  }
}