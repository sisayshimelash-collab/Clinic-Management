# PROJECT_BLUEPRINT.md — Reference for Agents

> **Purpose**: This file tells an agent how to structure a new project and how to write its requirements.
> It describes the folder layout, the README, `MASTER_TASK_LIST.md`, backend task files, frontend task files and the Git/PR rules.
> Copy the structure and replace the placeholders `<like-this>`. Keep every section heading and its order, because other agents and humans rely on that consistency.
>
> **Rules for the agent**
> 1. Do not write code before the task files exist and the user has approved them.
> 2. One task = one file = one commit. One milestone = one branch = one PR.
> 3. Every task must be testable, with exact paths, exact endpoints and exact response shapes.
> 4. Do not invent features. If something is unclear, add it under "Open Questions" in the task and ask the user.
> 5. Treat `.env.example` and the task files as the source of truth. Link to them from the README instead of duplicating their values.

---

## 1. Repository Layout

```
<project-name>/
├── README.md                    # Overview, setup, structure, endpoint index (short)
├── PROJECT_BLUEPRINT.md         # This file (optional once the project is scaffolded)
├── .gitignore                   # node_modules, .env, uploads, .DS_Store, *.zip, *.tar.gz
│
├── docs/                        # (recommended) long-form docs, kept out of the README
│   ├── architecture.md          # Data flow, key decisions and why (1-2 pages)
│   └── api.md                   # Request/response reference (or openapi.yaml)
│
├── tasks/                       # Requirements. Written BEFORE code.
│   ├── MASTER_TASK_LIST.md      # Index of every task by milestone
│   ├── backend/
│   │   └── <feature>/<task-name>.md        # e.g. auth/login.md
│   └── frontend/
│       └── <page>/
│           ├── task-<page>.md              # e.g. dashboard/task-dashboard.md
│           └── <page>-<state>.png          # UI screenshots/mockups per state
│
├── Backend/
│   ├── index.js                 # App entry: middleware, /health, /api, DB check, listen
│   ├── package.json
│   ├── .env.example             # Every env var, with comments. Never commit .env
│   ├── db/
│   │   ├── config.js            # Connection pool
│   │   └── schema.sql           # Full schema, runnable from scratch
│   └── src/
│       ├── api/
│       │   ├── routes.js        # Mounts each feature router under /api/<feature>
│       │   └── <feature>/
│       │       ├── routes/<feature>.routes.js
│       │       ├── controller/<feature>.controller.js   # HTTP only: read req, call service, send res
│       │       ├── service/<feature>.service.js         # Business logic + DB queries
│       │       └── validations/<feature>.validation.js  # Input rules (express-validator or similar)
│       ├── middleware/          # authentication, error-handler, validation-handler
│       ├── utils/               # Pure helpers, plus errors/ (custom error classes)
│       └── lib/                 # (recommended) code shared by 2+ features, e.g. embeddings
│
└── Frontend/
    ├── index.html
    ├── package.json
    ├── vite.config.js
    └── src/
        ├── main.jsx
        ├── App.jsx              # The route map. Comment which routes are public/protected
        ├── index.css            # Global styles and CSS variables
        ├── components/          # Reusable UI (lowercase folder name)
        │   └── <Component>/<Component>.jsx + <Component>.module.css
        ├── pages/
        │   └── <Page>/<Page>.jsx + <Page>.module.css
        ├── contexts/            # Global state, e.g. AuthContext
        ├── services/
        │   ├── core/api.client.js      # Axios instance and interceptors (token, 401 handling)
        │   └── <feature>/<feature>.service.js   # One function per endpoint
        ├── styles/              # Shared CSS modules (loading, empty and error states)
        └── lib/                 # Small utilities
```

**Conventions**
- Naming: backend files are `<feature>.<role>.js`. Frontend components and pages are `PascalCase`, and each lives in its own folder with a co-located `.module.css`.
- Layering (backend): `route → validation → controller → service → db`. Controllers never contain SQL. Services never touch `req` or `res`.
- Layering (frontend): `page → service → api.client`. Pages never call axios directly.
- A feature is added by creating the same four backend files and one frontend service. Do not invent new patterns.
- Unit tests live next to the code or in `Backend/tests/`, named `*.test.js`.

---

## 2. README.md Template

Keep it short and scannable (about 150 lines). Anything longer goes in `docs/`.

```markdown
# <Project Name>

<One or two sentences: what it is and who it is for.>

**Team / Batch:** <name>  
**Task docs:** see `/tasks` (start with `tasks/MASTER_TASK_LIST.md`)

## Overview
<Short paragraph, then a list of milestones, one line each.>

## Milestones
### Milestone 1: <Name> (status)
**Backend:** <3–6 bullets>
**Frontend:** <3–6 bullets>
**Key features:** <3–5 bullets>
(Repeat for each milestone.)

## Tech Stack
**Frontend:** ... **Backend:** ... **Database:** ... **External services:** ...

## Getting Started
### Prerequisites
<Runtime and tool versions.>
### Installation
<Numbered shell steps: clone, backend setup, DB setup, frontend setup, run both.>
### Environment Variables
See `Backend/.env.example` (the source of truth). Mention only the required keys here
and where to get API keys.

## Project Structure
<Trimmed tree from section 1, with a one-line comment on each folder.>

## Key API Endpoints
<One code block per milestone: `METHOD /path   # one-line purpose`>
Full request/response shapes are in `tasks/backend/` and `docs/api.md`.

## Technical Highlights
<Optional: 1–3 short sections with a small flow diagram for the hardest features.>

## Development Guidelines
- Git workflow (branch naming, commit prefixes, see section 7)
- Code review checklist (see section 7)

## Common Issues & Solutions
<Symptom in bold → 1–3 fix lines. Include real errors the team has hit.>

## Team & Roles
<Name — role. No placeholders left in.>

## License
<Actual license, or "Educational project".>
```

---

## 3. `tasks/MASTER_TASK_LIST.md` Template

The master list is an index. It points to the detailed files and does not duplicate them.

```markdown
# Master Task List: <Project Name>

This document gives a milestone-by-milestone breakdown of all frontend and backend tasks.
Each task links to its detailed file.

---

## Milestone <N>: <Name>

_<One sentence on what this milestone delivers.>_

### Backend Tasks

- **Task Name**: <Verb + Object> (`T-<NN>`)
  - **Description**: Implement `<METHOD> <path>` to <what it does, in one sentence>.
  - **Reference**: `/<feature>/<task-file>.md`

### Frontend Tasks

- **Task Name**: <Page or Component Name> (`T-<NN>`)
  - **Description**: Build the `<route>` page to <what the user can do>.
  - **Reference**: `/<page>/task-<page>.md`

---
(Repeat for each milestone.)
```

**Rules**
- Task IDs are `T-<NN>`, unique and stable once assigned. Do not renumber them.
- A task that has no detailed file (for example a small layout shell) still gets a full description, with an exact file list in the description.
- Order tasks by dependency inside each milestone: schema and auth first, features next, UI last.
- A task must be small enough for one commit and one working session.

---

## 4. Backend Task File Template

Location: `tasks/backend/<feature>/<task-name>.md`. Use these four sections in this order.

````markdown
# Task: <Verb + Object>

**Endpoint**: `<METHOD> /api/<path>`

## 1. API Documentation

- **Method**: `<METHOD>`
- **URL**: `/api/<path>`
- **Access**: Public | Protected (Requires Bearer Token)
- **Content-Type**: `application/json` | `multipart/form-data`
- **Request Body / Query / Params**:
  ```json
  {
    "field": "type (rules, required|optional)"
  }
  ```
- **Response (<status> <Name>)**:
  ```json
  {
    "success": true,
    "message": "<message>",
    "data": {}
  }
  ```
- **Error Responses**:
  | Status | When | Body `message` |
  |--------|------|----------------|
  | 400 | Validation fails | "<message>" |
  | 401 | Missing/invalid token | "<message>" |
  | 404 | Resource not found or not owned by user | "<message>" |

## 2. Instructions

Numbered, file-by-file steps. Name the exact files and functions to create or modify.

1. Add `<name>Validation` in `<feature>.validation.js` to ...
2. Implement `<name>Controller` in `<feature>.controller.js` to ...
3. In `<feature>.service.js`, write `<name>Service`:
   - <sub-step>
   - <sub-step>
4. Register the route in `<feature>.routes.js` (with the auth middleware if Protected).

## 3. Logic & Git Instructions

### Logic Steps

1. **<Step name>**: <What happens, which error is thrown, which table is touched.>
2. **<Step name>**: ...

### Acceptance Criteria

- [ ] <Observable, testable statement, e.g. "Returns 401 for a wrong password">
- [ ] <e.g. "Password hash is never returned in any response">
- [ ] <e.g. "A user cannot read another user's data (returns 404)">

### Git Workflow

```bash
git checkout milestone/M<N>-<short-name>   # first task of a milestone: git checkout -b milestone/M<N>-<short-name> main
# Make your changes
git add .
git commit -m "[T-<NN>] <Imperative summary>"
# Push and open the milestone PR only when every task of the milestone is committed
```

### Task Checklist (tick before committing; list them in the milestone PR description)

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
    A["Client Request <METHOD> /api/<path>"] --> B["Validate Inputs"]
    B -- Invalid --> C["Return 400 Bad Request"]
    B -- Valid --> D["<Main step>"]
    D -- Failure --> E["Return <4xx>"]
    D -- Success --> F["Return <2xx> with data"]
```

## 5. Open Questions (delete the section if empty)

- <Anything ambiguous the agent must ask the user before implementing.>
````

**Rules**
- Show the real JSON shape, including a sample value for each field.
- Keep the response envelope the same across all endpoints (`success`, `message`, `data` or a named key).
- Reference only the `Access`, `ownership` and `status` rules that actually apply.
- The diagram must match the Logic Steps one to one.

---

## 5. Frontend Task File Template

Location: `tasks/frontend/<page>/task-<page>.md`, alongside the screenshots.

````markdown
# Task: <Page Name> Page

## 1. Page Overview

<2–3 sentences: what the user can do here.>

- **Path**: `/Frontend/src/pages/<Page>/<Page>.jsx`
- **Route**: `/<route>` (Public | Protected)
- **Styles**: `<Page>.module.css`

## 2. UI States (screenshots in this folder)

| State | Screenshot | Behaviour |
|-------|-----------|-----------|
| Default | `<page>-page.png` | <what is shown> |
| Loading | `<page>-loading.png` | <skeleton/spinner, disabled controls> |
| Empty | `<page>-empty.png` | <message + call to action> |
| Error | `<page>-error.png` | <message + retry> |
| Submitting / Success | `<page>-submitting.png`, `<page>-success.png` | ... |

(List only the states that apply. Every page needs at least loading, empty and error.)

## 3. Component Hierarchy

```mermaid
flowchart TD
    A["<Page> (Page)"] --> B["<Child component>"]
    B --> C["<Grandchild>"]
    A --> D{"<condition> ?"}
    D -- Yes --> E["<View A>"]
    D -- No --> F["<View B>"]
```

## 4. API Integrations

Uses `<feature>.service.js`:

- `<functionName>(args)` -> `<METHOD> /api/<path>`

## 5. Detailed Logic

1. **<Concern, e.g. Data loading>**:
   - <Fetch on mount, which state variables are used.>
2. **<Concern, e.g. Form handling>**:
   - <Validation rules, disabled states, error messages.>
3. **<Concern, e.g. Cleanup>**:
   - <Abort requests, clear timers, revoke object URLs.>

## 6. Acceptance Criteria

- [ ] <e.g. "Loading, empty and error states each render as in the screenshots">
- [ ] <e.g. "Submit button is disabled while the request is in flight">
- [ ] <e.g. "Unauthenticated users are redirected to /auth">
- [ ] <e.g. "Layout works at 375px and 1280px widths">

## 7. Git Workflow & Task Checklist

```bash
git checkout milestone/M<N>-<short-name>   # first task of a milestone: git checkout -b milestone/M<N>-<short-name> main
# Make your changes
git add .
git commit -m "[T-<NN>] Implement <Page> page"
# Push and open the milestone PR only when every task of the milestone is committed
```

```markdown
- [ ] Code compiles with no errors (`npm run dev` starts cleanly)
- [ ] No console errors or warnings in the browser
- [ ] All UI states match the screenshots
- [ ] All acceptance criteria from the task are met
- [ ] Files match the exact paths listed in the task
- [ ] Effects clean up after themselves (listeners, timers, object URLs)
```
````

**Rules**
- A frontend task depends on backend tasks. Name them with their `T-<NN>` IDs.
- Never describe the visual design in prose when a screenshot exists. Point to the image.
- Name the exact service function for each API call. Pages must not call axios directly.

---

## 6. Screenshot / Mockup Naming

- Location: the same folder as the task file.
- Pattern: `<page>-<state>.png`, in lowercase kebab-case.
- Standard states: `page`, `loading`, `empty`, `error`, `submitting`, `success`, `validation`.

---

## 7. Git & Review Conventions

- **Branch**: one per milestone, `milestone/M<N>-<short-name>` (for example `milestone/M1-patients-and-queue`). Fixes after merge: `fix/<short-name>`.
- **Commit**: one per task, `[T-<NN>] <Imperative summary>`. Without a task: `[FE]`, `[BE]`, `[DB]`, `[FIX]`, `[DOCS]` or `[TEST]`. Every task commit must leave `npm test` passing and `npm run dev` starting, so any commit can be checked out or reverted on its own. Commit tasks in dependency order.
- **One PR per milestone**, targeting `main`, opened when all of the milestone's tasks are committed. The description lists each task (`T-<NN>`) with its checklist ticked. Merge with a merge commit or rebase, **not squash**, so the per-task commits stay in `main`. If a milestone grows too large to review (about 15 tasks or more), split it into a backend branch and a frontend branch, `milestone/M<N>a-...` and `milestone/M<N>b-...`.
- **Never commit**: `.env`, `node_modules`, uploads, `.DS_Store`, archives (`.zip`, `.tar.gz`).
- **Review checklist**:
  - [ ] Follows the task specification and the folder layout
  - [ ] Error handling is implemented and status codes match the task
  - [ ] Loading, empty and error states exist (frontend)
  - [ ] Cleanup in effects (frontend)
  - [ ] Inputs are validated and ownership checks are in place (backend)
  - [ ] No `console.log` or secrets in the diff

---

## 8. Agent Workflow for a New Project

1. **Clarify**: Ask the user for the goal, users, milestones and tech stack. List open questions.
2. **Scaffold**: Create the folder tree from section 1 (empty folders get a `.gitkeep`) and `.env.example`.
3. **Write `MASTER_TASK_LIST.md`** (section 3) and get approval.
4. **Write each task file** (sections 4 and 5), schema and auth first. Get approval before any implementation.
5. **Write the README** (section 2) once the milestones are fixed. Link to `.env.example` and the task files.
6. **Implement task by task**: one commit per task on the milestone's branch, ticking the acceptance criteria as you go. Open one PR when the milestone is complete.
7. **Keep docs in sync**: when behaviour changes, update the task file, the README endpoint index and `.env.example` in the same PR.

## 9. Quality Bar for Any Task File

A task is ready to implement only when:
- A developer who has never seen the project can implement it from this file alone.
- Every file path, function name, endpoint and JSON shape is explicit.
- Every acceptance criterion can be checked as pass or fail.
- Error cases and permission rules (who may call this, whose data) are stated.
- Its dependencies (other `T-<NN>` tasks) are named.
- No placeholders such as `TBD` or `[Team members]` remain.
