# Task: Shared UI kit and app shell

**Task ID**: `T-08`
**Depends on**: `T-07`
**Visual reference**: `design.html` in the project root (approved). Open it in a browser and use the screen named below. Do not describe the visuals in prose; match the reference.

## 1. Setup Overview

Build the reusable pieces that every screen in `design.html` shares: sidebar, top bar, stat tiles, quick-action cards, status pills, the visit stepper, avatars, toasts and modal. Later page tasks only compose these; they do not restyle them.

- **Path**: `/Frontend/src/components/`
- **Used by**: T-09, T-22, T-23, T-24, T-21 and all later pages.
- **Reference**: the sidebar, top bar, hero, stat tiles, Quick Actions cards, stepper, toasts and the "States" screen (screen 6) in `design.html`.

## 2. UI States

| State | `design.html` reference | Behaviour |
|-------|-------------------------|-----------|
| Desktop | Reception / Doctor screens | Sidebar fixed on the left (`w-64`), top bar sticky, content max width `max-w-7xl`. |
| Mobile and tablet (under 768 px) | any screen at narrow width | Sidebar hidden; the hamburger button in the top bar opens it as a drawer over a dark backdrop; clicking the backdrop or a link closes it. |
| Active nav item | sidebar | Filled `bg-brand-600 text-white shadow-lift`. |
| Loading / empty / error | States screen (6) | `Skeleton`, `EmptyState` and `ErrorState` components match it. |

## 3. Component Hierarchy

```mermaid
flowchart TD
    A["AppShell"] --> B["Sidebar (nav by role, user card, logout)"]
    A --> C["Topbar (hamburger, breadcrumb, LiveChip, actions)"]
    A --> D["children (page content)"]
    E["ToastProvider"] --> F["useToast().show(message, 'success' or 'error')"]
    G["Modal"] --> H["Escape and backdrop close, focus trap"]
    I["Shared: Icon, StatTile, QuickAction, SectionHeading, CardHeader, StatusPill, Stepper, Avatar, Skeleton, EmptyState, ErrorState, ConnectionBanner"]
```

## 4. API Integrations

None. These components receive data through props.

## 5. Detailed Logic

1. **Create each component** in its own folder `src/components/<Name>/<Name>.jsx` with these props:
   | Component | Props | Notes |
   |-----------|-------|-------|
   | `Icon` | `name`, `className` | The icon paths listed in `design.html` (`ICONS`). Unknown names render nothing. |
   | `AppShell` | `active`, `breadcrumb`, `connected`, `actions`, `children` | Reads the user from `useAuth()`. Renders `Sidebar` and `Topbar`. Owns the mobile drawer state. |
   | `Sidebar` | `active`, `open`, `onClose` | Items come from `nav.config.js`. User card shows initials, name, role and a logout icon button that calls `logout()` then navigates to `/login`. |
   | `Topbar` | `breadcrumb`, `connected`, `actions`, `onMenu` | Breadcrumb `Role / Page`, `LiveChip` (green "Live", or red "Offline" when `connected` is false), then `actions`. The search box from the design is **not built** in version 1. |
   | `StatTile` | `icon`, `tone`, `label`, `value`, `hint` | `tone` is one of `violet`, `sky`, `amber`, `emerald`, `rose`, `slate`. |
   | `QuickAction` | `icon`, `tone`, `title`, `description`, `onClick` or `href`, `disabled` | Disabled cards use `aria-disabled`, are not focusable, and show no arrow. |
   | `SectionHeading` | `title`, `description` | Purple bar, as in the design. |
   | `CardHeader` | `title`, `meta` | Card top row with bottom border. |
   | `StatusPill` | `status` | Maps `waiting` sky, `called` amber, `in_consultation` violet, `completed` emerald, `skipped` slate, `cancelled` red; label text is always shown (never colour alone). |
   | `Stepper` | `status` | Four steps Waiting, Called, In consultation, Completed; `skipped` and `cancelled` render the first two steps muted with a pill. |
   | `Avatar` | `name`, `size` | Initials on a colour chosen by hashing the name into the tone list. |
   | `Skeleton`, `EmptyState`, `ErrorState` | see States screen | `ErrorState` has an `onRetry` button. |
   | `ConnectionBanner` | `connected` | Red full-width banner "Connection lost. Reconnecting… Actions are paused until it is back." Renders nothing when connected. |
   | `Modal` | `open`, `onClose`, `title`, `children`, `size` | Rendered in a portal; closes on Escape and backdrop click; focus moves into it and returns to the opener; `aria-modal`, `aria-labelledby`. |
2. **`src/components/AppShell/nav.config.js`**:
   ```js
   reception: [{ group: 'Main', items: [{ icon: 'dash', label: 'Dashboard', href: '/reception' }] },
               { group: 'Work', items: [{ icon: 'userplus', label: 'Register visit', href: '/reception#register' },
                                        { icon: 'list', label: "Today's queue", href: '/reception#queue' }] }]
   doctor:    [{ group: 'Main', items: [{ icon: 'dash', label: 'Dashboard', href: '/doctor' }] }]
   ```
   Later tasks append Payments (T-33), Print queue (T-39), Current patient and Find patient (T-28). Do not add them now.
3. **`src/components/Toast/ToastProvider.jsx`**: context with `show(message, type = 'success')`; toasts stack bottom right, auto-dismiss after 3.5 s, `role="status"`, and the timer is cleared on unmount. Wrap `App` in it (edit `main.jsx`).
4. **Hash helper** `src/lib/tone.js`: `toneFor(name)` returns a stable tone for a string.
5. **Tests**: `StatusPill.test.jsx` (every status renders its text label), `Modal.test.jsx` (Escape closes), `Stepper.test.jsx`.

## 6. Acceptance Criteria

- [ ] Rendering `AppShell` for a reception user shows the reception nav; for a doctor shows the doctor nav
- [ ] Logout in the user card clears auth and lands on `/login`
- [ ] At 375 px width the sidebar is hidden and the hamburger opens and closes it
- [ ] `StatTile`, `QuickAction`, `SectionHeading`, `CardHeader` visually match `design.html` at 1280 px
- [ ] A disabled `QuickAction` cannot be clicked or tabbed to
- [ ] Every status pill shows text, not only a colour
- [ ] `Modal` closes on Escape and returns focus to the element that opened it
- [ ] `LiveChip` shows "Offline" in red when `connected` is false
- [ ] Toasts disappear after about 3.5 seconds and leave no timers after unmount
- [ ] No component imports Axios or reads storage directly

## 7. Git Workflow & Task Checklist

```bash
git checkout milestone/M0-foundation   # first task of the milestone: git checkout -b milestone/M0-foundation main
# Make your changes
git add .
git commit -m "[T-08] Shared UI kit and app shell"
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
