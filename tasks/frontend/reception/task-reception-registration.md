# Task: Reception Registration Panel

**Task ID**: `T-19`
**Depends on**: `T-07`, `T-08`, `T-09`, `T-10`, `T-12`, `T-18`, `T-46`, `T-48`
**Visual reference**: `design.html` in the project root (approved). Open it in a browser and use the screen named below. Do not describe the visuals in prose; match the reference.

## 1. Page Overview

Reception finds an existing patient or creates a new one, enters the reason for the visit and registers it. A returning patient takes seconds (NFR-10). This task also creates the `/reception` page file with the app shell; T-20 adds the queue and dashboard sections.

- **Paths**: `/Frontend/src/pages/Reception/Reception.jsx`, `/Frontend/src/components/RegistrationPanel/RegistrationPanel.jsx`, `PatientSearch.jsx`, `NewPatientForm.jsx`, `EditPatientModal.jsx` in the same folder
- **Route**: `/reception` (Protected, role `reception`)
- **Reference**: card **Register visit** (the three numbered steps) in `design.html`, screen **2. Reception**.

## 2. UI States

| State | `design.html` reference | Behaviour |
|-------|-------------------------|-----------|
| Default | 2. Reception, Register visit | Search box focused; no results list. |
| Searching | 2. Reception | Results list under the box (name, patient number, phone, age, sex). Under 2 characters: no request. |
| No results | States screen (Empty) style, small | "No patient found. Add a new patient below." |
| Patient selected | 2. Reception | A highlighted chip with name and number, "Change" and "Edit details" links; the "new patient" step is hidden. |
| New patient | 2. Reception, step 2 | Name, age, birth date, phone, sex fields; inline errors under fields. |
| Submitting | 2. Reception | Button "Registering…", all inputs disabled. |
| Success (returning patient) | toast | "Visit registered: queue number #16"; form resets and the search box is focused. |
| Success (new patient) | ID card dialog | The T-46 dialog opens with the patient and queue number; the form resets after it is closed. |
| Error | red toast and field errors | Server message shown; the form keeps its content. |

## 3. Component Hierarchy

```mermaid
flowchart TD
    A["Reception (Page)"] --> B["AppShell active=Dashboard"]
    B --> C["RegistrationPanel"]
    C --> D["PatientSearch"]
    C --> E{"Patient selected?"}
    E -- Yes --> F["Selected chip, Edit details"]
    E -- No --> G["NewPatientForm"]
    C --> H["Reason input"]
    C --> I["Register visit button"]
    I --> J["IdCardDialog (new patient only)"]
    F --> K["EditPatientModal"]
```

## 4. API Integrations

Uses `src/services/patients/patients.service.js` and `src/services/visits/visits.service.js`:

- `searchPatients(text, { signal })` -> `GET /api/patients?search=`
- `createPatient(data)` -> `POST /api/patients`
- `updatePatient(id, changes)` -> `PATCH /api/patients/:id`
- `createVisit({ patient_id, reason })` -> `POST /api/visits` (added to `visits.service.js` from T-18)

## 5. Detailed Logic

1. **Page file**: `Reception.jsx` calls `useQueue()` (T-18) only to get `connected` and renders `AppShell` (`active="Dashboard"`, `breadcrumb="Reception / Dashboard"`, `connected`), `ConnectionBanner`, and a single column with `RegistrationPanel` (`id="register"`, prop `disabled={!connected}`). T-20 adds the rest around it.
2. **Search**: debounce 250 ms; send only when the trimmed text has 2 or more characters; cancel the previous request with an `AbortController` and ignore aborted errors; clear results when the box is emptied. Escape clears the box. Show at most 20 results.
3. **Selecting**: choosing a result stores the patient in state and focuses the reason input. "Change" clears the selection.
4. **New patient form** (shown when nothing is selected and the user starts typing a name or presses "Add new patient"):
   - Client rules mirror T-09: name 2 to 120 characters; age whole number 0 to 120; birth date not in the future; phone 7 to 20 characters of digits, `+`, spaces, `-`; at least one of age or birth date ("Enter an age or a birth date.").
   - Server `errors[]` are mapped onto the matching fields.
5. **Edit details** (FR-09): `EditPatientModal` uses the same fields prefilled; sends only changed fields with `updatePatient`; updates the selected patient from the response.
6. **Register** (the button is enabled only when a patient is selected or the new-patient form is valid, **and** the reason has 2 or more characters):
   - New patient: `createPatient`, then `createVisit` with the new id.
   - **Partial failure**: if `createVisit` fails after `createPatient` succeeded, keep the created patient as the selected patient, switch the form to "patient selected", and show the error toast "Patient saved, but the visit was not registered. Press Register visit again." This prevents a duplicate patient.
   - Returning patient: `createVisit` only.
   - Nothing is shown as successful until the server responds (NFR-05). While offline (`connected` false) the button is disabled.
7. **Speed (NFR-10)**: autofocus the search box; Enter in the reason field submits; the sequence "type name, Down/Click result, type reason, Enter" registers a returning patient with the keyboard. Measure with a stopwatch during acceptance.
8. **After success** call `useToast().show(...)`, reset the form, and for new patients open `IdCardDialog` with `{ patient, queueNumber: visit.queue_number }`. The queue itself updates through the socket event (T-18); this panel does not edit queue state.
9. **Cleanup**: abort in-flight search on unmount; clear the debounce timer.
10. **Tests**: `NewPatientForm.test.jsx` (age-or-birth-date rule, field error mapping) and `RegistrationPanel.test.jsx` (partial-failure path).

## 6. Acceptance Criteria

- [ ] Typing 2 or more characters shows matching patients by name, phone or patient number (FR-05)
- [ ] Selecting a patient and entering a reason registers a visit without creating a new profile (FR-06)
- [ ] A new patient with a name and an age (no birth date) can be registered (FR-07)
- [ ] A new patient with neither age nor birth date shows "Enter an age or a birth date." and sends nothing
- [ ] After registering a new patient, the ID card dialog opens with the correct number, name and queue number
- [ ] Reception can edit a patient's name, phone, age, birth date and sex (FR-09)
- [ ] If the visit request fails after the patient was created, no second patient is created when the user retries
- [ ] The register button is disabled while the request is running and while the connection is lost
- [ ] Rapid typing sends no more than one request per 250 ms and a slow earlier response never overwrites a newer one
- [ ] A returning patient can be registered in under 15 seconds (NFR-10)
- [ ] The doctor token cannot reach this page (redirects to `/doctor`)
- [ ] Layout works at 375 px and 1280 px widths

## 7. Git Workflow & Task Checklist

```bash
git checkout milestone/M1-patients-and-queue   # first task of the milestone: git checkout -b milestone/M1-patients-and-queue main
# Make your changes
git add .
git commit -m "[T-19] Reception Registration Panel"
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
