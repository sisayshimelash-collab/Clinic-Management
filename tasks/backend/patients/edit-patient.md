# Task: Edit a patient

**Task ID**: `T-12`
**Endpoint**: `PATCH /api/patients/:id`
**Depends on**: `T-11`
**Requirements**: see the FR/NFR IDs named in `tasks/MASTER_TASK_LIST.md` and `SRS Clinic Queue Management System.md`

## 1. API Documentation

- **Method**: `PATCH`
- **URL**: `/api/patients/:id`
- **Access**: Protected (Requires Bearer Token), role `reception`
- **Content-Type**: `application/json`
- **Params**: `id`: positive integer.
- **Request Body**: any subset of the fields from T-11. `null` clears an optional field (`phone`, `sex`, `age`, `birth_date`).
  ```json
  {
    "full_name": "Mulu Alemu Bekele",
    "age": 35,
    "phone": null
  }
  ```
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "message": "Patient updated.",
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
  | 400 | Empty body, bad field, or the result would have neither `age` nor `birth_date` | "Validation failed." / "Nothing to update." |
  | 401 | Missing or invalid token | "Authentication required." |
  | 403 | Doctor token | "You do not have permission to do this." |
  | 404 | No patient with this id | "Patient not found." |

## 2. Instructions

1. In `patients.validation.js` add `editPatientValidation`: `param('id').isInt({ min: 1 })`, the same field rules as T-11 but every field optional (`null` allowed for the clearable ones), then `validate`.
2. In `patients.service.js` add `editPatientService(id, changes)`:
   - Throw `BadRequestError('Nothing to update.')` if `changes` has no allowed keys.
   - Load the row (`NotFoundError('Patient not found.')` if missing), merge the changes, and check the merged row still has `age` or `birth_date`; if not, throw `BadRequestError` with the field error from T-11.
   - Build the `UPDATE` from the allowed keys only (a fixed whitelist, never from `req.body` keys directly), parameterized.
   - Apply the same phone normalization as T-11. Return the updated `toPatient(row)`.
3. Add `editPatientController` and `router.patch('/:id', authenticate, authorize('reception'), editPatientValidation, editPatientController)`.
4. Add `Backend/tests/patients.edit.test.js`.

## 3. Logic & Git Instructions

### Logic Steps

1. **Validate** the id and the supplied fields.
2. **Load** the patient; 404 if missing.
3. **Merge and re-check** the age-or-birth-date rule.
4. **Update** only whitelisted columns.
5. **Return** the updated patient. `id` and `patient_number` never change.

### Acceptance Criteria

- [ ] Changing only `phone` leaves all other fields untouched
- [ ] `{ "age": null }` on a patient with no birth date returns 400
- [ ] `{ "age": null }` on a patient who has a birth date succeeds
- [ ] An empty body returns 400 "Nothing to update."
- [ ] Unknown keys in the body (for example `id`, `role`) are ignored
- [ ] Unknown id returns 404; doctor token returns 403
- [ ] `patient_number` in the response is unchanged

### Git Workflow

```bash
git checkout milestone/M1-patients-and-queue   # first task of the milestone: git checkout -b milestone/M1-patients-and-queue main
# Make your changes
git add .
git commit -m "[T-12] Edit a patient"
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
    A["Client Request PATCH /api/patients/:id"] --> B["authenticate, authorize reception"]
    B -- Rejected --> C["Return 401 or 403"]
    B -- OK --> D["Validate id and fields"]
    D -- Invalid --> E["Return 400"]
    D -- Valid --> F["SELECT patient"]
    F -- Missing --> G["Return 404"]
    F -- Found --> H{"Merged row has age or birth date?"}
    H -- No --> E
    H -- Yes --> I["UPDATE whitelisted columns"]
    I --> J["Return 200 with patient"]
```
