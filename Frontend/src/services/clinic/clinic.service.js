import { api } from '../core/api.client.js';

// GET /api/clinic -> { name, address, phone }
export async function getClinic() {
  const response = await api.get('/clinic');
  return response.data.data.clinic;
}
