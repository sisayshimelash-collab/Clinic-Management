import { query } from 'express-validator';
import { validate } from '../../../middleware/validation-handler.js';

export const searchPatientsValidation = [
  query('search')
    .isString().withMessage('Enter a name, phone or patient number.').bail()
    .trim()
    .isLength({ min: 2, max: 60 }).withMessage('Enter 2 to 60 characters.'),
  validate,
];
