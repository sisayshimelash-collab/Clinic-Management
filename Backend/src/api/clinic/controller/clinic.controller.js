import { asyncHandler } from '../../../utils/async-handler.js';
import { sendSuccess } from '../../../utils/response.js';
import { getClinicService } from '../service/clinic.service.js';

export const getClinicController = asyncHandler(async (req, res) => {
  const clinic = getClinicService();
  sendSuccess(res, { message: 'Clinic info.', data: { clinic } });
});
