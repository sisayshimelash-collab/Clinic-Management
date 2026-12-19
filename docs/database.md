# Database design

MySQL 8 or MariaDB 10.5+ (developed against MariaDB 10.11), nine tables, defined in [`Backend/db/schema.sql`](../Backend/db/schema.sql). That file is the source of truth: if this document and the SQL disagree, the SQL wins, and this document should be fixed in the same change. Table rules and decisions are summarised in [architecture.md](architecture.md).

## 1. Entity-relationship diagram

`visits` is the centre: one row per patient visit, and almost everything else hangs off it. Only keys are drawn here; every column is listed in section 3.

```mermaid
erDiagram
    users ||--o{ visits : "registers"
    patients ||--o{ visits : "has"
    patients ||--o| patient_medical_info : "has one"
    users ||--o{ patient_medical_info : "updates"
    visits ||--o| visit_notes : "has one"
    users ||--o{ visit_notes : "writes"
    visits ||--o{ prescriptions : "has"
    visits ||--o{ lab_results : "has"
    visits ||--o{ attachments : "has"
    lab_results |o--o{ attachments : "may have"
    users ||--o{ attachments : "uploads"
    visits ||--o{ payments : "has"
    users ||--o{ payments : "receives"

    users {
        int id PK
        string username UK
        enum role "reception or doctor"
    }
    patients {
        int id PK
        string full_name
        date birth_date "optional"
        int age "optional"
    }
    visits {
        int id PK
        int patient_id FK
        int registered_by FK
        date visit_date
        int queue_number "unique with visit_date"
        enum status
    }
    patient_medical_info {
        int patient_id PK, FK
        int updated_by FK
    }
    visit_notes {
        int visit_id PK, FK
        int doctor_id FK
    }
    prescriptions {
        int id PK
        int visit_id FK
    }
    lab_results {
        int id PK
        int visit_id FK
        enum status "requested or completed"
    }
    attachments {
        int id PK
        int visit_id FK
        int lab_result_id FK "optional"
        int uploaded_by FK
    }
    payments {
        int id PK
        int visit_id FK
        int received_by FK
        enum status "paid or voided"
    }
```

Reading the notation: `||--o{` means "exactly one on the left, zero or more on the right". `||--o|` means a table has at most one row for each parent row. `|o--o{` means the parent is optional (an attachment may belong to a visit only, with no lab result).

## 2. Who can read and write each table

The rules are enforced by the backend (SRS section 4), never by the screens. Reception handles identity and money; the doctor handles everything medical.

| Table | Reception | Doctor | Notes |
| --- | --- | --- | --- |
| `users` | none | none | Only the login endpoint reads it. No screen lists users. |
| `patients` | read, create, edit | read | Basic details only. |
| `visits` | read, create, cancel, mark notified | read, call, start, complete, skip, recall | Contains the reason for the visit, which both roles may see. |
| `patient_medical_info` | **no access** | read, write | Blood type, allergies, chronic conditions. |
| `visit_notes` | **no access** | read, write | Symptoms, findings, advice. |
| `prescriptions` | read, only after the doctor sends it, to print | read, write | Reception never sees other medical data. |
| `lab_results` | **no access** | read, write | |
| `attachments` | **no access** | read, upload, download | The files themselves live outside the web root. |
| `payments` | read, record, void | **no access** | |

Real-time events and application logs never contain rows from the medical tables (NFR-08).

## 3. Tables and columns

Types are MySQL types. "Required" means `NOT NULL`. Every `id` is an auto-increment `INT UNSIGNED`. All timestamps are stored in UTC.

### 3.1 `users`

Reception and doctor accounts. Created by the seed script (`npm run db:seed`); there is no sign-up.

| Column | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` | INT UNSIGNED, PK | yes | |
| `name` | VARCHAR(100) | yes | Display name shown in the sidebar. |
| `username` | VARCHAR(50) | yes | Login name. Unique. |
| `password_hash` | VARCHAR(100) | yes | bcrypt hash. Never returned by any endpoint. |
| `role` | ENUM(`reception`, `doctor`) | yes | Decides which screens and endpoints the user may use. |
| `created_at` | TIMESTAMP | yes | Defaults to now. |

### 3.2 `patients`

One row per person, whether or not they have visited today.

| Column | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` | INT UNSIGNED, PK | yes | Also the patient number on the ID card: `P-` plus six digits (id 231 is `P-000231`). Derived by the application, not stored, never changes. |
| `full_name` | VARCHAR(120) | yes | |
| `phone` | VARCHAR(20) | no | Digits and `+`, spaces and hyphens removed. Not unique: family members may share a phone. |
| `birth_date` | DATE | no | |
| `age` | TINYINT UNSIGNED | no | Age in years as the patient stated it. Shown exactly as entered; never recalculated. |
| `sex` | ENUM(`female`, `male`) | no | |
| `created_at` | TIMESTAMP | yes | |

Constraints: at least one of `birth_date` or `age` must be present, and `age` must be 120 or less. The database enforces both, as well as the API.

### 3.3 `visits`

One row per visit. Holds the queue number and the whole life of the visit through its status and timestamps.

| Column | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` | INT UNSIGNED, PK | yes | |
| `patient_id` | INT UNSIGNED, FK to `patients` | yes | |
| `visit_date` | DATE | yes | The clinic day, computed by the application in `Africa/Addis_Ababa` (not by the MySQL clock). |
| `queue_number` | INT UNSIGNED | yes | 1, 2, 3, ... for that day. Unique together with `visit_date`. Cancelled visits keep their number; numbers are never reused. |
| `reason` | VARCHAR(255) | yes | Why the patient came, entered by reception. The only free-text field on a visit that reception can see. |
| `status` | ENUM(`waiting`, `called`, `in_consultation`, `completed`, `skipped`, `cancelled`) | yes | See section 5. Defaults to `waiting`. |
| `registered_by` | INT UNSIGNED, FK to `users` | yes | The reception user who registered the visit. |
| `registered_at` | TIMESTAMP | yes | When the visit was registered. |
| `called_at` | TIMESTAMP | no | Set when the doctor calls or recalls the patient. |
| `notified_at` | TIMESTAMP | no | Set when reception marks the patient notified. Cleared by a recall. "Notified" is a timestamp, not a status. |
| `started_at` | TIMESTAMP | no | Set when the consultation starts. |
| `completed_at` | TIMESTAMP | no | Set when the doctor completes the visit. |
| `rx_sent_at` | TIMESTAMP | no | Set when the doctor sends the prescription to reception's print queue (Milestone 4). |
| `rx_printed_at` | TIMESTAMP | no | Set when reception marks it printed. Cleared when the prescription is sent again. |

There is deliberately **no `notes` column** on `visits`: medical notes live in `visit_notes`, which reception cannot read.

### 3.4 `patient_medical_info`

At most one row per patient. The primary key is the patient id.

| Column | Type | Required | Meaning |
| --- | --- | --- | --- |
| `patient_id` | INT UNSIGNED, PK and FK to `patients` | yes | |
| `blood_type` | VARCHAR(5) | no | For example `O+`. |
| `allergies` | TEXT | no | Shown prominently at the top of the patient profile. |
| `chronic_conditions` | TEXT | no | |
| `updated_by` | INT UNSIGNED, FK to `users` | yes | |
| `updated_at` | TIMESTAMP | yes | Updates automatically on every change. |

### 3.5 `visit_notes`

At most one row per visit. All three note fields are optional, and a visit can be completed with no row at all.

| Column | Type | Required | Meaning |
| --- | --- | --- | --- |
| `visit_id` | INT UNSIGNED, PK and FK to `visits` | yes | |
| `symptoms` | TEXT | no | |
| `findings` | TEXT | no | |
| `advice` | TEXT | no | |
| `doctor_id` | INT UNSIGNED, FK to `users` | yes | |
| `updated_at` | TIMESTAMP | yes | Updates automatically; the screen shows it as the autosave time. |

### 3.6 `prescriptions`

Zero or more medicine lines per visit. Together they form the prescription that the doctor prints or sends to reception.

| Column | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` | INT UNSIGNED, PK | yes | |
| `visit_id` | INT UNSIGNED, FK to `visits` | yes | |
| `medicine` | VARCHAR(150) | yes | |
| `dosage` | VARCHAR(100) | yes | For example "1 tablet". |
| `frequency` | VARCHAR(100) | yes | For example "once daily". |
| `duration` | VARCHAR(100) | yes | For example "30 days". |
| `instructions` | VARCHAR(255) | no | |

### 3.7 `lab_results`

A requested test, completed later when the result is recorded.

| Column | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` | INT UNSIGNED, PK | yes | |
| `visit_id` | INT UNSIGNED, FK to `visits` | yes | |
| `test_name` | VARCHAR(150) | yes | |
| `result` | TEXT | no | Empty until the result is recorded. |
| `status` | ENUM(`requested`, `completed`) | yes | Defaults to `requested`. |
| `created_at` | TIMESTAMP | yes | When the test was requested. |

### 3.8 `attachments`

Metadata for an uploaded PDF, JPG or PNG. The file is on disk, outside the public web root, and is served only to an authenticated doctor.

| Column | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` | INT UNSIGNED, PK | yes | |
| `visit_id` | INT UNSIGNED, FK to `visits` | yes | |
| `lab_result_id` | INT UNSIGNED, FK to `lab_results` | no | Set when the file belongs to a lab result; empty when it belongs to the visit. |
| `file_name` | VARCHAR(255) | yes | The original name, shown to the doctor. |
| `file_path` | VARCHAR(500) | yes | Where the file is stored on the server. Never sent to the browser. |
| `uploaded_by` | INT UNSIGNED, FK to `users` | yes | |
| `created_at` | TIMESTAMP | yes | |

### 3.9 `payments`

What the patient actually paid, recorded by reception. A visit can have several payments. A wrong payment is voided, never deleted, so the day's total can always be audited.

| Column | Type | Required | Meaning |
| --- | --- | --- | --- |
| `id` | INT UNSIGNED, PK | yes | |
| `visit_id` | INT UNSIGNED, FK to `visits` | yes | |
| `description` | VARCHAR(255) | yes | For example "Consultation fee". |
| `amount` | DECIMAL(10,2) | yes | In ETB. Must be greater than 0 (the database enforces it). |
| `method` | ENUM(`cash`, `telebirr`, `bank`) | yes | |
| `status` | ENUM(`paid`, `voided`) | yes | Defaults to `paid`. Voided payments are excluded from totals. |
| `received_by` | INT UNSIGNED, FK to `users` | yes | |
| `paid_at` | TIMESTAMP | yes | |

## 4. Indexes and constraints, and why each exists

| Table | Name | Columns | Why |
| --- | --- | --- | --- |
| `users` | `uq_users_username` | `username` | Unique login names. |
| `patients` | `idx_patients_full_name` | `full_name` | Name search (FR-05). |
| `patients` | `idx_patients_phone` | `phone` | Phone search. Not unique. |
| `visits` | `uq_visits_date_queue` | `visit_date`, `queue_number` | The last guard against two visits getting the same number on one day (NFR-03). |
| `visits` | `idx_visits_date_status` | `visit_date`, `status` | Today's queue and "next waiting patient". |
| `visits` | `idx_visits_patient` | `patient_id`, `visit_date` | A patient's visit history, newest first. |
| `prescriptions` | `idx_rx_visit` | `visit_id` | List a visit's medicines. |
| `lab_results` | `idx_lab_visit` | `visit_id` | List a visit's tests. |
| `attachments` | `idx_att_visit` | `visit_id` | List a visit's files. |
| `payments` | `idx_pay_visit` | `visit_id` | List a visit's payments. |
| `payments` | `idx_pay_paid_at` | `paid_at` | Today's total collected. |

Search note: a search such as `%mulu%` matches inside a name, so MySQL cannot use `idx_patients_full_name` for it and scans the table. At 50,000 patients that is expected to stay under the 1-second target (NFR-02), and T-08 requires measuring it. If it ever does not, a prefix search or a full-text index is the fix.

Check constraints: `patients` needs `birth_date` or `age`, and `age <= 120`; `payments.amount > 0`.

Foreign keys have no cascading deletes. Nothing is deleted in version 1: visits are cancelled, payments are voided, and no endpoint deletes a patient or a record.

## 5. Status values

### Visit status

```mermaid
stateDiagram-v2
    [*] --> waiting
    waiting --> called: doctor, Call Next
    waiting --> cancelled: reception, Cancel
    called --> in_consultation: doctor, Start
    called --> skipped: doctor, Skip
    called --> called: doctor, Recall
    skipped --> called: doctor, Recall
    in_consultation --> completed: doctor, Complete
```

These are the only allowed transitions. Only one visit per day may be `called` or `in_consultation` at a time. `completed` and `cancelled` are final.

| Status | Timestamp it sets |
| --- | --- |
| `waiting` | `registered_at` (on creation) |
| `called` | `called_at`; a recall resets `called_at` and clears `notified_at` |
| `in_consultation` | `started_at` |
| `completed` | `completed_at` |
| `skipped`, `cancelled` | none |

### Other status columns

| Column | Values | Rule |
| --- | --- | --- |
| `lab_results.status` | `requested` then `completed` | Becomes `completed` when the result is recorded. |
| `payments.status` | `paid` then `voided` | Voiding is one-way; there is no un-void. |

## 6. Things that are not stored in the database

| Value | How it is produced |
| --- | --- |
| Patient number (`P-000231`) | Built from `patients.id` by the application. |
| Age shown on screens | `birth_date` is used when present; otherwise `age` exactly as entered. |
| Prescription "sent / printed" state | Derived from `rx_sent_at` and `rx_printed_at` on `visits`. |
| Today's total collected | Sum of `payments.amount` where `status = 'paid'` and `paid_at` falls on today's clinic day. |
| Queue statistics on the dashboards | Counted from today's visits on the screen; no separate table. |
| Clinic name, address and phone | Read from the server's environment (`CLINIC_*`). |

## 7. Keeping this document correct

When `schema.sql` changes, update this file in the same commit: the diagram, the column tables, the access table if permissions change, and the index list. The T-02 tests check the SQL text; they do not check this document.
