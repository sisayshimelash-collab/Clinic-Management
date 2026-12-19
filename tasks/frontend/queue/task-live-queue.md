# Task: Socket client and live queue hook

**Task ID**: `T-20`
**Depends on**: `T-13`, `T-15`, `T-08`
**Visual reference**: `design.html` in the project root (approved). Open it in a browser and use the screen named below. Do not describe the visuals in prose; match the reference.

## 1. Hook Overview

A socket client and the `useQueue` hook that both the reception and doctor pages use. It loads today's queue from the server, keeps it up to date from Socket.IO events, reloads everything after a reconnect, and tells the page whether the connection is alive. It has no screen of its own.

- **Paths**: `/Frontend/src/services/core/socket.client.js`, `/Frontend/src/services/visits/visits.service.js`, `/Frontend/src/hooks/useQueue.js`
- **Reference**: the red "Connection lost" banner in `design.html` (reception screen and the States screen) and the green "Live" chip in the top bar.

## 2. UI States

| State | `design.html` reference | Behaviour |
|-------|-------------------------|-----------|
| Loading | States screen (Loading) | `loading: true` until the first `getToday()` finishes. |
| Loaded | any queue screen | `visits` sorted by `queue_number`; `connected: true`. |
| Error | States screen (Error with retry) | `error` holds the message; `reload()` retries. |
| Offline | States screen (connection banner) | `connected: false`; the page renders `ConnectionBanner` and disables its action buttons (NFR-05). |

## 3. Component Hierarchy

```mermaid
flowchart TD
    A["Page"] --> B["useQueue({ onCalled })"]
    B --> C["visits.service getToday()"]
    B --> D["socket.client getSocket()"]
    D --> E["visit:created / called / notified / updated"]
    E --> F["upsert event.visit into state"]
    D --> G["connect (also after reconnect)"]
    G --> C
    D --> H["disconnect / connect_error"]
    H --> I["connected = false"]
    B --> J["Clinic-date timer: reload at midnight"]
```

## 4. API Integrations

Uses `src/services/visits/visits.service.js` (created here; later tasks add functions):

- `getToday()` -> `GET /api/visits/today`, returns `{ date, visits }`.

Socket events (see T-13): `visit:created`, `visit:called`, `visit:notified`, `visit:updated`, each with `{ visit }`.

## 5. Detailed Logic

1. **`socket.client.js`**: `getSocket()` creates one shared `io(VITE_API_URL, { auth: { token }, reconnection: true })` using the token from storage, and returns it on later calls. `disconnectSocket()` closes and forgets it. If the server answers `connect_error` with `unauthorized`, call `logout()` (token expired). Call `disconnectSocket()` from `AuthContext.logout()`.
2. **State** in `useQueue`: `visits` (array kept sorted by `queue_number`), `date`, `loading`, `error`, `connected`.
3. **Initial load**: on mount call `getToday()`; use an `ignore` flag so an unmounted component never sets state.
4. **Events**: on each of the four events, upsert `payload.visit` by `id`. On `visit:called`, also call `onCalled(visit)` (used by reception for the alert sound). Events never run `onCalled` for the initial load.
5. **Reconnect (NFR-04)**: on every `connect` event after the first, call `getToday()` again and replace the whole list, so missed events never leave stale data. Set `connected: true` on `connect`, `false` on `disconnect` and `connect_error`.
6. **Midnight**: every 60 seconds compare the current date in `VITE_APP_TIMEZONE` (`Intl.DateTimeFormat('en-CA', { timeZone })`) with `date`; if it changed, reload. Clear the interval on unmount.
7. **Cleanup**: remove every listener with `socket.off(...)` in the effect cleanup; do not close the shared socket there.
8. **`reload()`** is returned for retry buttons.
9. **Not shown as successful early (NFR-05)**: the hook never edits `visits` optimistically; state changes only from server responses or events. Pages that call an action may `upsert(visit)` (also returned by the hook) with the visit from the response.
10. **Tests**: `useQueue.test.jsx` with a mocked socket and service: initial load, event upsert keeps the order, reconnect reloads, `onCalled` fires only for `visit:called`.

## 6. Acceptance Criteria

- [ ] Opening a page that uses the hook loads today's queue once, with `loading` true then false
- [ ] A `visit:called` event updates the visit in place without a page refresh, in under 2 seconds on the clinic network (NFR-01)
- [ ] Turning the Wi-Fi off sets `connected` to false; turning it on reloads the full queue (NFR-04)
- [ ] After a browser refresh, a visit that is `called` with `notified_at: null` is present in `visits`
- [ ] `onCalled` is not called on the initial load or on `visit:updated`
- [ ] Unmounting the page leaves no socket listeners and no intervals behind
- [ ] Logging out disconnects the socket
- [ ] No component other than this hook subscribes to socket events

## 7. Git Workflow & Task Checklist

```bash
git checkout milestone/M1-patients-and-queue   # first task of the milestone: git checkout -b milestone/M1-patients-and-queue main
# Make your changes
git add .
git commit -m "[T-20] Socket client and live queue hook"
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
