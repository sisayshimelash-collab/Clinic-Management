# Task: Call the next patient

**Task ID**: `T-16`
**Endpoint**: `POST /api/visits/call-next`
**Depends on**: `T-15`
**Requirements**: see the FR/NFR IDs named in `tasks/MASTER_TASK_LIST.md` and `SRS Clinic Queue Management System.md`

## 1. API Documentation

- **Method**: `POST`
- **URL**: `/api/visits/call-next`
- **Access**: Protected (Requires Bearer Token), role `doctor`
- **Request Body**: none
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "message": "Patient called.",
    "data": {
      "visit": {
        "id": 57,
        "visit_date": "2026-12-18",
        "queue_number": 16,
        "reason": "Fever and cough",
        "status": "called",
        "registered_at": "2026-12-18T07:52:10.000Z",
        "called_at": "2026-12-18T08:10:00.000Z",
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
- **Side effect**: after the commit the server emits `visit:called` with `{ visit }`.
- **Error Responses**:
  | Status | When | Body `message` |
  |--------|------|----------------|
  | 401 | Missing or invalid token | "Authentication required." |
  | 403 | Reception token | "You do not have permission to do this." |
  | 404 | No visit is waiting today | "No patients are waiting." |
  | 409 | Another visit is already `called` or `in_consultation` | "Another patient is already called or in consultation." |

## 2. Instructions

1. In `visits.service.js` add the shared helper `lockTodayVisits(conn, today)`: `SELECT id, status, queue_number FROM visits WHERE visit_date = ? ORDER BY queue_number FOR UPDATE`. Locking **all** of today's rows makes simultaneous requests queue up behind each other (NFR-03). T-17 reuses this helper.
2. Add `callNextService()`:
   - `today = todayInClinicTz()`.
   - `withTransaction`: `rows = lockTodayVisits(conn, today)`.
   - If any row has status `called` or `in_consultation` throw `ConflictError('Another patient is already called or in consultation.')`.
   - `next = rows.find(r => r.status === 'waiting')` (lowest queue number first); if none throw `NotFoundError('No patients are waiting.')`.
   - `UPDATE visits SET status = 'called', called_at = UTC_TIMESTAMP(), notified_at = NULL WHERE id = ?`.
   - Return `getVisitSummary(conn, next.id)`.
3. Add `callNextController` (calls the service, then `emitEvent('visit:called', { visit })`, then `sendSuccess`).
4. Add `router.post('/call-next', authenticate, authorize('doctor'), callNextController)` in `visits.routes.js` (before any `/:id` routes).
5. A `skipped` visit is not picked by Call Next; it returns only through Recall (T-17).
6. Add `Backend/tests/visits.callnext.test.js` including the concurrency tests.

## 3. Logic & Git Instructions

### Logic Steps

1. **Lock** every visit of today inside one transaction.
2. **Refuse** if a patient is already called or in consultation.
3. **Pick** the waiting visit with the lowest queue number.
4. **Update** it to `called`, set `called_at`, clear `notified_at`.
5. **Commit**, then emit `visit:called`.

### Acceptance Criteria

- [ ] With visits 1, 2, 3 waiting, the first call returns visit number 1, the second call returns 409
- [ ] After visit 1 is completed or skipped, the next call returns visit number 2
- [ ] Two simultaneous calls with 3 waiting: exactly one returns 200 and the other 409; only one visit is `called` afterwards (NFR-03)
- [ ] Ten rapid double-clicks never leave two visits called
- [ ] With nothing waiting the response is 404 "No patients are waiting."
- [ ] Skipped and cancelled visits are never chosen
- [ ] `called_at` is set and `notified_at` is `null`
- [ ] A connected reception client receives `visit:called` within 2 seconds (NFR-01)
- [ ] Reception token returns 403

### Git Workflow

```bash
git checkout milestone/M1-patients-and-queue   # first task of the milestone: git checkout -b milestone/M1-patients-and-queue main
# Make your changes
git add .
git commit -m "[T-16] Call the next patient"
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
    A["Client Request POST /api/visits/call-next"] --> B["authenticate, authorize doctor"]
    B -- Rejected --> C["Return 401 or 403"]
    B -- OK --> D["Transaction: lock all of today's visits"]
    D --> E{"Any called or in_consultation?"}
    E -- Yes --> F["Return 409"]
    E -- No --> G{"Any waiting?"}
    G -- No --> H["Return 404"]
    G -- Yes --> I["UPDATE lowest waiting to called, set called_at, clear notified_at"]
    I --> J["Commit, emit visit:called"]
    J --> K["Return 200 with visit"]
```
