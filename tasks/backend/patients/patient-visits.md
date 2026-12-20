# Task: List a patient's visits

**Task ID**: `T-25`
**Endpoint**: `GET /api/patients/:id/visits`
**Depends on**: `T-10`, `T-14`, `T-09`
**Requirements**: FR-19, NFR-08 (see `SRS Clinic Queue Management System.md`)

## 1. API Documentation

- **Method**: `GET`
- **URL**: `/api/patients/:id/visits`
- **Access**: Protected (Requires Bearer Token), roles `reception` and `doctor`. **The response differs by role.**
- **Params**: `id`: positive integer, no leading zeros, at most 4294967295.
- **Response, role `doctor` (200 OK)**: newest first, with a summary of what was recorded at each visit.
  ```json
  {
    "success": true,
    "message": "Visits found.",
    "data": {
      "visits": [
        {
          "id": 30,
          "visit_date": "2026-12-18",
          "queue_number": 7,
          "reason": "Chest rash",
          "status": "completed",
          "records": {
            "has_notes": true,
            "notes_excerpt": "Red patches on the arm",
            "medicine_count": 2,
            "lab_result_count": 0,
            "attachment_count": 1
          }
        }
      ],
      "count": 1
    }
  }
  ```
- **Response, role `reception` (200 OK)**: the date and the reason only.
  ```json
  { "success": true, "message": "Visits found.", "data": { "visits": [ { "id": 30, "visit_date": "2026-12-18", "reason": "Chest rash" } ], "count": 1 } }
  ```
- **Error Responses**:
  | Status | When | Body `message` |
  |--------|------|----------------|
  | 400 | `id` is not a valid id | "Validation failed." with `errors: [{ field: "id", message: "Invalid patient id." }]` |
  | 401 | Missing or invalid token | "Authentication required." |
  | 404 | No patient with this id | "Patient not found." |

## 2. Instructions

1. In `patients.validation.js` add `patientIdValidation` (`param('id')` integer 1..4294967295, no leading zeros, `.toInt()`), then `validate`. T-26 and T-49 reuse it.
2. In `mappers.js` add `toHistoryVisit(row, role)`: reception gets `{ id, visit_date, reason }`; the doctor also gets `queue_number`, `status` and `records` (counts as numbers, `has_notes` as a boolean).
3. In `patients.service.js` add `listPatientVisitsService(patientId, role)`:
   - `SELECT id FROM patients WHERE id = ?`; `NotFoundError('Patient not found.')` if missing.
   - **Doctor**: one query over `visits` with `LEFT JOIN visit_notes` and three correlated `COUNT(*)` subqueries for `prescriptions`, `lab_results` and `attachments`. `has_notes` is true when at least one of symptoms, findings, advice is non-blank after trimming; `notes_excerpt` is the first non-blank of symptoms, findings, advice cut to 120 characters, else `null`.
   - **Reception**: a separate query over `visits` only. It must not mention any medical table (a test checks the SQL text).
   - Both: `status <> 'cancelled'` (a cancelled visit never happened), `ORDER BY visit_date DESC, queue_number DESC`, `LIMIT 200`.
4. Add `listPatientVisitsController` (passes `req.user.role`) and `router.get('/:id/visits', authenticate, authorize('reception', 'doctor'), patientIdValidation, listPatientVisitsController)`. The route must not use the `:id` handler of `PATCH`.
5. Add `Backend/tests/patients.visits.test.js`.

## 3. Logic & Git Instructions

### Logic Steps

1. **Validate** the id.
2. **Check** the patient exists.
3. **Choose the query by role**: doctor with record summary, reception with dates and reasons.
4. **Map** each row through `toHistoryVisit`; never pass raw rows to the client.

### Acceptance Criteria

- [ ] Doctor gets newest first; two visits on one day are ordered by queue number, highest first
- [ ] Cancelled visits and other patients' visits are not returned
- [ ] Notes made only of blank text count as "no notes"
- [ ] `records` counts are numbers and `has_notes` is a boolean
- [ ] Reception gets exactly `id`, `visit_date`, `reason`; no medical word appears in the body
- [ ] The reception query never reads `visit_notes`, `prescriptions`, `lab_results`, `attachments` or `patient_medical_info`
- [ ] Unknown patient returns 404; no token returns 401; bad id returns 400
- [ ] A patient with more than 200 visits returns the newest 200 quickly (under 300 ms)

### Git Workflow

```bash
git checkout milestone/M2-medical-and-notes   # first task of the milestone: git checkout -b milestone/M2-medical-and-notes main
# Make your changes
git add .
git commit -m "[T-25] List a patient's visits"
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
    A["Client Request GET /api/patients/:id/visits"] --> B["authenticate, authorize reception or doctor"]
    B -- Rejected --> C["Return 401 or 403"]
    B -- OK --> D["Validate id"]
    D -- Invalid --> E["Return 400"]
    D -- Valid --> F["SELECT patient"]
    F -- Missing --> G["Return 404"]
    F -- Found --> H{"Role"}
    H -- doctor --> I["Visits + notes + counts"]
    H -- reception --> J["Visits: date and reason only"]
    I --> K["Return 200"]
    J --> K
```
