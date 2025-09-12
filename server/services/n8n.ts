import { request } from 'undici';

function mustEnv(k: string) {
  const v = process.env[k];
  if (!v) throw new Error(`Missing ${k}`);
  return v;
}

export async function n8nFetch(path: string, init?: RequestInit) {
  const base = mustEnv('N8N_API_URL').replace(/\/+$/, '');
  const apiKey = mustEnv('N8N_API_KEY');
  const url = `${base}${path.startsWith('/') ? path : `/${path}`}`;
  const headers = {
    'Content-Type': 'application/json',
    'X-N8N-API-KEY': apiKey,
    ...(init?.headers ?? {}),
  };

  // Add timeout and AbortController for better error handling
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, 30000); // 30 second timeout

  try {
    console.log(`🌐 n8n API call: ${init?.method || 'GET'} ${url}`);
    const startTime = Date.now();
    
    const res = await request(url, { 
      method: init?.method ?? 'GET', 
      headers, 
      body: init?.body,
      signal: controller.signal // Add abort signal
    });
    
    clearTimeout(timeoutId);
    const duration = Date.now() - startTime;
    console.log(`✅ n8n API response: ${res.statusCode} in ${duration}ms`);
    
    if (res.statusCode >= 400) {
      const text = await res.body.text();
      throw new Error(`n8n API ${res.statusCode}: ${text}`);
    }
    const json = await res.body.json();
    return json;
  } catch (error: any) {
    clearTimeout(timeoutId);
    if (error.name === 'AbortError') {
      throw new Error('n8n API request timed out after 30 seconds');
    }
    console.error(`❌ n8n API error:`, error.message);
    throw error;
  }
}

export const n8n = {
  createWorkflow: (wf: Record<string, unknown>) => n8nFetch('/api/v1/workflows', { method: 'POST', body: JSON.stringify(wf) }),
  getWorkflow: (id: string) => n8nFetch(`/api/v1/workflows/${id}`),
  updateWorkflow: (id: string, wf: Record<string, unknown>) => n8nFetch(`/api/v1/workflows/${id}`, { method: 'PUT', body: JSON.stringify(wf) }),
  listWorkflows: (query = '') => n8nFetch(`/api/v1/workflows${query}`),
  validateWorkflow: (id: string) => n8nFetch(`/api/v1/workflows/${id}/validate`),
  triggerWebhook: (path: string, payload?: Record<string, unknown>) => n8nFetch(path, { method: 'POST', body: JSON.stringify(payload ?? {}) }),
  listExecutions: (query = '') => n8nFetch(`/api/v1/executions${query}`),
  getExecution: (id: string) => n8nFetch(`/api/v1/executions/${id}`),
  deleteExecution: (id: string) => n8nFetch(`/api/v1/executions/${id}`, { method: 'DELETE' }),
  testConnection: async () => {
    try {
      await n8nFetch('/api/v1/workflows?limit=1');
      return { success: true, message: 'Connection successful' };
    } catch (error) {
      return { success: false, message: error instanceof Error ? error.message : 'Unknown error' };
    }
  }
};
