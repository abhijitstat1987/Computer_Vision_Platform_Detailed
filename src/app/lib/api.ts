const BASE = '/api';

function getToken() {
  return localStorage.getItem('vn_token');
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401) {
    localStorage.removeItem('vn_token');
    localStorage.removeItem('vn_user');
    window.location.href = '/';
    throw new Error('Session expired — please log in again');
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, body),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, body),
  delete: <T>(path: string) => request<T>('DELETE', path),
};

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: string;
}

export interface LoginResponse {
  token?: string;
  user?: AuthUser;
  requiresTwoFactor?: boolean;
  partialToken?: string;
}

export const auth = {
  login: (email: string, password: string) =>
    api.post<LoginResponse>('/auth/login', { email, password }),

  verify2fa: (partialToken: string, code: string) =>
    api.post<LoginResponse>('/auth/login/2fa', { partialToken, code }),

  me: () => api.get<AuthUser>('/auth/me'),

  logout: () => {
    localStorage.removeItem('vn_token');
    localStorage.removeItem('vn_user');
  },

  saveSession: (token: string, user: AuthUser) => {
    localStorage.setItem('vn_token', token);
    localStorage.setItem('vn_user', JSON.stringify(user));
  },

  getUser: (): AuthUser | null => {
    const u = localStorage.getItem('vn_user');
    return u ? JSON.parse(u) : null;
  },

  isLoggedIn: () => !!getToken(),
};
