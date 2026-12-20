import { api } from '../core/api.client.js';

// GET /api/patients?search= -> up to 20 patients, best match first
export async function searchPatients(search, { signal } = {}) {
  const response = await api.get('/patients', { params: { search }, signal });
  return response.data.data.patients;
}

// POST /api/patients -> the new patient (with patient_number)
export async function createPatient(data) {
  const response = await api.post('/patients', data);
  return response.data.data.patient;
}

// PATCH /api/patients/:id with only the fields that changed -> the updated patient
export async function updatePatient(id, changes) {
  const response = await api.patch(`/patients/${id}`, changes);
  return response.data.data.patient;
}

// GET /api/patients/:id -> one patient's identity (no medical data)
export async function getPatient(id) {
  const response = await api.get(`/patients/${id}`);
  return response.data.data.patient;
}

// GET /api/patients/:id/visits -> past visits, newest first (doctor shape, with `records`)
export async function getPatientVisits(id) {
  const response = await api.get(`/patients/${id}/visits`);
  return response.data.data.visits;
}
