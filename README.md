# 🏥 PulseCare HMS — Smart Hospital Management System

[![React](https://img.shields.io/badge/React-19.0-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Express.js](https://img.shields.io/badge/Express.js-5.0-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![Vite](https://img.shields.io/badge/Vite-8.3-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)
[![License](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Academic Project](https://img.shields.io/badge/Type-College%20Major%20Project-blueviolet)]()

> **PulseCare HMS** is a full-stack, role-based healthcare operations and hospital management portal built for the 4 core hospital stakeholders (**Patient**, **Receptionist**, **Doctor**, and **Hospital Admin**). Powered by **React 19**, **Express.js 5**, **JWT + bcryptjs RBAC**, **Shared Full-Stack Domain Validation**, **Append-Only Audit Logging**, and **Vite**.

---

## 👥 Stakeholders, Roles & Demo Credentials

Passwords are stored hashed with `bcryptjs` in `server/initialData.json` / `server/data.json`. Authentication issues an `8h` JWT (`POST /api/auth/login`). The login screen also includes 4 one-click **Demo Login** buttons:

| Stakeholder Role | Role Key | Demo Email | Demo Password | Linked Profile | Primary Responsibilities |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Hospital Admin** | `admin` | `admin@pulsecare.org` | `Admin@123` | `null` | Live operational KPIs, add/edit doctors & users, bed maintenance flags, read-only billing audit, immutable audit log, database reset |
| **Receptionist** | `receptionist` | `reception@pulsecare.org` | `Reception@123` | `null` | Register patients, book/check-in/cancel appointments, admit & discharge ward beds, generate invoices & collect payments |
| **Doctor** | `doctor` | `dr.priya@pulsecare.org` *(+ `dr.rajesh`, `dr.sunita`, `dr.amit`)* | `Doctor@123` | `doc-1`..`doc-4` | View own OPD queue and own patients' vitals/allergies/history; issue prescriptions for own `Checked-In` appointments |
| **Patient** | `patient` | `rahul.mehta@example.com` *(+ `ananya.roy`, `vikram.singh`, `meera.patel`, `harpreet.k`)* | `Patient@123` | `pat-1`..`pat-5` | View own profile, vitals, appointments, prescriptions & invoices; book/cancel own `Scheduled` appointments; pay own bills |

---

## 🔐 Server-Enforced Role Permission Matrix

Every protected endpoint enforces `authenticate()` (`401` if missing/invalid JWT) and `authorizeRoles(...roles)` (`403` if role or record ownership is unauthorized). Offline `localStorage` fallback enforces the exact same login and role checks (no session = Login screen).

| Capability / Operation | Patient | Receptionist | Doctor | Hospital Admin |
| :--- | :---: | :---: | :---: | :---: |
| Read Doctors Roster | ✅ | ✅ | ✅ (own) | ✅ |
| Add / Edit Doctors (`POST/PATCH /api/doctors`) | ❌ `403` | ❌ `403` | ❌ `403` | ✅ |
| Manage User Accounts (`GET/POST/PATCH /api/users`) | ❌ `403` | ❌ `403` | ❌ `403` | ✅ |
| Read Patient Profiles (`GET /api/patients`, `/:id`) | ✅ (own only, else `403`) | ✅ (all) | ✅ (own queue only, else `403`) | ✅ (all) |
| Register New Patient (`POST /api/patients`) | ❌ `403` | ✅ | ❌ `403` | ❌ `403` |
| Book Appointment (`POST /api/appointments`) | ✅ (own only, else `403`) | ✅ (anyone) | ❌ `403` | ❌ `403` |
| Cancel Appointment (`PATCH /api/appointments/:id`) | ✅ (own `Scheduled` only; `400` after check-in) | ✅ (`Scheduled` / `Checked-In`) | ❌ `403` | ❌ `403` |
| Check-In Appointment (`Scheduled -> Checked-In`) | ❌ `403` | ✅ | ❌ `403` | ❌ `403` |
| Issue Prescription (`POST /api/prescriptions`) | ❌ `403` | ❌ `403` | ✅ (own `Checked-In` only; `400` before check-in) | ❌ `403` |
| Read Prescriptions (`GET /api/prescriptions`) | ✅ (own) | ❌ `403` | ✅ (own) | ❌ `403` |
| Admit / Discharge Beds (`Available <-> Occupied`) | ❌ `403` | ✅ | ❌ `403` | ❌ `403` |
| Bed Maintenance Flag (`Available <-> Maintenance`) | ❌ `403` | ❌ `403` | ❌ `403` | ✅ |
| Read Bills (`GET /api/bills`, `GET /api/bills/:id`) | ✅ (own only, else `403`) | ✅ (all) | ❌ `403` | ✅ (read-only) |
| Generate Bill (`POST /api/bills`) | ❌ `403` | ✅ | ❌ `403` | ❌ `403` |
| Pay Bill (`PATCH /api/bills/:id/pay`) | ✅ (own only, else `403`) | ✅ (any pending) | ❌ `403` | ❌ `403` |
| Read Append-Only Audit Log (`GET /api/audit-logs`) | ❌ `403` | ❌ `403` | ❌ `403` | ✅ |
| Reset Demo Database (`POST /api/reset`) | ❌ `403` | ❌ `403` | ❌ `403` | ✅ |

---

## 📊 Appointment Lifecycle, Audit Log & Timestamp KPIs

- **Appointment Flow:** `Scheduled` (Patient/Receptionist books) -> `Checked-In` (Receptionist checks in patient, recording `checkedInAt`) -> `Completed` (Doctor issues Rx, recording `completedAt`). Patients can cancel only while `Scheduled` (`400` after check-in); doctors cannot issue a prescription before check-in (`400`).
- **Operational KPIs (Hospital Admin):**
  - **Average OPD Wait Time:** `mean(completedAt - checkedInAt)` across completed consultations.
  - **Billing Turnaround Time:** `mean(paidAt - generatedAt)` across settled invoices.
  - **Bed Occupancy %:** `(occupiedBeds / totalBeds) * 100`.
- **Immutable Audit Log:** Every create and update operation appends `{ id, time, userId, role, action, entity, entityId }` to `auditLog` in `data.json`. No update or delete endpoint exists.

---

## ✅ Full-Stack Domain Validation (`shared/validation.js`)

- **Patient (`validatePatient`):** `name` 2–60 letters/spaces/`.`/`'`/`-` (no digits); `age` integer `0–120`; `gender` & `bloodGroup` whitelisted; `phone` valid 10-digit Indian mobile (`6–9`) normalized to `+91 XXXXX XXXXX` (`409` on duplicate); `email` required valid format (`409` on duplicate); `address` 5–200 chars; `emergencyContact` name + valid phone different from patient's phone; `allergies` max 10 items (2–40 chars each, `"None"` -> `[]`); numeric `vitals` (`systolic` `70–250`, `diastolic` `40–150`, `systolic > diastolic`, `pulse` `30–220`, `sugar` `20–600`).
- **Doctor (`validateDoctor`):** `name` normalized to `Dr. <Name>` (never `Dr. Dr.`); `department` in `DEPARTMENTS`; `specialty` & `qualification` 2–80 chars; `experience` `0–60`; `fee` integer `₹100–₹20,000`; `room` required; unique `phone` & `email` (`409`); `timing` start < end; `availableDays` >= 1 weekday.
- **Appointment (`validateAppointment`):** existing `patientId` & `doctorId` (`404`); server derives names/department/fee; local calendar `date` today up to 90 days ahead matching `doctor.availableDays`; `timeSlot` in `TIME_SLOTS`, inside `doctor.timing`, and future if today; `reason` 5–300 chars; rejects double-booking (`409`); sequential tokens per doctor per date (`CAR-01`, `CAR-02`, ...).
- **Prescription (`validatePrescription`):** existing `Checked-In` `appointmentId`; matching `doctorId`/`patientId`; `diagnosis` 3–200 chars; 1–20 `medicines` (`name`, `dosage`, `timing`, positive `days`); `followUpDate` not in past; **Drug Allergy Check** (direct + cross-reactive map e.g. `Penicillin -> amoxicillin/ampicillin`, `Sulfa -> sulfamethoxazole`) blocks submission (`400`) without explicit `acknowledgeAllergyRisk: true` and returns `warnings`.
- **Beds & Billing (`validateBedUpdate`, `validateBillCreate`, `validatePayment`):** bed must be `Available` before occupying (`409`), prevents double-admission (`409`), blocks `Occupied -> Maintenance` (`409`); validates itemized bill lines (5% GST); prevents re-paying a `Paid` bill (`409`, never overwrites `paidAt`).

### Error Response Format
```json
{
  "success": false,
  "message": "Role \"doctor\" is not permitted to access this resource",
  "errors": {
    "role": "Forbidden for your role"
  }
}
```

---

## 📡 REST API Specifications

| Method | Endpoint | Roles Allowed | Success | Error Codes | Description |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/login` | Public | `200` | `400`, `401` | Authenticates user with `bcryptjs` and issues `8h` JWT |
| `GET` | `/api/auth/me` | All authenticated | `200` | `401` | Returns active JWT user identity |
| `GET` | `/api/data` | All authenticated | `200` | `401`, `500` | Fetches role-scoped hospital state & Admin KPIs |
| `GET` | `/api/doctors` | All authenticated | `200` | `401` | Lists specialist doctors roster |
| `POST` | `/api/doctors` | `admin` | `201` | `400`, `401`, `403`, `409` | Onboards new doctor & creates linked user account |
| `PATCH` | `/api/doctors/:id` | `admin` | `200` | `400`, `401`, `403`, `404`, `409` | Updates existing doctor roster details |
| `GET` | `/api/users` | `admin` | `200` | `401`, `403` | Lists sanitized user accounts |
| `POST` | `/api/users` | `admin` | `201` | `400`, `401`, `403`, `409` | Creates staff/user account with hashed password |
| `PATCH` | `/api/users/:id` | `admin` | `200` | `400`, `401`, `403`, `404`, `409` | Updates user role, profile, or password |
| `GET` | `/api/patients` | All authenticated | `200` | `401`, `403` | Lists patients scoped to caller's role |
| `GET` | `/api/patients/:id` | All authenticated | `200` | `401`, `403`, `404` | Reads single patient record (ownership enforced) |
| `POST` | `/api/patients` | `receptionist` | `201` | `400`, `401`, `403`, `409` | Registers patient & provisions linked patient login |
| `GET` | `/api/appointments` | All authenticated | `200` | `401`, `403` | Lists appointments scoped to caller's role |
| `POST` | `/api/appointments` | `patient`, `receptionist` | `201` | `400`, `401`, `403`, `404`, `409` | Books OPD appointment with sequential daily token |
| `PATCH` | `/api/appointments/:id` | `patient`, `receptionist` | `200` | `400`, `401`, `403`, `404`, `409` | Checks in (`receptionist`) or cancels appointment |
| `GET` | `/api/prescriptions` | `patient`, `doctor` | `200` | `401`, `403` | Lists own prescriptions |
| `POST` | `/api/prescriptions` | `doctor` | `201` | `400`, `401`, `403`, `404`, `409` | Issues Rx for own `Checked-In` appointment & completes it |
| `GET` | `/api/beds` | `receptionist`, `admin` | `200` | `401`, `403` | Lists ward bed occupancy & maintenance matrix |
| `PATCH` | `/api/beds/:id` | `receptionist`, `admin` | `200` | `400`, `401`, `403`, `404`, `409` | Admits/discharges (`receptionist`) or flags maintenance (`admin`) |
| `GET` | `/api/bills` | `patient`, `receptionist`, `admin` | `200` | `401`, `403` | Lists invoices (own for `patient`, all for `receptionist`/`admin`) |
| `GET` | `/api/bills/:id` | `patient`, `receptionist`, `admin` | `200` | `401`, `403`, `404` | Reads single invoice (`403` on another patient's bill) |
| `POST` | `/api/bills` | `receptionist` | `201` | `400`, `401`, `403`, `404` | Generates new itemized invoice (`generatedAt` recorded) |
| `PATCH` | `/api/bills/:id/pay` | `patient`, `receptionist` | `200` | `400`, `401`, `403`, `404`, `409` | Settles pending invoice (`paidAt` recorded) |
| `GET` | `/api/audit-logs` | `admin` | `200` | `401`, `403` | Reads append-only security & mutation audit log |
| `POST` | `/api/reset` | `admin` | `200` | `401`, `403`, `500` | Resets database to initial seeded records |

---

## 🚀 Quick Start & Verification

```bash
npm install
npm run server   # Express 5 API at http://localhost:5000 (JWT_SECRET optional env var)
npm run dev      # Vite frontend at http://localhost:5173
npm run lint     # Oxlint static analysis
npm run test     # node:test validation, API, offline & RBAC permission matrix suites
npm run build    # Production bundle verification
```

---

## 👨‍💻 Author

**Manish Bisht**  
GitHub: [@MANISHBISHT24](https://github.com/MANISHBISHT24)
