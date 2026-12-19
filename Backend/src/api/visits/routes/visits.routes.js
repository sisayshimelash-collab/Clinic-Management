import { Router } from 'express';
import { authenticate } from '../../../middleware/authentication.js';
import { authorize } from '../../../middleware/authorize.js';
import { createVisitValidation } from '../validations/visits.validation.js';
import { callNextController, createVisitController, getTodayQueueController } from '../controller/visits.controller.js';

const router = Router();

// Register fixed paths like /today before any /:id route.
router.get('/today', authenticate, authorize('reception', 'doctor'), getTodayQueueController);
router.post('/call-next', authenticate, authorize('doctor'), callNextController);
router.post('/', authenticate, authorize('reception'), createVisitValidation, createVisitController);

export default router;
