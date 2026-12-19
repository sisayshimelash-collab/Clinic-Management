import { Router } from 'express';
import { loginValidation } from '../validations/auth.validation.js';
import { loginController } from '../controller/auth.controller.js';

const router = Router();

router.post('/login', loginValidation, loginController);

export default router;
