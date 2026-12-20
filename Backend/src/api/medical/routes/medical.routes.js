import { Router } from 'express';
import { authenticate } from '../../../middleware/authentication.js';
import { authorize } from '../../../middleware/authorize.js';
import { patientIdValidation } from '../../patients/validations/patients.validation.js';
import { putMedicalInfoValidation } from '../validations/medical.validation.js';
import { getMedicalInfoController, putMedicalInfoController } from '../controller/medical.controller.js';

const router = Router();

// Doctor only: reception never sees medical data.
router.get('/:id/medical-info', authenticate, authorize('doctor'), patientIdValidation, getMedicalInfoController);
router.put('/:id/medical-info', authenticate, authorize('doctor'), putMedicalInfoValidation, putMedicalInfoController);

export default router;
