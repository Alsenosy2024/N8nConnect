import axios, { AxiosInstance } from 'axios';

export interface N8nWorkflow {
  id?: string;
  name: string;
  nodes: any[];
  connections: any;
  active?: boolean;
  settings?: any;
  staticData?: any;
  pinData?: any;
  versionId?: string;
}

export interface N8nExecutionResponse {
  data: {
    resultData: {
      runData: any;
    };
    executionData?: any;
  };
  finished: boolean;
  mode: string;
  waitTill?: Date;
  startedAt: Date;
  stoppedAt?: Date;
  status: 'success' | 'error' | 'waiting' | 'running';
}

export class N8nApiService {
  private client: AxiosInstance;
  private baseUrl: string;
  private apiKey: string;

  constructor() {
    this.baseUrl = process.env.N8N_API_URL || 'https://alsenosy.app.n8n.cloud';
    this.apiKey = process.env.N8N_API_KEY || '';
    
    this.client = axios.create({
      baseURL: `${this.baseUrl.replace(/\/$/, '')}/api/v1`,
      headers: {
        'X-N8N-API-KEY': this.apiKey,
        'Content-Type': 'application/json',
      },
      timeout: 30000,
    });
  }

  async testConnection(): Promise<{ success: boolean; message: string; version?: string }> {
    try {
      const response = await this.client.get('/workflows', { 
        params: { limit: 1 } 
      });
      
      return {
        success: true,
        message: 'Connected successfully to n8n instance',
        version: response.headers['x-n8n-version'] || 'unknown'
      };
    } catch (error: any) {
      return {
        success: false,
        message: error.response?.data?.message || error.message || 'Failed to connect to n8n'
      };
    }
  }

  async createWorkflow(workflow: N8nWorkflow): Promise<{ success: boolean; workflowId?: string; message: string }> {
    try {
      const workflowData = {
        name: workflow.name,
        nodes: workflow.nodes,
        connections: workflow.connections,
        // NOTE: 'active' field is read-only in n8n API, so we don't include it
        settings: {
          executionOrder: 'v1',
          saveManualExecutions: true,
          callerPolicy: 'workflowsFromSameOwner',
          ...workflow.settings
        },
        staticData: workflow.staticData || {},
        pinData: workflow.pinData || {}
      };

      const response = await this.client.post('/workflows', workflowData);
      
      return {
        success: true,
        workflowId: response.data.id,
        message: `Workflow "${workflow.name}" created successfully`
      };
    } catch (error: any) {
      return {
        success: false,
        message: error.response?.data?.message || error.message || 'Failed to create workflow'
      };
    }
  }

  async updateWorkflow(workflowId: string, workflow: Partial<N8nWorkflow>): Promise<{ success: boolean; message: string }> {
    try {
      const response = await this.client.patch(`/workflows/${workflowId}`, workflow);
      
      return {
        success: true,
        message: `Workflow updated successfully`
      };
    } catch (error: any) {
      return {
        success: false,
        message: error.response?.data?.message || error.message || 'Failed to update workflow'
      };
    }
  }

  async getWorkflow(workflowId: string): Promise<{ success: boolean; workflow?: N8nWorkflow; message: string }> {
    try {
      const response = await this.client.get(`/workflows/${workflowId}`);
      
      return {
        success: true,
        workflow: response.data,
        message: 'Workflow retrieved successfully'
      };
    } catch (error: any) {
      return {
        success: false,
        message: error.response?.data?.message || error.message || 'Failed to get workflow'
      };
    }
  }

  async listWorkflows(options: { 
    limit?: number; 
    offset?: number; 
    active?: boolean; 
  } = {}): Promise<{ success: boolean; workflows?: N8nWorkflow[]; total?: number; message: string }> {
    try {
      const params: any = {};
      if (options.limit) params.limit = options.limit;
      if (options.offset) params.offset = options.offset;
      if (options.active !== undefined) params.active = options.active;

      console.log('🔍 N8N listWorkflows - Making request to:', `${this.baseUrl}/api/v1/workflows`);
      console.log('🔍 N8N listWorkflows - Params:', params);
      console.log('🔍 N8N listWorkflows - Headers:', this.client.defaults.headers);
      
      const response = await this.client.get('/workflows', { params });
      
      console.log('🔍 N8N listWorkflows - Response status:', response.status);
      console.log('🔍 N8N listWorkflows - Response headers content-type:', response.headers['content-type']);
      console.log('🔍 N8N listWorkflows - Response data type:', typeof response.data);
      console.log('🔍 N8N listWorkflows - Response data isArray:', Array.isArray(response.data));
      console.log('🔍 N8N listWorkflows - Response data first 100 chars:', typeof response.data === 'string' ? response.data.substring(0, 100) : JSON.stringify(response.data).substring(0, 100));
      
      return {
        success: true,
        workflows: response.data.data || response.data,
        total: (response.data.data || response.data).length,
        message: 'Workflows retrieved successfully'
      };
    } catch (error: any) {
      console.error('❌ N8N listWorkflows - Error:', error.response?.status, error.response?.data, error.message);
      return {
        success: false,
        message: error.response?.data?.message || error.message || 'Failed to list workflows'
      };
    }
  }

  async deleteWorkflow(workflowId: string): Promise<{ success: boolean; message: string }> {
    try {
      await this.client.delete(`/workflows/${workflowId}`);
      
      return {
        success: true,
        message: 'Workflow deleted successfully'
      };
    } catch (error: any) {
      return {
        success: false,
        message: error.response?.data?.message || error.message || 'Failed to delete workflow'
      };
    }
  }

  async executeWorkflow(workflowId: string, inputData?: any): Promise<{ success: boolean; executionId?: string; message: string }> {
    try {
      const response = await this.client.post(`/workflows/${workflowId}/execute`, {
        loadStaticData: true,
        ...(inputData && { inputData })
      });
      
      return {
        success: true,
        executionId: response.data.executionId,
        message: 'Workflow execution started successfully'
      };
    } catch (error: any) {
      return {
        success: false,
        message: error.response?.data?.message || error.message || 'Failed to execute workflow'
      };
    }
  }

  async getExecution(executionId: string): Promise<{ success: boolean; execution?: N8nExecutionResponse; message: string }> {
    try {
      const response = await this.client.get(`/executions/${executionId}`);
      
      return {
        success: true,
        execution: response.data,
        message: 'Execution retrieved successfully'
      };
    } catch (error: any) {
      return {
        success: false,
        message: error.response?.data?.message || error.message || 'Failed to get execution'
      };
    }
  }

  async activateWorkflow(workflowId: string): Promise<{ success: boolean; message: string }> {
    try {
      await this.client.patch(`/workflows/${workflowId}`, { active: true });
      
      return {
        success: true,
        message: 'Workflow activated successfully'
      };
    } catch (error: any) {
      return {
        success: false,
        message: error.response?.data?.message || error.message || 'Failed to activate workflow'
      };
    }
  }

  async deactivateWorkflow(workflowId: string): Promise<{ success: boolean; message: string }> {
    try {
      await this.client.patch(`/workflows/${workflowId}`, { active: false });
      
      return {
        success: true,
        message: 'Workflow deactivated successfully'
      };
    } catch (error: any) {
      return {
        success: false,
        message: error.response?.data?.message || error.message || 'Failed to deactivate workflow'
      };
    }
  }
}

export const n8nApi = new N8nApiService();