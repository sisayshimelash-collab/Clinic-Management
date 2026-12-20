import { Router } from 'express';
import { authenticate } from '../../../middleware/authentication.js';
import { authorize } from '../../../middleware/authorize.js';
import { createPatientValidation, editPatientValidation, searchPatientsValidation } from '../validations/patients.validation.js';
import { createPatientController, editPatientController, searchPatientsController } from '../controller/patients.controller.js';

const router = Router();

router.get('/', authenticate, authorize('reception', 'doctor'), searchPatientsValidation, searchPatientsController);
router.post('/', authenticate, authorize('reception'), createPatientValidation, createPatientController);
router.patch('/:id', authenticate, authorize('reception'), editPatientValidation, editPatientController);

export default router;
