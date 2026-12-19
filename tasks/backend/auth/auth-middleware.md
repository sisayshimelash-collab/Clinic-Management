# Task: Add authentication and role middleware

**Task ID**: `T-05`
**Endpoint**: none (middleware used by every protected endpoint)
**Depends on**: `T-03`, `T-04`
**Requirements**: see the FR/NFR IDs named in `tasks/MASTER_TASK_LIST.md` and `SRS Clinic Queue Management System.md`

## 1. API Documentation

- **Method / URL**: none. The middleware is attached to routes by later tasks.
- **Request header for protected routes**: `Authorization: Bearer <token>`
- **Effect on success**: `req.user = { id, role, name }`, taken only from the verified token.
- **Error Responses**:
  | Status | When | Body `message` |
  |--------|------|----------------|
  | 401 | No `Authorization` header, or not in `Bearer <token>` form | "Authentication required." |
  | 401 | Token has a bad signature, is malformed, or has expired | "Invalid or expired token." |
  | 403 | Valid token, but the role is not allowed for the route | "You do not have permission to do this." |

## 2. Instructions

1. In `src/utils/token.js` add `verifyToken(token)`: `jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] })`; returns the payload or throws.
2. Create `src/middleware/authentication.js`: `export function authenticate(req, res, next)`:
   - Read the `Authorization` header; missing or not starting with `Bearer ` throws `UnauthorizedError('Authentication required.')`.
   - Call `verifyToken`; any error throws `UnauthorizedError('Invalid or expired token.')`.
   - Set `req.user = { id: Number(payload.sub), role: payload.role, name: payload.name }` (`sub` is a string in the token, because the JWT standard requires it).
3. Create `src/middleware/authorize.js`: `export const authorize = (...roles) => (req, res, next)` throws `ForbiddenError()` unless `roles.includes(req.user.role)`. Using it without `authenticate` before it is a programming error, so throw a plain `Error` in that case (it becomes a 500).
4. Add `Backend/tests/auth-middleware.test.js` with a test app: a route needing any role, a route for `reception` only, a route for `doctor` only. Test no header, bad token, expired token (sign one with `expiresIn: '-1s'`), wrong role, right role, and a body containing `"role": "doctor"` sent by a reception user.

## 3. Logic & Git Instructions

### Logic Steps

1. **Read** the bearer token.
2. **Verify** signature and expiry.
3. **Attach** `req.user` from the token claims only.
4. **Authorize** by comparing `req.user.role` with the route's allowed roles.

### Acceptance Criteria

- [ ] Request without a token returns 401 "Authentication required."
- [ ] Token signed with another secret returns 401 "Invalid or expired token."
- [ ] Expired token returns 401 "Invalid or expired token."
- [ ] A reception token on a doctor-only route returns 403
- [ ] A doctor token on a reception-only route returns 403
- [ ] A reception user sending `"role": "doctor"` in the body is still treated as reception (NFR-06)
- [ ] `req.user` never contains `password_hash`

### Git Workflow

```bash
git checkout milestone/M0-foundation   # first task of the milestone: git checkout -b milestone/M0-foundation main
# Make your changes
git add .
git commit -m "[T-05] Add authentication and role middleware"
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
    A["Request to protected route"] --> B{"Authorization: Bearer token?"}
    B -- No --> C["Return 401 Authentication required"]
    B -- Yes --> D["verifyToken"]
    D -- Fails --> E["Return 401 Invalid or expired token"]
    D -- OK --> F["req.user from token claims"]
    F --> G{"Role allowed?"}
    G -- No --> H["Return 403"]
    G -- Yes --> I["Continue to controller"]
```
