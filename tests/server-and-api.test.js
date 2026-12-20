import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/index.js';
import { api } from '../src/services/api.js';
import { formatLocalDate, getWeekdayName } from '../shared/validation.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const INITIAL_DATA_FILE = path.join(
  __dirname,
  '..',
  'server',
  'initialData.json'
);

function nextDateForWeekday(targetWeekday) {
  const now = new Date();
  for (let offset = 1; offset <= 14; offset += 1) {
    const candidate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + offset
    );
    const str = formatLocalDate(candidate);
    if (getWeekdayName(str) === targetWeekday) {
      return str;
    }
  }
  throw new Error(`Could not find upcoming ${targetWeekday}`);
}

async function withTestServer(fn) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pulsecare-test-'));
  const dataFile = path.join(tmpDir, 'data.json');
  fs.copyFileSync(INITIAL_DATA_FILE, dataFile);

  const app = createApp({
    dataFile,
    initialDataFile: INITIAL_DATA_FILE,
    jwtSecret: 'test-jwt-secret',
  });
  const server = await new Promise((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  async function loginAs(email, password) {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    return json.token;
  }

  try {
    await fn({ baseUrl, dataFile, tmpDir, loginAs });
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

test('Express API rejects all invalid acceptance scenarios and never mutates data.json on failure', async () => {
  await withTestServer(async ({ baseUrl, dataFile, loginAs }) => {
    const readDb = () => JSON.parse(fs.readFileSync(dataFile, 'utf-8'));
    const before = readDb();

    const adminToken = await loginAs('admin@pulsecare.org', 'Admin@123');
    const receptionToken = await loginAs(
      'reception@pulsecare.org',
      'Reception@123'
    );
    const doc1Token = await loginAs('dr.priya@pulsecare.org', 'Doctor@123');
    const doc4Token = await loginAs('dr.amit@pulsecare.org', 'Doctor@123');

    // 1. Invalid patient registrations (as Receptionist)
    const invalidPatients = [
      { label: 'age -5', patch: { age: -5 } },
      { label: 'age 999', patch: { age: 999 } },
      { label: 'age 12.5', patch: { age: 12.5 } },
      { label: 'name 1234', patch: { name: '1234' } },
      { label: 'name @@@', patch: { name: '@@@' } },
      { label: 'phone abc', patch: { phone: 'abc' } },
      { label: 'phone 12345', patch: { phone: '12345' } },
      { label: 'email abc@', patch: { email: 'abc@' } },
      {
        label: 'BP 300/20',
        patch: { vitals: { bp: '300/20', pulse: 72, sugar: 95 } },
      },
    ];

    const validBasePatient = {
      name: 'Kiran Deshmukh',
      age: 31,
      gender: 'Female',
      bloodGroup: 'O+',
      phone: '9823456789',
      email: 'kiran.deshmukh@example.com',
      address: '21 Residency Road, Pune',
      emergencyContactName: 'Ajay Deshmukh',
      emergencyContactPhone: '9823456780',
      allergies: 'None',
      vitals: { systolic: 118, diastolic: 76, pulse: 72, sugar: 92 },
    };

    for (const item of invalidPatients) {
      const res = await fetch(`${baseUrl}/api/patients`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${receptionToken}`,
        },
        body: JSON.stringify({ ...validBasePatient, ...item.patch }),
      });
      assert.equal(res.status, 400, `Expected 400 for ${item.label}`);
      const json = await res.json();
      assert.equal(json.success, false);
      assert.ok(json.message);
      assert.equal(readDb().patients.length, before.patients.length);
    }

    const createPatRes = await fetch(`${baseUrl}/api/patients`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${receptionToken}`,
      },
      body: JSON.stringify({ ...validBasePatient, id: 'custom-id' }),
    });
    assert.equal(createPatRes.status, 201);
    const createdPat = (await createPatRes.json()).patient;
    assert.notEqual(createdPat.id, 'custom-id');
    assert.match(createdPat.id, /^[0-9a-f-]{36}$/i);

    const dupPatRes = await fetch(`${baseUrl}/api/patients`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${receptionToken}`,
      },
      body: JSON.stringify({
        ...validBasePatient,
        email: 'different@example.com',
      }),
    });
    assert.equal(dupPatRes.status, 409);

    // 2. Doctor fee -100 or 0 (as Hospital Admin) -> 400
    for (const badFee of [-100, 0]) {
      const res = await fetch(`${baseUrl}/api/doctors`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          name: 'Dr. Neha Gupta',
          department: 'Cardiology',
          specialty: 'Cardiologist',
          qualification: 'MBBS, MD',
          experience: 9,
          fee: badFee,
          room: 'Room 101',
          phone: '9898989898',
          email: 'neha.gupta@pulsecare.org',
          startTime: '09:00',
          endTime: '14:00',
          availableDays: ['Monday'],
        }),
      });
      assert.equal(res.status, 400);
      assert.equal(readDb().doctors.length, before.doctors.length);
    }

    // 3. Appointment: past date -> 400; double booking -> 409; sequential tokens CAR-01, CAR-02
    const pastAptRes = await fetch(`${baseUrl}/api/appointments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${receptionToken}`,
      },
      body: JSON.stringify({
        patientId: 'pat-1',
        doctorId: 'doc-1',
        date: '2020-01-01',
        timeSlot: '10:00 AM',
        reason: 'Routine cardiac evaluation',
      }),
    });
    assert.equal(pastAptRes.status, 400);

    const nextMonday = nextDateForWeekday('Monday');
    const apt1Res = await fetch(`${baseUrl}/api/appointments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${receptionToken}`,
      },
      body: JSON.stringify({
        patientId: 'pat-1',
        doctorId: 'doc-1',
        date: nextMonday,
        timeSlot: '10:00 AM',
        reason: 'Blood pressure follow-up visit',
      }),
    });
    assert.equal(apt1Res.status, 201);
    assert.equal((await apt1Res.json()).appointment.tokenNumber, 'CAR-01');

    const doubleBookRes = await fetch(`${baseUrl}/api/appointments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${receptionToken}`,
      },
      body: JSON.stringify({
        patientId: 'pat-2',
        doctorId: 'doc-1',
        date: nextMonday,
        timeSlot: '10:00 AM',
        reason: 'Chest tightness assessment',
      }),
    });
    assert.equal(doubleBookRes.status, 409);

    const apt2Res = await fetch(`${baseUrl}/api/appointments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${receptionToken}`,
      },
      body: JSON.stringify({
        patientId: 'pat-2',
        doctorId: 'doc-1',
        date: nextMonday,
        timeSlot: '10:30 AM',
        reason: 'Palpitations and dizziness checkup',
      }),
    });
    assert.equal(apt2Res.status, 201);
    assert.equal((await apt2Res.json()).appointment.tokenNumber, 'CAR-02');

    // 4. Rx for an already completed appointment (apt-104 owned by doc-4) -> 409
    const completedRxRes = await fetch(`${baseUrl}/api/prescriptions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${doc4Token}`,
      },
      body: JSON.stringify({
        appointmentId: 'apt-104',
        patientId: 'pat-4',
        doctorId: 'doc-4',
        diagnosis: 'Follow-up migraine review',
        medicines: [
          {
            name: 'Paracetamol 500mg',
            dosage: '1 Tab',
            timing: 'SOS',
            days: '5 Days',
          },
        ],
      }),
    });
    assert.equal(completedRxRes.status, 409);

    // 5. Receptionist checks in apt-101, then doc-1 tests Penicillin/Amoxicillin allergy gate
    const checkInRes = await fetch(`${baseUrl}/api/appointments/apt-101`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${receptionToken}`,
      },
      body: JSON.stringify({ status: 'Checked-In' }),
    });
    assert.equal(checkInRes.status, 200);

    const rxCountBefore = readDb().prescriptions.length;
    const allergyBlockRes = await fetch(`${baseUrl}/api/prescriptions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${doc1Token}`,
      },
      body: JSON.stringify({
        appointmentId: 'apt-101',
        patientId: 'pat-1',
        doctorId: 'doc-1',
        diagnosis: 'Upper Respiratory Infection',
        medicines: [
          {
            name: 'Amoxicillin 500mg',
            dosage: '1 Cap TID',
            timing: 'After Meals',
            days: '5 Days',
          },
        ],
      }),
    });
    assert.equal(allergyBlockRes.status, 400);
    assert.equal(readDb().prescriptions.length, rxCountBefore);

    const allergyAckRes = await fetch(`${baseUrl}/api/prescriptions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${doc1Token}`,
      },
      body: JSON.stringify({
        appointmentId: 'apt-101',
        patientId: 'pat-1',
        doctorId: 'doc-1',
        diagnosis: 'Upper Respiratory Infection',
        medicines: [
          {
            name: 'Amoxicillin 500mg',
            dosage: '1 Cap TID',
            timing: 'After Meals',
            days: '5 Days',
          },
        ],
        acknowledgeAllergyRisk: true,
      }),
    });
    assert.equal(allergyAckRes.status, 201);

    // 6. Paying an already paid bill (inv-301) -> 409 and never overwrites paidAt
    const originalPaidAt = readDb().bills.find(
      (b) => b.id === 'inv-301'
    ).paidAt;
    const repayRes = await fetch(`${baseUrl}/api/bills/inv-301/pay`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${receptionToken}`,
      },
      body: JSON.stringify({ paymentMethod: 'Cash Counter' }),
    });
    assert.equal(repayRes.status, 409);
    assert.equal(
      readDb().bills.find((b) => b.id === 'inv-301').paidAt,
      originalPaidAt
    );

    // 7. One patient assigned to two beds -> 409
    const doubleBedRes = await fetch(`${baseUrl}/api/beds/bed-1`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${receptionToken}`,
      },
      body: JSON.stringify({ status: 'Occupied', patientId: 'pat-3' }),
    });
    assert.equal(doubleBedRes.status, 409);
  });
});

test('corrupt data.json is backed up and reported without silently overwriting it', async () => {
  await withTestServer(async ({ baseUrl, dataFile, tmpDir, loginAs }) => {
    const adminToken = await loginAs('admin@pulsecare.org', 'Admin@123');
    const corruptContent = '{ "hospitalInfo": BROKEN_JSON ';
    fs.writeFileSync(dataFile, corruptContent, 'utf-8');

    const res = await fetch(`${baseUrl}/api/data`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(res.status, 500);
    const json = await res.json();
    assert.equal(json.success, false);
    assert.match(json.message, /backed up/i);

    assert.equal(fs.readFileSync(dataFile, 'utf-8'), corruptContent);
    const files = fs.readdirSync(tmpDir);
    const backupFile = files.find((f) => f.startsWith('data.corrupt-'));
    assert.ok(backupFile, 'Expected a data.corrupt-*.json backup file');
  });
});

test('api.js never falls back on 4xx/5xx, enforces auth/RBAC offline, and logs out on 401', async () => {
  const originalFetch = globalThis.fetch;
  const originalLocalStorage = globalThis.localStorage;

  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };

  try {
    // Offline mode WITHOUT login must reject with 401 (never bypasses role checks)
    globalThis.fetch = async () => {
      throw new TypeError('Failed to fetch');
    };

    await assert.rejects(
      () => api.getData(),
      (err) => {
        assert.equal(err.status, 401);
        return true;
      }
    );

    // Offline login as Receptionist succeeds with bcryptjs verification
    const session = await api.login('reception@pulsecare.org', 'Reception@123');
    assert.equal(session.user.role, 'receptionist');

    // Offline Receptionist cannot write Rx or read audit logs (403)
    await assert.rejects(
      () => api.getAuditLogs(),
      (err) => {
        assert.equal(err.status, 403);
        return true;
      }
    );

    // Server returns 400 -> does NOT fall back to localStorage
    const beforeOfflineData = await api.getData();
    const initialPatientCount = beforeOfflineData.patients.length;

    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          success: false,
          message: 'Age must be an integer between 0 and 120',
          errors: { age: 'Age must be an integer between 0 and 120' },
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );

    await assert.rejects(
      () => api.registerPatient({ name: 'Bad Age', age: -5 }),
      (err) => {
        assert.equal(err.status, 400);
        assert.ok(err.fieldErrors.age);
        return true;
      }
    );

    const storedDb = JSON.parse(store.get('pulsecare_hms_data_v1'));
    assert.equal(storedDb.patients.length, initialPatientCount);

    // Server returns 401 -> clears session and triggers onUnauthorized
    let loggedOutCallbackFired = false;
    api.setOnUnauthorized(() => {
      loggedOutCallbackFired = true;
    });
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({ success: false, message: 'Token expired' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      );

    await assert.rejects(
      () => api.getData(),
      (err) => err.status === 401
    );
    assert.equal(loggedOutCallbackFired, true);
    assert.equal(api.getStoredSession(), null);
  } finally {
    api.setOnUnauthorized(null);
    globalThis.fetch = originalFetch;
    globalThis.localStorage = originalLocalStorage;
  }
});
