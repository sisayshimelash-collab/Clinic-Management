-- Clinic Queue Management System: full schema (T-02).
-- Safe to run more than once. The database named in DB_NAME must already exist.
-- Run with: npm run db:schema
-- The patient number printed on the ID card is patients.id shown as P- plus six digits.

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
