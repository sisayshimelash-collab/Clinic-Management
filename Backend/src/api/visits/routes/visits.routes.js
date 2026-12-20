import { Router } from 'express';
import { authenticate } from '../../../middleware/authentication.js';
import { authorize } from '../../../middleware/authorize.js';
import { createVisitValidation, visitIdValidation } from '../validations/visits.validation.js';
import {
  callNextController,
  cancelVisitController,
  completeVisitController,
  createVisitController,
  getTodayQueueController,
  markNotifiedController,
  recallVisitController,
  skipVisitController,
  startVisitController,
} from '../controller/visits.controller.js';
import { putVisitNotesValidation } from '../../medical/validations/medical.validation.js';
import { getVisitNotesController, putVisitNotesController } from '../../medical/controller/medical.controller.js';

const router = Router();

// Register fixed paths like /today before any /:id route.
router.get('/today', authenticate, authorize('reception', 'doctor'), getTodayQueueController);
router.post('/call-next', authenticate, authorize('doctor'), callNextController);
router.post('/', authenticate, authorize('reception'), createVisitValidation, createVisitController);
router.post('/:id/start', authenticate, authorize('doctor'), visitIdValidation, startVisitController);
router.post('/:id/complete', authenticate, authorize('doctor'), visitIdValidation, completeVisitController);
router.post('/:id/skip', authenticate, authorize('doctor'), visitIdValidation, skipVisitController);
router.post('/:id/recall', authenticate, authorize('doctor'), visitIdValidation, recallVisitController);
router.post('/:id/cancel', authenticate, authorize('reception'), visitIdValidation, cancelVisitController);
router.post('/:id/notified', authenticate, authorize('reception'), visitIdValidation, markNotifiedController);
router.get('/:id/notes', authenticate, authorize('doctor'), visitIdValidation, getVisitNotesController);
router.put('/:id/notes', authenticate, authorize('doctor'), putVisitNotesValidation, putVisitNotesController);

export default router;
