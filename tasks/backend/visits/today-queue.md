# Task: Get today's queue

**Task ID**: `T-15`
**Endpoint**: `GET /api/visits/today`
**Depends on**: `T-14`
**Requirements**: see the FR/NFR IDs named in `tasks/MASTER_TASK_LIST.md` and `SRS Clinic Queue Management System.md`

## 1. API Documentation

- **Method**: `GET`
- **URL**: `/api/visits/today`
- **Access**: Protected (Requires Bearer Token), roles `reception` and `doctor`
- **Request**: none
- **Response (200 OK)**: every visit of today in the clinic time zone, all statuses, ordered by `queue_number` ascending.
  ```json
  {
    "success": true,
    "message": "Today's queue.",
    "data": {
      "date": "2026-12-18",
      "visits": [
        {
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
      ]
    }
  }
  ```
- **Error Responses**:
  | Status | When | Body `message` |
  |--------|------|----------------|
  | 401 | Missing or invalid token | "Authentication required." |

## 2. Instructions

1. In `visits.service.js` add `getTodayQueueService()`: `today = todayInClinicTz()`, run `VISIT_SUMMARY_SQL + ' WHERE v.visit_date = ? ORDER BY v.queue_number ASC'`, map with `toVisitSummary`, return `{ date: today, visits }`.
2. In `visits.controller.js` add `getTodayQueueController`.
3. In `visits.routes.js` add `router.get('/today', authenticate, authorize('reception', 'doctor'), getTodayQueueController)`. Register this route **before** any `/:id` route so `today` is not read as an id.
4. This is the call every screen makes after a refresh or reconnect (NFR-04). It must contain enough to rebuild the screen: `status`, `called_at` and `notified_at` let reception see an unacknowledged call.
5. Add `Backend/tests/visits.today.test.js`.

## 3. Logic & Git Instructions

### Logic Steps

1. **Compute** today's date in `APP_TIMEZONE`.
2. **Select** all visits of that date with their patient's basic details.
3. **Return** them in queue order together with the date.

### Acceptance Criteria

- [ ] Returns only visits whose `visit_date` is today in Africa/Addis_Ababa, not yesterday's
- [ ] Includes visits of every status, including `cancelled` and `skipped`
- [ ] Ordered by `queue_number` ascending
- [ ] A called visit that has not been notified has `status: "called"` and `notified_at: null`
- [ ] Response contains no notes, medical info, prescriptions, labs, files or payments
- [ ] Both roles succeed; no token returns 401
- [ ] With 200 visits the response is under 300 ms

### Git Workflow

```bash
git checkout milestone/M1-patients-and-queue   # first task of the milestone: git checkout -b milestone/M1-patients-and-queue main
# Make your changes
git add .
git commit -m "[T-15] Get today's queue"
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
    A["Client Request GET /api/visits/today"] --> B["authenticate, authorize reception or doctor"]
    B -- Rejected --> C["Return 401 or 403"]
    B -- OK --> D["today = date in APP_TIMEZONE"]
    D --> E["SELECT visits JOIN patients WHERE visit_date = today ORDER BY queue_number"]
    E --> F["Return 200 with date and visits"]
```
