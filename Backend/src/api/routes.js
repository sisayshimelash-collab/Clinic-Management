import { Router } from 'express';
import authRoutes from './auth/routes/auth.routes.js';
import clinicRoutes from './clinic/routes/clinic.routes.js';
import patientsRoutes from './patients/routes/patients.routes.js';
import medicalRoutes from './medical/routes/medical.routes.js';
import visitsRoutes from './visits/routes/visits.routes.js';

const router = Router();

// Feature routers are mounted here, one line per feature
router.use('/auth', authRoutes);
router.use('/clinic', clinicRoutes);
router.use('/patients', patientsRoutes);
router.use('/patients', medicalRoutes); // /api/patients/:id/medical-info
router.use('/visits', visitsRoutes);

export default router;
