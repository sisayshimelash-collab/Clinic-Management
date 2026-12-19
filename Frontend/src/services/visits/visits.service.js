import { api } from '../core/api.client.js';

// GET /api/visits/today -> { date, visits }
export async function getToday() {
  const response = await api.get('/visits/today');
  return response.data.data;
}

// POST /api/visits -> the new visit (with its queue number)
export async function createVisit({ patient_id, reason }) {
  const response = await api.post('/visits', { patient_id, reason });
  return response.data.data.visit;
}

// POST /api/visits/:id/cancel -> the cancelled visit (only while it is waiting)
export async function cancelVisit(id) {
  const response = await api.post(`/visits/${id}/cancel`);
  return response.data.data.visit;
}

// POST /api/visits/:id/notified -> the visit with notified_at set
export async function markNotified(id) {
  const response = await api.post(`/visits/${id}/notified`);
  return response.data.data.visit;
}
