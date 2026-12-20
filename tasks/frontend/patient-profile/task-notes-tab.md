# Task: Notes Tab with Autosave

**Task ID**: `T-29`
**Depends on**: `T-27`, `T-28`
**Visual reference**: `design.html` in the project root (approved). Open it in a browser and use the screen named below. Do not describe the visuals in prose; match the reference.

## 1. Page Overview

The doctor types symptoms, findings and advice during the consultation. The text is saved automatically and the screen always says whether it is saved (FR-20, FR-21). Notes are optional; a visit can be completed with none (FR-22).

- **Paths**: `/Frontend/src/pages/PatientProfile/NotesTab.jsx`, `SaveIndicator.jsx` in the same folder; `/Frontend/src/hooks/useAutosave.js`; service `/Frontend/src/services/medical/medical.service.js` (add `getVisitNotes`, `saveVisitNotes`)
- **Route**: inside `/doctor/patients/:id` (the Notes tab of `ProfileTabs`, T-28)
- **Reference**: tab **Notes** on screen **4. Patient profile** (the "Visit notes · today" header with the Saved indicator and the three text areas).

## 2. UI States

| State | `design.html` reference | Behaviour |
|-------|-------------------------|-----------|
| Loading | States screen (Loading) | Three skeleton text areas. |
| Editable | 4. Patient profile, Notes | Visit is `in_consultation` or `completed` and dated today: three text areas and the indicator. |
| Read-only | 4. Patient profile, Notes | An earlier visit: the same layout, text areas read-only, header "Visit notes · 02 Oct 2026". |
| Not started | States screen (Empty) style | Visit is `called`: "Start the consultation to write notes" with a **Start consultation** button. |
| No visit | States screen (Empty) | No visit selected: "No visit selected". |
| Saved | Indicator | "Saved 10:51". |
| Saving | Indicator | "Saving…". |
| Unsaved | Indicator | "Unsaved changes" while waiting for the pause in typing. |
| Failed | States screen (Error) | "Not saved" in red with a **Retry** button; the text stays on screen. |
| Offline | States screen (banner) | Indicator says "Not saved: offline". Typing is kept; saving resumes when the connection returns. |

## 3. Component Hierarchy

```mermaid
flowchart TD
    A["ProfileTabs (T-28)"] --> B["NotesTab"]
    B --> C["SaveIndicator"]
    B --> D["Symptoms, Findings, Advice text areas"]
    B --> E["useAutosave"]
    E --> F["saveVisitNotes"]
```

## 4. API Integrations

- `getVisitNotes(visitId)` -> `GET /api/visits/:id/notes` (T-27)
- `saveVisitNotes(visitId, { symptoms, findings, advice })` -> `PUT /api/visits/:id/notes`; the server replies with the saved notes and `updated_at`, which feeds the "Saved HH:MM" time (clinic time zone, `formatClockTime`).

## 5. Detailed Logic

1. **Load** the notes for the selected visit when the tab opens or the selection changes. Fill the text areas from the answer. Show the loading state meanwhile; a failed load shows the error state with Try again and does not allow typing (so a blank box can never overwrite saved notes).
2. **`useAutosave({ value, save, delay = 1500, enabled })`**:
   - Marks the state **dirty** when `value` differs from the last saved value, and starts (or restarts) a 1.5 s timer on every change.
   - When the timer fires, or on **blur** of any text area, or when the doctor switches tab, selects another visit, leaves the page, or presses a button on the page, it saves **now** (flush).
   - **One request at a time.** While a save runs, later changes only mark the state dirty; when the request ends, a new save starts with the latest text. This keeps the server's last write equal to the screen and prevents an older answer overwriting a newer one.
   - After a successful save the state is **saved** (with `updated_at`), unless the text changed meanwhile, then it is **dirty** again and saves again.
   - On failure the state is **failed**; the text is kept; **Retry** saves again at once; an automatic retry also happens after 5 s, up to 3 times, then waits for Retry. A 409 ("Notes can be written once the consultation has started") shows its message and stops retrying.
   - When the connection returns (`connected` from `useQueue`) a failed or dirty state saves at once.
3. **Leaving with unsaved text**: while the state is dirty, saving or failed, register a `beforeunload` handler that asks the browser to confirm. Remove it when everything is saved and on unmount. Switching tab or visit inside the app flushes first and, if the save fails, stays on the screen with the error.
4. **Empty is fine (FR-22)**: sending three empty strings is a normal save. Nothing in the page blocks **Complete visit** because of notes, and Complete never waits for an unsaved note without telling the doctor: if the state is dirty, the Complete button first flushes the save, then completes even if the save failed (show the "Not saved" message in the toast so nothing is lost silently).
5. **Which visits are editable**: `in_consultation` and `completed` visits dated today. Earlier visits are read-only in the interface even though the server would accept them, so history is not changed by accident.
6. **Text handling**: send the text exactly as typed (no trim). Text areas grow with content (min 3 rows) and have `maxLength={5000}` with a counter shown near the limit (from 4500).
7. **Accessibility**: each text area has a visible label; the indicator is an `aria-live="polite"` region.
8. **Privacy**: notes are kept in component state only: not in `localStorage`, the URL or the console.
9. **Cleanup**: clear the debounce and retry timers, remove `beforeunload`, ignore answers after unmount.
10. **Tests**: `useAutosave.test.jsx` (fake timers: debounce, blur flush, one request at a time, text changed during a save saves again, failure keeps the text, retry, 409 stops retrying) and `NotesTab.test.jsx` (load fills the boxes, indicator states, read-only for an old visit, "Start the consultation" for a called visit, empty save allowed, no unload prompt when saved).

## 6. Acceptance Criteria

- [ ] Typing then pausing for 1.5 s saves, and the indicator goes Unsaved, Saving…, Saved HH:MM (FR-21)
- [ ] Leaving the field saves at once; switching tab or visit never loses text
- [ ] Typing fast for 10 seconds sends far fewer requests than keystrokes, never two at the same time
- [ ] After a refresh the saved text is back in the boxes
- [ ] With the network off the text stays, the indicator says not saved, and it saves when the network returns
- [ ] A failed save keeps the text, shows Retry, and Retry works
- [ ] A visit can be completed with all three boxes empty (FR-22)
- [ ] Pressing Complete with unsaved text saves it first
- [ ] Notes of an earlier visit are shown read-only
- [ ] Closing the tab with unsaved text asks for confirmation; with everything saved it does not
- [ ] Reception cannot reach this data (the route is doctor only)

## 7. Git Workflow & Task Checklist

```bash
git checkout milestone/M2-medical-and-notes   # first task of the milestone: git checkout -b milestone/M2-medical-and-notes main
# Make your changes
git add .
git commit -m "[T-29] Notes tab with autosave"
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
