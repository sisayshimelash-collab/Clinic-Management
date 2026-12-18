# Task: Cancel a visit

**Task ID**: `T-16`
**Endpoint**: `POST /api/visits/:id/cancel`
**Depends on**: `T-15`
**Requirements**: see the FR/NFR IDs named in `tasks/MASTER_TASK_LIST.md` and `SRS Clinic Queue Management System.md`

## 1. API Documentation

- **Method**: `POST`
- **URL**: `/api/visits/:id/cancel`
- **Access**: Protected (Requires Bearer Token), role `reception`
- **Params**: `id`: positive integer. No request body.
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "message": "Visit cancelled.",
    "data": {
      "visit": {
        "id": 57,
        "visit_date": "2026-12-18",
        "queue_number": 16,
        "reason": "Fever and cough",
        "status": "cancelled",
        "registered_at": "2026-12-18T07:52:10.000Z",
        "called_at": null,
        "notified_at": null,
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
- **Side effect**: after the commit the server emits `visit:updated` with `{ visit }`.
- **Error Responses**:
  | Status | When | Body `message` |
  |--------|------|----------------|
  | 400 | `id` is not a positive integer | "Validation failed." |
  | 401 | Missing or invalid token | "Authentication required." |
  | 403 | Doctor token | "You do not have permission to do this." |
  | 404 | No visit with this id | "Visit not found." |
  | 409 | Visit is not `waiting` | "Only a waiting visit can be cancelled." |

## 2. Instructions

1. In `visits.service.js` add `cancelVisitService(id)`: inside `withTransaction`, `SELECT status FROM visits WHERE id = ? FOR UPDATE`; missing means `NotFoundError('Visit not found.')`; status other than `waiting` means `ConflictError('Only a waiting visit can be cancelled.')`; otherwise `UPDATE visits SET status = 'cancelled' WHERE id = ?` and return `getVisitSummary`.
   - Use `FOR UPDATE` on the single row so a cancel and a Call Next arriving together cannot both succeed: whichever commits first wins, the other sees the new status.
2. Add `cancelVisitController` (emit `visit:updated`) and `router.post('/:id/cancel', authenticate, authorize('reception'), idValidation, cancelVisitController)`.
3. The cancelled visit keeps its queue number; the number is not reused (T-12).
4. Add `Backend/tests/visits.cancel.test.js`.

## 3. Logic & Git Instructions

### Logic Steps

1. **Lock** the visit row.
2. **Allow** only status `waiting`.
3. **Set** `cancelled`.
4. **Commit**, then emit `visit:updated`.

### Acceptance Criteria

- [ ] Cancelling a `waiting` visit returns 200 with `status: "cancelled"`
- [ ] Cancelling `called`, `in_consultation`, `completed`, `skipped` or already `cancelled` visits returns 409
- [ ] Cancel and Call Next sent at the same moment on the only waiting visit: either the cancel succeeds and Call Next returns 404, or Call Next succeeds and the cancel returns 409; never both succeed
- [ ] A cancelled visit is never picked by Call Next
- [ ] Doctor token returns 403; unknown id returns 404
- [ ] The next new visit gets the next number, not the cancelled visit's number

### Git Workflow

```bash
git checkout milestone/M1-patients-and-queue   # first task of the milestone: git checkout -b milestone/M1-patients-and-queue main
# Make your changes
git add .
git commit -m "[T-16] Cancel a visit"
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
    A["Client Request POST /api/visits/:id/cancel"] --> B["authenticate, authorize reception"]
    B -- Rejected --> C["Return 401 or 403"]
    B -- OK --> D["Validate id"]
    D -- Invalid --> E["Return 400"]
    D -- Valid --> F["Transaction: SELECT visit FOR UPDATE"]
    F -- Missing --> G["Return 404"]
    F -- Found --> H{"Status is waiting?"}
    H -- No --> I["Return 409"]
    H -- Yes --> J["UPDATE status cancelled"]
    J --> K["Commit, emit visit:updated"]
    K --> L["Return 200 with visit"]
```
