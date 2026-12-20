# Task: Patient Profile Page

**Task ID**: `T-28`
**Depends on**: `T-24`, `T-25`, `T-26`, `T-49`, `T-20`, `T-08`
**Visual reference**: `design.html` in the project root (approved). Open it in a browser and use the screen named below. Do not describe the visuals in prose; match the reference.

## 1. Page Overview

The doctor opens a patient's profile to see allergies first, the medical info, and every past visit, newest first. The Notes tab is built in T-29. This task also finishes the doctor dashboard items that T-24 left hidden.

- **Paths**: `/Frontend/src/pages/PatientProfile/PatientProfile.jsx` with `AllergyBanner.jsx`, `PatientHeader.jsx`, `MedicalInfoCard.jsx`, `MedicalInfoForm.jsx`, `VisitHistory.jsx` and `ProfileTabs.jsx` in the same folder; services `/Frontend/src/services/patients/patients.service.js` (add `getPatient`, `getPatientVisits`) and `/Frontend/src/services/medical/medical.service.js` (`getMedicalInfo`, `saveMedicalInfo`); hook `/Frontend/src/hooks/usePatientProfile.js`
- **Route**: `/doctor/patients/:id` (Protected, role `doctor`)
- **Reference**: screen **4. Patient profile** in `design.html` (allergies bar, header with chips and stepper, Medical info card, Visit history timeline, tab strip).
- **Not built here**: the Notes tab content (T-29); the Prescriptions, Labs and Files tabs (Milestones 4 and 5). Render only the **Notes** tab for now. Do not render tabs that have no content yet.
- **Also in this task (left hidden by T-24)**: the "Open profile →" button in the doctor hero, the allergy warning line in `CurrentPatientCard`, the quick actions **Continue current patient** and **Find a patient**, and the sidebar items **Current patient** and **Find patient** (`nav.config.js`).

## 2. UI States

| State | `design.html` reference | Behaviour |
|-------|-------------------------|-----------|
| Loading | States screen (Loading) | Skeleton for the header, medical card and history. No banner while loading. |
| Loaded | 4. Patient profile | Header, banner (only when allergies exist), Medical info, History, Notes tab. |
| No allergies recorded | 4. Patient profile | No red banner; the Medical info card says "No allergies recorded". |
| No visits yet | States screen (Empty) | History says "No earlier visits". |
| Editing medical info | Medical info card | The card turns into a form (below). |
| Not found | States screen (Error) | "Patient not found" with a link back to `/doctor`. |
| Error | States screen (Error with retry) | Per-section error with Try again, so a failed history does not hide the allergies. |
| Offline | States screen (banner) | `ConnectionBanner`; Save buttons disabled. Reading still works from loaded data. |

## 3. Component Hierarchy

```mermaid
flowchart TD
    A["PatientProfile (Page)"] --> B["AppShell"]
    A --> C["AllergyBanner"]
    A --> D["PatientHeader: chips, Stepper, Complete visit"]
    A --> E["MedicalInfoCard"]
    E --> F["MedicalInfoForm"]
    A --> G["VisitHistory"]
    A --> H["ProfileTabs: Notes (T-29)"]
```

## 4. API Integrations

- `getPatient(id)` -> `GET /api/patients/:id` (T-49)
- `getPatientVisits(id)` -> `GET /api/patients/:id/visits` (T-25, doctor shape with `records`)
- `getMedicalInfo(id)` -> `GET /api/patients/:id/medical-info` (T-26)
- `saveMedicalInfo(id, { blood_type, allergies, chronic_conditions })` -> `PUT /api/patients/:id/medical-info`
- The patient's visit **today** comes from `useQueue()` (T-20), matched by `visit.patient.id`, so the header and stepper stay live.

## 5. Detailed Logic

1. **Route**: add `/doctor/patients/:id` to `App.jsx` inside `ProtectedRoute roles={['doctor']}`. A non-numeric id shows "Patient not found" without a request.
2. **`usePatientProfile(id)`** loads the three requests in parallel and keeps their results separate (`patient`, `medical`, `history`, each with its own `loading` and `error`), with `reloadMedical()`, `reloadHistory()` and `setMedical()`. Use the newest-request-wins pattern from `useQueue`; ignore answers after unmount or id change.
3. **Allergy banner (FR-18)**: when `allergies.length > 0` show the red bar above everything: "ALLERGIES: Penicillin, Sulfa drugs". It is part of the page, not a toast, and has `role="alert"`. It also appears on `CurrentPatientCard` (the warning line from the design) for the current patient, using the same `getMedicalInfo` call; a failed call there shows "Allergies could not be loaded" instead of hiding the problem silently.
4. **Header**: name, chips (age via `formatAge`, sex, phone via `formatPhone`, `P-000412` in monospace, blood type if known), the `Stepper` for today's visit if there is one, and the main button of the visit (Start consultation, or Complete visit). Reuse the same actions and the same one-at-a-time guard as the doctor page (`callNext` is not used here). With no visit today the header shows no stepper and no button.
5. **Medical info card (FR-17)**: blood type, allergy chips (red), chronic condition chips (amber), "Edit medical info". The form has a blood type select (blank or the eight types), and two tag inputs: type a value and press Enter or comma to add a chip, Backspace on empty input removes the last, each chip has a remove button; up to 20 items of 60 characters (match T-26). Save calls `saveMedicalInfo`, then shows the server's answer (never the typed values) and a toast; errors show the server message under the field. Cancel discards.
6. **Visit history (FR-19)**: newest first as returned. Each entry: date as "18 Dec 2026", "· today" when it is today, the reason, and chips for Notes, Rx (n), Labs (n), Files (n) from `records` (only chips with something to show). The `in_consultation` visit of today is highlighted. Clicking an entry selects that visit for the tab area (the selected entry has `aria-current="true"`); keyboard: entries are buttons.
7. **Selected visit**: defaults to today's active visit (`in_consultation`, or else `called`), else the newest visit, else none. Pass `visit` (id, date, status) down to `ProfileTabs`; T-29 reads and writes its notes.
8. **Doctor dashboard additions**: "Open profile →" in the hero and on `CurrentPatientCard` links to `/doctor/patients/:patientId`; **Continue current patient** (shown only while someone is in the room) links to the same; **Find a patient** opens a small search box (reuse `PatientSearch` from T-22; selecting a result navigates to that profile). Sidebar: **Current patient** (disabled when nobody is in the room) and **Find patient**.
9. **Privacy**: medical data lives only in component state of this page. Do not put it in `localStorage`, the URL, `console` output, or error messages.
10. **Cleanup**: no timers; abort or ignore in-flight requests on unmount.
11. **Tests**: `PatientProfile.test.jsx` (banner shown only with allergies; sections fail independently; history order and chips; selecting a visit), `MedicalInfoForm.test.jsx` (add and remove chips, limits, saves what the server returns), `VisitHistory.test.jsx`, and a `Doctor.test.jsx` addition for Open profile and Continue current patient. Reception token cannot open the route.

## 6. Acceptance Criteria

- [ ] A patient with allergies shows the red banner at the top before anything else loads below it (FR-18)
- [ ] A patient with none shows no banner and "No allergies recorded" in the card
- [ ] The doctor can record blood type, allergies and chronic conditions, and they are still there after a refresh (FR-17)
- [ ] Past visits appear newest first with the right Notes, Rx, Labs and Files chips (FR-19)
- [ ] The history failing to load does not hide the allergies, and Try again reloads only the history
- [ ] The header stepper follows today's visit live when the doctor starts or completes from elsewhere
- [ ] "Open profile" and "Continue current patient" lead to the current patient's profile; Find a patient reaches any patient
- [ ] The current-patient card on the doctor page shows the allergy warning
- [ ] Reception token cannot open the page (redirects to `/reception`)
- [ ] Usable at 768 px and 1024 px, buttons at least 44 px tall (NFR-11)
- [ ] No medical text in the URL, storage or console

## 7. Git Workflow & Task Checklist

```bash
git checkout milestone/M2-medical-and-notes   # first task of the milestone: git checkout -b milestone/M2-medical-and-notes main
# Make your changes
git add .
git commit -m "[T-28] Patient Profile Page"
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
