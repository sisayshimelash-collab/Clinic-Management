# Architecture

Short notes on the decisions that are easy to get wrong. Task files in `tasks/` hold the detail.

## Database

MySQL 8 or MariaDB 10.5+ (developed and tested against MariaDB 10.11), nine tables, created by `Backend/db/schema.sql` through `npm run db:setup`. The file is safe to run
twice and never creates or drops the database itself; create `DB_NAME` first.

| Table | Purpose |
| --- | --- |
| `users` | Reception and doctor accounts (seeded, no sign-up) |
| `patients` | Basic details; `birth_date` and `age` are both optional but at least one is required |
| `visits` | One row per visit, with queue number, status and timestamps; the centre of the model |
| `patient_medical_info` | One row per patient: blood type, allergies, chronic conditions |
| `visit_notes` | One row per visit: symptoms, findings, advice |
| `prescriptions` | Medicine lines for a visit |
| `lab_results` | Requested and completed lab tests |
| `attachments` | Uploaded files for a visit or a lab result |
| `payments` | Payments recorded by reception; voided, never deleted |

Rules to keep:

- **Dates.** `visit_date` is computed by the application in `APP_TIMEZONE` (Africa/Addis_Ababa), not by the MySQL
  clock, so queue numbers restart at local midnight. Timestamps are stored in UTC.
- **Queue numbers.** `UNIQUE (visit_date, queue_number)` is the last guard against duplicates; the number is
  assigned inside a transaction (T-14).
- **Patient number.** `P-` plus the six-digit `patients.id` (for example `P-000231`). It is derived, not stored,
  and never changes.
- **Age.** `age` is shown exactly as entered; it is not recalculated.
- **`visits.notes` is intentionally absent.** Medical notes live in `visit_notes`, which reception cannot read.
- **Payments never gate the queue.** A visit can be called with or without a payment.

## Real-time

Socket.IO runs on the same HTTP server and port as the API (`src/realtime/socket.js`).

- **Connecting.** The client calls `io(API_URL, { auth: { token } })` with the same JWT the API uses. A missing,
  invalid or expired token fails the handshake with `connect_error: unauthorized`. CORS allows only `CLIENT_ORIGIN`.
- **Rooms.** Each socket joins `role:reception` or `role:doctor`. A socket is disconnected when its token expires.
- **Server to client only.** Clients send nothing in version 1; the server has no handlers for client events.
- **Events.**

| Event | Sent when | Payload |
| --- | --- | --- |
| `visit:created` | Reception registers a visit | `{ visit }` |
| `visit:called` | Doctor calls or recalls a patient | `{ visit }` |
| `visit:notified` | Reception marks the patient notified | `{ visit }` |
| `visit:updated` | Start, complete, skip or cancel | `{ visit }` |

  Reception and doctor both receive all four. `prescription:sent` and `prescription:printed` are added in
  Milestone 4.
- **No medical data.** `visit` is the visit summary (visit fields, status, timestamps and the patient's basic
  details). Never notes, prescriptions, labs, files, allergies or payments.
- **Who emits.** Controllers call `emitEvent(name, payload)` after the service has returned, which means the
  transaction has committed. Services never import `socket.js`. An unknown event name throws.

## Seeding

`npm run db:seed` creates `reception1` and `doctor1` from `SEED_RECEPTION_PASSWORD` and `SEED_DOCTOR_PASSWORD`.
Users that already exist are skipped and their passwords are never overwritten.
