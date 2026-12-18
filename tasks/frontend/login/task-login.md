# Task: Login Page

**Task ID**: `T-07`
**Depends on**: `T-04`, `T-05`, `T-06`, `T-48`
**Visual reference**: `design.html` in the project root (approved). Open it in a browser and use the screen named below. Do not describe the visuals in prose; match the reference.

## 1. Page Overview

Users sign in with a username and password and land on the screen for their role. This task also adds logout wiring, the protected-route guard and the role guard used by every other page.

- **Path**: `/Frontend/src/pages/Login/Login.jsx`
- **Route**: `/login` (Public)
- **Reference**: screen **1. Login** in `design.html` (split layout, error alert above the form).

## 2. UI States

| State | `design.html` reference | Behaviour |
|-------|-------------------------|-----------|
| Default | 1. Login | Empty fields, "Sign in" enabled. |
| Validation | 1. Login | Empty username or password shows "Enter your username." / "Enter your password." under the field; no request is sent. |
| Submitting | 1. Login | Button disabled and labelled "Signing in…"; inputs disabled. |
| Error | 1. Login (red alert) | Server message shown in the alert (`Wrong username or password.`); the password field is cleared and focused. |
| Network error | 1. Login (red alert) | "Cannot reach the server." |

## 3. Component Hierarchy

```mermaid
flowchart TD
    A["Login (Page)"] --> B["Brand panel (hidden under 1024 px)"]
    A --> C["LoginForm"]
    C --> D["Alert (error)"]
    C --> E["Username and password inputs"]
    C --> F["Sign in button"]
    G["ProtectedRoute roles=[...]"] --> H{"Authenticated?"}
    H -- No --> I["Navigate to /login"]
    H -- Yes --> J{"Role allowed?"}
    J -- No --> K["Navigate to own home"]
    J -- Yes --> L["Render children"]
```

## 4. API Integrations

Uses `src/services/auth/auth.service.js`:

- `login(username, password)` -> `POST /api/auth/login`, returns `{ token, user }`.

## 5. Detailed Logic

1. **Service**: create `src/services/auth/auth.service.js` with `login`. Pages never call Axios.
2. **Form handling**: controlled inputs; trim the username; validate on submit; on success call `auth.login(data)` from `useAuth()` and `navigate(homePathFor(user.role), { replace: true })`.
3. **Redirect when signed in**: if `isAuthenticated`, `/login` immediately navigates to the user's home.
4. **`ProtectedRoute`**: create `src/components/ProtectedRoute/ProtectedRoute.jsx` with prop `roles`. Not authenticated: `<Navigate to="/login" replace />`. Wrong role: navigate to `homePathFor(user.role)`. This is for convenience only; the backend enforces roles (FR-03).
5. **Route map**: in `App.jsx` replace the three placeholders: `/login` -> `Login`; `/reception` -> `ProtectedRoute roles={['reception']}` (still a placeholder page until T-19); `/doctor` -> `ProtectedRoute roles={['doctor']}` (placeholder until T-21); `/` -> redirect to the user's home or `/login`.
6. **Logout**: the sidebar logout button (T-48) calls `logout()`; the socket disconnect is added in T-18.
7. **Accessibility**: labels tied to inputs, error alert has `role="alert"`, Enter submits.
8. **Test**: `Login.test.jsx` mocks `auth.service` and checks success navigation, error display and no request on empty fields.

## 6. Acceptance Criteria

- [ ] Signing in as `reception1` opens `/reception`; as `doctor1` opens `/doctor` (FR-02)
- [ ] Wrong credentials show "Wrong username or password." in the red alert and keep the user on `/login`
- [ ] Empty fields show validation messages and send no request
- [ ] The button is disabled and reads "Signing in…" while the request is in flight
- [ ] Visiting `/doctor` while signed in as reception redirects to `/reception`, and the reverse
- [ ] Visiting `/reception` while signed out redirects to `/login`
- [ ] Refreshing the page keeps the user signed in; logging out clears storage and returns to `/login` (FR-04)
- [ ] After the token expires, the first API call returns 401 and the user is sent to `/login`
- [ ] Layout works at 375 px and 1280 px widths

## 7. Git Workflow & Task Checklist

```bash
git checkout milestone/M0-foundation   # first task of the milestone: git checkout -b milestone/M0-foundation main
# Make your changes
git add .
git commit -m "[T-07] Login Page"
# Push and open the milestone PR only when every task of the milestone is committed
```

```markdown
- [ ] Code compiles with no errors (`npm run dev` starts cleanly)
- [ ] No console errors or warnings in the browser
- [ ] All UI states match the `design.html` reference
- [ ] All acceptance criteria from the task are met
- [ ] Files match the exact paths listed in the task
- [ ] Effects clean up after themselves (listeners, timers, object URLs)
```
