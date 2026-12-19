import { asyncHandler } from '../../../utils/async-handler.js';
import { sendSuccess } from '../../../utils/response.js';
import { emitEvent } from '../../../realtime/socket.js';
import { callNextService, createVisitService, getTodayQueueService } from '../service/visits.service.js';

export const createVisitController = asyncHandler(async (req, res) => {
  const { patient_id, reason } = req.body;
  const visit = await createVisitService({ patient_id, reason }, req.user);
  // The service has committed by now. Controllers emit; services never do.
  emitEvent('visit:created', { visit });
  sendSuccess(res, { status: 201, message: 'Visit registered.', data: { visit } });
});

export const getTodayQueueController = asyncHandler(async (req, res) => {
  const data = await getTodayQueueService();
  sendSuccess(res, { message: "Today's queue.", data });
});

export const callNextController = asyncHandler(async (req, res) => {
  const visit = await callNextService();
  emitEvent('visit:called', { visit });
  sendSuccess(res, { message: 'Patient called.', data: { visit } });
});
