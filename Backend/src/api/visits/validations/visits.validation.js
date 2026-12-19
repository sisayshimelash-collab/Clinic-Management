import { body, param } from 'express-validator';
import { validate } from '../../../middleware/validation-handler.js';

const isPlainValue = (value) => value === undefined || value === null || typeof value !== 'object';

export const createVisitValidation = [
  body(['patient_id', 'reason']).custom(isPlainValue).withMessage('Invalid value.').bail(),
  body('patient_id')
    .isInt({ min: 1, max: 4294967295, allow_leading_zeroes: false }).withMessage('Choose a patient.')
    .toInt(),
  body('reason')
    .isString().withMessage('Enter the reason for the visit.').bail()
    .trim()
    .isLength({ min: 2, max: 255 }).withMessage('Enter 2 to 255 characters.'),
  validate,
];

export const visitIdValidation = [
  param('id').isInt({ min: 1, max: 4294967295, allow_leading_zeroes: false }).withMessage('Invalid visit id.').toInt(),
  validate,
];
