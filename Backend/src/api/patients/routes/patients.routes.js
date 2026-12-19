import { Router } from 'express';
import { authenticate } from '../../../middleware/authentication.js';
import { authorize } from '../../../middleware/authorize.js';
import { createPatientValidation, searchPatientsValidation } from '../validations/patients.validation.js';
import { createPatientController, searchPatientsController } from '../controller/patients.controller.js';

const router = Router();

router.get('/', authenticate, authorize('reception', 'doctor'), searchPatientsValidation, searchPatientsController);
router.post('/', authenticate, authorize('reception'), createPatientValidation, createPatientController);

export default router;
