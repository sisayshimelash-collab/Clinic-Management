import { asyncHandler } from '../../../utils/async-handler.js';
import { sendSuccess } from '../../../utils/response.js';
import { getMedicalInfoService, saveMedicalInfoService } from '../service/medical.service.js';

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
