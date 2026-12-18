# Task: Add clinic info endpoint

**Task ID**: `T-47`
**Endpoint**: `GET /api/clinic`
**Depends on**: `T-05`
**Requirements**: see the FR/NFR IDs named in `tasks/MASTER_TASK_LIST.md` and `SRS Clinic Queue Management System.md`

## 1. API Documentation

- **Method**: `GET`
- **URL**: `/api/clinic`
- **Access**: Protected (Requires Bearer Token), roles `reception` and `doctor`
- **Request**: none
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "message": "Clinic info.",
    "data": {
      "clinic": {
        "name": "Clinic Name",
        "address": "Street, City",
        "phone": "+251 000 000 000"
      }
    }
  }
  ```
- **Error Responses**:
  | Status | When | Body `message` |
  |--------|------|----------------|
  | 401 | Missing or invalid token | "Authentication required." |

## 2. Instructions

1. In `src/utils/env.js` add `CLINIC_NAME`, `CLINIC_ADDRESS` and `CLINIC_PHONE` to the required variables (they are already in `.env.example`).
2. Create `src/api/clinic/service/clinic.service.js`: `getClinicService()` returns `{ name: env.CLINIC_NAME, address: env.CLINIC_ADDRESS, phone: env.CLINIC_PHONE }`. No database access.
3. Create `src/api/clinic/controller/clinic.controller.js`: `getClinicController` wrapped in `asyncHandler`, responds with `sendSuccess(res, { message: 'Clinic info.', data: { clinic } })`.
4. Create `src/api/clinic/routes/clinic.routes.js`: `router.get('/', authenticate, authorize('reception', 'doctor'), getClinicController)`.
5. Mount in `src/api/routes.js`: `router.use('/clinic', clinicRoutes)`.
6. This task has no validation file because the endpoint takes no input.
7. Add `Backend/tests/clinic.test.js`.

## 3. Logic & Git Instructions

### Logic Steps

1. **Authenticate** and check the role.
2. **Read** the three values from the environment.
3. **Return** them under `data.clinic`.

### Acceptance Criteria

- [ ] Returns the three values exactly as set in `.env`
- [ ] Returns 401 without a token
- [ ] Works for both a reception and a doctor token
- [ ] Changing `.env` and restarting the server changes the response (no values are hard-coded)

### Git Workflow

```bash
git checkout milestone/M0-foundation   # first task of the milestone: git checkout -b milestone/M0-foundation main
# Make your changes
git add .
git commit -m "[T-47] Add clinic info endpoint"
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
    A["Client Request GET /api/clinic"] --> B["authenticate"]
    B -- No token --> C["Return 401"]
    B -- OK --> D["authorize reception or doctor"]
    D -- Other role --> E["Return 403"]
    D -- OK --> F["Read CLINIC_* from env"]
    F --> G["Return 200 with clinic"]
```
