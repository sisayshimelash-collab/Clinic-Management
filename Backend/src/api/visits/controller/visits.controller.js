import { asyncHandler } from '../../../utils/async-handler.js';
import { sendSuccess } from '../../../utils/response.js';
import { emitEvent } from '../../../realtime/socket.js';
import {
  callNextService,
  cancelVisitService,
  changeStateService,
  createVisitService,
  getTodayQueueService,
  markNotifiedService,
} from '../service/visits.service.js';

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

// One controller per action. After the service has committed it emits the event and answers.
function makeStateController(action, eventName) {
  return asyncHandler(async (req, res) => {
    const visit = await changeStateService(action, req.params.id);
    emitEvent(eventName, { visit });
    sendSuccess(res, { message: 'Visit updated.', data: { visit } });
  });
}

export const startVisitController = makeStateController('start', 'visit:updated');
export const completeVisitController = makeStateController('complete', 'visit:updated');
export const skipVisitController = makeStateController('skip', 'visit:updated');
export const recallVisitController = makeStateController('recall', 'visit:called');

export const cancelVisitController = asyncHandler(async (req, res) => {
  const visit = await cancelVisitService(req.params.id);
  emitEvent('visit:updated', { visit });
  sendSuccess(res, { message: 'Visit cancelled.', data: { visit } });
});

export const markNotifiedController = asyncHandler(async (req, res) => {
  const { visit, changed } = await markNotifiedService(req.params.id);
  // Only the first confirmation is announced; a repeat request returns the same visit quietly.
  if (changed) emitEvent('visit:notified', { visit });
  sendSuccess(res, { message: 'Patient marked as notified.', data: { visit } });
});
