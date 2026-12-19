import { Router } from 'express';
import authRoutes from './auth/routes/auth.routes.js';
import clinicRoutes from './clinic/routes/clinic.routes.js';

const router = Router();

// Feature routers are mounted here, one line per feature
router.use('/auth', authRoutes);
router.use('/clinic', clinicRoutes);

export default router;
