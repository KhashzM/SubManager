const TOKEN_KEY = 'subhub_admin_token';

export function getSavedToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setSavedToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

function getApiBase() {
  if (typeof window !== 'undefined' && typeof window.__SUBHUB_BASE__ === 'string') {
    return window.__SUBHUB_BASE__;
  }
  return '';
}

async function request(path, options = {}) {
  const token = getSavedToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) {
    headers['X-Admin-Token'] = token;
  }

  const res = await fetch(`${getApiBase()}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `请求失败 (${res.status})`);
    err.status = res.status;
    err.code = data.code;
    throw err;
  }
  return data;
}

export const api = {
  getHealth: () => request('/api/health'),
  login: (password) =>
    request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),
  listSubscriptions: () => request('/api/subscriptions'),
  createSubscription: (payload) =>
    request('/api/subscriptions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateSubscription: (id, payload) =>
    request(`/api/subscriptions/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteSubscription: (id) =>
    request(`/api/subscriptions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  refreshSubscription: (id) =>
    request(`/api/subscriptions/${encodeURIComponent(id)}/refresh`, {
      method: 'POST',
    }),
  refreshAllSubscriptions: () =>
    request('/api/subscriptions/refresh-all', {
      method: 'POST',
    }),
  previewSubscription: (id) =>
    request(`/api/subscriptions/${encodeURIComponent(id)}/preview`),
  importSubscriptionCache: (id, content) =>
    request(`/api/subscriptions/${encodeURIComponent(id)}/cache`, {
      method: 'PUT',
      body: JSON.stringify({ content }),
    }),

  // Node Management & Conversion
  listNodes: () => request('/api/nodes'),
  updateNodeOverrides: (updates) =>
    request('/api/nodes/overrides', {
      method: 'PUT',
      body: JSON.stringify({ updates }),
    }),
  addCustomNodes: (uris) =>
    request('/api/nodes/custom', {
      method: 'POST',
      body: JSON.stringify({ uris }),
    }),
  deleteCustomNode: (uid) =>
    request(`/api/nodes/custom/${encodeURIComponent(uid)}`, {
      method: 'DELETE',
    }),
  convertNodes: (payload) =>
    request('/api/nodes/convert', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Aggregated Subscriptions
  listAggregations: () => request('/api/aggregations'),
  createAggregation: (payload) =>
    request('/api/aggregations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateAggregation: (id, payload) =>
    request(`/api/aggregations/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteAggregation: (id) =>
    request(`/api/aggregations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  previewAggregation: (id) =>
    request(`/api/aggregations/${encodeURIComponent(id)}/preview`),
};
