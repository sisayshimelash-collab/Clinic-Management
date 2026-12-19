import { Router } from 'express';
import { authenticate } from '../../../middleware/authentication.js';
import { authorize } from '../../../middleware/authorize.js';
import { searchPatientsValidation } from '../validations/patients.validation.js';
import { searchPatientsController } from '../controller/patients.controller.js';

const router = Router();

router.get('/', authenticate, authorize('reception', 'doctor'), searchPatientsValidation, searchPatientsController);

export default router;
