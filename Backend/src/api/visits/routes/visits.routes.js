import { Router } from 'express';
import { authenticate } from '../../../middleware/authentication.js';
import { authorize } from '../../../middleware/authorize.js';
import { createVisitValidation } from '../validations/visits.validation.js';
import { createVisitController } from '../controller/visits.controller.js';

const router = Router();

router.post('/', authenticate, authorize('reception'), createVisitValidation, createVisitController);

export default router;
