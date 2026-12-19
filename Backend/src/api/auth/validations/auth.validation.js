import { body } from 'express-validator';
import { validate } from '../../../middleware/validation-handler.js';

export const loginValidation = [
  body('username')
    .isString().withMessage('Enter your username.').bail()
    .trim()
    .isLength({ min: 1, max: 50 }).withMessage('Enter your username (up to 50 characters).'),
  body('password')
    .isString().withMessage('Enter your password.').bail()
    .isLength({ min: 1, max: 200 }).withMessage('Enter your password (up to 200 characters).'),
  validate,
];
