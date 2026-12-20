# Task: Get one patient

**Task ID**: `T-49`
**Endpoint**: `GET /api/patients/:id`
**Depends on**: `T-10`, `T-25`
**Requirements**: FR-18, FR-19 (the profile needs the patient's identity). Added in Milestone 2 because T-28 has no other way to load one patient; T-01 to T-48 keep their numbers.

## 1. API Documentation

- **Method**: `GET`
- **URL**: `/api/patients/:id`
- **Access**: Protected (Requires Bearer Token), roles `reception` and `doctor`. It returns identity fields only, so both roles may read it. **No medical data is ever included.**
- **Params**: `id`: positive integer (reuse `patientIdValidation` from T-25).
- **Response (200 OK)**: the same `patient` shape as T-10, T-11 and T-12.
  ```json
  {
    "success": true,
    "message": "Patient found.",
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
  | 400 | `id` is not a valid id | "Validation failed." |
  | 401 | Missing or invalid token | "Authentication required." |
  | 404 | No patient with this id | "Patient not found." |

## 2. Instructions

1. In `patients.service.js` add `getPatientService(id)`: select the columns in `PATIENT_COLUMNS` only (never `*`), `NotFoundError('Patient not found.')` if missing, return `toPatient(row)`.
2. Add `getPatientController` and `router.get('/:id', authenticate, authorize('reception', 'doctor'), patientIdValidation, getPatientController)`.
3. Add `Backend/tests/patients.get.test.js`.

## 3. Logic & Git Instructions

### Logic Steps

1. **Validate** the id.
2. **Select** the patient's identity columns.
3. **Return** `toPatient(row)` or 404.

### Acceptance Criteria

- [ ] Both roles get 200 with the same body
- [ ] The response has exactly the keys of T-10 (`id`, `patient_number`, `full_name`, `phone`, `birth_date`, `age`, `sex`, `created_at`)
- [ ] The SQL names no medical table
- [ ] Unknown id returns 404; bad id returns 400; no token returns 401
- [ ] `GET /api/patients/:id/visits` still reaches its own handler

### Git Workflow

```bash
git checkout milestone/M2-medical-and-notes   # first task of the milestone: git checkout -b milestone/M2-medical-and-notes main
# Make your changes
git add .
git commit -m "[T-49] Get one patient"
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
    A["Client Request GET /api/patients/:id"] --> B["authenticate, authorize reception or doctor"]
    B -- Rejected --> C["Return 401 or 403"]
    B -- OK --> D["Validate id"]
    D -- Invalid --> E["Return 400"]
    D -- Valid --> F["SELECT patient columns"]
    F -- Missing --> G["Return 404"]
    F -- Found --> H["Return 200 with patient"]
```
