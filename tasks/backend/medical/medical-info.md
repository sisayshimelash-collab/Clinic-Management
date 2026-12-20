# Task: Read and update medical info

**Task ID**: `T-26`
**Endpoint**: `GET, PUT /api/patients/:id/medical-info`
**Depends on**: `T-25`, `T-09`
**Requirements**: FR-17, FR-18, NFR-08 (see `SRS Clinic Queue Management System.md`)

## 1. API Documentation

- **Access**: Protected (Requires Bearer Token), role `doctor` only. Reception gets 403 and never sees this data.
- **Params**: `id`: positive integer (reuse `patientIdValidation` from T-25).

### GET `/api/patients/:id/medical-info`

- **Response (200 OK)**: a patient with no record yet returns blanks, not 404.
  ```json
  {
    "success": true,
    "message": "Medical info found.",
    "data": {
      "medical_info": {
        "patient_id": 231,
        "blood_type": "O+",
        "allergies": ["Penicillin", "Sulfa drugs"],
        "chronic_conditions": ["Hypertension"],
        "updated_at": "2026-12-18T07:40:12.000Z"
      }
    }
  }
  ```
  No record yet: `blood_type: null`, `allergies: []`, `chronic_conditions: []`, `updated_at: null`.

### PUT `/api/patients/:id/medical-info`

- **Content-Type**: `application/json`
- **Request Body**: replaces all three fields. All three keys are required; send `null` or `[]` to clear.
  ```json
  { "blood_type": "O+", "allergies": ["Penicillin", "Sulfa drugs"], "chronic_conditions": ["Hypertension"] }
  ```
  | Field | Rule |
  |-------|------|
  | `blood_type` | One of `A+ A- B+ B- AB+ AB- O+ O-`, or `null`. |
  | `allergies` | Array of up to 20 strings. |
  | `chronic_conditions` | Array of up to 20 strings. |
  | each item | Trimmed, 1 to 60 characters, no line breaks. Blank items are dropped. Duplicates (ignoring case) are dropped, keeping the first spelling. |
- **Response (200 OK)**: the saved record, same shape as GET, message "Medical info saved."
- **Error Responses**:
  | Status | When | Body `message` |
  |--------|------|----------------|
  | 400 | A key is missing, a value is the wrong type, too long, too many, or the blood type is not in the list | "Validation failed." with per-field `errors` |
  | 401 | Missing or invalid token | "Authentication required." |
  | 403 | Reception token | "You do not have permission to do this." |
  | 404 | No patient with this id | "Patient not found." |

## 2. Instructions

1. In `Backend/src/api/medical/` create `routes/medical.routes.js`, `controller/medical.controller.js`, `service/medical.service.js`, `validations/medical.validation.js`. Mount the router at `/api/patients` in `src/api/routes.js` **after** the patients router, so `/:id/medical-info` does not clash.
2. **Storage**: the columns are `TEXT`. Store each list as one item per line (`"Penicillin\nSulfa drugs"`), or `NULL` when empty. Because items cannot contain line breaks, splitting on `\n` is lossless. Put `serializeList(array)` and `parseList(text)` in `src/utils/medical.js` with unit tests.
3. `putMedicalInfoValidation`: `patientIdValidation` rules plus body checks (`isPlainValue` is not enough here: arrays are expected for two fields). Reject non-array lists, non-string items, items over 60 characters or containing `\n`/`\r`, more than 20 items after cleaning, unknown blood types. One error per field.
4. `getMedicalInfoService(patientId)`: 404 when the patient is missing; read `patient_medical_info`; map to the response shape.
5. `saveMedicalInfoService(patientId, input, doctorId)`: 404 when the patient is missing; `INSERT ... ON DUPLICATE KEY UPDATE` with `updated_by = doctorId` (`updated_at` updates itself); return the saved record by reading it back.
6. Routes: `authenticate, authorize('doctor')` on both.
7. **Privacy (NFR-08)**: never log request bodies or rows. Error messages must not echo values.
8. Add `Backend/tests/medical.info.test.js` and `Backend/tests/medical.utils.test.js`.

## 3. Logic & Git Instructions

### Logic Steps

1. **Authorize**: doctor only.
2. **Validate** the id and (for PUT) all three fields.
3. **Clean** the lists (trim, drop blanks, drop case-insensitive duplicates).
4. **Check** the patient exists.
5. **Upsert** (PUT) or **read** (GET); return the record.

### Acceptance Criteria

- [ ] Reception token gets 403 on both methods, before the database is touched
- [ ] GET for a patient with no record returns blanks with 200
- [ ] PUT then GET returns the same values; `updated_at` changes on a second PUT
- [ ] `["Penicillin", " penicillin ", "", "Sulfa"]` is saved as `["Penicillin", "Sulfa"]`
- [ ] An item containing a line break returns 400; 21 items return 400; a 61-character item returns 400
- [ ] `blood_type: "C+"` returns 400; `null` clears it
- [ ] A missing key returns 400 (no silent partial update)
- [ ] `updated_by` is the doctor's id from the token, never from the body
- [ ] Nothing from the body appears in the server log

### Git Workflow

```bash
git checkout milestone/M2-medical-and-notes   # first task of the milestone: git checkout -b milestone/M2-medical-and-notes main
# Make your changes
git add .
git commit -m "[T-26] Read and update medical info"
# Push and open the milestone PR only when every task of the milestone is committed
```

### Task Checklist (tick before committing; list in the milestone PR description)

```markdown
- [ ] Code compiles with no errors (`npm run dev` starts cleanly)
- [ ] Postman/curl tests pass for all endpoints in this task
- [ ] All acceptance criteria from the task are met
- [ ] Files match the exact paths listed in the task
- [ ] No secrets, console.log or commented-out code committed
- [ ] No medical data in logs or error messages (NFR-08)
```

## 4. Logic Diagram

```mermaid
flowchart TD
    A["Client Request GET or PUT /api/patients/:id/medical-info"] --> B["authenticate, authorize doctor"]
    B -- Rejected --> C["Return 401 or 403"]
    B -- OK --> D["Validate id and body"]
    D -- Invalid --> E["Return 400"]
    D -- Valid --> F["SELECT patient"]
    F -- Missing --> G["Return 404"]
    F -- Found --> H{"Method"}
    H -- GET --> I["SELECT patient_medical_info (blank if none)"]
    H -- PUT --> J["INSERT ... ON DUPLICATE KEY UPDATE"]
    I --> K["Return 200"]
    J --> K
```
