# Task: Read and save visit notes

**Task ID**: `T-27`
**Endpoint**: `GET, PUT /api/visits/:id/notes`
**Depends on**: `T-17`, `T-09`
**Requirements**: FR-20, FR-21, FR-22, NFR-08 (see `SRS Clinic Queue Management System.md`)

## 1. API Documentation

- **Access**: Protected (Requires Bearer Token), role `doctor` only.
- **Params**: `id`: visit id (reuse `visitIdValidation` from T-17).

### GET `/api/visits/:id/notes`

- **Response (200 OK)**: a visit with no notes yet returns blanks, not 404.
  ```json
  {
    "success": true,
    "message": "Visit notes found.",
    "data": {
      "notes": {
        "visit_id": 30,
        "symptoms": "Chest tightness on exertion for two days.",
        "findings": "BP 150/95.",
        "advice": "",
        "updated_at": "2026-12-18T07:51:00.000Z"
      }
    }
  }
  ```
  No notes yet: all three texts are `""` and `updated_at` is `null`. A cancelled visit is still readable.

### PUT `/api/visits/:id/notes`

- **Content-Type**: `application/json`
- **Request Body**: all three keys are required and each may be an empty string (FR-22).
  ```json
  { "symptoms": "Chest tightness on exertion for two days.", "findings": "BP 150/95.", "advice": "" }
  ```
  Each value is a string of at most 5000 characters. Text is stored as typed (no trimming), so autosave never rewrites what the doctor sees; only `\r\n` is normalised to `\n`.
- **Response (200 OK)**: the saved notes, same shape as GET, message "Visit notes saved."
- **Which visits accept notes**: only `in_consultation` and `completed` visits. The doctor can add or correct notes after completing.
- **Error Responses**:
  | Status | When | Body `message` |
  |--------|------|----------------|
  | 400 | A key is missing, not a string, or over 5000 characters | "Validation failed." with per-field `errors` |
  | 401 | Missing or invalid token | "Authentication required." |
  | 403 | Reception token | "You do not have permission to do this." |
  | 404 | No visit with this id | "Visit not found." |
  | 409 | PUT on a waiting, called, skipped or cancelled visit | "Notes can be written once the consultation has started." |

## 2. Instructions

1. In `Backend/src/api/medical/` (created in T-26) add `visit-notes` handlers to the same `controller`, `service` and `validations` folders. Mount the visits notes routes in `visits.routes.js` (`router.get('/:id/notes', ...)`, `router.put('/:id/notes', ...)`) so they sit with the other `/:id/...` visit routes, importing from the medical module.
2. `putVisitNotesValidation`: `visitIdValidation` rules plus `body(['symptoms','findings','advice'])` must be present, strings, at most 5000 characters. One error per field. `express.json` already limits the body size; keep that limit.
3. `getVisitNotesService(visitId)`: 404 "Visit not found." when missing; return the row or the blank shape.
4. `saveVisitNotesService(visitId, notes, doctorId)`: in a transaction, `SELECT status FROM visits WHERE id = ? FOR UPDATE` (404 when missing); refuse with `ConflictError` unless `in_consultation` or `completed`; `INSERT ... ON DUPLICATE KEY UPDATE` with `doctor_id = doctorId`; return the saved row. The row lock stops a note being saved while the visit is being skipped or cancelled.
5. Saving notes never changes the visit state and never emits a socket event. **A visit can be completed with no notes row at all** (`/complete` from T-17 must not look at notes; add a test in this task that completes a visit that has none).
6. **Privacy (NFR-08)**: never log bodies or rows.
7. Add `Backend/tests/visits.notes.test.js`.

## 3. Logic & Git Instructions

### Logic Steps

1. **Authorize**: doctor only.
2. **Validate** the id and the three texts.
3. **Lock** the visit row and check its state (PUT only).
4. **Upsert** the notes with the doctor's id from the token.
5. **Return** the saved notes.

### Acceptance Criteria

- [ ] Reception token gets 403 on both methods
- [ ] GET on a visit with no notes returns `""` texts and `updated_at: null`
- [ ] PUT with three empty strings succeeds (empty notes are allowed)
- [ ] PUT then GET returns exactly what was sent, including leading spaces and line breaks
- [ ] PUT on a waiting, called, skipped or cancelled visit returns 409
- [ ] PUT on `completed` works; the visit stays `completed`
- [ ] 5001 characters returns 400; a missing key returns 400; a number returns 400
- [ ] Two PUTs in a row keep only the second text; `doctor_id` comes from the token
- [ ] `POST /api/visits/:id/complete` works for a visit that has no notes row (FR-22)

### Git Workflow

```bash
git checkout milestone/M2-medical-and-notes   # first task of the milestone: git checkout -b milestone/M2-medical-and-notes main
# Make your changes
git add .
git commit -m "[T-27] Read and save visit notes"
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
    A["Client Request GET or PUT /api/visits/:id/notes"] --> B["authenticate, authorize doctor"]
    B -- Rejected --> C["Return 401 or 403"]
    B -- OK --> D["Validate id and body"]
    D -- Invalid --> E["Return 400"]
    D -- Valid --> F{"Method"}
    F -- GET --> G["SELECT notes (blank if none)"]
    F -- PUT --> H["Lock visit row"]
    H -- Missing --> I["Return 404"]
    H -- "Not in_consultation or completed" --> J["Return 409"]
    H -- OK --> K["INSERT ... ON DUPLICATE KEY UPDATE"]
    G --> L["Return 200"]
    K --> L
```
