# Task: Create a patient

**Task ID**: `T-11`
**Endpoint**: `POST /api/patients`
**Depends on**: `T-10`
**Requirements**: see the FR/NFR IDs named in `tasks/MASTER_TASK_LIST.md` and `SRS Clinic Queue Management System.md`

## 1. API Documentation

- **Method**: `POST`
- **URL**: `/api/patients`
- **Access**: Protected (Requires Bearer Token), role `reception`
- **Content-Type**: `application/json`
- **Request Body**:
  ```json
  {
    "full_name": "string (2-120 chars, trimmed, required)",
    "age": "integer 0-120 (optional)",
    "birth_date": "string YYYY-MM-DD, not in the future, not before 1900 (optional)",
    "phone": "string, 7-20 characters of digits, +, spaces or - (optional)",
    "sex": "'female' | 'male' (optional)"
  }
  ```
  At least one of `age` or `birth_date` is required.
- **Response (201 Created)**:
  ```json
  {
    "success": true,
    "message": "Patient registered.",
    "data": {
      "patient": {
        "id": 231,
        "patient_number": "P-000231",
        "full_name": "Mulu Alemu",
        "phone": "0911223344",
        "birth_date": null,
        "age": 34,
        "sex": "female",
        "created_at": "2026-12-18T07:40:12.000Z"
      }
    }
  }
  ```
- **Error Responses**:
  | Status | When | Body `message` |
  |--------|------|----------------|
  | 400 | Missing name, bad format, or neither `age` nor `birth_date` | "Validation failed." (neither: error on field `age` "Enter an age or a birth date.") |
  | 401 | Missing or invalid token | "Authentication required." |
  | 403 | Doctor token | "You do not have permission to do this." |

## 2. Instructions

1. In `patients.validation.js` add `createPatientValidation`:
   - `full_name`: trimmed, 2 to 120 characters.
   - `age`: optional integer 0 to 120.
   - `birth_date`: optional ISO date, between `1900-01-01` and today (clinic date from `src/utils/clinic-date.js`, created in T-14; until then use `new Date()` and switch in T-14).
   - `phone`: optional, matches `/^[0-9+\-\s]{7,20}$/`.
   - `sex`: optional, one of `female`, `male`.
   - A custom check that `age` or `birth_date` is present, error on field `age`.
2. In `patients.service.js` add `createPatientService(input)`:
   - Normalize the phone: remove spaces and hyphens (`0911 22 33 44` is stored as `0911223344`). Empty strings become `NULL`.
   - `INSERT INTO patients (full_name, phone, birth_date, age, sex) VALUES (?, ?, ?, ?, ?)`.
   - Read the row back and return `toPatient(row)`.
3. In `patients.controller.js` add `createPatientController` (201, message "Patient registered.").
4. In `patients.routes.js` add `router.post('/', authenticate, authorize('reception'), createPatientValidation, createPatientController)`.
5. Phone numbers are **not** unique (SRS section 6): family members may share one.
6. Add `Backend/tests/patients.create.test.js`.

## 3. Logic & Git Instructions

### Logic Steps

1. **Validate** the fields and the rule "age or birth date".
2. **Normalize** the phone number.
3. **Insert** the patient. Age is stored exactly as entered; it is never recalculated.
4. **Return** the new patient with its permanent `patient_number`.

### Acceptance Criteria

- [ ] Name plus `age: 34` creates a patient (201) with `birth_date: null`
- [ ] Name plus `birth_date` only creates a patient with `age: null`
- [ ] Name alone returns 400 with the message "Enter an age or a birth date." on field `age`
- [ ] `age: 130` returns 400; `birth_date` in the future returns 400
- [ ] `phone: "0911 22 33 44"` is stored and returned as `0911223344`
- [ ] Two patients with the same phone can both be created
- [ ] A doctor token returns 403
- [ ] The response `patient_number` equals `P-` plus the six-digit id
- [ ] The database also rejects a row with neither field (T-02 constraint)

### Git Workflow

```bash
git checkout milestone/M1-patients-and-queue   # first task of the milestone: git checkout -b milestone/M1-patients-and-queue main
# Make your changes
git add .
git commit -m "[T-11] Create a patient"
# Push and open the milestone PR only when every task of the milestone is committed
```

### Task Checklist (tick before committing; list in the milestone PR description)

```markdown
- [ ] Code compiles with no errors (`npm run dev` starts cleanly)
- [ ] Postman/curl tests pass for all endpoints in this task
- [ ] All acceptance criteria from the task are met
- [ ] Files match the exact paths listed in the task
- [ ] No secrets, console.log or commented-out code committed
```

## 4. Logic Diagram

```mermaid
flowchart TD
    A["Client Request POST /api/patients"] --> B["authenticate, authorize reception"]
    B -- Rejected --> C["Return 401 or 403"]
    B -- OK --> D["Validate fields and age-or-birth-date rule"]
    D -- Invalid --> E["Return 400 Bad Request"]
    D -- Valid --> F["Normalize phone"]
    F --> G["INSERT patient"]
    G --> H["Return 201 with patient"]
```
