# Task: Log in a user

**Task ID**: `T-04`
**Endpoint**: `POST /api/auth/login`
**Depends on**: `T-02`, `T-03`
**Requirements**: see the FR/NFR IDs named in `tasks/MASTER_TASK_LIST.md` and `SRS Clinic Queue Management System.md`

## 1. API Documentation

- **Method**: `POST`
- **URL**: `/api/auth/login`
- **Access**: Public
- **Content-Type**: `application/json`
- **Request Body**:
  ```json
  {
    "username": "string (1-50 chars, trimmed, required)",
    "password": "string (1-200 chars, required)"
  }
  ```
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "message": "Logged in.",
    "data": {
      "token": "eyJhbGciOiJIUzI1NiIs...",
      "user": {
        "id": 2,
        "name": "Doctor",
        "username": "doctor1",
        "role": "doctor"
      }
    }
  }
  ```
- **Error Responses**:
  | Status | When | Body `message` |
  |--------|------|----------------|
  | 400 | `username` or `password` missing or empty | "Validation failed." (with `errors`) |
  | 401 | Unknown username **or** wrong password | "Wrong username or password." |

## 2. Instructions

1. Create `src/utils/token.js`: `signToken(user)` returns `jwt.sign({ sub: String(user.id), role: user.role, name: user.name }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN, algorithm: 'HS256' })`. (`verifyToken` is added in T-05.)
2. Create `src/api/auth/validations/auth.validation.js`: `loginValidation` = `body('username').trim().isLength({ min: 1, max: 50 })`, `body('password').isString().isLength({ min: 1, max: 200 })`, then `validate`.
3. Create `src/api/auth/service/auth.service.js` with `loginService({ username, password })`:
   - `SELECT id, name, username, password_hash, role FROM users WHERE username = ?` (parameterized).
   - Compare with `bcrypt.compare`. If no user was found, still run `bcrypt.compare` against a constant dummy hash so response time does not reveal whether the username exists.
   - On failure throw `UnauthorizedError('Wrong username or password.')`.
   - On success return `{ token: signToken(user), user: { id, name, username, role } }`.
4. Create `src/api/auth/controller/auth.controller.js`: `loginController = asyncHandler(...)` calls the service and `sendSuccess(res, { message: 'Logged in.', data })`.
5. Create `src/api/auth/routes/auth.routes.js`: `router.post('/login', loginValidation, loginController)`.
6. Mount it in `src/api/routes.js`: `router.use('/auth', authRoutes)`.
7. Add `Backend/tests/auth.login.test.js` covering success, wrong password, unknown user, missing fields.

## 3. Logic & Git Instructions

### Logic Steps

1. **Validate**: both fields present and within length.
2. **Find user**: query by username.
3. **Check password**: bcrypt compare, with a dummy compare when the user does not exist.
4. **Fail uniformly**: the same 401 message for both failure causes.
5. **Issue token**: JWT with `sub`, `role`, `name`, expiring after `JWT_EXPIRES_IN` (default `8h`).
6. **Respond**: token plus the public user fields. `password_hash` is never selected into the response.

### Acceptance Criteria

- [ ] Correct credentials for `reception1` return 200 and `user.role` is `reception`
- [ ] Correct credentials for `doctor1` return 200 and `user.role` is `doctor`
- [ ] Wrong password and unknown username both return 401 with the identical message
- [ ] Empty username or password returns 400 with a per-field `errors` list
- [ ] No response, log line or error contains `password_hash` or the plain password
- [ ] Decoding the token shows `sub`, `role`, `name`, `iat` and an `exp` 8 hours after `iat`
- [ ] The role in the token is taken from the database, never from the request body
- [ ] The SQL uses a placeholder (`?`), never string concatenation

### Git Workflow

```bash
git checkout milestone/M0-foundation   # first task of the milestone: git checkout -b milestone/M0-foundation main
# Make your changes
git add .
git commit -m "[T-04] Log in a user"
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
    A["Client Request POST /api/auth/login"] --> B["Validate username and password"]
    B -- Invalid --> C["Return 400 Bad Request"]
    B -- Valid --> D["SELECT user by username"]
    D -- Not found --> E["Dummy bcrypt compare"]
    E --> F["Return 401 Wrong username or password"]
    D -- Found --> G["bcrypt compare"]
    G -- Mismatch --> F
    G -- Match --> H["Sign JWT with sub, role, name"]
    H --> I["Return 200 with token and user"]
```
