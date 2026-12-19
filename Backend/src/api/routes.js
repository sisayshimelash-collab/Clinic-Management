import { Router } from 'express';
import authRoutes from './auth/routes/auth.routes.js';

const router = Router();

// Feature routers are mounted here, one line per feature
router.use('/auth', authRoutes);

export default router;
