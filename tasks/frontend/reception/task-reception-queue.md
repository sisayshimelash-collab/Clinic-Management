# Task: Reception Queue and Call Alert

**Task ID**: `T-20`
**Depends on**: `T-13`, `T-16`, `T-17`, `T-18`, `T-19`, `T-46`, `T-48`
**Visual reference**: `design.html` in the project root (approved). Open it in a browser and use the screen named below. Do not describe the visuals in prose; match the reference.

## 1. Page Overview

Completes the `/reception` dashboard: greeting hero, call alert with sound and mute, stat tiles, quick actions, and today's live queue with Cancel, Patient Notified and ID card reprint. Reception sees every change the doctor makes within 2 seconds.

- **Paths**: `/Frontend/src/pages/Reception/Reception.jsx` (extended), `/Frontend/src/components/QueuePanel/QueuePanel.jsx`, `CallAlert/CallAlert.jsx`, `/Frontend/src/lib/alert-sound.js`, `/Frontend/src/hooks/useMute.js`
- **Route**: `/reception` (Protected, role `reception`)
- **Reference**: hero, call alert, Overview tiles, Quick Actions, and **Today's queue** card in `design.html`, screen **2. Reception**.
- **Not built here**: the "Collected today" tile and Payment buttons (T-30), the Print queue panel and Payments / Print queue nav items (T-34).

## 2. UI States

| State | `design.html` reference | Behaviour |
|-------|-------------------------|-----------|
| Loading | States screen (Loading) | Skeleton rows in the queue; tiles show `—`. |
| Empty | States screen (Empty queue) | "No visits yet today" with a "Register a visit" button that focuses the search box. |
| Error | States screen (Error with retry) | "Could not load the queue" and Try again (`reload()`). |
| Offline | States screen (connection banner) | `ConnectionBanner` shown; Cancel and Patient Notified disabled (NFR-05). |
| Call alert | 2. Reception (amber banner) | Pulsing dot, "Doctor is calling #12 Abebe Kebede", Patient Notified button. |
| Filter | 2. Reception (chips) | All, Waiting, Active (called + in consultation), Done (completed + skipped + cancelled). |
| Cancel confirm | `Modal` | "Cancel visit #14 Tigist Haile?" with Keep and Cancel visit buttons. |

## 3. Component Hierarchy

```mermaid
flowchart TD
    A["Reception (Page)"] --> B["AppShell with ConnectionBanner"]
    A --> C["CallAlert"]
    A --> D["Hero"]
    A --> E["Overview: StatTile x5"]
    A --> F["Quick Actions"]
    A --> G["RegistrationPanel (T-19)"]
    A --> H["QueuePanel"]
    H --> I["Filter chips"]
    H --> J["Row: Avatar, StatusPill, actions"]
    J --> K["Card -> IdCardDialog"]
    J --> L["Cancel -> confirm Modal"]
    C --> M["Patient Notified"]
```

## 4. API Integrations

Uses `useQueue` (T-18) and `src/services/visits/visits.service.js`:

- `cancelVisit(id)` -> `POST /api/visits/:id/cancel`
- `markNotified(id)` -> `POST /api/visits/:id/notified`

## 5. Detailed Logic

1. **Data**: `const { visits, loading, error, connected, reload, upsert } = useQueue({ onCalled })`. Pass `connected` to `AppShell` and `ConnectionBanner`.
2. **Call alert (FR-14, NFR-04)**: `pending = visits.find(v => v.status === 'called' && !v.notified_at)`. If `pending` exists the amber banner shows it, **including right after a refresh or reconnect** (an unacknowledged call is never lost). The banner disappears when `notified_at` is set (by this user or from the event).
3. **Sound**: `alert-sound.js` plays a two-tone beep with the Web Audio API (no audio file). `onCalled(visit)` plays it immediately; while `pending` exists and sound is on, repeat every 10 seconds; stop when the call is acknowledged or the page unmounts (clear the timer). Browsers may block audio before the first click: if the audio context is `suspended`, show a small line in the banner "Click here to enable sound" that resumes it.
4. **Mute**: `useMute()` stores the choice in `localStorage` key `clinic.muted`; the top-bar button shows "Sound on" or "Muted" (`aria-pressed`). Muting silences the beep but not the banner.
5. **Patient Notified**: `markNotified(pending.id)`, button disabled while pending; on success `upsert(visit)` and a toast; errors show the server message (409 means the doctor already changed the visit; call `reload()`).
6. **Stat tiles** (derived from `visits`, no extra endpoint): Visits today = all except `cancelled`; Waiting = `waiting`; Called / in room = `called` + `in_consultation` (hint shows the queue number and name); Completed; Skipped / cancelled. Hero text: "N patients are waiting. Next queue number: #X." where X is the highest queue number today plus 1 (or 1).
7. **Quick actions**: "Register a visit" and "Find a patient" both scroll to `#register` and focus the search box. Do not render the Payment or Print queue cards yet.
8. **Queue panel**: rows sorted by queue number, columns No., Patient (avatar, name, reason), Status (`StatusPill`), Actions. Payment column is added in T-30, so it is absent now. Actions: **Card** (opens `IdCardDialog` with the visit's patient and queue number, FR-35), **Cancel** only when `waiting` (opens the confirm modal then `cancelVisit(id)`; FR-10). Rows with `called` and no `notified_at` get the amber row background and a **Notified** action.
9. **Filters**: chips with counts; the selected chip is `aria-pressed`.
10. **Events**: all updates come from `useQueue`; do not poll.
11. **Cleanup**: sound timers and event listeners are cleared on unmount.
12. **Tests**: `CallAlert.test.jsx` (alert appears for an unnotified called visit on first render; disappears when `notified_at` is set) and `QueuePanel.test.jsx` (Cancel only on waiting rows).

## 6. Acceptance Criteria

- [ ] When the doctor presses Call Next, the amber alert and a beep appear within 2 seconds (NFR-01, FR-14)
- [ ] The beep repeats every 10 seconds until Patient Notified is pressed, and Mute silences it
- [ ] Refreshing the page while a patient is called and not yet notified still shows the alert (NFR-04)
- [ ] When the doctor recalls a patient, the alert and beep return, because `notified_at` was cleared
- [ ] Patient Notified removes the alert on reception and shows "notified" on the doctor screen (FR-15)
- [ ] Cancel appears only for waiting visits, asks for confirmation, and the row changes only after the server confirms (FR-10, NFR-05)
- [ ] The Card button reopens the ID card dialog for any visit in the list
- [ ] The queue, tiles and filters update live without a refresh when visits are created, called, started, completed or skipped (FR-11)
- [ ] Turning the network off shows the red banner and disables action buttons; turning it on reloads the queue
- [ ] Loading, empty and error states each render as in the States screen
- [ ] No timers or listeners remain after leaving the page

## 7. Git Workflow & Task Checklist

```bash
git checkout milestone/M1-patients-and-queue   # first task of the milestone: git checkout -b milestone/M1-patients-and-queue main
# Make your changes
git add .
git commit -m "[T-20] Reception Queue and Call Alert"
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
