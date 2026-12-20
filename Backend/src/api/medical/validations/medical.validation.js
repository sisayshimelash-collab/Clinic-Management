import { body } from 'express-validator';
import { validate } from '../../../middleware/validation-handler.js';
import { patientIdValidation } from '../../patients/validations/patients.validation.js';
import { BLOOD_TYPES, cleanList } from '../../../utils/medical.js';

const hasKey = (req, key) => Object.hasOwn(req.body ?? {}, key);

// A list field: required, must be a list of short single-line texts. The sanitizer then replaces the
// raw list with the cleaned one, so the service only ever sees tidy values.
const listField = (field) =>
  body(field)
    .custom((value, { req }) => {
      if (!hasKey(req, field)) throw new Error('This field is required. Send [] to clear it.');
      const { error } = cleanList(value);
      if (error) throw new Error(error);
      return true;
    })
    .customSanitizer((value) => cleanList(value).items ?? value);

// PUT replaces all three fields, so every key must be present.
export const putMedicalInfoValidation = [
  ...patientIdValidation.slice(0, -1), // the id rule, without its own validate() so errors are reported together
  body('blood_type').custom((value, { req }) => {
    if (!hasKey(req, 'blood_type')) throw new Error('This field is required. Send null to clear it.');
    if (value !== null && !BLOOD_TYPES.includes(value)) throw new Error('Choose a blood type from the list.');
    return true;
  }),
  listField('allergies'),
  listField('chronic_conditions'),
  validate,
];
