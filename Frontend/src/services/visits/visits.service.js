import { api } from '../core/api.client.js';

// GET /api/visits/today -> { date, visits }
export async function getToday() {
  const response = await api.get('/visits/today');
  return response.data.data;
}
