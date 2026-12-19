# Task: Socket.IO server

**Task ID**: `T-13`
**Endpoint**: Socket.IO connection on the same port, path `/socket.io`
**Depends on**: `T-01`, `T-05`
**Requirements**: see the FR/NFR IDs named in `tasks/MASTER_TASK_LIST.md` and `SRS Clinic Queue Management System.md`

## 1. API Documentation

- **Transport**: Socket.IO v4 on the same HTTP server as the API.
- **Access**: Protected. The client connects with `io(API_URL, { auth: { token } })`.
- **Events sent by the server** (the server never accepts events from clients in version 1):
  | Event | Payload | Rooms that receive it |
  |-------|---------|-----------------------|
  | `visit:created` | `{ "visit": <VisitSummary> }` | `role:reception`, `role:doctor` |
  | `visit:called` | `{ "visit": <VisitSummary> }` | `role:reception`, `role:doctor` |
  | `visit:notified` | `{ "visit": <VisitSummary> }` | `role:reception`, `role:doctor` |
  | `visit:updated` | `{ "visit": <VisitSummary> }` | `role:reception`, `role:doctor` |
- `<VisitSummary>` is defined in `T-14` (visit fields, status, timestamps, and the patient's basic details). It contains **no medical data**: no notes, prescriptions, labs, files, allergies or payments.
- **Connection errors**: a missing, invalid or expired token makes the handshake fail with the message `unauthorized` (client event `connect_error`).

## 2. Instructions

1. Create `src/realtime/socket.js`:
   - `export function initSocket(httpServer)`: create `new Server(httpServer, { cors: { origin: env.CLIENT_ORIGIN } })` and keep the instance in a module variable.
   - `io.use((socket, next) => ...)`: read `socket.handshake.auth.token`, call `verifyToken`; on error `next(new Error('unauthorized'))`; on success set `socket.data.user = { id, role, name }`.
   - On `connection`: `socket.join('role:' + role)`. Also set `setTimeout(() => socket.disconnect(true), msUntilTokenExpiry)` and clear it on `disconnect`, so a session cannot outlive its token.
   - `export function emitEvent(name, payload)`: look the name up in an `EVENT_AUDIENCE` map; throw if unknown; emit to each room in the list. When `initSocket` was not called (tests), do nothing.
   - `EVENT_AUDIENCE` for now: the four `visit:*` events, both rooms. Later milestones add `prescription:sent` and `prescription:printed`.
2. In `index.js`, call `initSocket(server)` before `server.listen`.
3. Rule for all later tasks: controllers call `emitEvent` **after** the service call has returned (the service has committed its transaction). Services never emit.
4. Add `Backend/tests/socket.test.js` with `socket.io-client`: valid token connects and receives an emitted event; no token and a bad token are refused; a `reception` client and a `doctor` client both receive `visit:updated`.
5. Add a "Real-time" section to `docs/architecture.md` listing the events and the no-medical-data rule.

## 3. Logic & Git Instructions

### Logic Steps

1. **Handshake**: verify the token; refuse on failure.
2. **Join** the room for the user's role.
3. **Emit** from controllers only, after the database commit, using the audience map.
4. **Expire**: disconnect the socket when its token expires.

### Acceptance Criteria

- [ ] A client with a valid token connects; a client with no token or a bad token gets `connect_error: unauthorized`
- [ ] `emitEvent('visit:updated', { visit })` reaches both a reception client and a doctor client
- [ ] `emitEvent('something:else', {})` throws (unknown event)
- [ ] A socket is disconnected when its token expires (test with a token that expires in 2 seconds)
- [ ] Events are emitted only from controllers; no service file imports `socket.js`
- [ ] The server ignores any event sent by a client
- [ ] CORS allows only `CLIENT_ORIGIN`

### Git Workflow

```bash
git checkout milestone/M1-patients-and-queue   # first task of the milestone: git checkout -b milestone/M1-patients-and-queue main
# Make your changes
git add .
git commit -m "[T-13] Socket.IO server"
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
    A["Client io(url, auth token)"] --> B["io.use: verify token"]
    B -- Invalid --> C["connect_error unauthorized"]
    B -- Valid --> D["Join room role:<role>, start expiry timer"]
    E["Controller after service commit"] --> F["emitEvent(name, payload)"]
    F -- Unknown name --> G["Throw error"]
    F -- Known --> H["Emit to rooms in EVENT_AUDIENCE"]
    I["Token expires"] --> J["Disconnect socket"]
```
