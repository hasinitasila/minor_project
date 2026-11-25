/**
 * API client helper with automatic JWT injection and 401 handling
 */

export const apiFetch = async (endpoint, options = {}) => {
  const token = localStorage.getItem('token');

  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  // If body is not a string and not FormData, stringify it
  let body = options.body;
  if (body && typeof body === 'object' && !(body instanceof FormData)) {
    body = JSON.stringify(body);
  }

  const response = await fetch(endpoint, {
    ...options,
    headers,
    body,
  });

  // Handle 401 Unauthorized: token expired or invalid
  if (response.status === 401) {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.dispatchEvent(new Event('auth:logout'));
    const errorData = await response.json().catch(() => ({}));
    const error = new Error(errorData.message || 'Session expired. Please log in again.');
    error.status = 401;
    throw error;
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(data.message || `Request failed with status ${response.status}`);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
};

export const api = {
  get: (url, options) => apiFetch(url, { method: 'GET', ...options }),
  post: (url, body, options) => apiFetch(url, { method: 'POST', body, ...options }),
  put: (url, body, options) => apiFetch(url, { method: 'PUT', body, ...options }),
  patch: (url, body, options) => apiFetch(url, { method: 'PATCH', body, ...options }),
  delete: (url, options) => apiFetch(url, { method: 'DELETE', ...options }),
};

export default api;
