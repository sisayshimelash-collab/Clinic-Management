import { Router } from 'express';
import { authenticate } from '../../../middleware/authentication.js';
import { authorize } from '../../../middleware/authorize.js';
import { createPatientValidation, editPatientValidation, patientIdValidation, searchPatientsValidation } from '../validations/patients.validation.js';
import { createPatientController, editPatientController, getPatientController, listPatientVisitsController, searchPatientsController } from '../controller/patients.controller.js';

const router = Router();

router.get('/', authenticate, authorize('reception', 'doctor'), searchPatientsValidation, searchPatientsController);
router.post('/', authenticate, authorize('reception'), createPatientValidation, createPatientController);
router.get('/:id', authenticate, authorize('reception', 'doctor'), patientIdValidation, getPatientController);
router.patch('/:id', authenticate, authorize('reception'), editPatientValidation, editPatientController);
router.get('/:id/visits', authenticate, authorize('reception', 'doctor'), patientIdValidation, listPatientVisitsController);

export default router;
