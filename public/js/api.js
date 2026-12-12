const STORAGE_KEY = 'bookcase.apiBaseUrl';
const TOKEN_KEY = 'bookcase.session';
// Before 0.12 the (hourly) Google token was kept for the tab only.
sessionStorage.removeItem('bookcase.idToken');

export function getApiBaseUrl() {
  const saved = localStorage.getItem(STORAGE_KEY);
  const base = saved ?? window.BOOKCASE_CONFIG?.apiBaseUrl ?? '';
  return base.replace(/\/+$/, '');
}

export function setApiBaseUrl(url) {
  localStorage.setItem(STORAGE_KEY, url.trim());
}

// ---------- sign-in session ----------
// After a Google sign-in the server gives a session that lasts until midnight
// (POST /api/session). It is kept on the device, so closing the app or the
// browser doesn't sign you out, and dropped when it expires.

function tokenExpiry(token) {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload.exp * 1000;
  } catch {
    return 0;
  }
}

/** When the current sign-in stops being usable (ms since epoch), or 0 if signed out. */
export function tokenExpiresAt() {
  const token = getToken();
  return token ? tokenExpiry(token) - 30_000 : 0;
}

export function getToken() {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token && tokenExpiry(token) > Date.now() + 30_000) return token;
  if (token) localStorage.removeItem(TOKEN_KEY);
  return null;
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  constructor(status, body) {
    // The page shows `code` in its own language (errorText in app.js); the message is the fallback.
    super(body?.error?.message ?? `HTTP ${status}`);
    this.status = status;
    this.code = body?.error?.code;
    this.details = body?.error?.details ?? [];
  }
}

/** Full address of a path returned by the API (e.g. a book's coverUrl). */
export function apiUrl(path) {
  return `${getApiBaseUrl()}${path}`;
}

async function request(path, { method = 'GET', body, blob, baseUrl = getApiBaseUrl(), auth = false, token: givenToken } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (blob) headers['Content-Type'] = blob.type || 'application/octet-stream';
  // The token goes only where it is needed, so public reading never depends on it.
  const token = givenToken ?? (auth ? getToken() : null);
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`${baseUrl}/api${path}`, {
      method,
      headers,
      body: blob ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
  } catch {
    throw new ApiError(0, { error: { code: 'unreachable', message: 'Server not reachable' } });
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

export const api = {
  config: () => request('/config'),
  me: () => request('/me', { auth: true }),
  // A fresh Google sign-in → { token, expiresAt, user }: a session until endsAt (at most a day).
  startSession: (googleToken, endsAt) => request('/session', { method: 'POST', body: { endsAt }, token: googleToken }),
  listBooks: (params) => request(`/books?${new URLSearchParams(params)}`),
  // { publisher: [...], edition: [...], language: [...] }: values already in use,
  // optionally without one book (the one being edited).
  choices: (exceptBookId) =>
    request(`/books/choices${exceptBookId ? `?${new URLSearchParams({ except: exceptBookId })}` : ''}`),
  getBook: (id) => request(`/books/${id}`),
  createBook: (book) => request('/books', { method: 'POST', body: book, auth: true }),
  updateBook: (id, patch) => request(`/books/${id}`, { method: 'PATCH', body: patch, auth: true }),
  deleteBook: (id) => request(`/books/${id}`, { method: 'DELETE', auth: true }),
  // lang: the page's language, for the name of the book's language ("Italian", "italiano", "意大利语").
  lookupIsbn: (isbn, lang) => request(`/isbn/${encodeURIComponent(isbn)}?${new URLSearchParams({ lang })}`, { auth: true }),
  uploadCover: (id, blob) => request(`/books/${id}/cover`, { method: 'PUT', blob, auth: true }),
  coverFromUrl: (id, url) => request(`/books/${id}/cover`, { method: 'PUT', body: { url }, auth: true }),
  deleteCover: (id) => request(`/books/${id}/cover`, { method: 'DELETE', auth: true }),
  health: (baseUrl) => request('/health', { baseUrl }),
};
