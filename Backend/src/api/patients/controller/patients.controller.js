import { asyncHandler } from '../../../utils/async-handler.js';
import { sendSuccess } from '../../../utils/response.js';
import { searchPatientsService } from '../service/patients.service.js';

export const searchPatientsController = asyncHandler(async (req, res) => {
  const patients = await searchPatientsService(req.query.search);
  sendSuccess(res, { message: 'Patients found.', data: { patients, count: patients.length } });
});
