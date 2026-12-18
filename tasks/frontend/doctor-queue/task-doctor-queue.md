# Task: Doctor Queue Page

**Task ID**: `T-21`
**Depends on**: `T-13`, `T-14`, `T-15`, `T-18`, `T-48`, `T-07`
**Visual reference**: `design.html` in the project root (approved). Open it in a browser and use the screen named below. Do not describe the visuals in prose; match the reference.

## 1. Page Overview

The doctor runs the queue: calls the next patient, starts and completes the consultation, skips or recalls, and sees who is waiting and whether reception has notified the patient.

- **Path**: `/Frontend/src/pages/Doctor/Doctor.jsx` with `components/CurrentPatientCard`, `WaitingList` and `SkippedList` in the same folder
- **Route**: `/doctor` (Protected, role `doctor`)
- **Reference**: screen **3. Doctor** in `design.html` (hero "Now serving", tiles, Quick Actions, Current patient card with stepper, Waiting list, Skipped list).
- **Not built here**: the allergy warning and the "Open profile" button (T-25, T-26); the profile route does not exist yet.

## 2. UI States

| State | `design.html` reference | Behaviour |
|-------|-------------------------|-----------|
| Loading | States screen (Loading) | Skeletons for the hero, tiles and lists. |
| Idle (nobody active) | 3. Doctor | Hero shows "No patient in the room" and a **Call Next** button; Current patient card shows "No current patient". |
| Called | 3. Doctor | Hero and card show the patient; stepper at step 2; buttons Start consultation, Recall, Skip; notified badge when `notified_at` is set. |
| In consultation | 3. Doctor | Stepper at step 3; the main button becomes **Complete**; Recall and Skip are hidden. |
| Nothing waiting | States screen (Empty) style | Call Next disabled with "No patients are waiting." |
| Error | States screen (Error with retry) | Retry button calls `reload()`. |
| Offline | States screen (banner) | `ConnectionBanner`; every action button disabled (NFR-05). |

## 3. Component Hierarchy

```mermaid
flowchart TD
    A["Doctor (Page)"] --> B["AppShell active=Dashboard"]
    A --> C["Hero: now serving"]
    A --> D["Overview: StatTile x4"]
    A --> E["Quick Actions"]
    A --> F["CurrentPatientCard"]
    F --> G["Stepper"]
    F --> H{"status"}
    H -- called --> I["Start, Recall, Skip"]
    H -- in_consultation --> J["Complete"]
    A --> K["WaitingList"]
    A --> L["SkippedList (Recall)"]
    A --> M["Call Next button"]
```

## 4. API Integrations

Uses `useQueue` (T-18) and `src/services/visits/visits.service.js`:

- `callNext()` -> `POST /api/visits/call-next`
- `startVisit(id)` -> `POST /api/visits/:id/start`
- `completeVisit(id)` -> `POST /api/visits/:id/complete`
- `skipVisit(id)` -> `POST /api/visits/:id/skip`
- `recallVisit(id)` -> `POST /api/visits/:id/recall`

## 5. Detailed Logic

1. **Derived data** from `visits`: `current = visits.find(v => v.status === 'called' || v.status === 'in_consultation')` (at most one); `waiting = status 'waiting'`; `skipped = status 'skipped'`; `completedCount`.
2. **Call Next** (FR-12, FR-13): enabled only when `current` is `undefined`, `waiting` is not empty, the action is not pending, and `connected`. It always calls `callNext()`; the server decides who is next. Show "Next in line: #13 Mulu Alemu" using the first waiting visit.
3. **Current patient buttons (FR-16)**: `called`: Start consultation (`startVisit`), Recall (`recallVisit`), Skip (`skipVisit`). `in_consultation`: Complete (`completeVisit`), no confirmation dialog and no check for notes (FR-22). Show the "Patient notified by reception at HH:MM" badge when `notified_at` exists; a recall clears it automatically because the server clears `notified_at`.
4. **Skipped list**: each skipped visit has a Recall button, enabled only when `current` is `undefined`; otherwise disabled with the title "Finish or skip the current patient first".
5. **Pending and errors**: every action sets a per-action `pending` flag that disables all action buttons; on success call `upsert(visit)` with the response and show a toast; on failure show the server `message` as an error toast. A 409 means another action changed the visit, so also call `reload()`.
6. **Hero and tiles**: "Now serving" shows queue number, name, age (`formatAge`) and sex, reason. Tiles: Waiting, Now serving (`#12` or `—`), Completed today, Skipped.
7. **Quick actions**: Call next patient (same rules as button 2), Recall a skipped patient (disabled when none or when `current` exists), Continue current patient (hidden until T-25), Find a patient (hidden until T-25). Do not render the hidden cards.
8. **Tablet (NFR-11)**: buttons at least 44 px tall; layout checked at 768 px and 1024 px.
9. **Cleanup**: nothing beyond the hook; no extra timers.
10. **Tests**: `Doctor.test.jsx` with mocked `useQueue` and services: Call Next disabled while a visit is called; Complete shows for `in_consultation`; Recall in the skipped list disabled while a patient is active.

## 6. Acceptance Criteria

- [ ] Call Next calls the lowest-numbered waiting patient and disables itself while that patient is called or in consultation (FR-12, FR-13)
- [ ] Start, Complete, Skip and Recall follow exactly the transitions in SRS section 2 (FR-16); no button appears for a transition the server would refuse
- [ ] Complete works for a visit with no notes (FR-22)
- [ ] When reception presses Patient Notified, the doctor screen shows the notified badge within 2 seconds (FR-15)
- [ ] A new visit registered at reception appears in the waiting list without a refresh (FR-11)
- [ ] Two clicks on Call Next in quick succession call only one patient
- [ ] A skipped patient can be recalled only when nobody is active
- [ ] Buttons are disabled while a request runs and while the connection is lost; nothing is shown as done before the server confirms (NFR-05)
- [ ] The page is usable on a tablet at 768 px and 1024 px (NFR-11)
- [ ] Reception token cannot open this page (redirects to `/reception`)
- [ ] Loading, empty, error and offline states render as in the States screen

## 7. Git Workflow & Task Checklist

```bash
git checkout milestone/M1-patients-and-queue   # first task of the milestone: git checkout -b milestone/M1-patients-and-queue main
# Make your changes
git add .
git commit -m "[T-21] Doctor Queue Page"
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
