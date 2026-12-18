# Task: Scaffold backend

**Task ID**: `T-01`
**Endpoint**: `GET /health` (outside `/api`)
**Depends on**: none
**Requirements**: see the FR/NFR IDs named in `tasks/MASTER_TASK_LIST.md` and `SRS Clinic Queue Management System.md`

## 1. API Documentation

- **Method**: `GET`
- **URL**: `/health`
- **Access**: Public
- **Request**: none
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "message": "OK",
    "data": {
      "status": "ok",
      "database": "up"
    }
  }
  ```
- **Error Responses**:
  | Status | When | Body `message` |
  |--------|------|----------------|
  | 503 | The database does not answer `SELECT 1` | "Database unavailable" |

## 2. Instructions

All paths are relative to `Backend/`.

1. Create `package.json` with `"type": "module"` and these scripts: `dev` (`nodemon index.js`), `start` (`node index.js`), `test` (`vitest run`), `db:schema` (`node db/apply-schema.js`), `db:seed` (`node db/seed.js`).
   - Dependencies: `express@4`, `mysql2`, `dotenv`, `cors`, `helmet`, `express-validator`, `bcrypt`, `jsonwebtoken`, `socket.io`.
   - Dev dependencies: `nodemon`, `vitest`, `supertest`.
2. Create `src/utils/env.js`: load `dotenv`, read every variable listed in `.env.example`, convert numbers, and export one frozen `env` object. If a required variable is missing, print its name (never its value) and call `process.exit(1)`. Required now: `PORT`, `NODE_ENV`, `CLIENT_ORIGIN`, `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `BCRYPT_ROUNDS`, `APP_TIMEZONE`.
3. Create `db/config.js`:
   - `export const pool = mysql.createPool({ host, port, user, password, database, waitForConnections: true, connectionLimit: 10, timezone: 'Z', dateStrings: ['DATE'] })`. Timestamps are stored and returned as UTC; `DATE` columns come back as `'YYYY-MM-DD'` strings.
   - `export async function withTransaction(fn)`: get a connection, `beginTransaction`, run `fn(conn)`, `commit` and return its result; on any error `rollback` and rethrow; always `release` in `finally`.
4. Create `src/api/routes.js`: an `express.Router()` exported as default, with a comment `// Feature routers are mounted here, one line per feature`. It stays empty in this task.
5. Create `index.js`:
   - Create the Express app, then `app.use(helmet())`, `app.use(cors({ origin: env.CLIENT_ORIGIN }))`, `app.use(express.json({ limit: '1mb' }))`.
   - Register `GET /health` (runs `pool.query('SELECT 1')`) and `app.use('/api', routes)`.
   - Create the server with `http.createServer(app)` (not `app.listen`) so T-11 can attach Socket.IO to the same server.
   - Export `app` and `server`. Start listening and run the startup database check only when `env.NODE_ENV !== 'test'`, so tests can import the app without opening a port.
   - On start, run `SELECT 1`; if it fails, print `Database connection failed` (no credentials) and exit with code 1. Otherwise listen on `env.PORT` and print one line with the port.
   - Do not add a request logger. Query strings can hold patient names (NFR-08).
6. Delete the `.gitkeep` file from every folder that now holds real files; keep it only in folders that stay empty (`Backend/src/lib/`).
7. Add `Backend/tests/health.test.js` (Vitest + supertest) covering the 200 case with a mocked pool, and the 503 case when the mock rejects.

## 3. Logic & Git Instructions

### Logic Steps

1. **Load config**: `env.js` validates the environment before anything else is imported.
2. **Connect**: `index.js` pings the database once; no ping, no server.
3. **Serve**: middleware order is helmet, cors, json body, `/health`, `/api` router.
4. **Health check**: `/health` runs `SELECT 1`; success returns 200, failure returns 503 with the message "Database unavailable". No stack trace or SQL error text is sent to the client.

### Acceptance Criteria

- [ ] `npm run dev` starts cleanly and prints the listening port
- [ ] `curl localhost:5000/health` returns 200 with `database: "up"`
- [ ] With MySQL stopped, `/health` returns 503 and the server keeps running
- [ ] With MySQL unreachable at startup, the process exits with code 1 and prints no credentials
- [ ] With a variable missing from `.env`, the process exits and names only the variable
- [ ] The server is created with `http.createServer(app)` and exported (`export { app, server }`); importing `index.js` with `NODE_ENV=test` opens no port
- [ ] No request logger prints URLs or bodies

### Git Workflow

```bash
git checkout milestone/M0-foundation   # first task of the milestone: git checkout -b milestone/M0-foundation main
# Make your changes
git add .
git commit -m "[T-01] Scaffold backend"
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
    A["npm run dev"] --> B["Load and validate env"]
    B -- Missing variable --> C["Exit 1, print variable name"]
    B -- OK --> D["SELECT 1 on the pool"]
    D -- Fails --> E["Exit 1, print generic message"]
    D -- OK --> F["Listen on PORT"]
    G["GET /health"] --> H["SELECT 1"]
    H -- Fails --> I["Return 503"]
    H -- OK --> J["Return 200 with database up"]
```
