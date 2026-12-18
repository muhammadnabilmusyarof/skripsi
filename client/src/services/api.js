const API_BASE = import.meta.env.VITE_API_URL || '';

export const TOKEN_STORAGE_KEY = 'akk_auth_token';
export const SESSION_STORAGE_KEY = 'akk_user_session';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY) || '';
}

export async function apiRequest(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const error = new Error(data?.message || `Permintaan gagal (${response.status}).`);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}
