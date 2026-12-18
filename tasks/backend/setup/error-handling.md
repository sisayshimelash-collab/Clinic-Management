# Task: Add error classes and response envelope

**Task ID**: `T-03`
**Endpoint**: none (shared middleware and helpers)
**Depends on**: `T-01`
**Requirements**: see the FR/NFR IDs named in `tasks/MASTER_TASK_LIST.md` and `SRS Clinic Queue Management System.md`

## 1. API Documentation

- **Method / URL**: none. This task defines the response shape every other task uses.
- **Success envelope** (any 2xx):
  ```json
  {
    "success": true,
    "message": "Visit registered.",
    "data": {}
  }
  ```
- **Error envelope** (any 4xx or 5xx):
  ```json
  {
    "success": false,
    "message": "Validation failed.",
    "errors": [
      {
        "field": "full_name",
        "message": "Full name is required."
      }
    ]
  }
  ```
  `errors` appears only for validation failures (400).
- **Error classes** (all in `src/utils/errors/`), each with a fixed status:
  | Status | When | Body `message` |
  |--------|------|----------------|
  | 400 | `BadRequestError`: validation or unusable input | message given by the thrower |
  | 401 | `UnauthorizedError`: no or invalid token, wrong login | message given by the thrower |
  | 403 | `ForbiddenError`: role not allowed | "You do not have permission to do this." |
  | 404 | `NotFoundError`: record missing, or unknown route | message given by the thrower; unknown route: "Route not found." |
  | 409 | `ConflictError`: action not allowed in the current state | message given by the thrower |
  | 500 | any other error | "Something went wrong." (details are never sent) |

## 2. Instructions

All paths are relative to `Backend/`.

1. Create `src/utils/errors/AppError.js`: `class AppError extends Error { constructor(status, message, errors) }` with `status`, `message`, optional `errors` array.
2. Create `src/utils/errors/index.js` exporting `BadRequestError` (400), `UnauthorizedError` (401), `ForbiddenError` (403, default message above), `NotFoundError` (404), `ConflictError` (409). Each extends `AppError` and takes `(message, errors?)`.
3. Create `src/utils/response.js`: `export function sendSuccess(res, { status = 200, message, data = null })` that sends the success envelope.
4. Create `src/utils/async-handler.js`: `export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)`. Every controller is wrapped in it.
5. Create `src/middleware/validation-handler.js`: `export function validate(req, res, next)` reads `validationResult(req)`; if not empty, throws `BadRequestError('Validation failed.', errors)` where each error is `{ field, message }` (first message per field).
6. Create `src/middleware/error-handler.js`:
   - `export function notFound(req, res, next)` calls `next(new NotFoundError('Route not found.'))`.
   - `export function errorHandler(err, req, res, next)`: if `err.type === 'entity.parse.failed'` respond 400 "Invalid JSON."; if `err instanceof AppError` respond with its status, message and errors; otherwise respond 500 "Something went wrong.".
   - For 500s only, log `console.error(err.name, err.message)`. Never log `req.body`, `req.query`, headers or the stack in production (`NODE_ENV=production`). This keeps medical data out of logs (NFR-08).
7. In `index.js`, register `notFound` then `errorHandler` after `app.use('/api', routes)`.
8. Add `Backend/tests/error-handling.test.js` with a small test app that has routes throwing each error class and a validation chain, and assert the status and body.

## 3. Logic & Git Instructions

### Logic Steps

1. **Throw**: services and middleware throw an `AppError` subclass with a human-readable message.
2. **Catch**: `asyncHandler` forwards rejected promises to `next`.
3. **Shape**: `errorHandler` turns every error into the error envelope; unknown errors become a generic 500.
4. **Validate**: each feature's `validations/*.js` ends with `validate`; the controller runs only if validation passed.
5. **Log**: only the error name and message of unexpected errors, never request data.

### Acceptance Criteria

- [ ] A thrown `NotFoundError('Patient not found.')` returns 404 with `{ "success": false, "message": "Patient not found." }`
- [ ] Invalid input returns 400 with `errors: [{ field, message }]`
- [ ] A request to an unknown path under `/api` returns 404 "Route not found."
- [ ] Malformed JSON in a request body returns 400 "Invalid JSON."
- [ ] An unexpected error (for example a thrown `TypeError`) returns 500 "Something went wrong." with no stack or SQL text in the body
- [ ] With `NODE_ENV=production`, the 500 log line contains no request body, query or stack
- [ ] `sendSuccess` always returns `success`, `message` and `data`

### Git Workflow

```bash
git checkout milestone/M0-foundation   # first task of the milestone: git checkout -b milestone/M0-foundation main
# Make your changes
git add .
git commit -m "[T-03] Add error classes and response envelope"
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
    A["Request"] --> B["Validation chain"]
    B -- Invalid --> C["BadRequestError 400 with errors"]
    B -- Valid --> D["Controller via asyncHandler"]
    D --> E["Service"]
    E -- Throws AppError --> F["errorHandler: status and message"]
    E -- Throws other error --> G["errorHandler: 500 generic message, log name and message only"]
    E -- OK --> H["sendSuccess: success, message, data"]
    I["Unknown route"] --> J["notFound: 404"]
```
