import { api } from '../core/api.client.js';

// POST /api/auth/login -> { token, user }
export async function login(username, password) {
  const response = await api.post('/auth/login', { username, password });
  return response.data.data;
}
