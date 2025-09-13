import { WorkflowPlanner } from "./workflow-planner";
import { NodeSynthesizer } from "./node-synthesizer";
import { ConnectionsBuilder } from "./connections-builder";
import { WorkflowPlan, NodeSpec, GenerationResult, ValidationResult } from "./types";
import { N8nApiService } from "../n8n-api";

export class WorkflowOrchestrator {
  private planner: WorkflowPlanner;
  private synthesizer: NodeSynthesizer;
  private connectionsBuilder: ConnectionsBuilder;
  private n8nApi: N8nApiService;

  constructor() {
    this.planner = new WorkflowPlanner();
    this.synthesizer = new NodeSynthesizer();
    this.connectionsBuilder = new ConnectionsBuilder();
    this.n8nApi = new N8nApiService();
  }

  async generateWorkflow(description: string, userId?: string): Promise<GenerationResult> {
    console.log('🚀 Starting workflow generation with new architecture...');
    
    try {
      // Step 1: Create workflow plan
      console.log('📋 Step 1: Creating workflow plan...');
      const plan = await this.planner.createPlan(description, userId);
      console.log(`✅ Plan created: ${plan.name} (${plan.steps.length} steps, ${plan.estimatedComplexity} complexity)`);

      // Step 2: Synthesize nodes with validation
      console.log('🔧 Step 2: Synthesizing nodes...');
      const { nodes, validationResults } = await this.synthesizeNodes(plan);
      console.log(`✅ ${nodes.length} nodes synthesized`);

      // Step 3: Build connections
      console.log('🔗 Step 3: Building connections...');
      const connections = this.connectionsBuilder.buildConnections(nodes, plan.steps);
      const connectionValidation = this.connectionsBuilder.validateConnections(connections, nodes);
      
      if (!connectionValidation.isValid) {
        console.error('❌ Connection validation failed:', connectionValidation.errors);
        return {
          success: false,
          message: `Connection validation failed: ${connectionValidation.errors.join(', ')}`,
          validation: {
            isValid: false,
            errors: connectionValidation.errors.map(error => ({
              nodeId: 'connections',
              type: 'missing_connection' as const,
              message: error
            })),
            warnings: [],
            canAutoRepair: false
          }
        };
      }

      // Step 4: Final validation
      console.log('✅ Step 4: Final validation...');
      const overallValidation = this.combineValidationResults(validationResults);
      
      // Step 5: Create workflow object
      const workflow = {
        id: this.generateWorkflowId(),
        name: plan.name,
        nodes: nodes,
        connections: connections,
        settings: {
          executionOrder: 'v1' as const,
          saveManualExecutions: true,
          callerPolicy: 'workflowsFromSameOwner'
        }
      };

      // Step 6: Deploy to n8n (as inactive draft if credentials needed)
      console.log('🚀 Step 6: Deploying to n8n...');
      const deployResult = await this.deployWorkflow(workflow, plan);
      
      if (!deployResult.success) {
        return {
          success: false,
          message: deployResult.message,
          workflow,
          validation: overallValidation
        };
      }

      console.log('🎉 Workflow generation completed successfully!');
      return {
        success: true,
        workflow: {
          ...workflow,
          id: deployResult.workflowId || workflow.id
        },
        validation: overallValidation,
        message: this.createSuccessMessage(plan, deployResult.workflowId),
        debugInfo: {
          plan,
          credentialsNeeded: plan.requiredCredentials
        }
      };

    } catch (error: any) {
      console.error('❌ Workflow generation failed:', error);
      return {
        success: false,
        message: `Workflow generation failed: ${error.message}`,
        validation: {
          isValid: false,
          errors: [{
            nodeId: 'system',
            type: 'missing_parameter' as const,
            message: error.message
          }],
          warnings: [],
          canAutoRepair: false
        }
      };
    }
  }

  private async synthesizeNodes(plan: WorkflowPlan): Promise<{
    nodes: NodeSpec[];
    validationResults: ValidationResult[];
  }> {
    const nodes: NodeSpec[] = [];
    const validationResults: ValidationResult[] = [];

    for (const step of plan.steps) {
      try {
        const { node, validation } = await this.synthesizer.synthesizeNode(step);
        nodes.push(node);
        validationResults.push(validation);

        if (!validation.isValid) {
          console.warn(`⚠️ Node ${step.displayName} has validation issues:`, 
            validation.errors.map(e => e.message).join(', ')
          );
        }
      } catch (error: any) {
        console.error(`❌ Failed to synthesize node ${step.displayName}:`, error);
        validationResults.push({
          isValid: false,
          errors: [{
            nodeId: step.id,
            type: 'missing_parameter' as const,
            message: `Failed to synthesize: ${error.message}`
          }],
          warnings: [],
          canAutoRepair: false
        });
      }
    }

    return { nodes, validationResults };
  }

  private combineValidationResults(results: ValidationResult[]): ValidationResult {
    const allErrors = results.flatMap(r => r.errors);
    const allWarnings = results.flatMap(r => r.warnings);
    
    return {
      isValid: allErrors.length === 0,
      errors: allErrors,
      warnings: allWarnings,
      canAutoRepair: results.some(r => r.canAutoRepair) && allErrors.length > 0
    };
  }

  private async deployWorkflow(workflow: any, plan: WorkflowPlan): Promise<{
    success: boolean;
    workflowId?: string;
    message: string;
  }> {
    try {
      // Prepare workflow for n8n
      const n8nWorkflow = {
        name: workflow.name,
        nodes: workflow.nodes,
        connections: workflow.connections,
        settings: workflow.settings,
        active: plan.requiredCredentials.length === 0, // Only activate if no credentials needed
        staticData: {},
        pinData: {}
      };

      // Create workflow in n8n
      const result = await this.n8nApi.createWorkflow(n8nWorkflow);
      
      if (result.success) {
        const statusMessage = plan.requiredCredentials.length > 0 
          ? `Workflow created as inactive draft. Configure credentials: ${plan.requiredCredentials.join(', ')}`
          : 'Workflow created and activated successfully';
          
        return {
          success: true,
          workflowId: result.workflowId,
          message: statusMessage
        };
      } else {
        return {
          success: false,
          message: result.message
        };
      }
    } catch (error: any) {
      console.error('Deployment error:', error);
      return {
        success: false,
        message: `Deployment failed: ${error.message}`
      };
    }
  }

  private createSuccessMessage(plan: WorkflowPlan, workflowId?: string): string {
    let message = `Successfully created "${plan.name}" workflow`;
    
    if (workflowId) {
      message += ` (ID: ${workflowId})`;
    }
    
    message += ` with ${plan.steps.length} nodes.`;
    
    if (plan.requiredCredentials.length > 0) {
      message += ` Configure these credentials to activate: ${plan.requiredCredentials.join(', ')}.`;
    } else {
      message += ' Workflow is active and ready to use.';
    }
    
    return message;
  }

  private generateWorkflowId(): string {
    return 'wf_' + Math.random().toString(36).substr(2, 12);
  }

  // Method to modify existing workflows using the new architecture
  async modifyWorkflow(
    workflowId: string, 
    description: string, 
    existingWorkflow: any,
    userId?: string
  ): Promise<GenerationResult> {
    console.log('🔄 Starting workflow modification with new architecture...');
    
    try {
      // Step 1: Analyze modification intent
      const modificationPlan = await this.planner.createPlan(
        `Modify existing workflow: ${existingWorkflow.name}. Changes: ${description}`,
        userId
      );

      // Step 2: Merge with existing workflow structure
      const mergedPlan = this.mergeWithExisting(modificationPlan, existingWorkflow);
      
      // Step 3: Generate modified workflow
      const { nodes, validationResults } = await this.synthesizeNodes(mergedPlan);
      const connections = this.connectionsBuilder.buildConnections(nodes, mergedPlan.steps);
      
      // Step 4: Update in n8n
      const workflow = {
        name: mergedPlan.name,
        nodes: nodes,
        connections: connections,
        settings: existingWorkflow.settings || {
          executionOrder: 'v1',
          saveManualExecutions: true,
          callerPolicy: 'workflowsFromSameOwner'
        }
      };

      const updateResult = await this.n8nApi.updateWorkflow(workflowId, workflow);
      
      return {
        success: updateResult.success,
        workflow: updateResult.success ? { ...workflow, id: workflowId } : undefined,
        validation: this.combineValidationResults(validationResults),
        message: updateResult.message
      };

    } catch (error: any) {
      console.error('❌ Workflow modification failed:', error);
      return {
        success: false,
        message: `Workflow modification failed: ${error.message}`
      };
    }
  }

  private mergeWithExisting(modificationPlan: WorkflowPlan, existingWorkflow: any): WorkflowPlan {
    // This is a simplified merge - in a full implementation, you'd analyze
    // the existing workflow structure and intelligently merge changes
    return {
      ...modificationPlan,
      name: existingWorkflow.name || modificationPlan.name
    };
  }
}