import { env } from '../../../utils/env.js';

// The clinic's name, address and phone come from the environment (CLINIC_*), so changing
// them needs no code change. Used by the patient ID card and printed prescriptions.
export function getClinicService() {
  return {
    name: env.CLINIC_NAME,
    address: env.CLINIC_ADDRESS,
    phone: env.CLINIC_PHONE,
  };
}
