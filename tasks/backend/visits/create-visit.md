# Task: Create a visit

**Task ID**: `T-14`
**Endpoint**: `POST /api/visits`
**Depends on**: `T-11`, `T-13`
**Requirements**: see the FR/NFR IDs named in `tasks/MASTER_TASK_LIST.md` and `SRS Clinic Queue Management System.md`

## 1. API Documentation

- **Method**: `POST`
- **URL**: `/api/visits`
- **Access**: Protected (Requires Bearer Token), role `reception`
- **Content-Type**: `application/json`
- **Request Body**:
  ```json
  {
    "patient_id": "integer, existing patient (required)",
    "reason": "string, 2-255 chars, trimmed (required)"
  }
  ```
- **Response (201 Created)**: `<VisitSummary>` is the shape used by every visit endpoint and by the socket events.
  ```json
  {
    "success": true,
    "message": "Visit registered.",
    "data": {
      "visit": {
        "id": 57,
        "visit_date": "2026-12-18",
        "queue_number": 16,
        "reason": "Fever and cough",
        "status": "waiting",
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
- **Side effect**: after the commit the server emits `visit:created` with `{ visit }` (T-13).
- **Error Responses**:
  | Status | When | Body `message` |
  |--------|------|----------------|
  | 400 | Missing or invalid field | "Validation failed." |
  | 401 | Missing or invalid token | "Authentication required." |
  | 403 | Doctor token | "You do not have permission to do this." |
  | 404 | `patient_id` does not exist | "Patient not found." |
  | 500 | Queue number could not be assigned after 8 attempts | "Something went wrong." |

## 2. Instructions

1. Create `src/utils/clinic-date.js`: `todayInClinicTz(now = new Date())` returns `'YYYY-MM-DD'` for `env.APP_TIMEZONE` using `Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })`. Daily numbering therefore restarts at midnight in Africa/Addis_Ababa (NFR-12). The birth-date checks in T-11 and T-12 use this helper too.
2. In `src/utils/mappers.js` add `toVisitSummary(row)`: expects the columns of `VISIT_SUMMARY_SQL` below and returns the JSON shape above (timestamps as ISO strings or `null`, `patient` built with `toPatient`).
3. Create `src/api/visits/service/visits.service.js` with:
   - `export const VISIT_SUMMARY_SQL`: the `SELECT` list and `JOIN patients` used by every visit query (`v.*` plus `p.id AS p_id, p.full_name AS p_full_name, ...`). Other visit tasks reuse it.
   - `export async function getVisitSummary(conn, id)`: runs that query for one visit id and returns `toVisitSummary(row)`.
   - `createVisitService({ patient_id, reason }, user)`:
     - Check the patient exists (`NotFoundError('Patient not found.')`).
     - `today = todayInClinicTz()`.
     - Up to 8 attempts of `withTransaction` (3 was not enough for 30 simultaneous requests on MariaDB; each retry waits a little longer than the last): `SELECT COALESCE(MAX(queue_number), 0) + 1 AS next FROM visits WHERE visit_date = ? FOR UPDATE`, then `INSERT INTO visits (patient_id, visit_date, queue_number, reason, status, registered_by) VALUES (?, ?, ?, ?, 'waiting', ?)`. Retry only on MySQL errors `ER_DUP_ENTRY` and `ER_LOCK_DEADLOCK`; the unique key `uq_visits_date_queue` is the final guarantee against duplicates (NFR-03).
     - Return `getVisitSummary(...)` read inside the same transaction.
4. Create `visits.validation.js` with `createVisitValidation` (`patient_id` int >= 1, `reason` trimmed 2 to 255), `visits.controller.js` with `createVisitController` (201, then `emitEvent('visit:created', { visit })`), and `visits.routes.js` with `router.post('/', authenticate, authorize('reception'), createVisitValidation, createVisitController)`.
5. Mount: `router.use('/visits', visitsRoutes)` in `src/api/routes.js`.
6. Add `Backend/tests/visits.create.test.js`, including a concurrency test (see criteria).

## 3. Logic & Git Instructions

### Logic Steps

1. **Validate** the body and check the patient exists.
2. **Compute** today's date in the clinic time zone.
3. **Number** the visit inside a transaction: next number = highest today + 1. Cancelled visits keep their numbers; numbers are never reused.
4. **Retry** on duplicate-key or deadlock errors, at most 8 times.
5. **Commit**, then emit `visit:created`.

### Acceptance Criteria

- [ ] The first visit of the day gets `queue_number: 1`, the next `2`, and so on
- [ ] 10 simultaneous requests produce 10 distinct, gapless numbers and no 500 errors
- [ ] A visit created at 21:30 UTC (00:30 the next day in Addis Ababa) gets `visit_date` of the Addis Ababa date and number 1
- [ ] Cancelled visits do not free their number
- [ ] Unknown `patient_id` returns 404; `reason` of 1 character returns 400
- [ ] Doctor token returns 403
- [ ] The `visit:created` event is received by a connected doctor client, and only after the response status is decided by a committed insert
- [ ] The event payload and the response contain no medical data
- [ ] `todayInClinicTz` has unit tests for the midnight boundary

### Git Workflow

```bash
git checkout milestone/M1-patients-and-queue   # first task of the milestone: git checkout -b milestone/M1-patients-and-queue main
# Make your changes
git add .
git commit -m "[T-14] Create a visit"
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
    A["Client Request POST /api/visits"] --> B["authenticate, authorize reception"]
    B -- Rejected --> C["Return 401 or 403"]
    B -- OK --> D["Validate patient_id and reason"]
    D -- Invalid --> E["Return 400"]
    D -- Valid --> F["Patient exists?"]
    F -- No --> G["Return 404"]
    F -- Yes --> H["Transaction: next number = MAX + 1 FOR UPDATE, INSERT"]
    H -- Duplicate or deadlock --> I{"Attempts left?"}
    I -- Yes --> H
    I -- No --> J["Return 500"]
    H -- Committed --> K["Emit visit:created"]
    K --> L["Return 201 with visit"]
```

## 5. Open Questions (delete the section if empty)

- Should registering a patient who already has an active visit today (waiting, called, in consultation or skipped) be blocked with a 409? The SRS does not say. This task allows it, because a patient may return the same day.
