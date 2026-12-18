# Task: Change visit state

**Task ID**: `T-15`
**Endpoint**: `POST /api/visits/:id/start`, `/complete`, `/skip`, `/recall`
**Depends on**: `T-14`
**Requirements**: see the FR/NFR IDs named in `tasks/MASTER_TASK_LIST.md` and `SRS Clinic Queue Management System.md`

## 1. API Documentation

- **Method**: `POST`
- **URL**: `/api/visits/:id/start` | `/api/visits/:id/complete` | `/api/visits/:id/skip` | `/api/visits/:id/recall`
- **Access**: Protected (Requires Bearer Token), role `doctor`
- **Params**: `id`: positive integer. No request body.
- **Allowed transitions** (anything else is refused):
  | Action | From | To | Timestamp change |
  |--------|------|----|------------------|
  | `start` | `called` | `in_consultation` | `started_at = now` |
  | `complete` | `in_consultation` | `completed` | `completed_at = now` |
  | `skip` | `called` | `skipped` | none |
  | `recall` | `called` or `skipped` | `called` | `called_at = now`, `notified_at = NULL` |
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "message": "Visit updated.",
    "data": {
      "visit": {
        "id": 57,
        "visit_date": "2026-12-18",
        "queue_number": 16,
        "reason": "Fever and cough",
        "status": "in_consultation",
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
- **Side effect**: after the commit, `recall` emits `visit:called`; `start`, `complete` and `skip` emit `visit:updated`. Payload `{ visit }`.
- **Error Responses**:
  | Status | When | Body `message` |
  |--------|------|----------------|
  | 400 | `id` is not a positive integer | "Validation failed." |
  | 401 | Missing or invalid token | "Authentication required." |
  | 403 | Reception token | "You do not have permission to do this." |
  | 404 | No visit with this id | "Visit not found." |
  | 409 | Transition not allowed from the current status | "Cannot <action> a visit that is <status>." |
  | 409 | Visit is not from today | "This visit is from an earlier day." |
  | 409 | Recalling a `skipped` visit while another visit is `called` or `in_consultation` | "Another patient is already called or in consultation." |

## 2. Instructions

1. In `visits.service.js` add a constant `TRANSITIONS`:
   ```js
   const TRANSITIONS = {
     start:    { from: ['called'],              to: 'in_consultation', set: 'started_at = UTC_TIMESTAMP()' },
     complete: { from: ['in_consultation'],     to: 'completed',       set: 'completed_at = UTC_TIMESTAMP()' },
     skip:     { from: ['called'],              to: 'skipped',         set: null },
     recall:   { from: ['called', 'skipped'],   to: 'called',          set: 'called_at = UTC_TIMESTAMP(), notified_at = NULL' },
   };
   ```
2. Add `changeStateService(action, id)`:
   - `withTransaction`: `rows = lockTodayVisits(conn, today)` (from T-14), then find the target row. If it is not in today's rows, check whether the visit exists at all: missing means `NotFoundError('Visit not found.')`, existing means `ConflictError('This visit is from an earlier day.')`.
   - If `row.status` is not in `from`, throw `ConflictError('Cannot ' + action + ' a visit that is ' + readableStatus + '.')`.
   - For `recall` of a `skipped` visit: if any **other** row is `called` or `in_consultation`, throw the "Another patient..." conflict.
   - `UPDATE visits SET status = ?, <set> WHERE id = ?`, parameterized; `<set>` comes only from the constant above.
   - Return `getVisitSummary(conn, id)`.
3. Add four small controllers produced by one factory `makeStateController(action, eventName)`; after the service returns, `emitEvent(eventName, { visit })`.
4. In `visits.routes.js` add `router.post('/:id/start', ...)`, `'/:id/complete'`, `'/:id/skip'`, `'/:id/recall'`, each with `authenticate, authorize('doctor'), idValidation`.
5. Completing a visit never checks for notes, prescriptions, labs or payments (FR-22; payment does not gate the queue).
6. Add `Backend/tests/visits.state.test.js` with one test per row of the transition table, one per refused transition, and the concurrency case below.

## 3. Logic & Git Instructions

### Logic Steps

1. **Lock** today's visits and find the target.
2. **Check** the visit is from today and the action is allowed from its status.
3. **Guard** the "one active patient" rule when recalling a skipped visit.
4. **Update** the status and the timestamps listed in the table.
5. **Commit**, then emit `visit:called` (recall) or `visit:updated` (the rest).

### Acceptance Criteria

- [ ] `start` on a `called` visit returns 200 and `started_at` is set
- [ ] `complete` on an `in_consultation` visit returns 200 and `completed_at` is set, with no notes recorded (FR-22)
- [ ] `skip` on a `called` visit returns 200; the visit is not picked by Call Next afterwards
- [ ] `recall` on a `called` visit keeps it `called`, updates `called_at` and clears `notified_at`
- [ ] `recall` on a `skipped` visit with nobody active returns 200
- [ ] `recall` on a `skipped` visit while another is `called` returns 409
- [ ] `start` on a `waiting` visit, `complete` on a `called` visit, `skip` on `in_consultation`, any action on `completed` or `cancelled` all return 409 with the stated message
- [ ] A visit from yesterday returns 409 "This visit is from an earlier day."
- [ ] Unknown id returns 404; reception token returns 403
- [ ] `recall` emits `visit:called`; the other three emit `visit:updated`
- [ ] Two simultaneous `start` requests on the same visit: one 200, one 409
- [ ] The `UPDATE` never uses a value taken from the request

### Git Workflow

```bash
git checkout milestone/M1-patients-and-queue   # first task of the milestone: git checkout -b milestone/M1-patients-and-queue main
# Make your changes
git add .
git commit -m "[T-15] Change visit state"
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
    A["Client Request POST /api/visits/:id/<action>"] --> B["authenticate, authorize doctor"]
    B -- Rejected --> C["Return 401 or 403"]
    B -- OK --> D["Validate id"]
    D -- Invalid --> E["Return 400"]
    D -- Valid --> F["Transaction: lock today's visits, find target"]
    F -- Not found --> G["Return 404"]
    F -- Earlier day --> H["Return 409"]
    F -- Found --> I{"Status allowed for action?"}
    I -- No --> H
    I -- Yes --> J{"Recall of skipped while another active?"}
    J -- Yes --> H
    J -- No --> K["UPDATE status and timestamps"]
    K --> L["Commit, emit visit:called or visit:updated"]
    L --> M["Return 200 with visit"]
```
