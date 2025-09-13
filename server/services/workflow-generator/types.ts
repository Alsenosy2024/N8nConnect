// Core types for the modular workflow generator architecture

export interface WorkflowPlan {
  id: string;
  name: string;
  description: string;
  steps: PlanStep[];
  requiredCredentials: string[];
  estimatedComplexity: 'simple' | 'medium' | 'complex';
}

export interface PlanStep {
  id: string;
  type: 'trigger' | 'processor' | 'router' | 'action' | 'responder';
  nodeType: string;
  displayName: string;
  operation?: string;
  requiredInputs: string[];
  expectedOutputs: string[];
  dependencies: string[];
  position: [number, number];
}

export interface NodeSpec {
  id: string;
  name: string;
  type: string;
  typeVersion: number;
  position: [number, number];
  parameters: Record<string, any>;
  credentials?: Record<string, any>;
}

export interface ConnectionSpec {
  source: string;
  sourceOutput: string;
  target: string;
  targetInput: string;
}

export interface ValidationResult {
  isValid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
  canAutoRepair: boolean;
}

export interface ValidationError {
  nodeId: string;
  type: 'missing_parameter' | 'invalid_type' | 'missing_connection' | 'credential_required';
  message: string;
  field?: string;
  suggestion?: string;
}

export interface ValidationWarning {
  nodeId: string;
  type: 'optional_parameter' | 'performance' | 'best_practice';
  message: string;
  field?: string;
}

export interface GenerationResult {
  success: boolean;
  workflow?: {
    id: string;
    name: string;
    nodes: NodeSpec[];
    connections: Record<string, any>;
    settings: any;
  };
  validation?: ValidationResult;
  message: string;
  debugInfo?: any;
}