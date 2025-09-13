import OpenAI from "openai";
import { NodeResolver } from "./node-resolver";
import { NodeSpec, PlanStep, ValidationResult, ValidationError } from "./types";

export class NodeSynthesizer {
  private nodeResolver: NodeResolver;
  private openai: OpenAI;

  constructor() {
    this.nodeResolver = new NodeResolver();
    this.openai = new OpenAI({ 
      apiKey: process.env.OPENAI_API_KEY || '' 
    });
  }

  async synthesizeNode(
    step: PlanStep, 
    contextData?: Record<string, any>,
    retryCount: number = 0
  ): Promise<{ node: NodeSpec; validation: ValidationResult }> {
    console.log(`🔧 Synthesizing node for step: ${step.displayName}`);

    try {
      // Get node schema from database
      const properties = await this.nodeResolver.getNodeProperties(step.nodeType, step.operation);
      
      // Generate parameters using AI with schema constraints
      const parameters = await this.generateParameters(step, properties, contextData);
      
      // Create the node spec
      const node: NodeSpec = {
        id: step.id,
        name: step.displayName,
        type: step.nodeType,
        typeVersion: 1,
        position: step.position,
        parameters: parameters,
        credentials: this.getCredentialsConfig(step.nodeType)
      };

      // Validate the generated node
      const validation = await this.validateNode(node, properties);

      // Auto-repair if possible and needed
      if (!validation.isValid && validation.canAutoRepair && retryCount < 2) {
        console.log(`🔄 Auto-repairing node ${step.id}, attempt ${retryCount + 1}`);
        const repairedNode = await this.repairNode(node, validation, properties);
        const repairedValidation = await this.validateNode(repairedNode, properties);
        
        if (repairedValidation.isValid) {
          return { node: repairedNode, validation: repairedValidation };
        }
        
        // Retry synthesis if repair didn't work
        return this.synthesizeNode(step, contextData, retryCount + 1);
      }

      return { node, validation };
    } catch (error: any) {
      console.error(`Error synthesizing node ${step.id}:`, error);
      throw new Error(`Failed to synthesize node: ${error.message}`);
    }
  }

  private async generateParameters(
    step: PlanStep,
    properties: Record<string, any>,
    contextData?: Record<string, any>
  ): Promise<Record<string, any>> {
    // Create JSON schema for the parameters
    const schema = this.createParameterSchema(properties);
    
    const response = await this.openai.chat.completions.create({
      model: "gpt-4o-mini",
      max_completion_tokens: 1000,
      temperature: 0.1,
      messages: [
        {
          role: "system",
          content: `You are a n8n workflow node configuration expert. Generate ONLY the parameters object for a ${step.nodeType} node.

RULES:
- Follow the exact JSON schema provided
- Use realistic values, not placeholders
- For operations: ${step.operation || 'default'}
- Consider the step context and requirements
- Return valid JSON only, no explanations

Schema: ${JSON.stringify(schema, null, 2)}`
        },
        {
          role: "user",
          content: `Generate parameters for: ${step.displayName}
Step type: ${step.type}
Node type: ${step.nodeType}
Operation: ${step.operation || 'default'}
Required inputs: ${step.requiredInputs.join(', ')}
Expected outputs: ${step.expectedOutputs.join(', ')}
Context: ${JSON.stringify(contextData || {})}`
        }
      ],
      response_format: { type: "json_object" }
    });

    const parameters = JSON.parse(response.choices[0].message.content || '{}');
    
    // Apply default values for missing required parameters
    return this.applyDefaults(parameters, properties);
  }

  private createParameterSchema(properties: Record<string, any>): any {
    const schema: any = {
      type: "object",
      properties: {},
      required: []
    };

    for (const [name, prop] of Object.entries(properties)) {
      const property: any = prop as any;
      
      schema.properties[name] = {
        type: this.mapPropertyType(property.type),
        description: property.description || `Parameter ${name}`
      };

      if (property.required) {
        schema.required.push(name);
      }

      // Add constraints based on property type
      if (property.type === 'string' && name.includes('email')) {
        schema.properties[name].format = 'email';
      }
      
      if (property.type === 'string' && name.includes('url')) {
        schema.properties[name].format = 'uri';
      }
    }

    return schema;
  }

  private mapPropertyType(type: string): string {
    const typeMap: Record<string, string> = {
      'text': 'string',
      'number': 'number',
      'boolean': 'boolean',
      'array': 'array',
      'object': 'object',
      'json': 'object'
    };
    return typeMap[type] || 'string';
  }

  private applyDefaults(parameters: Record<string, any>, properties: Record<string, any>): Record<string, any> {
    const result = { ...parameters };

    for (const [name, prop] of Object.entries(properties)) {
      const property: any = prop as any;
      
      if (property.required && !(name in result)) {
        // Add sensible defaults for required missing parameters
        result[name] = this.getDefaultValue(name, property.type);
      }
      
      if (property.defaultValue && !(name in result)) {
        result[name] = property.defaultValue;
      }
    }

    return result;
  }

  private getDefaultValue(name: string, type: string): any {
    const nameDefaults: Record<string, any> = {
      'operation': 'send',
      'method': 'POST',
      'httpMethod': 'POST',
      'responseFormat': 'json',
      'path': 'webhook-endpoint',
      'to': 'user@example.com',
      'subject': 'Automated Message',
      'message': 'Hello from n8n workflow!'
    };

    if (nameDefaults[name]) {
      return nameDefaults[name];
    }

    const typeDefaults: Record<string, any> = {
      'string': '',
      'number': 0,
      'boolean': true,
      'array': [],
      'object': {}
    };

    return typeDefaults[type] || '';
  }

  private async validateNode(node: NodeSpec, properties: Record<string, any>): Promise<ValidationResult> {
    const errors: ValidationError[] = [];
    const warnings: any[] = [];

    // Check required parameters
    for (const [name, prop] of Object.entries(properties)) {
      const property: any = prop as any;
      
      if (property.required && !(name in node.parameters)) {
        errors.push({
          nodeId: node.id,
          type: 'missing_parameter',
          message: `Required parameter '${name}' is missing`,
          field: name,
          suggestion: `Add ${name} parameter with type ${property.type}`
        });
      }
    }

    // Check parameter types
    for (const [name, value] of Object.entries(node.parameters)) {
      const property = properties[name];
      if (property && !this.validateParameterType(value, property.type)) {
        errors.push({
          nodeId: node.id,
          type: 'invalid_type',
          message: `Parameter '${name}' has invalid type`,
          field: name,
          suggestion: `Expected ${property.type}, got ${typeof value}`
        });
      }
    }

    // Check credentials
    if (this.requiresCredentials(node.type) && !node.credentials) {
      errors.push({
        nodeId: node.id,
        type: 'credential_required',
        message: `Node ${node.type} requires credentials`,
        suggestion: 'Add credentials configuration'
      });
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
      canAutoRepair: errors.every(e => e.type === 'missing_parameter' || e.type === 'credential_required')
    };
  }

  private validateParameterType(value: any, expectedType: string): boolean {
    const typeCheckers: Record<string, (val: any) => boolean> = {
      'string': (val) => typeof val === 'string',
      'text': (val) => typeof val === 'string',
      'number': (val) => typeof val === 'number',
      'boolean': (val) => typeof val === 'boolean',
      'array': (val) => Array.isArray(val),
      'object': (val) => typeof val === 'object' && val !== null,
      'json': (val) => typeof val === 'object'
    };

    const checker = typeCheckers[expectedType];
    return checker ? checker(value) : true;
  }

  private async repairNode(
    node: NodeSpec, 
    validation: ValidationResult, 
    properties: Record<string, any>
  ): Promise<NodeSpec> {
    const repairedNode = { ...node };

    for (const error of validation.errors) {
      switch (error.type) {
        case 'missing_parameter':
          if (error.field) {
            const property = properties[error.field];
            repairedNode.parameters[error.field] = this.getDefaultValue(error.field, property?.type || 'string');
          }
          break;
          
        case 'credential_required':
          repairedNode.credentials = this.getCredentialsConfig(node.type);
          break;
      }
    }

    return repairedNode;
  }

  private getCredentialsConfig(nodeType: string): Record<string, any> | undefined {
    const credentialMap: Record<string, Record<string, any>> = {
      'n8n-nodes-base.telegram': {
        'telegramApi': { id: 'placeholder', name: 'Telegram Bot Token' }
      },
      'n8n-nodes-base.gmail': {
        'gmailOAuth2': { id: 'placeholder', name: 'Gmail OAuth2' }
      },
      'n8n-nodes-base.googleCalendar': {
        'googleOAuth2': { id: 'placeholder', name: 'Google OAuth2' }
      },
      'n8n-nodes-base.googleSheets': {
        'googleOAuth2': { id: 'placeholder', name: 'Google OAuth2' }
      },
      'n8n-nodes-base.googleDrive': {
        'googleOAuth2': { id: 'placeholder', name: 'Google OAuth2' }
      },
      'n8n-nodes-base.openAi': {
        'openAiApi': { id: 'placeholder', name: 'OpenAI API' }
      }
    };

    return credentialMap[nodeType];
  }

  private requiresCredentials(nodeType: string): boolean {
    const credentialNodes = [
      'n8n-nodes-base.telegram',
      'n8n-nodes-base.gmail', 
      'n8n-nodes-base.googleCalendar',
      'n8n-nodes-base.googleSheets',
      'n8n-nodes-base.googleDrive',
      'n8n-nodes-base.openAi'
    ];

    return credentialNodes.includes(nodeType);
  }
}