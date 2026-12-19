import { Router } from 'express';
import { authenticate } from '../../../middleware/authentication.js';
import { authorize } from '../../../middleware/authorize.js';
import { getClinicController } from '../controller/clinic.controller.js';

const router = Router();

// No validation file: the endpoint takes no input.
router.get('/', authenticate, authorize('reception', 'doctor'), getClinicController);

export default router;
