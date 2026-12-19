# Task: Mark patient notified

**Task ID**: `T-19`
**Endpoint**: `POST /api/visits/:id/notified`
**Depends on**: `T-17`
**Requirements**: see the FR/NFR IDs named in `tasks/MASTER_TASK_LIST.md` and `SRS Clinic Queue Management System.md`

## 1. API Documentation

- **Method**: `POST`
- **URL**: `/api/visits/:id/notified`
- **Access**: Protected (Requires Bearer Token), role `reception`
- **Params**: `id`: positive integer. No request body.
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "message": "Patient marked as notified.",
    "data": {
      "visit": {
        "id": 57,
        "visit_date": "2026-12-18",
        "queue_number": 16,
        "reason": "Fever and cough",
        "status": "called",
        "registered_at": "2026-12-18T07:52:10.000Z",
        "called_at": null,
        "notified_at": "2026-12-18T08:11:30.000Z",
        "started_at": null,
        "completed_at": null,
        "patient": {
          "id": 231,
          "patient_number": "P-000231",
          "full_name": "Mulu Alemu",
          "phone": "0911223344",
          "birth_date": null,
          "age": 34,
          "sex": "female"
        }
      }
    }
  }
  ```
- **Side effect**: the first time only, the server emits `visit:notified` with `{ visit }` after the commit.
- **Error Responses**:
  | Status | When | Body `message` |
  |--------|------|----------------|
  | 400 | `id` is not a positive integer | "Validation failed." |
  | 401 | Missing or invalid token | "Authentication required." |
  | 403 | Doctor token | "You do not have permission to do this." |
  | 404 | No visit with this id | "Visit not found." |
  | 409 | Visit is not `called` | "This patient is not being called." |

## 2. Instructions

1. In `visits.service.js` add `markNotifiedService(id)`: inside `withTransaction`, `SELECT status, notified_at FROM visits WHERE id = ? FOR UPDATE`; missing means 404; status other than `called` means `ConflictError('This patient is not being called.')`.
   - If `notified_at` is already set, return the visit unchanged and tell the controller not to emit (return `{ visit, changed: false }`). A double click is therefore harmless.
   - Otherwise `UPDATE visits SET notified_at = UTC_TIMESTAMP() WHERE id = ?` and return `{ visit, changed: true }`.
2. Add `markNotifiedController`: emit `visit:notified` only when `changed` is true.
3. Add `router.post('/:id/notified', authenticate, authorize('reception'), idValidation, markNotifiedController)`.
4. A later recall (T-17) clears `notified_at`, so reception can notify again.
5. Add `Backend/tests/visits.notified.test.js`.

## 3. Logic & Git Instructions

### Logic Steps

1. **Lock** the visit row.
2. **Require** status `called`.
3. **Set** `notified_at` once; a repeat request returns the same visit and does nothing.
4. **Commit**, then emit `visit:notified` if something changed.

### Acceptance Criteria

- [ ] On a `called` visit the response has `notified_at` set and a doctor client receives `visit:notified`
- [ ] A second request returns 200 with the same `notified_at` and emits **no** second event
- [ ] On `waiting`, `in_consultation`, `completed`, `skipped` or `cancelled` visits the response is 409
- [ ] After the doctor recalls the visit, `notified_at` is `null` and notifying works again
- [ ] Doctor token returns 403; unknown id returns 404

### Git Workflow

```bash
git checkout milestone/M1-patients-and-queue   # first task of the milestone: git checkout -b milestone/M1-patients-and-queue main
# Make your changes
git add .
git commit -m "[T-19] Mark patient notified"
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
    A["Client Request POST /api/visits/:id/notified"] --> B["authenticate, authorize reception"]
    B -- Rejected --> C["Return 401 or 403"]
    B -- OK --> D["Validate id"]
    D -- Invalid --> E["Return 400"]
    D -- Valid --> F["Transaction: SELECT visit FOR UPDATE"]
    F -- Missing --> G["Return 404"]
    F -- Found --> H{"Status is called?"}
    H -- No --> I["Return 409"]
    H -- Yes --> J{"notified_at already set?"}
    J -- Yes --> K["Return 200, no event"]
    J -- No --> L["SET notified_at, commit, emit visit:notified"]
    L --> M["Return 200 with visit"]
```
