import { body, param, query } from 'express-validator';
import { validate } from '../../../middleware/validation-handler.js';
import { env } from '../../../utils/env.js';
import { normalizePhone } from '../../../utils/phone.js';

export const searchPatientsValidation = [
  query('search')
    .isString().withMessage('Enter a name, phone or patient number.').bail()
    .trim()
    .isLength({ min: 2, max: 60 }).withMessage('Enter 2 to 60 characters.'),
  validate,
];

const isBlank = (value) => value === undefined || value === null || value === '';

// Today's date in the clinic's timezone as YYYY-MM-DD (T-14 moves this to utils/clinic-date.js).
function clinicToday() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: env.APP_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
}

// Arrays and objects are never valid here. (express-validator checks arrays element by element,
// so an empty array would otherwise slip through.)
const isPlainValue = (value) => value === undefined || value === null || typeof value !== 'object';

export const createPatientValidation = [
  body(['full_name', 'age', 'birth_date', 'phone', 'sex'])
    .custom(isPlainValue).withMessage('Invalid value.').bail(),
  body('full_name')
    .isString().withMessage('Enter the patient name.').bail()
    .trim()
    .isLength({ min: 2, max: 120 }).withMessage('Enter 2 to 120 characters.'),
  // Rule: at least one of age or birth date. The error is reported on `age`.
  body('age').custom((value, { req }) => {
    if (isBlank(value) && isBlank(req.body.birth_date)) throw new Error('Enter an age or a birth date.');
    return true;
  }),
  body('age')
    .optional({ values: 'null' })
    .isInt({ min: 0, max: 120, allow_leading_zeroes: false }).withMessage('Age must be a whole number from 0 to 120.')
    .toInt(),
  body('birth_date')
    .optional({ values: 'falsy' })
    .isString().bail()
    .matches(/^\d{4}-\d{2}-\d{2}$/)
    .isDate({ format: 'YYYY-MM-DD', strictMode: true }).withMessage('Birth date must be a real date (YYYY-MM-DD).').bail()
    .custom((value) => value >= '1900-01-01' && value <= clinicToday())
    .withMessage('Birth date must be between 1900-01-01 and today.'),
  body('phone')
    .optional({ values: 'falsy' })
    .isString().bail()
    .matches(/^[0-9+\-\s]{7,20}$/)
    .custom((value) => /^\+?\d{7,15}$/.test(normalizePhone(value)))
    .withMessage('Enter a valid phone number.'),
  body('sex')
    .optional({ values: 'falsy' })
    .isIn(['female', 'male']).withMessage('Sex must be female or male.'),
  validate,
];

// Every field is optional. null clears age, birth_date, phone and sex; the name can never be cleared.
export const editPatientValidation = [
  param('id').isInt({ min: 1, max: 4294967295 }).withMessage('Invalid patient id.'),
  body(['full_name', 'age', 'birth_date', 'phone', 'sex'])
    .custom(isPlainValue).withMessage('Invalid value.').bail(),
  body('full_name')
    .optional()
    .isString().withMessage('Enter the patient name.').bail()
    .trim()
    .isLength({ min: 2, max: 120 }).withMessage('Enter 2 to 120 characters.'),
  body('age')
    .optional({ values: 'null' })
    .isInt({ min: 0, max: 120, allow_leading_zeroes: false }).withMessage('Age must be a whole number from 0 to 120.')
    .toInt(),
  body('birth_date')
    .optional({ values: 'falsy' })
    .isString().bail()
    .matches(/^\d{4}-\d{2}-\d{2}$/)
    .isDate({ format: 'YYYY-MM-DD', strictMode: true }).withMessage('Birth date must be a real date (YYYY-MM-DD).').bail()
    .custom((value) => value >= '1900-01-01' && value <= clinicToday())
    .withMessage('Birth date must be between 1900-01-01 and today.'),
  body('phone')
    .optional({ values: 'falsy' })
    .isString().bail()
    .matches(/^[0-9+\-\s]{7,20}$/)
    .custom((value) => /^\+?\d{7,15}$/.test(normalizePhone(value)))
    .withMessage('Enter a valid phone number.'),
  body('sex')
    .optional({ values: 'falsy' })
    .isIn(['female', 'male']).withMessage('Sex must be female or male.'),
  validate,
];
