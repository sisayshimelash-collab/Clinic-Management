import { api } from '../core/api.client.js';

// GET /api/patients/:id/medical-info -> { patient_id, blood_type, allergies[], chronic_conditions[], updated_at }
export async function getMedicalInfo(id) {
  const response = await api.get(`/patients/${id}/medical-info`);
  return response.data.data.medical_info;
}

// PUT /api/patients/:id/medical-info replaces all three fields and returns what the server stored.
export async function saveMedicalInfo(id, { blood_type, allergies, chronic_conditions }) {
  const response = await api.put(`/patients/${id}/medical-info`, { blood_type, allergies, chronic_conditions });
  return response.data.data.medical_info;
}
