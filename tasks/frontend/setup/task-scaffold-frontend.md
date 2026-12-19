# Task: Scaffold frontend

**Task ID**: `T-07`
**Depends on**: none
**Visual reference**: `design.html` in the project root (approved). Open it in a browser and use the screen named below. Do not describe the visuals in prose; match the reference.

## 1. Setup Overview

Set up the React app: Vite, React 18, React Router, Tailwind CSS (design tokens from `design.html`), an Axios client that sends the token and handles 401, and an `AuthContext`. After this task `npm run dev` shows placeholder pages for `/login`, `/reception` and `/doctor`. Real pages replace the placeholders in later tasks.

- **Path**: `/Frontend/` (project root of the web app)
- **Language**: plain JavaScript with `.jsx` files. No TypeScript, no CSS modules.
- **Styles**: Tailwind utility classes only; `src/index.css` holds the Tailwind directives and the print rules added in T-21.

## 2. UI States

| State | `design.html` reference | Behaviour |
|-------|-------------------------|-----------|
| Placeholder | any | Each route renders a centered heading with the page name, for example "Login (T-09)". |

## 3. Component Hierarchy

```mermaid
flowchart TD
    A["main.jsx"] --> B["BrowserRouter"]
    B --> C["AuthProvider"]
    C --> D["App.jsx route map"]
    D --> E["/login (public) PagePlaceholder"]
    D --> F["/reception (protected) PagePlaceholder"]
    D --> G["/doctor (protected) PagePlaceholder"]
    D --> H["* redirect to /"]
```

## 4. API Integrations

No endpoint is called in this task. It prepares `src/services/core/api.client.js` for the services written later.

## 5. Detailed Logic

1. **Create the project** in `Frontend/` with these files and no others:
   - `package.json`: React 18, `react-dom`, `react-router-dom@6`, `axios`, `socket.io-client`; dev: `vite@5`, `@vitejs/plugin-react`, `tailwindcss@3`, `postcss`, `autoprefixer`, `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`. Scripts: `dev`, `build`, `preview`, `test` (`vitest run`).
   - `index.html`: title "Clinic Queue", `<link>` to the Inter font (weights 400 to 800), `<div id="root">`, `<script type="module" src="/src/main.jsx">`.
   - `vite.config.js`: React plugin, `server.port: 5173`, Vitest config with `environment: 'jsdom'`.
   - `postcss.config.js` and `tailwind.config.js` with `content: ['./index.html', './src/**/*.{js,jsx}']` and this theme extension copied from `design.html`:
     ```js
     colors: { brand: { 50:'#f4f1ff',100:'#e7e0ff',200:'#d2c6ff',500:'#6c4cf7',600:'#5b3bf5',700:'#4a2bdb',800:'#3b22b0' }, title: '#7a05e6' },
     fontFamily: { sans: ['Inter','system-ui','sans-serif'] },
     boxShadow: { card:'0 1px 2px rgba(16,24,40,.04), 0 1px 3px rgba(16,24,40,.06)', lift:'0 10px 30px -10px rgba(91,59,245,.35)' }
     ```
   - `.env.example`: `VITE_API_URL=http://localhost:5000` and `VITE_APP_TIMEZONE=Africa/Addis_Ababa`.
2. **`src/index.css`**: `@tailwind base; @tailwind components; @tailwind utilities;` and `body { @apply bg-slate-50 text-slate-800 antialiased; }`.
3. **`src/lib/storage.js`**: `loadAuth()`, `saveAuth({ token, user })`, `clearAuth()` using `localStorage` key `clinic.auth` (JSON). `loadAuth` returns `null` for missing or corrupt data.
4. **`src/lib/patient.js`**: `formatAge(patient)` returns `"34 y"`: if `birth_date` exists compute whole years from it; otherwise show `age` exactly as recorded; if neither, `"—"`. `initials(name)` returns up to two capital letters. `formatSex(sex)` returns `F`, `M` or `—`.
5. **`src/lib/roles.js`**: `homePathFor(role)` returns `/reception` or `/doctor`.
6. **`src/services/core/api.client.js`**:
   - `axios.create({ baseURL: VITE_API_URL + '/api' })`.
   - Request interceptor: add `Authorization: Bearer <token>` from `loadAuth()`.
   - Response interceptor: on success return the response; on error throw `ApiError { status, message, errors }` built from the server envelope (`message`, `errors`), or `status: 0` and message "Cannot reach the server." when there is no response. On status 401 from any URL except `/auth/login`: call `clearAuth()` and `window.location.assign('/login')`.
   - Export `api` and `ApiError`.
7. **`src/contexts/AuthContext.jsx`**: `AuthProvider` keeps `{ token, user }` initialised from `loadAuth()`; exposes `user`, `token`, `isAuthenticated`, `login(authData)` (saves and sets state), `logout()` (clears state and storage). Export `useAuth()`.
8. **`src/main.jsx`** and **`src/App.jsx`** as in the hierarchy above. Comment each route "public" or "protected". The placeholder is `src/components/PagePlaceholder/PagePlaceholder.jsx`.
9. Add `src/lib/patient.test.js` for `formatAge` and `initials`.

## 6. Acceptance Criteria

- [ ] `npm install && npm run dev` starts on port 5173 with no warnings
- [ ] `/login`, `/reception`, `/doctor` show placeholders; an unknown path redirects to `/`
- [ ] A Tailwind class such as `bg-brand-600` renders the brand purple; the page font is Inter
- [ ] `formatAge({ birth_date: null, age: 34 })` returns `34 y` and is not recalculated over time
- [ ] `formatAge` with a birth date 10 years and 2 months ago returns `10 y`
- [ ] A 401 response from any endpoint other than login clears stored auth and sends the browser to `/login`
- [ ] A network failure produces an `ApiError` with `status: 0` and the message "Cannot reach the server."
- [ ] The token is read only from storage by the interceptor; no component reads `localStorage` directly
- [ ] `npm test` passes

## 7. Git Workflow & Task Checklist

```bash
git checkout milestone/M0-foundation   # first task of the milestone: git checkout -b milestone/M0-foundation main
# Make your changes
git add .
git commit -m "[T-07] Scaffold frontend"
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
