const BASE = 'http://localhost:8000'

function getToken(): string | null {
  return localStorage.getItem('token')
}

function authHeaders(): HeadersInit {
  const token = getToken()
  return token
    ? { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
    : { 'Content-Type': 'application/json' }
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Unknown error' }))
    throw new Error(err.detail || `HTTP ${res.status}`)
  }
  return res.json()
}

export const api = {
  signup: (email: string, password: string) =>
    fetch(`${BASE}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    }).then(handleResponse<{ token: string; email: string }>),

  login: (email: string, password: string) =>
    fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    }).then(handleResponse<{ token: string; email: string }>),

  getResourceGroups: () =>
    fetch(`${BASE}/api/resource-groups`, { headers: authHeaders() })
      .then(handleResponse<{ resource_groups: Array<{ name: string; location: string }> }>),

  analyze: (resource_group: string) =>
    fetch(`${BASE}/api/analyze`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ resource_group }),
    }).then(handleResponse<AnalysisResult>),

  getHistory: () =>
    fetch(`${BASE}/api/history`, { headers: authHeaders() })
      .then(handleResponse<{ history: AnalysisResult[] }>),
}

export interface Issue {
  resource_name: string
  resource_type: string
  issue_type: string
  severity: 'high' | 'medium' | 'low'
  explanation: string
  fix_command: string
}

export interface AnalysisResult {
  id: string
  analysis_id: string
  resource_group: string
  resources_scanned: number
  issues_found: number
  estimated_savings: string
  created_at: string
  analysis_result: {
    summary: string
    total_resources_analyzed: number
    issues: Issue[]
    estimated_savings: string
    recommendations: string[]
  }
}

export function connectWebSocket(
  analysisId: string,
  onMessage: (msg: { status: string; analysis_id: string }) => void,
  onClose?: () => void,
): WebSocket {
  const ws = new WebSocket(`ws://localhost:8000/ws/progress/${analysisId}`)
  ws.onmessage = (e) => {
    try {
      onMessage(JSON.parse(e.data))
    } catch (_) {}
  }
  ws.onclose = () => onClose?.()
  return ws
}
