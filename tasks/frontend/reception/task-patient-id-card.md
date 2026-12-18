# Task: Patient ID card print view

**Task ID**: `T-46`
**Depends on**: `T-09`, `T-12`, `T-47`, `T-48`
**Visual reference**: `design.html` in the project root (approved). Open it in a browser and use the screen named below. Do not describe the visuals in prose; match the reference.

## 1. Component Overview

A dialog that shows the permanent patient ID card (business-card size, 85.6 x 54 mm) with the clinic's name, address and phone, the patient number and the patient's name. Reception prints it for a newly registered patient and can reprint it from the queue. Today's queue number is shown beside the card on screen but is **not** printed on it.

- **Paths**: `/Frontend/src/components/IdCardDialog/IdCardDialog.jsx`, `/Frontend/src/components/IdCard/IdCard.jsx`, `/Frontend/src/hooks/useClinic.js`, `/Frontend/src/services/clinic/clinic.service.js`
- **Reference**: the dialog opened by **Register visit** (or any **Card** button) in `design.html`, screen **2. Reception**.

## 2. UI States

| State | `design.html` reference | Behaviour |
|-------|-------------------------|-----------|
| Default | 2. Reception, ID card dialog | Card preview, queue-number strip, Done and Print ID card buttons. |
| Loading | States screen (Loading) | While clinic info loads, the card shows skeleton lines; Print is disabled. |
| Error | States screen (Error) | If `GET /api/clinic` fails, show "Could not load clinic details." with Try again; Print is disabled. |
| Printing | print preview | Only the card prints, at 85.6 x 54 mm, one page, no margins. |

## 3. Component Hierarchy

```mermaid
flowchart TD
    A["IdCardDialog (Modal)"] --> B["Queue number strip (screen only)"]
    A --> C["IdCard"]
    C --> D["Left panel: logo, clinic name, address, phone"]
    C --> E["Right panel: Patient ID card, patient number, name, footer text"]
    A --> F["Done button"]
    A --> G["Print ID card button"]
    G --> H["Add body class print-card, inject @page style, window.print, clean up"]
```

## 4. API Integrations

Uses `src/services/clinic/clinic.service.js`:

- `getClinic()` -> `GET /api/clinic`, returns `{ name, address, phone }`.

`useClinic()` calls it once per session and keeps the result in module memory.

## 5. Detailed Logic

1. **Props**: `IdCardDialog({ open, onClose, patient, queueNumber, title })`. `patient` is the T-09 patient object (needs `patient_number` and `full_name`). `queueNumber` and `title` (default "Patient ID card") are optional; the strip is hidden when `queueNumber` is missing.
2. **Card layout**: copy the markup and Tailwind classes of `#idCard` from `design.html`. The patient name uses `line-clamp-2`; the clinic address wraps at the left panel width. The card shows no age, phone, sex or reason.
3. **Print** (`printCard()` in the dialog):
   - Create a `<style>` element with `@page { size: 85.6mm 54mm; margin: 0 }` and append it to `<head>`.
   - Add class `print-card` to `document.body`, call `window.print()`, then in a `finally` block remove the class and the style element.
   - In `src/index.css` add the print rules from `design.html` (`@media print` block): hide everything except the dialog's card, force `#idCard` to `85.6mm x 54mm`, `print-color-adjust: exact`.
4. **Clinic data**: `useClinic()` returns `{ clinic, loading, error, retry }`. Never hard-code the clinic's name, address or phone in the component.
5. **Closing**: Escape, backdrop and Done all call `onClose`. Closing does not print.
6. **Test**: `IdCard.test.jsx` renders the card and checks the patient number, name, clinic name, address and phone are present, and that the queue number is **not** inside the card element.

## 6. Acceptance Criteria

- [ ] The dialog shows the patient's `P-000231`-style number, name, and the clinic details loaded from `GET /api/clinic`
- [ ] Changing `CLINIC_NAME` in the backend `.env` changes the card without a frontend change
- [ ] The queue number appears in the strip above the card and is absent from the printed card
- [ ] In the browser print preview there is exactly one page of 85.6 x 54 mm and nothing but the card on it
- [ ] After printing or cancelling the print dialog, the page looks normal again (class and style removed)
- [ ] If clinic info fails to load, Print is disabled and a retry is offered
- [ ] A 60-character patient name does not overflow the card
- [ ] Escape closes the dialog and returns focus to the button that opened it

## 7. Git Workflow & Task Checklist

```bash
git checkout milestone/M1-patients-and-queue   # first task of the milestone: git checkout -b milestone/M1-patients-and-queue main
# Make your changes
git add .
git commit -m "[T-46] Patient ID card print view"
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
