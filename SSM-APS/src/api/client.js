// Fetch wrapper of SSM-API (/api, proxied by Vite to port 3002 in development, same origin in production): JSON in/out,
// bearer token, { success, data | error } unwrapped (same contract as SWS-API). The data mode (demo / sql) is the one of
// the API (GET /api/health).
const TOKEN_KEY = 'ssm_token';
let onUnauthorized = () => {};

export function getToken() {
  try { return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; }
}

export function setToken(token, remember) {
  try {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    if (token) (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
  } catch { /* storage blocked: the session lasts until reload */ }
}

export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn;
}

const clean = (query) => Object.fromEntries(Object.entries(query || {}).filter(([, v]) => v !== undefined && v !== null && v !== ''));
const authHeader = () => { const token = getToken(); return token ? { Authorization: `Bearer ${token}` } : {}; };

async function request(path, { method = 'GET', query, body, raw }) {
  const params = new URLSearchParams(clean(query)).toString();
  const headers = { Accept: 'application/json', ...authHeader() };
  if (raw) headers['Content-Type'] = raw.type;
  else if (body !== undefined) headers['Content-Type'] = 'application/json';
  let response;
  try {
    response = await fetch(`/api${path}${params ? `?${params}` : ''}`, {
      method, headers, body: raw ? raw.data : body !== undefined ? JSON.stringify(body) : undefined
    });
  } catch {
    throw new Error('Không kết nối được máy chủ SSM');
  }
  const payload = await response.json().catch(() => ({}));
  if (response.status === 401 && path !== '/auth/login') onUnauthorized();
  if (!response.ok || payload.success === false) {
    const err = new Error(payload.error || (response.status === 502 || response.status === 504 ? 'Không kết nối được máy chủ SSM' : `Lỗi ${response.status}`));
    err.status = response.status;
    if (payload.field) err.field = payload.field; // form field the error is about
    throw err;
  }
  return payload.data;
}

export const api = (path, { method = 'GET', body, query } = {}) => request(path, { method, body, query });

// A file sent as the body of the request (the PDF of "Hướng dẫn sử dụng").
export const upload = (path, file) => request(path, { method: 'POST', raw: { type: file.type || 'application/pdf', data: file } });

// File of the API as an object URL (the token goes in the header, not in the address). Caller revokes it.
export async function fetchFile(path) {
  let response;
  try {
    response = await fetch(`/api${path}`, { headers: authHeader(), cache: 'no-store' });
  } catch {
    throw new Error('Mất kết nối máy chủ');
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error || (response.status === 404 ? 'Chưa có tệp' : `Lỗi ${response.status}`));
  }
  return URL.createObjectURL(await response.blob());
}
