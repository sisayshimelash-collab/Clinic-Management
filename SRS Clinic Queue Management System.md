# Software Requirements Specification: Clinic Queue Management System

Created by Sisay Shimelash, AI Powered Fullstack Developer · Version 1.0 draft · 2026-12-17

## 1. Introduction

This document specifies a web application that moves patients from reception to the doctor without anyone walking between rooms, and keeps each patient's clinical history in one place. It is the reference for design, development and acceptance testing of version 1.

### 1.1 Problem

Reception records patients by hand and walks to the doctor's room to pass on who is waiting. The doctor has no quick view of the queue or of a returning patient's past visits.

### 1.2 In scope

- Patient registration and daily queue numbers
- Real-time communication between reception and doctor
- Patient profile, medical information and visit history
- Consultation notes, prescriptions, lab results and file uploads (all optional per visit)
- Recording payments received at reception
- Printing a permanent patient ID card (business-card size) when a patient is registered
- Printing prescriptions: by the doctor, or by reception after the doctor sends them to its print queue

### 1.3 Out of scope for version 1

- Admin panel, user management UI, audit logs, statistics dashboards
- Online payment processing or payment gateway integration
- Pharmacy, inventory and insurance claims
- Appointments and patient self-registration
- Multiple doctors or multiple branches

### 1.4 Technology

React, TypeScript and Tailwind CSS on the frontend; Node.js and Express on the backend; MySQL for data; Socket.IO for real-time events.

## 2. Users, workflow and visit states

The system has two roles: **reception**, who registers patients and records payments, and **doctor**, who runs the queue and owns all medical records.

1. Reception searches for the patient, or creates a profile, and registers the visit.
2. The system assigns a queue number, the visit appears on the doctor's screen, and a new patient gets a printed ID card from reception. The queue number is shown to reception on screen.
3. The doctor presses Call Next, and reception gets an alert.
4. Reception calls the patient into the room and presses Patient Notified.
5. The doctor reviews the history, starts the consultation and adds any notes, prescriptions or lab requests.
6. The doctor presses Complete. The doctor prints the prescription, or sends it to reception's print queue when the clinic has one printer. Reception records any payment.

```mermaid
stateDiagram-v2
    [*] --> Waiting
    Waiting --> Called: Call Next (doctor)
    Waiting --> Cancelled: Cancel (reception)
    Called --> InConsultation: Start (doctor)
    Called --> Skipped: Skip (doctor)
    Skipped --> Called: Recall (doctor)
    Called --> Called: Recall (doctor)
    InConsultation --> Completed: Complete (doctor)
```

| From | To | Action | By |
| --- | --- | --- | --- |
| Waiting | Called | Call Next | Doctor |
| Waiting | Cancelled | Cancel | Reception |
| Called | In consultation | Start | Doctor |
| Called | Skipped | Skip | Doctor |
| Called | Called | Recall | Doctor |
| Skipped | Called | Recall | Doctor |
| In consultation | Completed | Complete | Doctor |

These are the only allowed transitions. "Notified" is a timestamp on a called visit, not a state, and a recall clears it.

## 3. Functional requirements

Priority: **Must** is required for the feature's phase to ship, **Should** can follow shortly after.

### 3.1 Authentication

| ID | The system shall | Priority |
| --- | --- | --- |
| FR-01 | Let a user log in with a username and password | Must |
| FR-02 | Open the screen that matches the user's role | Must |
| FR-03 | Reject any API request the user's role does not permit, with HTTP 403 | Must |
| FR-04 | Let a user log out | Must |

### 3.2 Registration and patients

| ID | The system shall | Priority |
| --- | --- | --- |
| FR-05 | Show matching patients by name, phone or patient number as reception types | Must |
| FR-06 | Create a visit for an existing patient without creating a new profile | Must |
| FR-07 | Register a new patient with name (required), age (required if no birth date), birth date, phone and sex (optional) | Must |
| FR-08 | Assign the next queue number for the day automatically, unique per date | Must |
| FR-09 | Let reception edit a patient's basic details | Should |
| FR-10 | Let reception cancel a visit that is still waiting | Must |
| FR-35 | Let reception print a business-card-size patient ID card with the permanent patient number, the patient's name, and the clinic's name, address and phone, when a new patient is registered, and reprint it later | Must |
| FR-38 | Take the clinic's name, address and phone from configuration, and use them on the ID card and on printed prescriptions | Must |

### 3.3 Queue and real-time updates

| ID | The system shall | Priority |
| --- | --- | --- |
| FR-11 | Show today's queue to reception and the doctor, updated live | Must |
| FR-12 | Let the doctor call the next waiting patient in queue-number order | Must |
| FR-13 | Block a new call while another patient is called or in consultation | Must |
| FR-14 | Show reception an alert with sound when a patient is called or recalled, with a mute option | Must |
| FR-15 | Let reception mark the called patient as notified, and show this to the doctor | Must |
| FR-16 | Let the doctor start, complete, skip and recall a visit, following the states in section 2 | Must |

### 3.4 Medical information and history

| ID | The system shall | Priority |
| --- | --- | --- |
| FR-17 | Let the doctor record blood type, allergies and chronic conditions for a patient | Must |
| FR-18 | Display allergies prominently at the top of the patient profile | Must |
| FR-19 | Show the patient's past visits, newest first, with that visit's records | Must |
| FR-20 | Let the doctor add symptoms, findings and advice to a visit | Must |
| FR-21 | Autosave visit notes and show whether they are saved | Should |
| FR-22 | Allow a visit to be completed with no notes | Must |

### 3.5 Prescriptions

| ID | The system shall | Priority |
| --- | --- | --- |
| FR-23 | Let the doctor add zero or more medicines to a visit, each with dosage, frequency, duration and instructions | Must |
| FR-24 | Let the doctor edit a prescription | Must |
| FR-25 | Let the doctor print a visit's prescription | Must |
| FR-36 | Let the doctor send a visit's prescription to reception's print queue, and alert reception when one arrives | Must |
| FR-37 | Let reception print a prescription the doctor has sent, and mark it printed, without access to other medical records; a prescription not yet sent is not visible to reception | Must |

### 3.6 Lab results and files

| ID | The system shall | Priority |
| --- | --- | --- |
| FR-26 | Let the doctor request a lab test and record its result later | Must |
| FR-27 | Track each lab test as requested or completed | Must |
| FR-28 | Let the doctor attach PDF, JPG or PNG files to a visit or a lab result | Must |
| FR-29 | Reject files of other types or above the configured size limit | Must |
| FR-30 | Serve uploaded files only to an authenticated doctor | Must |

### 3.7 Payments

| ID | The system shall | Priority |
| --- | --- | --- |
| FR-31 | Let reception record one or more payments for a visit with description, amount in ETB and method (cash, Telebirr, bank) | Must |
| FR-32 | Show a paid indicator on visits with a recorded payment | Should |
| FR-33 | Let reception void a wrong payment; payments are never deleted | Must |
| FR-34 | Show reception today's total collected, excluding voided payments | Should |

## 4. Permissions

Reception handles identity and money, the doctor handles everything medical. These rules are enforced on the backend.

| Data or action | Reception | Doctor |
| --- | --- | --- |
| Basic patient details | View, create, edit | View |
| Today's queue | View | View |
| Past visit dates and reasons | View | View |
| Create or cancel a visit | Yes | No |
| Mark patient notified | Yes | No |
| Call, start, complete, skip, recall | No | Yes |
| Medical info and visit notes | No access | View, edit |
| Prescriptions | Print only, after the doctor sends it | View, add, edit, print, send |
| Patient ID card | Print, reprint | No access |
| Lab results and files | No access | View, add, upload |
| Payments | View, record, void | No access |

## 5. Screens

Version 1 has four screens.

| Screen | User | Contents |
| --- | --- | --- |
| Login | Both | Username, password, error message |
| Reception | Reception | Registration form with patient search, patient ID card printing, today's queue, call alert, record payment, print queue for sent prescriptions, today's total |
| Doctor queue | Doctor | Current patient, Call Next / Start / Complete, Skip, Recall, waiting list |
| Patient profile | Doctor | Allergies banner, medical info, visit history, and tabs for Notes, Prescriptions (with Print and Send to reception), Labs and Files |

The visual reference is the [Clinic Queue Management System design](https://claude.ai/artifact/SgNUoAmjJdkJAW6VQo3fY6). That design predates this scope: where the two differ, this document applies.

## 6. Database design

Nine MySQL tables, with `visits` at the center. All `id` columns are auto-increment integer primary keys; `?` marks a nullable column. The patient number printed on the ID card is `patients.id` shown as `P-` plus six digits (for example `P-000231`); it never changes and is never reused.

| Table | Columns | Keys and constraints |
| --- | --- | --- |
| `users` | id, name, username, password_hash, role (`reception`, `doctor`), created_at | unique username |
| `patients` | id, full_name, phone?, birth_date?, age?, sex?, created_at | index full_name, index phone (not unique) |
| `visits` | id, patient_id, visit_date, queue_number, reason, notes?, status, registered_by, registered_at, called_at?, notified_at?, started_at?, completed_at?, rx_sent_at?, rx_printed_at? | FK patient_id, registered_by; unique (visit_date, queue_number) |
| `patient_medical_info` | patient_id, blood_type?, allergies?, chronic_conditions?, updated_by, updated_at | PK and FK patient_id (one per patient) |
| `visit_notes` | visit_id, symptoms?, findings?, advice?, doctor_id, updated_at | PK and FK visit_id (one per visit) |
| `prescriptions` | id, visit_id, medicine, dosage, frequency, duration, instructions? | FK visit_id |
| `lab_results` | id, visit_id, test_name, result?, status (`requested`, `completed`), created_at | FK visit_id |
| `attachments` | id, visit_id, lab_result_id?, file_name, file_path, uploaded_by, created_at | FK visit_id, lab_result_id, uploaded_by |
| `payments` | id, visit_id, description, amount DECIMAL(10,2), method (`cash`, `telebirr`, `bank`), status (`paid`, `voided`), received_by, paid_at | FK visit_id, received_by |

## 7. API and real-time events

All endpoints are under `/api` and require a valid token, except login. Logout discards the token on the client.

| Method and path | Purpose | Role |
| --- | --- | --- |
| `POST /auth/login` | Log in | Public |
| `GET /patients?search=` | Search patients by name, phone or patient number | Reception, Doctor |
| `GET /clinic` | Clinic name, address and phone from configuration | Reception, Doctor |
| `POST /patients` | Create a patient | Reception |
| `PATCH /patients/:id` | Edit basic details | Reception |
| `GET /patients/:id/visits` | Visit dates and reasons | Reception, Doctor |
| `GET, PUT /patients/:id/medical-info` | Read or update medical info | Doctor |
| `GET /visits/today` | Today's queue | Reception, Doctor |
| `POST /visits` | Create a visit, assign queue number | Reception |
| `POST /visits/call-next` | Call the next waiting patient | Doctor |
| `POST /visits/:id/notified` | Mark patient notified | Reception |
| `POST /visits/:id/cancel` | Cancel a waiting visit | Reception |
| `POST /visits/:id/start`, `/complete`, `/skip`, `/recall` | Change visit state | Doctor |
| `GET, PUT /visits/:id/notes` | Read or save visit notes | Doctor |
| `GET, POST /visits/:id/prescriptions` | List or add medicines | GET: Doctor, and Reception only after the prescription is sent; POST: Doctor |
| `POST /visits/:id/prescription/send` | Send the prescription to reception's print queue (sets `rx_sent_at`, clears `rx_printed_at`) | Doctor |
| `POST /visits/:id/prescription/printed` | Mark a sent prescription as printed | Reception |
| `PATCH /prescriptions/:id` | Edit a medicine | Doctor |
| `GET, POST /visits/:id/labs` | List or request lab tests | Doctor |
| `PATCH /labs/:id` | Record a lab result | Doctor |
| `GET, POST /visits/:id/files` | List or upload files | Doctor |
| `GET /files/:id` | Download a file | Doctor |
| `GET, POST /visits/:id/payments` | List or record payments | Reception |
| `POST /payments/:id/void` | Void a payment | Reception |
| `GET /payments/today-total` | Today's total collected | Reception |

Socket.IO connections are authenticated. Events are emitted only after the database commit, and carry no medical data.

| Event | Sent when | Received by |
| --- | --- | --- |
| `visit:created` | Reception registers a visit | Doctor, Reception |
| `visit:called` | Doctor calls or recalls a patient | Reception, Doctor |
| `visit:notified` | Reception marks the patient notified | Doctor, Reception |
| `visit:updated` | Start, complete, skip or cancel | Doctor, Reception |
| `prescription:sent` | Doctor sends a prescription to reception | Reception |
| `prescription:printed` | Reception marks a prescription printed | Doctor |

## 8. Non-functional requirements

| ID | Category | Requirement |
| --- | --- | --- |
| NFR-01 | Performance | A call appears on the reception screen within 2 seconds on the clinic network |
| NFR-02 | Performance | Patient search returns results within 1 second for 50,000 patients |
| NFR-03 | Integrity | Queue numbering and Call Next run in transactions, so double clicks or simultaneous requests cannot duplicate a number or call two patients |
| NFR-04 | Reliability | After a refresh or reconnect, each screen reloads current state from the server, including an unacknowledged call |
| NFR-05 | Reliability | No action is shown as successful before the server confirms it; a lost connection is shown persistently |
| NFR-06 | Security | Passwords are hashed with bcrypt; role is read from the verified token, never from the request body |
| NFR-07 | Security | Traffic uses HTTPS; queries are parameterized; uploaded files are stored outside the public web root |
| NFR-08 | Privacy | Medical data is returned only to the doctor role and is never written to application logs |
| NFR-09 | Backup | The database and uploaded files are backed up daily to a second device or location, and a restore is tested before launch |
| NFR-10 | Usability | Reception can register a returning patient in under 15 seconds |
| NFR-11 | Compatibility | Works in current Chrome and Edge on desktop; the doctor screens also work on a tablet |
| NFR-12 | Time | Daily numbering resets at midnight Africa/Addis_Ababa time |

## 9. Delivery phases and acceptance criteria

Each phase is usable on its own and is accepted only when its test passes at the clinic.

| Phase | Delivers | Requirements | Accepted when |
| --- | --- | --- | --- |
| 1 | Queue, patients, history, visit notes, patient ID card | FR-01 to FR-22, FR-35, FR-38 | A full day of patients runs from registration to completion, and a returning patient's earlier notes appear for the doctor |
| 2 | Payments | FR-31 to FR-34 | Today's total matches the cash, Telebirr and bank receipts at closing |
| 3 | Prescriptions | FR-23 to FR-25, FR-36, FR-37 | The doctor writes a prescription and prints it; with one printer, the doctor sends it and reception prints it without seeing visit notes |
| 4 | Lab results and files | FR-26 to FR-30 | A requested test gets its result and file a day later, and a reception account is refused access to both |

## 10. Assumptions and open questions

### Assumptions

- One clinic, one doctor, one reception desk.
- User accounts are seeded by the developer; there is no sign-up.
- Payment does not gate the queue: a patient can be called whether or not a payment is recorded. Reception records what the patient actually paid, at any point in the visit, and can add several payments.
- The interface is in English.
- Printing uses the browser's print dialog. There is no direct printer integration.
- A resent prescription replaces the earlier one in reception's print queue and counts as not yet printed.

### Open questions for the clinic

- [ ] Should today's queue number also be printed on a small slip for the patient, or is the on-screen number enough?
- [ ] Are vitals (blood pressure, temperature, weight) needed, and who takes them? If yes, a vitals table is added.
- [ ] How reliable is the clinic's internet? If it drops often, the server should run on a computer inside the clinic over local Wi-Fi.
- [ ] Does the interface need Amharic?
- [ ] What rules apply in Ethiopia to storing patient medical records, including retention period and hosting location? Confirm before real patient data is entered.
