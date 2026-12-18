# Task: Search patients

**Task ID**: `T-08`
**Endpoint**: `GET /api/patients?search=`
**Depends on**: `T-02`, `T-05`
**Requirements**: see the FR/NFR IDs named in `tasks/MASTER_TASK_LIST.md` and `SRS Clinic Queue Management System.md`

## 1. API Documentation

- **Method**: `GET`
- **URL**: `/api/patients?search=<text>`
- **Access**: Protected (Requires Bearer Token), roles `reception` and `doctor`
- **Query**:
  ```json
  {
    "search": "string (2-60 chars after trimming, required): a name part, a phone part, a patient number such as P-000231, or an id such as 231"
  }
  ```
- **Response (200 OK)**: at most 20 patients, best match first.
  ```json
  {
    "success": true,
    "message": "Patients found.",
    "data": {
      "patients": [
        {
          "id": 231,
          "patient_number": "P-000231",
          "full_name": "Mulu Alemu",
          "phone": "0911223344",
          "birth_date": null,
          "age": 34,
          "sex": "female",
          "created_at": "2026-12-18T07:40:12.000Z"
        }
      ],
      "count": 1
    }
  }
  ```
- **Error Responses**:
  | Status | When | Body `message` |
  |--------|------|----------------|
  | 400 | `search` missing or shorter than 2 characters | "Validation failed." |
  | 401 | Missing or invalid token | "Authentication required." |

## 2. Instructions

1. Create `src/utils/patient-number.js`:
   - `formatPatientNumber(id)` returns `'P-' + String(id).padStart(6, '0')`.
   - `parsePatientNumber(text)` returns the integer id for `P-000231`, `p-231` or `231` (digits only, at most 9 digits, no leading `0` unless it follows `P-`); otherwise `null`.
2. Create `src/utils/mappers.js` with `toPatient(row)`: returns `{ id, patient_number, full_name, phone, birth_date, age, sex, created_at }` (`created_at` as an ISO string). This is the only place a patient row becomes JSON.
3. Create `src/api/patients/validations/patients.validation.js`: `searchPatientsValidation` = `query('search').trim().isLength({ min: 2, max: 60 })`, then `validate`.
4. Create `src/api/patients/service/patients.service.js` with `searchPatientsService(search)`:
   - Escape `\`, `%` and `_` in the text, then use `%text%`.
   - `id = parsePatientNumber(search)`.
   - Query (parameterized): `SELECT ... FROM patients WHERE full_name LIKE ? OR phone LIKE ? OR id = ? ORDER BY (id = ?) DESC, full_name ASC LIMIT 20`. When `id` is `null`, pass `0` for both id placeholders so nothing matches by id.
   - Return `rows.map(toPatient)`.
5. Create `src/api/patients/controller/patients.controller.js`: `searchPatientsController` wrapped in `asyncHandler`; responds with `{ patients, count }`.
6. Create `src/api/patients/routes/patients.routes.js`: `router.get('/', authenticate, authorize('reception', 'doctor'), searchPatientsValidation, searchPatientsController)`.
7. Mount in `src/api/routes.js`: `router.use('/patients', patientsRoutes)`.
8. Create `Backend/scripts/seed-patients.js` (development only): `node scripts/seed-patients.js --count 50000` inserts that many fake patients in batches of 1000. Refuse to run when `NODE_ENV=production`.
9. Add `Backend/tests/patients.search.test.js`.

## 3. Logic & Git Instructions

### Logic Steps

1. **Validate** the search text (2 to 60 characters).
2. **Interpret** it: a patient number or plain id also matches by id.
3. **Query** names and phones with an escaped `LIKE`, plus the id match; exact id match sorts first.
4. **Limit** to 20 rows.
5. **Map** rows through `toPatient`; no medical data is ever selected.

### Acceptance Criteria

- [ ] Searching `mulu` returns patients whose name contains `mulu`, case-insensitive
- [ ] Searching `0911` returns patients whose phone contains `0911`
- [ ] Searching `P-000231` and `231` both return patient 231 first
- [ ] Searching `%` or `_` does not return every patient (wildcards are escaped)
- [ ] A one-character search returns 400
- [ ] At most 20 results are returned
- [ ] Each result has `patient_number` formatted `P-` plus six digits
- [ ] With 50,000 patients (from `seed-patients.js`) a search responds in under 1 second (NFR-02); record the measured time in the PR description
- [ ] Reception and doctor tokens both work; no token returns 401
- [ ] The response contains no medical fields

### Git Workflow

```bash
git checkout milestone/M1-patients-and-queue   # first task of the milestone: git checkout -b milestone/M1-patients-and-queue main
# Make your changes
git add .
git commit -m "[T-08] Search patients"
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
    A["Client Request GET /api/patients?search="] --> B["authenticate, authorize reception or doctor"]
    B -- Rejected --> C["Return 401 or 403"]
    B -- OK --> D["Validate search 2-60 chars"]
    D -- Invalid --> E["Return 400 Bad Request"]
    D -- Valid --> F["Escape LIKE wildcards, parse patient number"]
    F --> G["SELECT by name, phone or id, LIMIT 20"]
    G --> H["Return 200 with patients and count"]
```
