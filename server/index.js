import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  computeAdminKpis,
  detectAllergyConflicts,
  findAppointmentConflicts,
  findDoctorConflicts,
  findPatientConflicts,
  formatLocalDate,
  generateTokenNumber,
  validateAppointment,
  validateAppointmentStatus,
  validateBedUpdate,
  validateBillCreate,
  validateDoctor,
  validatePatient,
  validatePayment,
  validatePrescription,
  validateUserAccount,
} from '../shared/validation.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_DATA_FILE = path.join(__dirname, 'data.json');
const DEFAULT_INITIAL_DATA_FILE = path.join(__dirname, 'initialData.json');
const DEFAULT_DOCTOR_AVATAR =
  'https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&q=80&w=400';
const DEV_JWT_SECRET = 'pulsecare-hms-dev-jwt-secret-key-2026';

function firstErrorMessage(errors, fallback = 'Invalid input') {
  const firstKey = Object.keys(errors || {})[0];
  return firstKey ? errors[firstKey] : fallback;
}

function sendError(res, status, message, errors = {}, extra = {}) {
  return res.status(status).json({
    success: false,
    message,
    errors,
    ...extra,
  });
}

export function sanitizeUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    linkedId: u.linkedId ?? u.doctorId ?? u.patientId ?? null,
  };
}

export function scopeDataForUser(data, user) {
  const hospitalInfo = data.hospitalInfo || {};
  const doctors = data.doctors || [];
  const patients = data.patients || [];
  const appointments = data.appointments || [];
  const prescriptions = data.prescriptions || [];
  const beds = data.beds || [];
  const bills = data.bills || [];
  const activities = data.activities || [];
  const users = (data.users || []).map(sanitizeUser);
  const auditLog = data.auditLog || [];

  if (user.role === 'patient') {
    const pid = user.linkedId;
    return {
      hospitalInfo,
      doctors,
      patients: patients.filter((p) => p.id === pid),
      appointments: appointments.filter((a) => a.patientId === pid),
      prescriptions: prescriptions.filter((rx) => rx.patientId === pid),
      beds: [],
      bills: bills.filter((b) => b.patientId === pid),
      activities: [],
      users: [],
      auditLog: [],
    };
  }

  if (user.role === 'doctor') {
    const did = user.linkedId;
    const ownAppointments = appointments.filter((a) => a.doctorId === did);
    const ownPatientIds = new Set([
      ...ownAppointments.map((a) => a.patientId),
      ...prescriptions.filter((rx) => rx.doctorId === did).map((rx) => rx.patientId),
    ]);
    return {
      hospitalInfo,
      doctors: doctors.filter((d) => d.id === did),
      patients: patients.filter((p) => ownPatientIds.has(p.id)),
      appointments: ownAppointments,
      prescriptions: prescriptions.filter(
        (rx) => rx.doctorId === did || ownPatientIds.has(rx.patientId)
      ),
      beds: [],
      bills: [],
      activities: [],
      users: [],
      auditLog: [],
    };
  }

  if (user.role === 'receptionist') {
    return {
      hospitalInfo,
      doctors,
      patients,
      appointments,
      prescriptions: [],
      beds,
      bills,
      activities,
      users: [],
      auditLog: [],
    };
  }

  // Hospital Admin ('admin')
  return {
    hospitalInfo,
    doctors,
    patients,
    appointments,
    prescriptions: [],
    beds,
    bills,
    activities,
    users,
    auditLog,
    kpis: computeAdminKpis(data),
  };
}

export function createApp(options = {}) {
  const dataFile = options.dataFile || DEFAULT_DATA_FILE;
  const initialDataFile = options.initialDataFile || DEFAULT_INITIAL_DATA_FILE;
  const jwtSecret =
    options.jwtSecret || process.env.JWT_SECRET || DEV_JWT_SECRET;

  let lastCorruptBackupMtime = null;
  let lastCorruptBackupPath = null;

  function getData() {
    if (!fs.existsSync(dataFile)) {
      const raw = fs.readFileSync(initialDataFile, 'utf-8');
      const parsed = JSON.parse(raw);
      fs.writeFileSync(dataFile, JSON.stringify(parsed, null, 2), 'utf-8');
      return parsed;
    }

    const raw = fs.readFileSync(dataFile, 'utf-8');
    try {
      const parsed = JSON.parse(raw);
      // Backfill users/auditLog from initialData if upgrading an older data.json
      if (!Array.isArray(parsed.users) || parsed.users.length === 0) {
        const seed = JSON.parse(fs.readFileSync(initialDataFile, 'utf-8'));
        parsed.users = seed.users || [];
        if (!Array.isArray(parsed.auditLog)) {
          parsed.auditLog = seed.auditLog || [];
        }
        fs.writeFileSync(dataFile, JSON.stringify(parsed, null, 2), 'utf-8');
      }
      if (!Array.isArray(parsed.auditLog)) {
        parsed.auditLog = [];
      }
      return parsed;
    } catch (parseErr) {
      // Do NOT silently overwrite data.json: back it up and report the error
      const stat = fs.statSync(dataFile);
      if (lastCorruptBackupMtime !== stat.mtimeMs || !lastCorruptBackupPath) {
        const dir = path.dirname(dataFile);
        const ext = path.extname(dataFile) || '.json';
        const base = path.basename(dataFile, ext);
        const backupName = `${base}.corrupt-${Date.now()}${ext}`;
        lastCorruptBackupPath = path.join(dir, backupName);
        fs.copyFileSync(dataFile, lastCorruptBackupPath);
        lastCorruptBackupMtime = stat.mtimeMs;
        console.error(
          `[PulseCare HMS] Failed to parse ${dataFile}. Backed up corrupt file to ${lastCorruptBackupPath}:`,
          parseErr.message
        );
      }

      const err = new Error(
        `Database file could not be parsed and was backed up to ${path.basename(lastCorruptBackupPath)}`
      );
      err.status = 500;
      throw err;
    }
  }

  function saveData(data) {
    fs.writeFileSync(dataFile, JSON.stringify(data, null, 2), 'utf-8');
  }

  function addActivity(data, title, desc, type = 'general') {
    if (!Array.isArray(data.activities)) data.activities = [];
    data.activities.unshift({
      id: crypto.randomUUID(),
      time: 'Just now',
      title,
      desc,
      type,
    });
    if (data.activities.length > 25) {
      data.activities = data.activities.slice(0, 25);
    }
  }

  // Append-only audit log entry (no update or delete endpoint exists)
  function appendAudit(data, actor, action, entity, entityId) {
    if (!Array.isArray(data.auditLog)) data.auditLog = [];
    const entry = {
      id: crypto.randomUUID(),
      time: new Date().toISOString(),
      userId: actor.id,
      role: actor.role,
      action,
      entity,
      entityId,
    };
    data.auditLog.push(entry);
    return entry;
  }

  // Auth middlewares
  function authenticate(req, res, next) {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return sendError(res, 401, 'Authentication token required', {
        auth: 'Missing Bearer token',
      });
    }
    const token = authHeader.slice(7).trim();
    if (!token) {
      return sendError(res, 401, 'Authentication token required', {
        auth: 'Missing Bearer token',
      });
    }
    try {
      const payload = jwt.verify(token, jwtSecret);
      req.user = {
        id: payload.id,
        name: payload.name,
        email: payload.email,
        role: payload.role,
        linkedId: payload.linkedId ?? null,
      };
      return next();
    } catch {
      return sendError(res, 401, 'Invalid or expired authentication token', {
        auth: 'Invalid or expired token',
      });
    }
  }

  function authorizeRoles(...allowedRoles) {
    return (req, res, next) => {
      if (!req.user) {
        return sendError(res, 401, 'Authentication required', {
          auth: 'Unauthenticated',
        });
      }
      if (!allowedRoles.includes(req.user.role)) {
        return sendError(
          res,
          403,
          `Role "${req.user.role}" is not permitted to access this resource`,
          { role: 'Forbidden for your role' }
        );
      }
      return next();
    };
  }

  const app = express();
  app.use(cors());
  app.use(express.json());

  // -------------------------------------------------------------------------
  // Auth Endpoints
  // -------------------------------------------------------------------------

  app.post('/api/auth/login', async (req, res, next) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const email =
        typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body.password === 'string' ? body.password : '';

      const errors = {};
      if (!email) errors.email = 'Email address is required';
      if (!password) errors.password = 'Password is required';
      if (Object.keys(errors).length > 0) {
        return sendError(res, 400, firstErrorMessage(errors), errors);
      }

      const data = getData();
      const userRecord = (data.users || []).find(
        (u) => typeof u.email === 'string' && u.email.toLowerCase() === email
      );
      if (!userRecord) {
        return sendError(res, 401, 'Invalid email or password', {
          credentials: 'Invalid email or password',
        });
      }

      const matches = await bcrypt.compare(password, userRecord.passwordHash);
      if (!matches) {
        return sendError(res, 401, 'Invalid email or password', {
          credentials: 'Invalid email or password',
        });
      }

      const safeUser = sanitizeUser(userRecord);
      const token = jwt.sign(safeUser, jwtSecret, { expiresIn: '8h' });

      return res.json({
        success: true,
        token,
        id: safeUser.id,
        name: safeUser.name,
        email: safeUser.email,
        role: safeUser.role,
        linkedId: safeUser.linkedId,
        user: safeUser,
      });
    } catch (err) {
      return next(err);
    }
  });

  app.get('/api/auth/me', authenticate, (req, res) => {
    return res.json({ success: true, user: req.user });
  });

  // -------------------------------------------------------------------------
  // Scoped Bootstrap Data
  // -------------------------------------------------------------------------

  app.get('/api/data', authenticate, (req, res, next) => {
    try {
      const data = getData();
      const scoped = scopeDataForUser(data, req.user);
      return res.json({ success: true, data: scoped });
    } catch (err) {
      return next(err);
    }
  });

  // -------------------------------------------------------------------------
  // Audit Log (Hospital Admin Only, Append-Only — no update/delete endpoints)
  // -------------------------------------------------------------------------

  app.get(
    '/api/audit-logs',
    authenticate,
    authorizeRoles('admin'),
    (req, res, next) => {
      try {
        const data = getData();
        return res.json({
          success: true,
          auditLog: data.auditLog || [],
        });
      } catch (err) {
        return next(err);
      }
    }
  );

  // -------------------------------------------------------------------------
  // Users Management (Hospital Admin Only)
  // -------------------------------------------------------------------------

  app.get(
    '/api/users',
    authenticate,
    authorizeRoles('admin'),
    (req, res, next) => {
      try {
        const data = getData();
        return res.json({
          success: true,
          users: (data.users || []).map(sanitizeUser),
        });
      } catch (err) {
        return next(err);
      }
    }
  );

  app.post(
    '/api/users',
    authenticate,
    authorizeRoles('admin'),
    async (req, res, next) => {
      try {
        const data = getData();
        const body = req.body && typeof req.body === 'object' ? req.body : {};

        const baseValidation = validateUserAccount(body, {
          doctors: data.doctors,
          patients: data.patients,
        });
        if (!baseValidation.valid) {
          return sendError(
            res,
            400,
            firstErrorMessage(baseValidation.errors),
            baseValidation.errors
          );
        }

        const dupCheck = validateUserAccount(body, {
          users: data.users,
          doctors: data.doctors,
          patients: data.patients,
        });
        if (!dupCheck.valid && dupCheck.errors.email) {
          return sendError(res, 409, dupCheck.errors.email, {
            email: dupCheck.errors.email,
          });
        }

        const { clean } = dupCheck;
        const passwordHash = await bcrypt.hash(clean.password, 10);
        const newUser = {
          id: crypto.randomUUID(),
          name: clean.name,
          email: clean.email,
          passwordHash,
          role: clean.role,
          linkedId: clean.linkedId,
          ...(clean.role === 'doctor' ? { doctorId: clean.linkedId } : {}),
          ...(clean.role === 'patient' ? { patientId: clean.linkedId } : {}),
        };

        data.users.push(newUser);
        appendAudit(data, req.user, 'CREATE_USER', 'user', newUser.id);
        addActivity(
          data,
          'User Account Created',
          `${newUser.name} (${newUser.role}) account created.`,
          'user'
        );
        saveData(data);

        return res
          .status(201)
          .json({ success: true, user: sanitizeUser(newUser) });
      } catch (err) {
        return next(err);
      }
    }
  );

  app.patch(
    '/api/users/:id',
    authenticate,
    authorizeRoles('admin'),
    async (req, res, next) => {
      try {
        const data = getData();
        const { id } = req.params;
        const body = req.body && typeof req.body === 'object' ? req.body : {};

        const userRecord = (data.users || []).find((u) => u.id === id);
        if (!userRecord) {
          return sendError(res, 404, 'User not found', {
            id: 'User not found',
          });
        }

        const merged = {
          name: body.name ?? userRecord.name,
          email: body.email ?? userRecord.email,
          role: body.role ?? userRecord.role,
          linkedId:
            body.linkedId !== undefined
              ? body.linkedId
              : (userRecord.linkedId ?? null),
          password: body.password ?? '',
        };

        const baseCheck = validateUserAccount(merged, {
          isUpdate: true,
          doctors: data.doctors,
          patients: data.patients,
        });
        if (!baseCheck.valid) {
          return sendError(
            res,
            400,
            firstErrorMessage(baseCheck.errors),
            baseCheck.errors
          );
        }

        const fullCheck = validateUserAccount(merged, {
          isUpdate: true,
          excludeUserId: id,
          users: data.users,
          doctors: data.doctors,
          patients: data.patients,
        });
        if (!fullCheck.valid) {
          return sendError(
            res,
            409,
            firstErrorMessage(fullCheck.errors),
            fullCheck.errors
          );
        }

        const { clean } = fullCheck;
        userRecord.name = clean.name;
        userRecord.email = clean.email;
        userRecord.role = clean.role;
        userRecord.linkedId = clean.linkedId;
        if (clean.role === 'doctor') {
          userRecord.doctorId = clean.linkedId;
          delete userRecord.patientId;
        } else if (clean.role === 'patient') {
          userRecord.patientId = clean.linkedId;
          delete userRecord.doctorId;
        } else {
          delete userRecord.doctorId;
          delete userRecord.patientId;
        }
        if (clean.password) {
          userRecord.passwordHash = await bcrypt.hash(clean.password, 10);
        }

        appendAudit(data, req.user, 'UPDATE_USER', 'user', userRecord.id);
        saveData(data);

        return res.json({ success: true, user: sanitizeUser(userRecord) });
      } catch (err) {
        return next(err);
      }
    }
  );

  // -------------------------------------------------------------------------
  // Doctors (Read: all authenticated roles; Create/Edit: Hospital Admin only)
  // -------------------------------------------------------------------------

  app.get(
    '/api/doctors',
    authenticate,
    authorizeRoles('patient', 'receptionist', 'doctor', 'admin'),
    (req, res, next) => {
      try {
        const data = getData();
        const list =
          req.user.role === 'doctor'
            ? data.doctors.filter((d) => d.id === req.user.linkedId)
            : data.doctors;
        return res.json({ success: true, doctors: list });
      } catch (err) {
        return next(err);
      }
    }
  );

  app.post(
    '/api/doctors',
    authenticate,
    authorizeRoles('admin'),
    async (req, res, next) => {
      try {
        const data = getData();
        const body = req.body && typeof req.body === 'object' ? req.body : {};

        const validation = validateDoctor(body);
        if (!validation.valid) {
          return sendError(
            res,
            400,
            firstErrorMessage(validation.errors),
            validation.errors
          );
        }

        const conflicts = findDoctorConflicts(validation.clean, data.doctors);
        if (Object.keys(conflicts).length > 0) {
          return sendError(
            res,
            409,
            firstErrorMessage(conflicts, 'Duplicate doctor record'),
            conflicts
          );
        }

        const { clean } = validation;
        const safeAvatar =
          typeof body.avatar === 'string' &&
          /^https?:\/\/\S+$/i.test(body.avatar.trim())
            ? body.avatar.trim()
            : DEFAULT_DOCTOR_AVATAR;

        const newDoctor = {
          id: crypto.randomUUID(),
          name: clean.name,
          department: clean.department,
          specialty: clean.specialty,
          qualification: clean.qualification,
          experience: clean.experience,
          fee: clean.fee,
          room: clean.room,
          phone: clean.phone,
          email: clean.email,
          timing: clean.timing,
          availableDays: clean.availableDays,
          avatar: safeAvatar,
          rating: 5.0,
          patientsTreated: 0,
          status: 'Available',
        };

        data.doctors.push(newDoctor);

        // Automatically provision a linked user account if email isn't already taken
        if (!Array.isArray(data.users)) data.users = [];
        const existingUser = data.users.find(
          (u) => u.email.toLowerCase() === clean.email
        );
        if (!existingUser) {
          const rawPwd =
            typeof body.password === 'string' && body.password.length >= 6
              ? body.password
              : 'Doctor@123';
          const passwordHash = await bcrypt.hash(rawPwd, 10);
          data.users.push({
            id: crypto.randomUUID(),
            name: newDoctor.name,
            email: newDoctor.email,
            passwordHash,
            role: 'doctor',
            linkedId: newDoctor.id,
            doctorId: newDoctor.id,
          });
        }

        appendAudit(data, req.user, 'CREATE_DOCTOR', 'doctor', newDoctor.id);
        addActivity(
          data,
          'New Doctor Added',
          `${newDoctor.name} joined ${newDoctor.department} department.`,
          'doctor'
        );
        saveData(data);

        return res.status(201).json({ success: true, doctor: newDoctor });
      } catch (err) {
        return next(err);
      }
    }
  );

  app.patch(
    '/api/doctors/:id',
    authenticate,
    authorizeRoles('admin'),
    (req, res, next) => {
      try {
        const data = getData();
        const { id } = req.params;
        const body = req.body && typeof req.body === 'object' ? req.body : {};

        const docIndex = data.doctors.findIndex((d) => d.id === id);
        if (docIndex === -1) {
          return sendError(res, 404, 'Doctor not found', {
            id: 'Doctor not found',
          });
        }

        const existingDoc = data.doctors[docIndex];
        const existingExpMatch = /^(\d+(?:\.\d+)?)/.exec(
          String(existingDoc.experience || '')
        );
        const merged = {
          name: body.name ?? existingDoc.name,
          department: body.department ?? existingDoc.department,
          specialty: body.specialty ?? existingDoc.specialty,
          qualification: body.qualification ?? existingDoc.qualification,
          experience:
            body.experience !== undefined
              ? body.experience
              : existingExpMatch
                ? Number(existingExpMatch[1])
                : 0,
          fee: body.fee ?? existingDoc.fee,
          room: body.room ?? existingDoc.room,
          phone: body.phone ?? existingDoc.phone,
          email: body.email ?? existingDoc.email,
          timing: body.timing ?? existingDoc.timing,
          startTime: body.startTime,
          endTime: body.endTime,
          availableDays: body.availableDays ?? existingDoc.availableDays,
        };

        const validation = validateDoctor(merged);
        if (!validation.valid) {
          return sendError(
            res,
            400,
            firstErrorMessage(validation.errors),
            validation.errors
          );
        }

        const conflicts = findDoctorConflicts(
          validation.clean,
          data.doctors,
          id
        );
        if (Object.keys(conflicts).length > 0) {
          return sendError(
            res,
            409,
            firstErrorMessage(conflicts, 'Duplicate doctor record'),
            conflicts
          );
        }

        const { clean } = validation;
        const updatedDoc = {
          ...existingDoc,
          name: clean.name,
          department: clean.department,
          specialty: clean.specialty,
          qualification: clean.qualification,
          experience: clean.experience,
          fee: clean.fee,
          room: clean.room,
          phone: clean.phone,
          email: clean.email,
          timing: clean.timing,
          availableDays: clean.availableDays,
        };

        data.doctors[docIndex] = updatedDoc;

        // Keep linked doctor user name/email synced
        const linkedUser = (data.users || []).find(
          (u) => u.role === 'doctor' && (u.linkedId === id || u.doctorId === id)
        );
        if (linkedUser) {
          linkedUser.name = updatedDoc.name;
          linkedUser.email = updatedDoc.email;
        }

        appendAudit(data, req.user, 'UPDATE_DOCTOR', 'doctor', updatedDoc.id);
        addActivity(
          data,
          'Doctor Profile Updated',
          `${updatedDoc.name}'s roster details updated.`,
          'doctor'
        );
        saveData(data);

        return res.json({ success: true, doctor: updatedDoc });
      } catch (err) {
        return next(err);
      }
    }
  );

  // -------------------------------------------------------------------------
  // Patients (Register: Receptionist only; Read: scoped by role)
  // -------------------------------------------------------------------------

  app.get(
    '/api/patients',
    authenticate,
    authorizeRoles('patient', 'receptionist', 'doctor', 'admin'),
    (req, res, next) => {
      try {
        const data = getData();
        if (req.user.role === 'patient') {
          if (
            req.query.patientId &&
            req.query.patientId !== req.user.linkedId
          ) {
            return sendError(res, 403, 'Cannot view another patient profile', {
              patientId: 'Forbidden',
            });
          }
          return res.json({
            success: true,
            patients: data.patients.filter((p) => p.id === req.user.linkedId),
          });
        }
        if (req.user.role === 'doctor') {
          const did = req.user.linkedId;
          const ownPatientIds = new Set([
            ...data.appointments
              .filter((a) => a.doctorId === did)
              .map((a) => a.patientId),
            ...(data.prescriptions || [])
              .filter((rx) => rx.doctorId === did)
              .map((rx) => rx.patientId),
          ]);
          return res.json({
            success: true,
            patients: data.patients.filter((p) => ownPatientIds.has(p.id)),
          });
        }
        return res.json({ success: true, patients: data.patients });
      } catch (err) {
        return next(err);
      }
    }
  );

  app.get(
    '/api/patients/:id',
    authenticate,
    authorizeRoles('patient', 'receptionist', 'doctor', 'admin'),
    (req, res, next) => {
      try {
        const data = getData();
        const { id } = req.params;

        if (req.user.role === 'patient' && id !== req.user.linkedId) {
          return sendError(res, 403, 'Cannot access another patient record', {
            id: 'Forbidden',
          });
        }

        const patient = data.patients.find((p) => p.id === id);
        if (!patient) {
          return sendError(res, 404, 'Patient not found', {
            id: 'Patient not found',
          });
        }

        if (req.user.role === 'doctor') {
          const did = req.user.linkedId;
          const isOwnPatient =
            data.appointments.some(
              (a) => a.doctorId === did && a.patientId === id
            ) ||
            (data.prescriptions || []).some(
              (rx) => rx.doctorId === did && rx.patientId === id
            );
          if (!isOwnPatient) {
            return sendError(
              res,
              403,
              'Doctors can only view patients in their own consultation queue',
              { id: 'Forbidden' }
            );
          }
        }

        return res.json({ success: true, patient });
      } catch (err) {
        return next(err);
      }
    }
  );

  app.post(
    '/api/patients',
    authenticate,
    authorizeRoles('receptionist'),
    async (req, res, next) => {
      try {
        const data = getData();
        const body = req.body && typeof req.body === 'object' ? req.body : {};

        const validation = validatePatient(body);
        if (!validation.valid) {
          return sendError(
            res,
            400,
            firstErrorMessage(validation.errors),
            validation.errors
          );
        }

        const conflicts = findPatientConflicts(validation.clean, data.patients);
        if (Object.keys(conflicts).length > 0) {
          return sendError(
            res,
            409,
            firstErrorMessage(conflicts, 'Duplicate patient record'),
            conflicts
          );
        }

        const { clean } = validation;
        const newPatient = {
          id: crypto.randomUUID(),
          name: clean.name,
          age: clean.age,
          gender: clean.gender,
          bloodGroup: clean.bloodGroup,
          phone: clean.phone,
          email: clean.email,
          address: clean.address,
          emergencyContact: clean.emergencyContact,
          allergies: clean.allergies,
          vitals: clean.vitals,
          admitted: false,
          admittedWard: null,
          totalVisits: 1,
        };

        data.patients.unshift(newPatient);

        if (!Array.isArray(data.users)) data.users = [];
        const existingUser = data.users.find(
          (u) => u.email.toLowerCase() === clean.email
        );
        if (!existingUser) {
          const rawPwd =
            typeof body.password === 'string' && body.password.length >= 6
              ? body.password
              : 'Patient@123';
          const passwordHash = await bcrypt.hash(rawPwd, 10);
          data.users.push({
            id: crypto.randomUUID(),
            name: newPatient.name,
            email: newPatient.email,
            passwordHash,
            role: 'patient',
            linkedId: newPatient.id,
            patientId: newPatient.id,
          });
        }

        appendAudit(
          data,
          req.user,
          'REGISTER_PATIENT',
          'patient',
          newPatient.id
        );
        addActivity(
          data,
          'New Patient Registered',
          `${newPatient.name} added to hospital records.`,
          'patient'
        );
        saveData(data);

        return res.status(201).json({ success: true, patient: newPatient });
      } catch (err) {
        return next(err);
      }
    }
  );

  // -------------------------------------------------------------------------
  // Appointments (Scheduled -> Checked-In -> Completed, plus Cancelled)
  // -------------------------------------------------------------------------

  app.get(
    '/api/appointments',
    authenticate,
    authorizeRoles('patient', 'receptionist', 'doctor', 'admin'),
    (req, res, next) => {
      try {
        const data = getData();
        if (req.user.role === 'patient') {
          if (
            req.query.patientId &&
            req.query.patientId !== req.user.linkedId
          ) {
            return sendError(
              res,
              403,
              'Cannot access another patient appointments',
              { patientId: 'Forbidden' }
            );
          }
          return res.json({
            success: true,
            appointments: data.appointments.filter(
              (a) => a.patientId === req.user.linkedId
            ),
          });
        }
        if (req.user.role === 'doctor') {
          if (req.query.doctorId && req.query.doctorId !== req.user.linkedId) {
            return sendError(
              res,
              403,
              'Cannot access another doctor appointment queue',
              { doctorId: 'Forbidden' }
            );
          }
          return res.json({
            success: true,
            appointments: data.appointments.filter(
              (a) => a.doctorId === req.user.linkedId
            ),
          });
        }
        return res.json({ success: true, appointments: data.appointments });
      } catch (err) {
        return next(err);
      }
    }
  );

  app.post(
    '/api/appointments',
    authenticate,
    authorizeRoles('patient', 'receptionist'),
    (req, res, next) => {
      try {
        const data = getData();
        const body = req.body && typeof req.body === 'object' ? req.body : {};

        const patientId =
          typeof body.patientId === 'string' ? body.patientId.trim() : '';
        const doctorId =
          typeof body.doctorId === 'string' ? body.doctorId.trim() : '';

        // Patient can only book for themselves
        if (
          req.user.role === 'patient' &&
          patientId &&
          patientId !== req.user.linkedId
        ) {
          return sendError(
            res,
            403,
            'Patients can only book appointments for themselves',
            { patientId: 'Forbidden' }
          );
        }

        const effectiveBody =
          req.user.role === 'patient' && !patientId
            ? { ...body, patientId: req.user.linkedId }
            : body;

        const baseValidation = validateAppointment(effectiveBody);
        const resolvedPatientId =
          typeof effectiveBody.patientId === 'string'
            ? effectiveBody.patientId.trim()
            : '';

        if (!resolvedPatientId || !doctorId) {
          return sendError(
            res,
            400,
            firstErrorMessage(baseValidation.errors),
            baseValidation.errors
          );
        }

        const patient = data.patients.find((p) => p.id === resolvedPatientId);
        if (!patient) {
          return sendError(res, 404, 'Patient not found', {
            patientId: 'Selected patient does not exist',
          });
        }

        const doctor = data.doctors.find((d) => d.id === doctorId);
        if (!doctor) {
          return sendError(res, 404, 'Doctor not found', {
            doctorId: 'Selected doctor does not exist',
          });
        }

        const fullValidation = validateAppointment(effectiveBody, {
          patient,
          doctor,
        });
        if (!fullValidation.valid) {
          return sendError(
            res,
            400,
            firstErrorMessage(fullValidation.errors),
            fullValidation.errors
          );
        }

        const conflicts = findAppointmentConflicts(
          fullValidation.clean,
          data.appointments
        );
        if (Object.keys(conflicts).length > 0) {
          return sendError(
            res,
            409,
            firstErrorMessage(conflicts, 'Appointment slot conflict'),
            conflicts
          );
        }

        const { clean } = fullValidation;
        const tokenNumber = generateTokenNumber(
          doctor,
          clean.date,
          data.appointments
        );

        const newAppointment = {
          id: crypto.randomUUID(),
          patientId: clean.patientId,
          patientName: clean.patientName,
          doctorId: clean.doctorId,
          doctorName: clean.doctorName,
          department: clean.department,
          date: clean.date,
          timeSlot: clean.timeSlot,
          status: 'Scheduled',
          reason: clean.reason,
          tokenNumber,
          fee: clean.fee,
          createdAt: new Date().toISOString(),
          checkedInAt: null,
          completedAt: null,
        };

        data.appointments.unshift(newAppointment);
        appendAudit(
          data,
          req.user,
          'BOOK_APPOINTMENT',
          'appointment',
          newAppointment.id
        );
        addActivity(
          data,
          'New Appointment Booked',
          `${newAppointment.patientName} scheduled with ${newAppointment.doctorName} on ${newAppointment.date} (${newAppointment.timeSlot}).`,
          'appointment'
        );
        saveData(data);

        return res
          .status(201)
          .json({ success: true, appointment: newAppointment });
      } catch (err) {
        return next(err);
      }
    }
  );

  app.patch(
    '/api/appointments/:id',
    authenticate,
    authorizeRoles('patient', 'receptionist'),
    (req, res, next) => {
      try {
        const data = getData();
        const { id } = req.params;
        const body = req.body && typeof req.body === 'object' ? req.body : {};

        const appointment = data.appointments.find((a) => a.id === id);
        if (!appointment) {
          return sendError(res, 404, 'Appointment not found', {
            id: 'Appointment not found',
          });
        }

        const targetStatus =
          typeof body.status === 'string' ? body.status.trim() : '';

        if (req.user.role === 'patient') {
          if (appointment.patientId !== req.user.linkedId) {
            return sendError(
              res,
              403,
              'Patients can only manage their own appointments',
              { id: 'Forbidden' }
            );
          }
          if (targetStatus !== 'Cancelled') {
            return sendError(
              res,
              403,
              'Patients are only permitted to cancel Scheduled appointments',
              { status: 'Forbidden status change for patient' }
            );
          }
          // Patient cancels ONLY while Scheduled (400 afterwards)
          if (appointment.status !== 'Scheduled') {
            return sendError(
              res,
              400,
              `Cannot cancel appointment after check-in or completion (current status: ${appointment.status})`,
              {
                status: `Cannot cancel appointment when status is ${appointment.status}`,
              }
            );
          }
        } else {
          // Receptionist: can check-in (Scheduled -> Checked-In) or cancel (Scheduled/Checked-In -> Cancelled)
          const basicCheck = validateAppointmentStatus(body);
          if (!basicCheck.valid) {
            return sendError(
              res,
              400,
              firstErrorMessage(basicCheck.errors),
              basicCheck.errors
            );
          }
          if (targetStatus === 'Completed') {
            return sendError(
              res,
              403,
              'Appointments can only be completed by the attending doctor issuing a prescription',
              { status: 'Doctor prescription required to complete' }
            );
          }
          const transitionCheck = validateAppointmentStatus(
            body,
            appointment,
            'receptionist'
          );
          if (!transitionCheck.valid) {
            return sendError(
              res,
              409,
              firstErrorMessage(transitionCheck.errors),
              transitionCheck.errors
            );
          }
        }

        appointment.status = targetStatus;
        if (targetStatus === 'Checked-In') {
          appointment.checkedInAt = new Date().toISOString();
        }

        const actionName =
          targetStatus === 'Checked-In'
            ? 'CHECK_IN_APPOINTMENT'
            : 'CANCEL_APPOINTMENT';
        appendAudit(data, req.user, actionName, 'appointment', appointment.id);
        addActivity(
          data,
          'Appointment Status Updated',
          `${appointment.patientName}'s appointment marked as ${appointment.status}.`,
          'appointment'
        );
        saveData(data);

        return res.json({ success: true, appointment });
      } catch (err) {
        return next(err);
      }
    }
  );

  // -------------------------------------------------------------------------
  // Prescriptions (Read: Patient & Doctor own; Write: Doctor only on own Checked-In)
  // -------------------------------------------------------------------------

  app.get(
    '/api/prescriptions',
    authenticate,
    authorizeRoles('patient', 'doctor'),
    (req, res, next) => {
      try {
        const data = getData();
        const list = data.prescriptions || [];
        if (req.user.role === 'patient') {
          return res.json({
            success: true,
            prescriptions: list.filter(
              (rx) => rx.patientId === req.user.linkedId
            ),
          });
        }
        return res.json({
          success: true,
          prescriptions: list.filter((rx) => rx.doctorId === req.user.linkedId),
        });
      } catch (err) {
        return next(err);
      }
    }
  );

  app.post(
    '/api/prescriptions',
    authenticate,
    authorizeRoles('doctor'),
    (req, res, next) => {
      try {
        const data = getData();
        const body = req.body && typeof req.body === 'object' ? req.body : {};

        const appointmentId =
          typeof body.appointmentId === 'string'
            ? body.appointmentId.trim()
            : '';
        if (!appointmentId) {
          const invalidResult = validatePrescription(body);
          return sendError(
            res,
            400,
            firstErrorMessage(invalidResult.errors),
            invalidResult.errors
          );
        }

        const appointment = data.appointments.find(
          (a) => a.id === appointmentId
        );
        if (!appointment) {
          return sendError(res, 404, 'Appointment not found', {
            appointmentId: 'Referenced appointment does not exist',
          });
        }

        // Doctor can write Rx ONLY for own appointment
        if (appointment.doctorId !== req.user.linkedId) {
          return sendError(
            res,
            403,
            'Doctors can only issue prescriptions for their own appointments',
            { doctorId: 'Appointment belongs to another doctor' }
          );
        }

        // Prescription before check-in => 400
        if (appointment.status === 'Scheduled') {
          const msg =
            'Patient must be Checked-In by Reception before a prescription can be issued';
          return sendError(res, 400, msg, { appointmentId: msg });
        }

        // Already Completed or Cancelled => 409
        if (appointment.status !== 'Checked-In') {
          const msg = `Prescription can only be issued for a Checked-In appointment (current status: ${appointment.status})`;
          return sendError(res, 409, msg, { appointmentId: msg });
        }

        const patient = data.patients.find(
          (p) => p.id === appointment.patientId
        );
        if (!patient) {
          return sendError(res, 404, 'Patient not found', {
            patientId: 'Patient record not found',
          });
        }

        const doctor = data.doctors.find((d) => d.id === appointment.doctorId);
        if (!doctor) {
          return sendError(res, 404, 'Doctor not found', {
            doctorId: 'Doctor record not found',
          });
        }

        const allergyConflicts = detectAllergyConflicts(
          Array.isArray(body.medicines) ? body.medicines : [],
          patient.allergies
        );
        const allergyWarnings = allergyConflicts.map((c) => c.message);

        const validation = validatePrescription(body, {
          appointment,
          patient,
          doctor,
        });

        if (!validation.valid) {
          return sendError(
            res,
            400,
            firstErrorMessage(validation.errors),
            validation.errors,
            allergyWarnings.length > 0 ? { warnings: allergyWarnings } : {}
          );
        }

        const { clean } = validation;
        const completedAt = new Date().toISOString();
        const newPrescription = {
          id: crypto.randomUUID(),
          appointmentId: clean.appointmentId,
          patientId: clean.patientId,
          patientName: clean.patientName,
          doctorId: clean.doctorId,
          doctorName: clean.doctorName,
          date: formatLocalDate(),
          createdAt: completedAt,
          diagnosis: clean.diagnosis,
          medicines: clean.medicines,
          labTests: clean.labTests,
          advice: clean.advice,
          followUpDate: clean.followUpDate,
          ...(clean.allergyWarnings
            ? {
                allergyWarnings: clean.allergyWarnings,
                acknowledgeAllergyRisk: true,
              }
            : {}),
        };

        if (!Array.isArray(data.prescriptions)) data.prescriptions = [];
        data.prescriptions.unshift(newPrescription);
        appointment.status = 'Completed';
        appointment.completedAt = completedAt;
        doctor.patientsTreated = (doctor.patientsTreated || 0) + 1;

        appendAudit(
          data,
          req.user,
          'CREATE_PRESCRIPTION',
          'prescription',
          newPrescription.id
        );
        addActivity(
          data,
          'Prescription Generated',
          `${newPrescription.doctorName} created prescription for ${newPrescription.patientName} (${newPrescription.diagnosis}).`,
          'prescription'
        );
        saveData(data);

        return res.status(201).json({
          success: true,
          prescription: newPrescription,
          appointment,
          warnings: clean.allergyWarnings || [],
        });
      } catch (err) {
        return next(err);
      }
    }
  );

  // -------------------------------------------------------------------------
  // Beds (Receptionist: admit/discharge; Hospital Admin: maintenance flag only)
  // -------------------------------------------------------------------------

  app.get(
    '/api/beds',
    authenticate,
    authorizeRoles('receptionist', 'admin'),
    (req, res, next) => {
      try {
        const data = getData();
        return res.json({ success: true, beds: data.beds });
      } catch (err) {
        return next(err);
      }
    }
  );

  app.patch(
    '/api/beds/:id',
    authenticate,
    authorizeRoles('receptionist', 'admin'),
    (req, res, next) => {
      try {
        const data = getData();
        const { id } = req.params;
        const body = req.body && typeof req.body === 'object' ? req.body : {};

        const bed = data.beds.find((b) => b.id === id);
        if (!bed) {
          return sendError(res, 404, 'Bed not found', {
            id: 'Bed not found',
          });
        }

        const basicCheck = validateBedUpdate(body);
        if (!basicCheck.valid) {
          return sendError(
            res,
            400,
            firstErrorMessage(basicCheck.errors),
            basicCheck.errors
          );
        }

        const targetStatus = basicCheck.clean.status;

        // Enforce Receptionist (admit/discharge) vs Admin (maintenance flag) split
        if (req.user.role === 'receptionist') {
          if (targetStatus === 'Maintenance' || bed.status === 'Maintenance') {
            return sendError(
              res,
              403,
              'Only Hospital Admin can toggle bed maintenance status',
              { status: 'Maintenance flag requires Hospital Admin role' }
            );
          }
        } else if (req.user.role === 'admin') {
          if (targetStatus === 'Occupied' || bed.status === 'Occupied') {
            return sendError(
              res,
              403,
              'Hospital Admin can only manage maintenance flags on vacant beds; Receptionist handles admissions and discharges',
              { status: 'Patient admission/discharge requires Receptionist role' }
            );
          }
        }

        if (targetStatus === 'Occupied') {
          const patient = data.patients.find(
            (p) => p.id === basicCheck.clean.patientId
          );
          if (!patient) {
            return sendError(res, 404, 'Patient not found', {
              patientId: 'Selected patient does not exist',
            });
          }
        }

        const fullCheck = validateBedUpdate(body, {
          bed,
          beds: data.beds,
          patients: data.patients,
        });
        if (!fullCheck.valid) {
          return sendError(
            res,
            409,
            firstErrorMessage(fullCheck.errors),
            fullCheck.errors
          );
        }

        const { clean } = fullCheck;
        const previousPatientId = bed.patientId;
        bed.status = clean.status;

        if (clean.status === 'Occupied') {
          bed.patientId = clean.patientId;
          bed.patientName = clean.patientName;
          bed.admittedDate = formatLocalDate();

          const pat = data.patients.find((p) => p.id === clean.patientId);
          if (pat) {
            pat.admitted = true;
            pat.admittedWard = bed.bedNumber;
          }
          appendAudit(data, req.user, 'ADMIT_BED', 'bed', bed.id);
          addActivity(
            data,
            'Bed Allocated',
            `${bed.bedNumber} allocated to ${clean.patientName}.`,
            'bed'
          );
        } else {
          if (previousPatientId) {
            const pat = data.patients.find((p) => p.id === previousPatientId);
            if (pat) {
              pat.admitted = false;
              pat.admittedWard = null;
            }
          }
          bed.patientId = null;
          bed.patientName = null;
          bed.admittedDate = null;
          const auditAction =
            clean.status === 'Maintenance'
              ? 'FLAG_BED_MAINTENANCE'
              : previousPatientId
                ? 'DISCHARGE_BED'
                : 'CLEAR_BED_MAINTENANCE';
          appendAudit(data, req.user, auditAction, 'bed', bed.id);
          addActivity(
            data,
            'Bed Status Changed',
            `${bed.bedNumber} is now ${clean.status}.`,
            'bed'
          );
        }

        saveData(data);
        return res.json({ success: true, bed });
      } catch (err) {
        return next(err);
      }
    }
  );

  // -------------------------------------------------------------------------
  // Billing (Read: Patient own, Receptionist all, Admin READ-ONLY;
  //          Generate: Receptionist only; Pay: Patient own & Receptionist)
  // -------------------------------------------------------------------------

  app.get(
    '/api/bills',
    authenticate,
    authorizeRoles('patient', 'receptionist', 'admin'),
    (req, res, next) => {
      try {
        const data = getData();
        if (req.user.role === 'patient') {
          if (
            req.query.patientId &&
            req.query.patientId !== req.user.linkedId
          ) {
            return sendError(res, 403, 'Cannot read another patient bills', {
              patientId: 'Forbidden',
            });
          }
          return res.json({
            success: true,
            bills: data.bills.filter((b) => b.patientId === req.user.linkedId),
          });
        }
        return res.json({ success: true, bills: data.bills });
      } catch (err) {
        return next(err);
      }
    }
  );

  app.get(
    '/api/bills/:id',
    authenticate,
    authorizeRoles('patient', 'receptionist', 'admin'),
    (req, res, next) => {
      try {
        const data = getData();
        const bill = data.bills.find((b) => b.id === req.params.id);
        if (!bill) {
          return sendError(res, 404, 'Bill not found', {
            id: 'Bill not found',
          });
        }
        if (
          req.user.role === 'patient' &&
          bill.patientId !== req.user.linkedId
        ) {
          return sendError(res, 403, 'Cannot view another patient bill', {
            id: 'Forbidden',
          });
        }
        return res.json({ success: true, bill });
      } catch (err) {
        return next(err);
      }
    }
  );

  app.post(
    '/api/bills',
    authenticate,
    authorizeRoles('receptionist'),
    (req, res, next) => {
      try {
        const data = getData();
        const body = req.body && typeof req.body === 'object' ? req.body : {};

        const patientId =
          typeof body.patientId === 'string' ? body.patientId.trim() : '';
        if (!patientId) {
          const check = validateBillCreate(body);
          return sendError(
            res,
            400,
            firstErrorMessage(check.errors),
            check.errors
          );
        }

        const patient = data.patients.find((p) => p.id === patientId);
        if (!patient) {
          return sendError(res, 404, 'Patient not found', {
            patientId: 'Selected patient does not exist',
          });
        }

        const validation = validateBillCreate(body, { patient });
        if (!validation.valid) {
          return sendError(
            res,
            400,
            firstErrorMessage(validation.errors),
            validation.errors
          );
        }

        const { clean } = validation;
        const year = new Date().getFullYear();
        const seq = String(890 + (data.bills?.length || 0) + 1).padStart(
          4,
          '0'
        );
        const generatedAt = new Date().toISOString();

        const newBill = {
          id: crypto.randomUUID(),
          invoiceNo: `INV-${year}-${seq}`,
          patientId: clean.patientId,
          patientName: clean.patientName,
          date: formatLocalDate(),
          items: clean.items,
          subtotal: clean.subtotal,
          tax: clean.tax,
          total: clean.total,
          status: 'Pending',
          paymentMethod: null,
          generatedAt,
          paidAt: null,
        };

        data.bills.unshift(newBill);
        appendAudit(data, req.user, 'GENERATE_BILL', 'bill', newBill.id);
        addActivity(
          data,
          'Invoice Generated',
          `Invoice ${newBill.invoiceNo} (₹${newBill.total}) generated for ${newBill.patientName}.`,
          'billing'
        );
        saveData(data);

        return res.status(201).json({ success: true, bill: newBill });
      } catch (err) {
        return next(err);
      }
    }
  );

  app.patch(
    '/api/bills/:id/pay',
    authenticate,
    authorizeRoles('patient', 'receptionist'),
    (req, res, next) => {
      try {
        const data = getData();
        const { id } = req.params;
        const body = req.body && typeof req.body === 'object' ? req.body : {};

        const bill = data.bills.find((b) => b.id === id);
        if (!bill) {
          return sendError(res, 404, 'Bill not found', {
            id: 'Bill not found',
          });
        }

        if (
          req.user.role === 'patient' &&
          bill.patientId !== req.user.linkedId
        ) {
          return sendError(res, 403, 'Patients can only pay their own bills', {
            id: 'Forbidden',
          });
        }

        if (bill.status === 'Paid') {
          return sendError(res, 409, 'This invoice has already been paid', {
            status: 'This invoice has already been paid',
          });
        }

        const validation = validatePayment(body, { bill });
        if (!validation.valid) {
          return sendError(
            res,
            400,
            firstErrorMessage(validation.errors),
            validation.errors
          );
        }

        bill.status = 'Paid';
        bill.paymentMethod = validation.clean.paymentMethod;
        if (!bill.generatedAt) {
          bill.generatedAt = new Date().toISOString();
        }
        bill.paidAt = new Date().toISOString();

        appendAudit(data, req.user, 'PAY_BILL', 'bill', bill.id);
        addActivity(
          data,
          'Bill Settled',
          `Invoice ${bill.invoiceNo} (₹${bill.total}) marked as Paid.`,
          'billing'
        );
        saveData(data);

        return res.json({ success: true, bill });
      } catch (err) {
        return next(err);
      }
    }
  );

  // -------------------------------------------------------------------------
  // Reset Demo Data (Hospital Admin Only)
  // -------------------------------------------------------------------------

  app.post(
    '/api/reset',
    authenticate,
    authorizeRoles('admin'),
    (req, res, next) => {
      try {
        const raw = fs.readFileSync(initialDataFile, 'utf-8');
        const data = JSON.parse(raw);
        appendAudit(data, req.user, 'RESET_DATABASE', 'system', 'initialData');
        saveData(data);
        return res.json({
          success: true,
          data: scopeDataForUser(data, req.user),
          message: 'Database reset to initial sample records',
        });
      } catch (err) {
        return next(err);
      }
    }
  );

  // Global Express error handler
  app.use((err, req, res, _next) => {
    if (
      err?.type === 'entity.parse.failed' ||
      (err instanceof SyntaxError && 'body' in err)
    ) {
      return sendError(res, 400, 'Malformed JSON request body', {});
    }

    const status = Number.isInteger(err?.status) ? err.status : 500;
    console.error('[PulseCare HMS Error]:', err);
    return sendError(
      res,
      status,
      err?.message || 'Internal server error',
      err?.errors || {}
    );
  });

  return app;
}

export const app = createApp();

const PORT = process.env.PORT || 5000;
if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  app.listen(PORT, () => {
    console.log(`🏥 PulseCare HMS Server running at http://localhost:${PORT}`);
  });
}
