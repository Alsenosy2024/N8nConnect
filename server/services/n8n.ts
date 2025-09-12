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
  const res = await request(url, { method: init?.method ?? 'GET', headers, body: init?.body as any });
  if (res.statusCode >= 400) {
    const text = await res.body.text();
    throw new Error(`n8n API ${res.statusCode}: ${text}`);
  }
  const json = await res.body.json();
  return json;
}

export const n8n = {
  createWorkflow: (wf: any) => n8nFetch('/rest/workflows', { method: 'POST', body: JSON.stringify(wf) }),
  getWorkflow: (id: string) => n8nFetch(`/rest/workflows/${id}`),
  updateWorkflow: (id: string, wf: any) => n8nFetch(`/rest/workflows/${id}`, { method: 'PATCH', body: JSON.stringify(wf) }),
  listWorkflows: (query = '') => n8nFetch(`/rest/workflows${query}`),
  validateWorkflow: (id: string) => n8nFetch(`/rest/workflows/${id}/validate`),
  triggerWebhook: (path: string, payload?: any) => n8nFetch(path, { method: 'POST', body: JSON.stringify(payload ?? {}) }),
  listExecutions: (query = '') => n8nFetch(`/rest/executions${query}`),
  getExecution: (id: string) => n8nFetch(`/rest/executions/${id}`),
  deleteExecution: (id: string) => n8nFetch(`/rest/executions/${id}`, { method: 'DELETE' }),
  testConnection: async () => {
    try {
      await n8nFetch('/rest/workflows?limit=1');
      return { success: true, message: 'Connection successful' };
    } catch (error) {
      return { success: false, message: error instanceof Error ? error.message : 'Unknown error' };
    }
  }
};
