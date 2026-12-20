# Master Task List: Clinic Queue Management System

This document gives a milestone-by-milestone breakdown of all frontend and backend tasks.
Each task links to its detailed file (files are written after this list is approved).

**Stack**: React + Vite + Tailwind CSS (`.jsx`), Node.js + Express (JavaScript), MySQL, Socket.IO.
**Source of requirements**: `SRS Clinic Queue Management System.md` (FR/NFR IDs below refer to it).

**Decisions applied**
- Frontend is plain `.jsx` with Tailwind utility classes. There are no `.module.css` files; `index.css` holds only the Tailwind directives and global styles.
- Patient age: `birth_date` is optional. `age` (years, optional) is entered when the patient only gives an estimate and is shown exactly as recorded (it is not recalculated over time). Registration requires at least one of `birth_date` or `age`.
- Real-time code lives in `Backend/src/realtime/` and `Frontend/src/services/core/socket.client.js`.

**Git**: one branch and one PR per milestone, one commit per task (`[T-NN] Summary`), committed in dependency order. Each commit leaves `npm test` passing. Merge PRs without squashing. See `PROJECT_BLUEPRINT.md` section 7.

| Milestone | Branch |
|-----------|--------|
| 0 Foundation | `milestone/M0-foundation` |
| 1 Patients and Live Queue | `milestone/M1-patients-and-queue` |
| 2 Medical Info, History and Visit Notes | `milestone/M2-medical-and-notes` |
| 3 Payments | `milestone/M3-payments` |
| 4 Prescriptions | `milestone/M4-prescriptions` |
| 5 Lab Results and Files | `milestone/M5-labs-and-files` |
| 6 Hardening and Launch | `milestone/M6-hardening` |

---

## Milestone 0: Foundation

_A running API and web app skeleton with the database, seeded users and working login._

### Backend Tasks

- **Task Name**: Scaffold backend (`T-01`)
  - **Description**: Create `Backend/index.js`, `package.json`, `db/config.js` (MySQL pool) and `GET /health` that also checks the DB connection.
  - **Reference**: `/setup/scaffold-backend.md`

- **Task Name**: Create database schema and seed users (`T-02`)
  - **Description**: Write `Backend/db/schema.sql` for the nine tables in SRS section 6 (with the age fields) and `db/seed.js` that creates one reception and one doctor user with bcrypt hashes.
  - **Reference**: `/setup/schema-and-seed.md`

- **Task Name**: Add error classes and response envelope (`T-03`)
  - **Description**: Implement `utils/errors/*`, `middleware/error-handler.js` and `middleware/validation-handler.js` so every response uses `{ success, message, data }`.
  - **Reference**: `/setup/error-handling.md`

- **Task Name**: Log in a user (`T-04`)
  - **Description**: Implement `POST /api/auth/login` to verify the password with bcrypt and return a signed token containing the user id and role (FR-01, NFR-06).
  - **Reference**: `/auth/login.md`

- **Task Name**: Add authentication and role middleware (`T-05`)
  - **Description**: Implement `middleware/authentication.js` and `middleware/authorize.js` so a wrong role gets HTTP 403 and the role is read only from the verified token (FR-03, NFR-06).
  - **Reference**: `/auth/auth-middleware.md`

- **Task Name**: Clinic info endpoint (`T-06`)
  - **Description**: Implement `GET /api/clinic` returning the clinic name, address and phone from `CLINIC_NAME`, `CLINIC_ADDRESS` and `CLINIC_PHONE` in the environment, for the ID card and printed prescriptions (FR-38). Depends on T-05.
  - **Reference**: `/setup/clinic-info.md`

### Frontend Tasks

- **Task Name**: Scaffold frontend (`T-07`)
  - **Description**: Set up Vite, React, React Router and Tailwind; add `App.jsx` route map, `services/core/api.client.js` (token, 401 handling) and `contexts/AuthContext.jsx`.
  - **Reference**: `/setup/task-scaffold-frontend.md`

- **Task Name**: Shared UI kit and app shell (`T-08`)
  - **Description**: Build the sidebar, top bar, stat tiles, quick-action cards, status pills, visit stepper, avatars, toasts, modal and loading / empty / error components from `design.html`, under `Frontend/src/components/`. Depends on T-07.
  - **Reference**: `/setup/task-ui-kit.md`

- **Task Name**: Login page (`T-09`)
  - **Description**: Build the `/login` page, redirect by role after login (FR-02), add logout (FR-04), and add protected-route and role-guard components.
  - **Reference**: `/login/task-login.md`

---

## Milestone 1: Patients and Live Queue

_Reception registers visits, the doctor calls patients, and both screens update live._

### Backend Tasks

- **Task Name**: Search patients (`T-10`)
  - **Description**: Implement `GET /api/patients?search=` matching name, phone or patient number (`P-000231` or `231`), fast for 50,000 patients (FR-05, NFR-02).
  - **Reference**: `/patients/search-patients.md`

- **Task Name**: Create a patient (`T-11`)
  - **Description**: Implement `POST /api/patients` with name required, and `birth_date` or `age` required; the response includes the permanent `patient_number` (`P-` plus the six-digit id) (FR-07, FR-35).
  - **Reference**: `/patients/create-patient.md`

- **Task Name**: Edit a patient (`T-12`)
  - **Description**: Implement `PATCH /api/patients/:id` for basic details, including age and birth date (FR-09).
  - **Reference**: `/patients/edit-patient.md`

- **Task Name**: Socket.IO server (`T-13`)
  - **Description**: Create `src/realtime/socket.js` with token-authenticated connections and an `emitAfterCommit` helper; events carry no medical data (Section 7).
  - **Reference**: `/realtime/socket-server.md`

- **Task Name**: Create a visit (`T-14`)
  - **Description**: Implement `POST /api/visits` to assign the next queue number for the Africa/Addis_Ababa date inside a transaction and emit `visit:created` (FR-06, FR-08, NFR-03, NFR-12).
  - **Reference**: `/visits/create-visit.md`

- **Task Name**: Get today's queue (`T-15`)
  - **Description**: Implement `GET /api/visits/today`, including the unacknowledged-call state needed after a refresh (FR-11, NFR-04).
  - **Reference**: `/visits/today-queue.md`

- **Task Name**: Call next patient (`T-16`)
  - **Description**: Implement `POST /api/visits/call-next` in queue-number order, blocked while a patient is called or in consultation, with row locking (FR-12, FR-13, NFR-03); emit `visit:called`.
  - **Reference**: `/visits/call-next.md`

- **Task Name**: Change visit state (`T-17`)
  - **Description**: Implement `POST /api/visits/:id/start`, `/complete`, `/skip` and `/recall`, enforcing only the allowed transitions in SRS section 2; recall clears `notified_at` (FR-16, FR-22).
  - **Reference**: `/visits/visit-state.md`

- **Task Name**: Cancel a visit (`T-18`)
  - **Description**: Implement `POST /api/visits/:id/cancel`, allowed only while Waiting (FR-10).
  - **Reference**: `/visits/cancel-visit.md`

- **Task Name**: Mark patient notified (`T-19`)
  - **Description**: Implement `POST /api/visits/:id/notified` for a Called visit and emit `visit:notified` (FR-15).
  - **Reference**: `/visits/mark-notified.md`

### Frontend Tasks

- **Task Name**: Socket client and live queue hook (`T-20`)
  - **Description**: Add `socket.client.js` and `hooks/useQueue.js` that load the queue from the server on mount and reconnect, and show a persistent connection-lost banner (FR-11, NFR-04, NFR-05).
  - **Reference**: `/queue/task-live-queue.md`

- **Task Name**: Patient ID card print view (`T-21`)
  - **Description**: Build the business-card-size (85.6 x 54 mm) patient ID card with the clinic name, address and phone, the permanent patient number and the patient's name. It opens after a new patient is registered, shows today's queue number beside it, prints with the browser print dialog, and has a Card button in the queue for reprints (FR-35). Depends on T-11, T-14, T-06.
  - **Reference**: `/reception/task-patient-id-card.md`

- **Task Name**: Reception registration form (`T-22`)
  - **Description**: Build the registration part of `/reception`: live patient search, new-patient form with age and optional birth date, and create-visit, then open the ID card dialog (FR-05 to FR-07, FR-09, NFR-10). Depends on T-10, T-11, T-12, T-14, T-21.
  - **Reference**: `/reception/task-reception-registration.md`

- **Task Name**: Reception queue and call alert (`T-23`)
  - **Description**: Build the queue list, cancel, Patient Notified button, and the call alert with sound and mute (FR-10, FR-14, FR-15). Depends on T-15, T-18, T-19, T-20.
  - **Reference**: `/reception/task-reception-queue.md`

- **Task Name**: Doctor queue page (`T-24`)
  - **Description**: Build `/doctor` with the current patient, Call Next / Start / Complete / Skip / Recall, the waiting list and the notified indicator (FR-11 to FR-16). Depends on T-15, T-16, T-17, T-20.
  - **Reference**: `/doctor-queue/task-doctor-queue.md`

---

## Milestone 2: Medical Info, History and Visit Notes

_The doctor sees a patient's allergies and past visits and writes notes during the visit._

### Backend Tasks

- **Task Name**: List a patient's visits (`T-25`)
  - **Description**: Implement `GET /api/patients/:id/visits`; reception receives only dates and reasons, the doctor also gets each visit's record summary (FR-19).
  - **Reference**: `/patients/patient-visits.md`

- **Task Name**: Read and update medical info (`T-26`)
  - **Description**: Implement `GET, PUT /api/patients/:id/medical-info` for the doctor only (FR-17).
  - **Reference**: `/medical/medical-info.md`

- **Task Name**: Read and save visit notes (`T-27`)
  - **Description**: Implement `GET, PUT /api/visits/:id/notes` (symptoms, findings, advice), doctor only; empty notes are allowed (FR-20, FR-22).
  - **Reference**: `/medical/visit-notes.md`

- **Task Name**: Get one patient (`T-49`)
  - **Description**: Implement `GET /api/patients/:id` (identity fields only, reception and doctor) so the profile can load one patient. Added in Milestone 2; T-01 to T-48 keep their numbers. Commit order: T-25, T-26, T-27, T-49, T-28, T-29.
  - **Reference**: `/patients/get-patient.md`

### Frontend Tasks

- **Task Name**: Patient profile page (`T-28`)
  - **Description**: Build `/doctor/patients/:id` with the allergies banner, medical info form and newest-first visit history (FR-17 to FR-19); also adds the doctor dashboard's Open profile, Continue current patient and Find a patient, and the allergy line on the current patient card. Depends on T-25, T-26, T-49.
  - **Reference**: `/patient-profile/task-patient-profile.md`

- **Task Name**: Notes tab with autosave (`T-29`)
  - **Description**: Build the Notes tab with debounced autosave and a saved / saving / failed indicator (FR-20, FR-21). Depends on T-27, T-28.
  - **Reference**: `/patient-profile/task-notes-tab.md`

---

## Milestone 3: Payments

_Reception records payments and sees the day's total._

### Backend Tasks

- **Task Name**: Record and list payments (`T-30`)
  - **Description**: Implement `GET, POST /api/visits/:id/payments` so reception records the amount the patient actually paid (ETB, any amount above 0), a description and the method; several payments per visit are allowed and payment never blocks the queue (FR-31).
  - **Reference**: `/payments/record-payment.md`

- **Task Name**: Void a payment (`T-31`)
  - **Description**: Implement `POST /api/payments/:id/void`; payments are never deleted (FR-33).
  - **Reference**: `/payments/void-payment.md`

- **Task Name**: Today's total collected (`T-32`)
  - **Description**: Implement `GET /api/payments/today-total`, excluding voided payments (FR-34).
  - **Reference**: `/payments/today-total.md`

### Frontend Tasks

- **Task Name**: Payment panel on reception screen (`T-33`)
  - **Description**: Add the record-payment dialog, void action, paid indicator and today's total to `/reception` (FR-31 to FR-34). Depends on T-30, T-31, T-32.
  - **Reference**: `/reception/task-reception-payments.md`

---

## Milestone 4: Prescriptions

_The doctor writes and prints prescriptions, or sends them to reception's print queue when there is one printer. Reception prints them without seeing medical records._

### Backend Tasks

- **Task Name**: Add and list prescriptions (`T-34`)
  - **Description**: Implement `GET, POST /api/visits/:id/prescriptions`; reception may call the GET only after the doctor has sent the prescription, and receives prescription lines only (FR-23, FR-37).
  - **Reference**: `/prescriptions/add-prescription.md`

- **Task Name**: Edit a prescription (`T-35`)
  - **Description**: Implement `PATCH /api/prescriptions/:id`, doctor only (FR-24).
  - **Reference**: `/prescriptions/edit-prescription.md`

- **Task Name**: Send prescription to reception (`T-36`)
  - **Description**: Implement `POST /api/visits/:id/prescription/send` (doctor only) to set `rx_sent_at`, clear `rx_printed_at`, and emit `prescription:sent` with the visit id and queue number only (FR-36). Depends on T-13, T-34.
  - **Reference**: `/prescriptions/send-prescription.md`

- **Task Name**: Mark prescription printed (`T-37`)
  - **Description**: Implement `POST /api/visits/:id/prescription/printed` (reception only) to set `rx_printed_at` for a sent prescription and emit `prescription:printed` (FR-37). Depends on T-36.
  - **Reference**: `/prescriptions/mark-printed.md`

### Frontend Tasks

- **Task Name**: Prescriptions tab (`T-38`)
  - **Description**: Add the Prescriptions tab to the patient profile with add and edit of medicines, a Print button and a Send to reception button showing the sent / printed status (FR-23, FR-24, FR-25, FR-36). Depends on T-34, T-35, T-36, T-37.
  - **Reference**: `/patient-profile/task-prescriptions-tab.md`

- **Task Name**: Prescription print view and reception print queue (`T-39`)
  - **Description**: Build the shared prescription print sheet (used by the doctor and by reception) and the Print queue panel on `/reception` with a sound alert when one arrives and a Mark printed action (FR-25, FR-36, FR-37). Depends on T-34, T-36, T-37.
  - **Reference**: `/reception/task-reception-print.md`

---

## Milestone 5: Lab Results and Files

_The doctor requests tests, records results later, and attaches files._

### Backend Tasks

- **Task Name**: Request and list lab tests (`T-40`)
  - **Description**: Implement `GET, POST /api/visits/:id/labs` with status `requested` (FR-26, FR-27).
  - **Reference**: `/labs/request-lab.md`

- **Task Name**: Record a lab result (`T-41`)
  - **Description**: Implement `PATCH /api/labs/:id` to store the result and set status `completed` (FR-26, FR-27).
  - **Reference**: `/labs/record-result.md`

- **Task Name**: Upload files (`T-42`)
  - **Description**: Implement `POST /api/visits/:id/files` with multer, accepting only PDF, JPG and PNG under the 10 MB limit (`MAX_UPLOAD_MB=10`), stored outside the web root (FR-28, FR-29, NFR-07).
  - **Reference**: `/files/upload-file.md`

- **Task Name**: List and download files (`T-43`)
  - **Description**: Implement `GET /api/visits/:id/files` and `GET /api/files/:id`, doctor only (FR-30).
  - **Reference**: `/files/download-file.md`

### Frontend Tasks

- **Task Name**: Labs tab (`T-44`)
  - **Description**: Add the Labs tab with request, result entry and requested / completed status (FR-26, FR-27). Depends on T-40, T-41.
  - **Reference**: `/patient-profile/task-labs-tab.md`

- **Task Name**: Files tab (`T-45`)
  - **Description**: Add the Files tab with upload, type and size errors, and download (FR-28 to FR-30). Depends on T-42, T-43.
  - **Reference**: `/patient-profile/task-files-tab.md`

---

## Milestone 6: Hardening and Launch

_The system is safe to hold real patient data._

### Backend Tasks

- **Task Name**: Daily backup and restore test (`T-46`)
  - **Description**: Write `Backend/scripts/backup.sh` for the database and uploads to a second location, plus a documented restore test (NFR-09).
  - **Reference**: `/ops/backup.md`

- **Task Name**: HTTPS and log hygiene (`T-47`)
  - **Description**: Document the HTTPS reverse-proxy setup and verify that no medical data is written to application logs (NFR-07, NFR-08).
  - **Reference**: `/ops/https-and-logging.md`

### Frontend Tasks

- **Task Name**: Tablet and browser pass (`T-48`)
  - **Description**: Check all doctor screens on a tablet and all screens in current Chrome and Edge, and fix layout issues (NFR-11).
  - **Reference**: `/ops/task-compatibility.md`

---

## Open Questions (need answers before the related tasks)

- Should today's queue number also be printed on a small slip, or is the on-screen number enough?
- Are vitals needed? If yes, a vitals table and tasks are added to Milestone 2.
- Do you have mockups for the four screens? Frontend task files will reference `<page>-<state>.png` images only if they exist.
