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

// GET /api/visits/:id/notes -> { visit_id, symptoms, findings, advice, updated_at } (blank texts when none yet)
export async function getVisitNotes(visitId) {
  const response = await api.get(`/visits/${visitId}/notes`);
  return response.data.data.notes;
}

// PUT /api/visits/:id/notes replaces all three texts and returns the saved notes with updated_at.
export async function saveVisitNotes(visitId, { symptoms, findings, advice }) {
  const response = await api.put(`/visits/${visitId}/notes`, { symptoms, findings, advice });
  return response.data.data.notes;
}
