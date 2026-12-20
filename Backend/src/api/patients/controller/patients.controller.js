import { asyncHandler } from '../../../utils/async-handler.js';
import { sendSuccess } from '../../../utils/response.js';
import { createPatientService, editPatientService, getPatientService, listPatientVisitsService, searchPatientsService } from '../service/patients.service.js';

export const searchPatientsController = asyncHandler(async (req, res) => {
  const patients = await searchPatientsService(req.query.search);
  sendSuccess(res, { message: 'Patients found.', data: { patients, count: patients.length } });
});

export const createPatientController = asyncHandler(async (req, res) => {
  // Only the five known fields are passed on; anything else in the body is ignored.
  const { full_name, age, birth_date, phone, sex } = req.body;
  const patient = await createPatientService({ full_name, age, birth_date, phone, sex });
  sendSuccess(res, { status: 201, message: 'Patient registered.', data: { patient } });
});

export const editPatientController = asyncHandler(async (req, res) => {
  // Only the five known fields are passed on; anything else in the body is ignored.
  const changes = {};
  for (const field of ['full_name', 'age', 'birth_date', 'phone', 'sex']) {
    if (Object.hasOwn(req.body ?? {}, field)) changes[field] = req.body[field];
  }
  const patient = await editPatientService(Number(req.params.id), changes);
  sendSuccess(res, { message: 'Patient updated.', data: { patient } });
});

export const listPatientVisitsController = asyncHandler(async (req, res) => {
  const visits = await listPatientVisitsService(req.params.id, req.user.role);
  sendSuccess(res, { message: 'Visits found.', data: { visits, count: visits.length } });
});

export const getPatientController = asyncHandler(async (req, res) => {
  const patient = await getPatientService(req.params.id);
  sendSuccess(res, { message: 'Patient found.', data: { patient } });
});
