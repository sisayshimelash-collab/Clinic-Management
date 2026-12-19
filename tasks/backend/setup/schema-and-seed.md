# Task: Create database schema and seed users

**Task ID**: `T-02`
**Endpoint**: none (database scripts: `npm run db:setup`, `npm run db:check`, `npm run db:seed`; `db:schema` is an alias of `db:setup`)
**Depends on**: `T-01`
**Requirements**: see the FR/NFR IDs named in `tasks/MASTER_TASK_LIST.md` and `SRS Clinic Queue Management System.md`

## 1. API Documentation

- **Method / URL**: none. This task changes the database and adds two scripts.
- **Access**: run by the developer from the terminal.
- **Inputs**: `.env` values `DB_*`, `SEED_RECEPTION_PASSWORD`, `SEED_DOCTOR_PASSWORD`.
- **Outputs**: nine tables, and two users:
  | name | username | role |
  |------|----------|------|
  | Reception Desk | `reception1` | `reception` |
  | Doctor | `doctor1` | `doctor` |
- **Error cases**: a missing or too short seed password (under 8 characters) stops the seed script with a clear message and creates nothing.

## 2. Instructions

1. Create `Backend/db/schema.sql` with exactly this SQL (all nine tables, safe to run twice because of `IF NOT EXISTS`). The database itself (`DB_NAME`) is created by the developer beforehand; the file never creates or drops a database.

```sql
CREATE TABLE IF NOT EXISTS users (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  username      VARCHAR(50)  NOT NULL,
  password_hash VARCHAR(100) NOT NULL,
  role          ENUM('reception','doctor') NOT NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS patients (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  full_name  VARCHAR(120) NOT NULL,
  phone      VARCHAR(20)  NULL,
  birth_date DATE NULL,
  age        TINYINT UNSIGNED NULL,
  sex        ENUM('female','male') NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_patients_full_name (full_name),
  KEY idx_patients_phone (phone),
  CONSTRAINT chk_patients_age CHECK (age IS NULL OR age <= 120),
  CONSTRAINT chk_patients_birth_or_age CHECK (birth_date IS NOT NULL OR age IS NOT NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS visits (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  patient_id    INT UNSIGNED NOT NULL,
  visit_date    DATE NOT NULL,
  queue_number  INT UNSIGNED NOT NULL,
  reason        VARCHAR(255) NOT NULL,
  status        ENUM('waiting','called','in_consultation','completed','skipped','cancelled') NOT NULL DEFAULT 'waiting',
  registered_by INT UNSIGNED NOT NULL,
  registered_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  called_at     TIMESTAMP NULL,
  notified_at   TIMESTAMP NULL,
  started_at    TIMESTAMP NULL,
  completed_at  TIMESTAMP NULL,
  rx_sent_at    TIMESTAMP NULL,
  rx_printed_at TIMESTAMP NULL,
  UNIQUE KEY uq_visits_date_queue (visit_date, queue_number),
  KEY idx_visits_date_status (visit_date, status),
  KEY idx_visits_patient (patient_id, visit_date),
  CONSTRAINT fk_visits_patient FOREIGN KEY (patient_id) REFERENCES patients(id),
  CONSTRAINT fk_visits_registered_by FOREIGN KEY (registered_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS patient_medical_info (
  patient_id         INT UNSIGNED NOT NULL PRIMARY KEY,
  blood_type         VARCHAR(5) NULL,
  allergies          TEXT NULL,
  chronic_conditions TEXT NULL,
  updated_by         INT UNSIGNED NOT NULL,
  updated_at         TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_pmi_patient FOREIGN KEY (patient_id) REFERENCES patients(id),
  CONSTRAINT fk_pmi_user FOREIGN KEY (updated_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS visit_notes (
  visit_id   INT UNSIGNED NOT NULL PRIMARY KEY,
  symptoms   TEXT NULL,
  findings   TEXT NULL,
  advice     TEXT NULL,
  doctor_id  INT UNSIGNED NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_vn_visit FOREIGN KEY (visit_id) REFERENCES visits(id),
  CONSTRAINT fk_vn_doctor FOREIGN KEY (doctor_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS prescriptions (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  visit_id     INT UNSIGNED NOT NULL,
  medicine     VARCHAR(150) NOT NULL,
  dosage       VARCHAR(100) NOT NULL,
  frequency    VARCHAR(100) NOT NULL,
  duration     VARCHAR(100) NOT NULL,
  instructions VARCHAR(255) NULL,
  KEY idx_rx_visit (visit_id),
  CONSTRAINT fk_rx_visit FOREIGN KEY (visit_id) REFERENCES visits(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS lab_results (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  visit_id   INT UNSIGNED NOT NULL,
  test_name  VARCHAR(150) NOT NULL,
  result     TEXT NULL,
  status     ENUM('requested','completed') NOT NULL DEFAULT 'requested',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_lab_visit (visit_id),
  CONSTRAINT fk_lab_visit FOREIGN KEY (visit_id) REFERENCES visits(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS attachments (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  visit_id      INT UNSIGNED NOT NULL,
  lab_result_id INT UNSIGNED NULL,
  file_name     VARCHAR(255) NOT NULL,
  file_path     VARCHAR(500) NOT NULL,
  uploaded_by   INT UNSIGNED NOT NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_att_visit (visit_id),
  CONSTRAINT fk_att_visit FOREIGN KEY (visit_id) REFERENCES visits(id),
  CONSTRAINT fk_att_lab FOREIGN KEY (lab_result_id) REFERENCES lab_results(id),
  CONSTRAINT fk_att_user FOREIGN KEY (uploaded_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS payments (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  visit_id    INT UNSIGNED NOT NULL,
  description VARCHAR(255) NOT NULL,
  amount      DECIMAL(10,2) NOT NULL,
  method      ENUM('cash','telebirr','bank') NOT NULL,
  status      ENUM('paid','voided') NOT NULL DEFAULT 'paid',
  received_by INT UNSIGNED NOT NULL,
  paid_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_pay_visit (visit_id),
  KEY idx_pay_paid_at (paid_at),
  CONSTRAINT chk_pay_amount CHECK (amount > 0),
  CONSTRAINT fk_pay_visit FOREIGN KEY (visit_id) REFERENCES visits(id),
  CONSTRAINT fk_pay_user FOREIGN KEY (received_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
```

2. Create `Backend/db/setup.js` (`npm run db:setup`, `npm run db:check` for a connection test only, `npm run db:schema` as an alias). It reads only `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` from `.env` (not the server's full environment), connects, creates the database if the user may, runs `schema.sql`, then verifies the result in `information_schema` (nine tables, three check constraints, the `uq_visits_date_queue` key, 13 foreign keys). It refuses servers that do not enforce CHECK constraints (MySQL older than 8.0.16, MariaDB older than 10.2.1). On failure it prints the error code, the message and a plain-language hint, never the password, and exits 1.
3. Create `Backend/db/seed.js`:
   - Read `SEED_RECEPTION_PASSWORD` and `SEED_DOCTOR_PASSWORD` from `.env` with `dotenv` (not through `src/utils/env.js`, so seeding works before `PORT`, `CLIENT_ORIGIN` and the other server keys are set). Use `BCRYPT_ROUNDS`, default 10. Reject anything under 8 characters.
   - Hash each with `bcrypt.hash(password, env.BCRYPT_ROUNDS)`.
   - For each of the two users: if the username already exists, print `skipped <username>` and do nothing (never overwrite a password); otherwise insert it and print `created <username>`.
4. Add `SEED_RECEPTION_PASSWORD=` and `SEED_DOCTOR_PASSWORD=` (empty, with a comment "at least 8 characters, used only by npm run db:seed") to `Backend/.env.example`.
5. `src/utils/env.js` does not read the two seed keys.
6. Add `docs/architecture.md` with a short "Database" section: the table list, the rule that `visit_date` is computed in `APP_TIMEZONE` by the application, and that the patient number is `patients.id` shown as `P-` plus six digits.

## 3. Logic & Git Instructions

### Logic Steps

1. **Apply schema**: run `schema.sql` against `DB_NAME`. Running it again changes nothing.
2. **Check constraints**: `patients` rejects rows where both `birth_date` and `age` are NULL, and ages over 120. `payments` rejects amounts of 0 or less.
3. **Seed**: hash passwords with bcrypt, insert only users that do not exist yet.
4. **Safety**: no script prints a password or a hash.

### Acceptance Criteria

- [ ] `npm run db:setup` on an empty database creates exactly nine tables and every verification line prints `[ ok ]`
- [ ] Running `npm run db:setup` a second time succeeds and changes nothing
- [ ] `npm run db:seed` runs with only the `DB_*` and `SEED_*` keys in `.env`
- [ ] `npm run db:seed` creates `reception1` and `doctor1`; running it again prints `skipped` for both
- [ ] `users.password_hash` starts with `$2b$` (bcrypt) and no plain password is stored anywhere
- [ ] `INSERT INTO patients (full_name) VALUES ('x')` fails (neither birth date nor age)
- [ ] A second visit with the same `(visit_date, queue_number)` fails with a duplicate-key error
- [ ] `SHOW CREATE TABLE visits` shows the unique key `uq_visits_date_queue`
- [ ] Seed output never contains a password or hash

### Git Workflow

```bash
git checkout milestone/M0-foundation   # first task of the milestone: git checkout -b milestone/M0-foundation main
# Make your changes
git add .
git commit -m "[T-02] Create database schema and seed users"
# Push and open the milestone PR only when every task of the milestone is committed
```

### Task Checklist (tick before committing; list in the milestone PR description)

```markdown
- [ ] Code compiles with no errors (`npm run dev` starts cleanly)
- [ ] Postman/curl tests pass for all endpoints in this task
- [ ] All acceptance criteria from the task are met
- [ ] Files match the exact paths listed in the task
- [ ] No secrets, console.log or commented-out code committed
```

## 4. Logic Diagram

```mermaid
flowchart TD
    A["npm run db:setup"] --> B["Read schema.sql"]
    B --> C["Run all CREATE TABLE IF NOT EXISTS"]
    C -- MySQL error --> D["Print code and message, exit 1"]
    C -- OK --> E["Print Schema applied"]
    F["npm run db:seed"] --> G{"Seed passwords set and 8+ chars?"}
    G -- No --> H["Print which one, exit 1"]
    G -- Yes --> I{"Username exists?"}
    I -- Yes --> J["skipped"]
    I -- No --> K["bcrypt hash and INSERT, created"]
```

## 5. Open Questions (delete the section if empty)

- The SRS table for `visits` lists a `notes?` column, and a separate `visit_notes` table holds the medical notes. A `visits.notes` column would sit where reception can read it. This task **leaves `visits.notes` out** and keeps `reason` as the only free-text field on a visit. Confirm, or tell me what `visits.notes` was meant to hold.
