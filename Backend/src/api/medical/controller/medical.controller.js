import { asyncHandler } from '../../../utils/async-handler.js';
import { sendSuccess } from '../../../utils/response.js';
import { getMedicalInfoService, getVisitNotesService, saveMedicalInfoService, saveVisitNotesService } from '../service/medical.service.js';

export const getMedicalInfoController = asyncHandler(async (req, res) => {
  const medical_info = await getMedicalInfoService(req.params.id);
  sendSuccess(res, { message: 'Medical info found.', data: { medical_info } });
});

export const putMedicalInfoController = asyncHandler(async (req, res) => {
  // Only the three known fields are passed on; the doctor id comes from the verified token.
  const { blood_type, allergies, chronic_conditions } = req.body;
  const medical_info = await saveMedicalInfoService(req.params.id, { blood_type, allergies, chronic_conditions }, req.user.id);
  sendSuccess(res, { message: 'Medical info saved.', data: { medical_info } });
});

export const getVisitNotesController = asyncHandler(async (req, res) => {
  const notes = await getVisitNotesService(req.params.id);
  sendSuccess(res, { message: 'Visit notes found.', data: { notes } });
});

export const putVisitNotesController = asyncHandler(async (req, res) => {
  const { symptoms, findings, advice } = req.body;
  const notes = await saveVisitNotesService(req.params.id, { symptoms, findings, advice }, req.user.id);
  sendSuccess(res, { message: 'Visit notes saved.', data: { notes } });
});
