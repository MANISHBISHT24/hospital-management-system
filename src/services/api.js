import bcrypt from 'bcryptjs';
import initialData from '../../server/initialData.json' with { type: 'json' };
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
} from '../../shared/validation.js';

const STORAGE_KEY = 'pulsecare_hms_data_v1';
const TOKEN_KEY = 'pulsecare_hms_token_v1';
const USER_KEY = 'pulsecare_hms_user_v1';
const EIGHT_HOURS_MS = 8 * 60 * 60 * 1000;
const DEFAULT_DOCTOR_AVATAR =
  'https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&q=80&w=400';

let unauthorizedHandler = null;

function generateId() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function firstErrorMessage(errors, fallback = 'Invalid input') {
  const firstKey = Object.keys(errors || {})[0];
  return firstKey ? errors[firstKey] : fallback;
}

export function createApiError(
  message,
  { status = 400, fieldErrors = {}, warnings = [] } = {}
) {
  const err = new Error(message);
  err.name = 'ApiError';
  err.status = status;
  err.fieldErrors = fieldErrors;
  err.errors = fieldErrors;
  err.warnings = warnings;
  return err;
}

function sanitizeUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    linkedId: u.linkedId ?? u.doctorId ?? u.patientId ?? null,
  };
}

function scopeLocalDataForUser(data, user) {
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
      ...prescriptions
        .filter((rx) => rx.doctorId === did)
        .map((rx) => rx.patientId),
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

function getLocalFallback() {
  try {
    const stored = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (!Array.isArray(parsed.users) || parsed.users.length === 0) {
        parsed.users = JSON.parse(JSON.stringify(initialData.users || []));
        if (!Array.isArray(parsed.auditLog)) {
          parsed.auditLog = JSON.parse(
            JSON.stringify(initialData.auditLog || [])
          );
        }
        saveLocalFallback(parsed);
      }
      if (!Array.isArray(parsed.auditLog)) {
        parsed.auditLog = [];
      }
      return parsed;
    }
  } catch (e) {
    console.error('Failed to read from localStorage:', e);
  }
  const cloned = JSON.parse(JSON.stringify(initialData));
  saveLocalFallback(cloned);
  return cloned;
}

function saveLocalFallback(data) {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (e) {
    console.error('Failed to save to localStorage:', e);
  }
}

function addLocalActivity(data, title, desc, type = 'general') {
  if (!Array.isArray(data.activities)) data.activities = [];
  data.activities.unshift({
    id: generateId(),
    time: 'Just now',
    title,
    desc,
    type,
  });
  if (data.activities.length > 25) {
    data.activities = data.activities.slice(0, 25);
  }
}

function appendLocalAudit(data, actor, action, entity, entityId) {
  if (!Array.isArray(data.auditLog)) data.auditLog = [];
  const entry = {
    id: generateId(),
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

function encodeBase64Json(obj) {
  const json = JSON.stringify(obj);
  if (typeof globalThis.btoa === 'function') {
    return globalThis.btoa(encodeURIComponent(json));
  }
  return Buffer.from(json, 'utf-8').toString('base64');
}

function decodeBase64Json(b64) {
  if (typeof globalThis.atob === 'function') {
    return JSON.parse(decodeURIComponent(globalThis.atob(b64)));
  }
  return JSON.parse(Buffer.from(b64, 'base64').toString('utf-8'));
}

function decodeJwtPayload(token) {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
  if (typeof globalThis.atob === 'function') {
    return JSON.parse(globalThis.atob(base64));
  }
  return JSON.parse(Buffer.from(base64, 'base64').toString('utf-8'));
}

function getStoredToken() {
  return globalThis.localStorage?.getItem(TOKEN_KEY) || null;
}

function setStoredSession(token, user) {
  globalThis.localStorage?.setItem(TOKEN_KEY, token);
  globalThis.localStorage?.setItem(USER_KEY, JSON.stringify(user));
}

function clearStoredSession() {
  globalThis.localStorage?.removeItem(TOKEN_KEY);
  globalThis.localStorage?.removeItem(USER_KEY);
}

function triggerUnauthorized() {
  clearStoredSession();
  if (typeof unauthorizedHandler === 'function') {
    unauthorizedHandler();
  }
}

// Offline RBAC guard — never allows offline fallback to bypass login or role permissions
function requireOfflineAuth(...allowedRoles) {
  const token = getStoredToken();
  if (!token) {
    triggerUnauthorized();
    throw createApiError('Authentication token required', {
      status: 401,
      fieldErrors: { auth: 'Missing Bearer token' },
    });
  }

  let actor = null;
  try {
    if (token.startsWith('offline.')) {
      const payload = decodeBase64Json(token.slice(8));
      if (!payload || !payload.exp || Date.now() > payload.exp) {
        throw new Error('Expired');
      }
      actor = sanitizeUser(payload);
    } else {
      const payload = decodeJwtPayload(token);
      if (!payload || (payload.exp && Date.now() > payload.exp * 1000)) {
        throw new Error('Expired');
      }
      actor = sanitizeUser(payload);
    }
  } catch {
    triggerUnauthorized();
    throw createApiError('Invalid or expired authentication token', {
      status: 401,
      fieldErrors: { auth: 'Invalid or expired token' },
    });
  }

  if (!actor || !actor.role) {
    triggerUnauthorized();
    throw createApiError('Authentication required', { status: 401 });
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(actor.role)) {
    throw createApiError(
      `Role "${actor.role}" is not permitted to access this resource`,
      {
        status: 403,
        fieldErrors: { role: 'Forbidden for your role' },
      }
    );
  }

  return actor;
}

// Single request helper: sends Bearer token, auto-logs out on 401,
// and falls back to localStorage ONLY when fetch() throws a network error.
async function request(url, fetchOptions = {}, offlineHandler) {
  const token = getStoredToken();
  const hasBody = fetchOptions.body !== undefined;
  const skipAuth = Boolean(fetchOptions.skipAuth);
  const cleanOptions = { ...fetchOptions };
  delete cleanOptions.skipAuth;

  let res;
  try {
    res = await fetch(url, {
      ...cleanOptions,
      headers: {
        ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
        ...(!skipAuth && token ? { Authorization: `Bearer ${token}` } : {}),
        ...(cleanOptions.headers || {}),
      },
    });
  } catch (networkError) {
    if (typeof offlineHandler === 'function') {
      return offlineHandler();
    }
    throw networkError;
  }

  let payload = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }

  if (!res.ok) {
    if (res.status === 401 && !skipAuth) {
      triggerUnauthorized();
    }
    throw createApiError(
      payload?.message || `Request failed with status ${res.status}`,
      {
        status: res.status,
        fieldErrors: payload?.errors || {},
        warnings: payload?.warnings || [],
      }
    );
  }

  return payload;
}

export const api = {
  setOnUnauthorized(fn) {
    unauthorizedHandler = fn;
  },

  getStoredSession() {
    try {
      const token = getStoredToken();
      const rawUser = globalThis.localStorage?.getItem(USER_KEY);
      if (!token || !rawUser) return null;
      const user = JSON.parse(rawUser);
      if (!user || !user.role) return null;
      return { token, user };
    } catch {
      return null;
    }
  },

  setSession(token, user) {
    setStoredSession(token, user);
  },

  logout() {
    clearStoredSession();
  },

  // 0. Login
  async login(email, password) {
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const cleanPassword = typeof password === 'string' ? password : '';

    const result = await request(
      '/api/auth/login',
      {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({ email: cleanEmail, password: cleanPassword }),
      },
      () => {
        const errors = {};
        if (!cleanEmail) errors.email = 'Email address is required';
        if (!cleanPassword) errors.password = 'Password is required';
        if (Object.keys(errors).length > 0) {
          throw createApiError(firstErrorMessage(errors), {
            status: 400,
            fieldErrors: errors,
          });
        }

        const data = getLocalFallback();
        const userRecord = (data.users || []).find(
          (u) => typeof u.email === 'string' && u.email.toLowerCase() === cleanEmail
        );
        if (
          !userRecord ||
          !bcrypt.compareSync(cleanPassword, userRecord.passwordHash)
        ) {
          throw createApiError('Invalid email or password', {
            status: 401,
            fieldErrors: { credentials: 'Invalid email or password' },
          });
        }

        const safeUser = sanitizeUser(userRecord);
        const token = `offline.${encodeBase64Json({
          ...safeUser,
          exp: Date.now() + EIGHT_HOURS_MS,
        })}`;
        return {
          token,
          user: safeUser,
          id: safeUser.id,
          name: safeUser.name,
          role: safeUser.role,
          linkedId: safeUser.linkedId,
        };
      }
    );

    const safeUser =
      result.user ||
      sanitizeUser({
        id: result.id,
        name: result.name,
        email: result.email || cleanEmail,
        role: result.role,
        linkedId: result.linkedId,
      });
    setStoredSession(result.token, safeUser);
    return { token: result.token, user: safeUser };
  },

  // 1. Fetch role-scoped hospital data
  async getData() {
    const result = await request('/api/data', {}, () => {
      const actor = requireOfflineAuth(
        'patient',
        'receptionist',
        'doctor',
        'admin'
      );
      const fullData = getLocalFallback();
      return {
        offline: true,
        data: scopeLocalDataForUser(fullData, actor),
      };
    });
    return result.data;
  },

  // 2. Audit logs (Hospital Admin only)
  async getAuditLogs() {
    const result = await request('/api/audit-logs', {}, () => {
      requireOfflineAuth('admin');
      const data = getLocalFallback();
      return { auditLog: data.auditLog || [] };
    });
    return result.auditLog;
  },

  // 3. Users management (Hospital Admin only)
  async getUsers() {
    const result = await request('/api/users', {}, () => {
      requireOfflineAuth('admin');
      const data = getLocalFallback();
      return { users: (data.users || []).map(sanitizeUser) };
    });
    return result.users;
  },

  async createUser(userData) {
    const result = await request(
      '/api/users',
      {
        method: 'POST',
        body: JSON.stringify(userData),
      },
      () => {
        const actor = requireOfflineAuth('admin');
        const data = getLocalFallback();
        const body = userData && typeof userData === 'object' ? userData : {};

        const baseCheck = validateUserAccount(body, {
          doctors: data.doctors,
          patients: data.patients,
        });
        if (!baseCheck.valid) {
          throw createApiError(firstErrorMessage(baseCheck.errors), {
            status: 400,
            fieldErrors: baseCheck.errors,
          });
        }

        const dupCheck = validateUserAccount(body, {
          users: data.users,
          doctors: data.doctors,
          patients: data.patients,
        });
        if (!dupCheck.valid) {
          throw createApiError(firstErrorMessage(dupCheck.errors), {
            status: 409,
            fieldErrors: dupCheck.errors,
          });
        }

        const { clean } = dupCheck;
        const newUser = {
          id: generateId(),
          name: clean.name,
          email: clean.email,
          passwordHash: bcrypt.hashSync(clean.password, 10),
          role: clean.role,
          linkedId: clean.linkedId,
          ...(clean.role === 'doctor' ? { doctorId: clean.linkedId } : {}),
          ...(clean.role === 'patient' ? { patientId: clean.linkedId } : {}),
        };

        data.users.push(newUser);
        appendLocalAudit(data, actor, 'CREATE_USER', 'user', newUser.id);
        saveLocalFallback(data);
        return { user: sanitizeUser(newUser) };
      }
    );
    return result.user;
  },

  async updateUser(userId, userData) {
    const result = await request(
      `/api/users/${userId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(userData),
      },
      () => {
        const actor = requireOfflineAuth('admin');
        const data = getLocalFallback();
        const body = userData && typeof userData === 'object' ? userData : {};
        const userRecord = (data.users || []).find((u) => u.id === userId);
        if (!userRecord) {
          throw createApiError('User not found', {
            status: 404,
            fieldErrors: { id: 'User not found' },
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
          throw createApiError(firstErrorMessage(baseCheck.errors), {
            status: 400,
            fieldErrors: baseCheck.errors,
          });
        }

        const fullCheck = validateUserAccount(merged, {
          isUpdate: true,
          excludeUserId: userId,
          users: data.users,
          doctors: data.doctors,
          patients: data.patients,
        });
        if (!fullCheck.valid) {
          throw createApiError(firstErrorMessage(fullCheck.errors), {
            status: 409,
            fieldErrors: fullCheck.errors,
          });
        }

        const { clean } = fullCheck;
        userRecord.name = clean.name;
        userRecord.email = clean.email;
        userRecord.role = clean.role;
        userRecord.linkedId = clean.linkedId;
        if (clean.password) {
          userRecord.passwordHash = bcrypt.hashSync(clean.password, 10);
        }

        appendLocalAudit(data, actor, 'UPDATE_USER', 'user', userRecord.id);
        saveLocalFallback(data);
        return { user: sanitizeUser(userRecord) };
      }
    );
    return result.user;
  },

  // 4. Book appointment (Patient own or Receptionist anyone)
  async bookAppointment(appointmentData) {
    const result = await request(
      '/api/appointments',
      {
        method: 'POST',
        body: JSON.stringify(appointmentData),
      },
      () => {
        const actor = requireOfflineAuth('patient', 'receptionist');
        const data = getLocalFallback();
        const body =
          appointmentData && typeof appointmentData === 'object'
            ? appointmentData
            : {};

        const rawPatientId =
          typeof body.patientId === 'string' ? body.patientId.trim() : '';
        const doctorId =
          typeof body.doctorId === 'string' ? body.doctorId.trim() : '';

        if (
          actor.role === 'patient' &&
          rawPatientId &&
          rawPatientId !== actor.linkedId
        ) {
          throw createApiError(
            'Patients can only book appointments for themselves',
            {
              status: 403,
              fieldErrors: { patientId: 'Forbidden' },
            }
          );
        }

        const effectiveBody =
          actor.role === 'patient' && !rawPatientId
            ? { ...body, patientId: actor.linkedId }
            : body;

        const baseCheck = validateAppointment(effectiveBody);
        const patientId =
          typeof effectiveBody.patientId === 'string'
            ? effectiveBody.patientId.trim()
            : '';

        if (!patientId || !doctorId) {
          throw createApiError(firstErrorMessage(baseCheck.errors), {
            status: 400,
            fieldErrors: baseCheck.errors,
          });
        }

        const patient = data.patients.find((p) => p.id === patientId);
        if (!patient) {
          throw createApiError('Patient not found', {
            status: 404,
            fieldErrors: { patientId: 'Selected patient does not exist' },
          });
        }

        const doctor = data.doctors.find((d) => d.id === doctorId);
        if (!doctor) {
          throw createApiError('Doctor not found', {
            status: 404,
            fieldErrors: { doctorId: 'Selected doctor does not exist' },
          });
        }

        const fullCheck = validateAppointment(effectiveBody, {
          patient,
          doctor,
        });
        if (!fullCheck.valid) {
          throw createApiError(firstErrorMessage(fullCheck.errors), {
            status: 400,
            fieldErrors: fullCheck.errors,
          });
        }

        const conflicts = findAppointmentConflicts(
          fullCheck.clean,
          data.appointments
        );
        if (Object.keys(conflicts).length > 0) {
          throw createApiError(
            firstErrorMessage(conflicts, 'Appointment slot conflict'),
            {
              status: 409,
              fieldErrors: conflicts,
            }
          );
        }

        const { clean } = fullCheck;
        const tokenNumber = generateTokenNumber(
          doctor,
          clean.date,
          data.appointments
        );

        const newAppointment = {
          id: generateId(),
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
        appendLocalAudit(
          data,
          actor,
          'BOOK_APPOINTMENT',
          'appointment',
          newAppointment.id
        );
        addLocalActivity(
          data,
          'New Appointment Booked',
          `${newAppointment.patientName} scheduled with ${newAppointment.doctorName} on ${newAppointment.date} (${newAppointment.timeSlot}).`,
          'appointment'
        );
        saveLocalFallback(data);
        return { appointment: newAppointment };
      }
    );
    return result.appointment;
  },

  // 5. Update appointment status (Receptionist check-in/cancel; Patient cancel own Scheduled)
  async updateAppointmentStatus(id, status) {
    const result = await request(
      `/api/appointments/${id}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      },
      () => {
        const actor = requireOfflineAuth('patient', 'receptionist');
        const data = getLocalFallback();
        const apt = data.appointments.find((a) => a.id === id);
        if (!apt) {
          throw createApiError('Appointment not found', {
            status: 404,
            fieldErrors: { id: 'Appointment not found' },
          });
        }

        const targetStatus = typeof status === 'string' ? status.trim() : '';

        if (actor.role === 'patient') {
          if (apt.patientId !== actor.linkedId) {
            throw createApiError(
              'Patients can only manage their own appointments',
              { status: 403, fieldErrors: { id: 'Forbidden' } }
            );
          }
          if (targetStatus !== 'Cancelled') {
            throw createApiError(
              'Patients are only permitted to cancel Scheduled appointments',
              { status: 403, fieldErrors: { status: 'Forbidden' } }
            );
          }
          if (apt.status !== 'Scheduled') {
            throw createApiError(
              `Cannot cancel appointment after check-in or completion (current status: ${apt.status})`,
              {
                status: 400,
                fieldErrors: {
                  status: `Cannot cancel appointment when status is ${apt.status}`,
                },
              }
            );
          }
        } else {
          const basicCheck = validateAppointmentStatus({ status: targetStatus });
          if (!basicCheck.valid) {
            throw createApiError(firstErrorMessage(basicCheck.errors), {
              status: 400,
              fieldErrors: basicCheck.errors,
            });
          }
          if (targetStatus === 'Completed') {
            throw createApiError(
              'Appointments can only be completed by the attending doctor issuing a prescription',
              { status: 403, fieldErrors: { status: 'Forbidden' } }
            );
          }
          const transitionCheck = validateAppointmentStatus(
            { status: targetStatus },
            apt,
            'receptionist'
          );
          if (!transitionCheck.valid) {
            throw createApiError(firstErrorMessage(transitionCheck.errors), {
              status: 409,
              fieldErrors: transitionCheck.errors,
            });
          }
        }

        apt.status = targetStatus;
        if (targetStatus === 'Checked-In') {
          apt.checkedInAt = new Date().toISOString();
        }

        appendLocalAudit(
          data,
          actor,
          targetStatus === 'Checked-In'
            ? 'CHECK_IN_APPOINTMENT'
            : 'CANCEL_APPOINTMENT',
          'appointment',
          apt.id
        );
        addLocalActivity(
          data,
          'Appointment Status Updated',
          `${apt.patientName}'s appointment marked as ${apt.status}.`,
          'appointment'
        );
        saveLocalFallback(data);
        return { appointment: apt };
      }
    );
    return result.appointment;
  },

  // 6. Save prescription (Doctor only on own Checked-In appointment)
  async savePrescription(prescriptionData) {
    const result = await request(
      '/api/prescriptions',
      {
        method: 'POST',
        body: JSON.stringify(prescriptionData),
      },
      () => {
        const actor = requireOfflineAuth('doctor');
        const data = getLocalFallback();
        const body =
          prescriptionData && typeof prescriptionData === 'object'
            ? prescriptionData
            : {};

        const appointmentId =
          typeof body.appointmentId === 'string'
            ? body.appointmentId.trim()
            : '';
        if (!appointmentId) {
          const invalidResult = validatePrescription(body);
          throw createApiError(firstErrorMessage(invalidResult.errors), {
            status: 400,
            fieldErrors: invalidResult.errors,
          });
        }

        const appointment = data.appointments.find(
          (a) => a.id === appointmentId
        );
        if (!appointment) {
          throw createApiError('Appointment not found', {
            status: 404,
            fieldErrors: { appointmentId: 'Referenced appointment does not exist' },
          });
        }

        if (appointment.doctorId !== actor.linkedId) {
          throw createApiError(
            'Doctors can only issue prescriptions for their own appointments',
            {
              status: 403,
              fieldErrors: { doctorId: 'Appointment belongs to another doctor' },
            }
          );
        }

        if (appointment.status === 'Scheduled') {
          const msg =
            'Patient must be Checked-In by Reception before a prescription can be issued';
          throw createApiError(msg, {
            status: 400,
            fieldErrors: { appointmentId: msg },
          });
        }

        if (appointment.status !== 'Checked-In') {
          const msg = `Prescription can only be issued for a Checked-In appointment (current status: ${appointment.status})`;
          throw createApiError(msg, {
            status: 409,
            fieldErrors: { appointmentId: msg },
          });
        }

        const patient = data.patients.find(
          (p) => p.id === appointment.patientId
        );
        if (!patient) {
          throw createApiError('Patient not found', {
            status: 404,
            fieldErrors: { patientId: 'Patient record not found' },
          });
        }

        const doctor = data.doctors.find((d) => d.id === appointment.doctorId);
        if (!doctor) {
          throw createApiError('Doctor not found', {
            status: 404,
            fieldErrors: { doctorId: 'Doctor record not found' },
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
          throw createApiError(firstErrorMessage(validation.errors), {
            status: 400,
            fieldErrors: validation.errors,
            warnings: allergyWarnings,
          });
        }

        const { clean } = validation;
        const completedAt = new Date().toISOString();
        const newPrescription = {
          id: generateId(),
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

        appendLocalAudit(
          data,
          actor,
          'CREATE_PRESCRIPTION',
          'prescription',
          newPrescription.id
        );
        addLocalActivity(
          data,
          'Prescription Generated',
          `${newPrescription.doctorName} created prescription for ${newPrescription.patientName} (${newPrescription.diagnosis}).`,
          'prescription'
        );
        saveLocalFallback(data);
        return {
          prescription: newPrescription,
          warnings: clean.allergyWarnings || [],
        };
      }
    );
    return result.prescription;
  },

  // 7. Add & edit doctor (Hospital Admin only)
  async addDoctor(doctorData) {
    const result = await request(
      '/api/doctors',
      {
        method: 'POST',
        body: JSON.stringify(doctorData),
      },
      () => {
        const actor = requireOfflineAuth('admin');
        const data = getLocalFallback();
        const body =
          doctorData && typeof doctorData === 'object' ? doctorData : {};

        const validation = validateDoctor(body);
        if (!validation.valid) {
          throw createApiError(firstErrorMessage(validation.errors), {
            status: 400,
            fieldErrors: validation.errors,
          });
        }

        const conflicts = findDoctorConflicts(validation.clean, data.doctors);
        if (Object.keys(conflicts).length > 0) {
          throw createApiError(
            firstErrorMessage(conflicts, 'Duplicate doctor record'),
            {
              status: 409,
              fieldErrors: conflicts,
            }
          );
        }

        const { clean } = validation;
        const safeAvatar =
          typeof body.avatar === 'string' &&
          /^https?:\/\/\S+$/i.test(body.avatar.trim())
            ? body.avatar.trim()
            : DEFAULT_DOCTOR_AVATAR;

        const newDoctor = {
          id: generateId(),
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
        if (!Array.isArray(data.users)) data.users = [];
        if (
          !data.users.some((u) => u.email.toLowerCase() === newDoctor.email)
        ) {
          data.users.push({
            id: generateId(),
            name: newDoctor.name,
            email: newDoctor.email,
            passwordHash: bcrypt.hashSync('Doctor@123', 10),
            role: 'doctor',
            linkedId: newDoctor.id,
            doctorId: newDoctor.id,
          });
        }

        appendLocalAudit(data, actor, 'CREATE_DOCTOR', 'doctor', newDoctor.id);
        addLocalActivity(
          data,
          'New Doctor Added',
          `${newDoctor.name} joined ${newDoctor.department} department.`,
          'doctor'
        );
        saveLocalFallback(data);
        return { doctor: newDoctor };
      }
    );
    return result.doctor;
  },

  async updateDoctor(doctorId, doctorData) {
    const result = await request(
      `/api/doctors/${doctorId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(doctorData),
      },
      () => {
        const actor = requireOfflineAuth('admin');
        const data = getLocalFallback();
        const body =
          doctorData && typeof doctorData === 'object' ? doctorData : {};

        const docIndex = data.doctors.findIndex((d) => d.id === doctorId);
        if (docIndex === -1) {
          throw createApiError('Doctor not found', {
            status: 404,
            fieldErrors: { id: 'Doctor not found' },
          });
        }

        const existingDoc = data.doctors[docIndex];
        const expMatch = /^(\d+(?:\.\d+)?)/.exec(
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
              : expMatch
                ? Number(expMatch[1])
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
          throw createApiError(firstErrorMessage(validation.errors), {
            status: 400,
            fieldErrors: validation.errors,
          });
        }

        const conflicts = findDoctorConflicts(
          validation.clean,
          data.doctors,
          doctorId
        );
        if (Object.keys(conflicts).length > 0) {
          throw createApiError(
            firstErrorMessage(conflicts, 'Duplicate doctor record'),
            {
              status: 409,
              fieldErrors: conflicts,
            }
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

        const linkedUser = (data.users || []).find(
          (u) =>
            u.role === 'doctor' &&
            (u.linkedId === doctorId || u.doctorId === doctorId)
        );
        if (linkedUser) {
          linkedUser.name = updatedDoc.name;
          linkedUser.email = updatedDoc.email;
        }

        appendLocalAudit(data, actor, 'UPDATE_DOCTOR', 'doctor', updatedDoc.id);
        saveLocalFallback(data);
        return { doctor: updatedDoc };
      }
    );
    return result.doctor;
  },

  // 8. Register patient (Receptionist only)
  async registerPatient(patientData) {
    const result = await request(
      '/api/patients',
      {
        method: 'POST',
        body: JSON.stringify(patientData),
      },
      () => {
        const actor = requireOfflineAuth('receptionist');
        const data = getLocalFallback();
        const body =
          patientData && typeof patientData === 'object' ? patientData : {};

        const validation = validatePatient(body);
        if (!validation.valid) {
          throw createApiError(firstErrorMessage(validation.errors), {
            status: 400,
            fieldErrors: validation.errors,
          });
        }

        const conflicts = findPatientConflicts(validation.clean, data.patients);
        if (Object.keys(conflicts).length > 0) {
          throw createApiError(
            firstErrorMessage(conflicts, 'Duplicate patient record'),
            {
              status: 409,
              fieldErrors: conflicts,
            }
          );
        }

        const { clean } = validation;
        const newPatient = {
          id: generateId(),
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
        if (
          !data.users.some((u) => u.email.toLowerCase() === newPatient.email)
        ) {
          data.users.push({
            id: generateId(),
            name: newPatient.name,
            email: newPatient.email,
            passwordHash: bcrypt.hashSync('Patient@123', 10),
            role: 'patient',
            linkedId: newPatient.id,
            patientId: newPatient.id,
          });
        }

        appendLocalAudit(
          data,
          actor,
          'REGISTER_PATIENT',
          'patient',
          newPatient.id
        );
        addLocalActivity(
          data,
          'New Patient Registered',
          `${newPatient.name} added to hospital records.`,
          'patient'
        );
        saveLocalFallback(data);
        return { patient: newPatient };
      }
    );
    return result.patient;
  },

  // 9. Update bed status (Receptionist: admit/discharge; Admin: maintenance flag)
  async updateBedStatus(bedId, updateParams = {}) {
    const result = await request(
      `/api/beds/${bedId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(updateParams),
      },
      () => {
        const actor = requireOfflineAuth('receptionist', 'admin');
        const data = getLocalFallback();
        const bed = data.beds.find((b) => b.id === bedId);
        if (!bed) {
          throw createApiError('Bed not found', {
            status: 404,
            fieldErrors: { id: 'Bed not found' },
          });
        }

        const basicCheck = validateBedUpdate(updateParams);
        if (!basicCheck.valid) {
          throw createApiError(firstErrorMessage(basicCheck.errors), {
            status: 400,
            fieldErrors: basicCheck.errors,
          });
        }

        const targetStatus = basicCheck.clean.status;
        if (actor.role === 'receptionist') {
          if (targetStatus === 'Maintenance' || bed.status === 'Maintenance') {
            throw createApiError(
              'Only Hospital Admin can toggle bed maintenance status',
              { status: 403, fieldErrors: { status: 'Forbidden' } }
            );
          }
        } else if (actor.role === 'admin') {
          if (targetStatus === 'Occupied' || bed.status === 'Occupied') {
            throw createApiError(
              'Hospital Admin can only manage maintenance flags on vacant beds',
              { status: 403, fieldErrors: { status: 'Forbidden' } }
            );
          }
        }

        if (targetStatus === 'Occupied') {
          const patient = data.patients.find(
            (p) => p.id === basicCheck.clean.patientId
          );
          if (!patient) {
            throw createApiError('Patient not found', {
              status: 404,
              fieldErrors: { patientId: 'Selected patient does not exist' },
            });
          }
        }

        const fullCheck = validateBedUpdate(updateParams, {
          bed,
          beds: data.beds,
          patients: data.patients,
        });
        if (!fullCheck.valid) {
          throw createApiError(firstErrorMessage(fullCheck.errors), {
            status: 409,
            fieldErrors: fullCheck.errors,
          });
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
          appendLocalAudit(data, actor, 'ADMIT_BED', 'bed', bed.id);
          addLocalActivity(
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
          appendLocalAudit(data, actor, auditAction, 'bed', bed.id);
          addLocalActivity(
            data,
            'Bed Status Changed',
            `${bed.bedNumber} is now ${clean.status}.`,
            'bed'
          );
        }

        saveLocalFallback(data);
        return { bed };
      }
    );
    return result.bed;
  },

  // 10. Generate bill (Receptionist only)
  async createBill(billData) {
    const result = await request(
      '/api/bills',
      {
        method: 'POST',
        body: JSON.stringify(billData),
      },
      () => {
        const actor = requireOfflineAuth('receptionist');
        const data = getLocalFallback();
        const body = billData && typeof billData === 'object' ? billData : {};

        const patientId =
          typeof body.patientId === 'string' ? body.patientId.trim() : '';
        if (!patientId) {
          const check = validateBillCreate(body);
          throw createApiError(firstErrorMessage(check.errors), {
            status: 400,
            fieldErrors: check.errors,
          });
        }

        const patient = data.patients.find((p) => p.id === patientId);
        if (!patient) {
          throw createApiError('Patient not found', {
            status: 404,
            fieldErrors: { patientId: 'Selected patient does not exist' },
          });
        }

        const validation = validateBillCreate(body, { patient });
        if (!validation.valid) {
          throw createApiError(firstErrorMessage(validation.errors), {
            status: 400,
            fieldErrors: validation.errors,
          });
        }

        const { clean } = validation;
        const year = new Date().getFullYear();
        const seq = String(890 + (data.bills?.length || 0) + 1).padStart(
          4,
          '0'
        );
        const generatedAt = new Date().toISOString();

        const newBill = {
          id: generateId(),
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
        appendLocalAudit(data, actor, 'GENERATE_BILL', 'bill', newBill.id);
        addLocalActivity(
          data,
          'Invoice Generated',
          `Invoice ${newBill.invoiceNo} (₹${newBill.total}) generated for ${newBill.patientName}.`,
          'billing'
        );
        saveLocalFallback(data);
        return { bill: newBill };
      }
    );
    return result.bill;
  },

  // 11. Pay bill (Patient own or Receptionist)
  async payBill(billId, paymentMethod) {
    const result = await request(
      `/api/bills/${billId}/pay`,
      {
        method: 'PATCH',
        body: JSON.stringify({ paymentMethod }),
      },
      () => {
        const actor = requireOfflineAuth('patient', 'receptionist');
        const data = getLocalFallback();
        const bill = data.bills.find((b) => b.id === billId);
        if (!bill) {
          throw createApiError('Bill not found', {
            status: 404,
            fieldErrors: { id: 'Bill not found' },
          });
        }

        if (actor.role === 'patient' && bill.patientId !== actor.linkedId) {
          throw createApiError('Patients can only pay their own bills', {
            status: 403,
            fieldErrors: { id: 'Forbidden' },
          });
        }

        if (bill.status === 'Paid') {
          throw createApiError('This invoice has already been paid', {
            status: 409,
            fieldErrors: { status: 'This invoice has already been paid' },
          });
        }

        const validation = validatePayment({ paymentMethod }, { bill });
        if (!validation.valid) {
          throw createApiError(firstErrorMessage(validation.errors), {
            status: 400,
            fieldErrors: validation.errors,
          });
        }

        bill.status = 'Paid';
        bill.paymentMethod = validation.clean.paymentMethod;
        if (!bill.generatedAt) {
          bill.generatedAt = new Date().toISOString();
        }
        bill.paidAt = new Date().toISOString();
        appendLocalAudit(data, actor, 'PAY_BILL', 'bill', bill.id);
        addLocalActivity(
          data,
          'Bill Settled',
          `Invoice ${bill.invoiceNo} (₹${bill.total}) marked as Paid.`,
          'billing'
        );
        saveLocalFallback(data);
        return { bill };
      }
    );
    return result.bill;
  },

  // 12. Reset data (Hospital Admin only)
  async resetData() {
    const result = await request(
      '/api/reset',
      { method: 'POST' },
      () => {
        const actor = requireOfflineAuth('admin');
        const fresh = JSON.parse(JSON.stringify(initialData));
        appendLocalAudit(
          fresh,
          actor,
          'RESET_DATABASE',
          'system',
          'initialData'
        );
        saveLocalFallback(fresh);
        return {
          offline: true,
          data: scopeLocalDataForUser(fresh, actor),
        };
      }
    );
    if (!result.offline) {
      saveLocalFallback(JSON.parse(JSON.stringify(initialData)));
    }
    return result.data;
  },
};
