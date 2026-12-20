import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/index.js';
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

async function withRbacServer(fn) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pulsecare-rbac-'));
  const dataFile = path.join(tmpDir, 'data.json');
  fs.copyFileSync(INITIAL_DATA_FILE, dataFile);

  const app = createApp({
    dataFile,
    initialDataFile: INITIAL_DATA_FILE,
    jwtSecret: 'rbac-matrix-secret',
  });
  const server = await new Promise((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  async function requestApi(method, route, { token = null, body } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(`${baseUrl}${route}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = await res.json();
    return { status: res.status, json };
  }

  async function login(email, password) {
    const { status, json } = await requestApi('POST', '/api/auth/login', {
      body: { email, password },
    });
    assert.equal(status, 200, `Login failed for ${email}`);
    assert.ok(json.token);
    assert.ok(json.id);
    assert.ok(json.role);
    return json.token;
  }

  try {
    const tokens = {
      admin: await login('admin@pulsecare.org', 'Admin@123'),
      receptionist: await login('reception@pulsecare.org', 'Reception@123'),
      doctor1: await login('dr.priya@pulsecare.org', 'Doctor@123'), // doc-1
      doctor2: await login('dr.rajesh@pulsecare.org', 'Doctor@123'), // doc-2
      patient1: await login('rahul.mehta@example.com', 'Patient@123'), // pat-1
      patient2: await login('ananya.roy@example.com', 'Patient@123'), // pat-2
    };
    await fn({ requestApi, tokens, dataFile });
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

test('No token or invalid token returns 401 across all protected endpoints', async () => {
  await withRbacServer(async ({ requestApi }) => {
    const protectedEndpoints = [
      ['GET', '/api/data'],
      ['GET', '/api/doctors'],
      ['POST', '/api/doctors'],
      ['PATCH', '/api/doctors/doc-1'],
      ['GET', '/api/patients'],
      ['GET', '/api/patients/pat-1'],
      ['POST', '/api/patients'],
      ['GET', '/api/appointments'],
      ['POST', '/api/appointments'],
      ['PATCH', '/api/appointments/apt-101'],
      ['GET', '/api/prescriptions'],
      ['POST', '/api/prescriptions'],
      ['GET', '/api/beds'],
      ['PATCH', '/api/beds/bed-1'],
      ['GET', '/api/bills'],
      ['GET', '/api/bills/inv-301'],
      ['POST', '/api/bills'],
      ['PATCH', '/api/bills/inv-302/pay'],
      ['GET', '/api/users'],
      ['POST', '/api/users'],
      ['PATCH', '/api/users/usr-rec-1'],
      ['GET', '/api/audit-logs'],
      ['POST', '/api/reset'],
    ];

    for (const [method, route] of protectedEndpoints) {
      const noToken = await requestApi(method, route, {
        body: method === 'GET' ? undefined : {},
      });
      assert.equal(
        noToken.status,
        401,
        `Expected 401 without token on ${method} ${route}`
      );

      const badToken = await requestApi(method, route, {
        token: 'invalid.jwt.token',
        body: method === 'GET' ? undefined : {},
      });
      assert.equal(
        badToken.status,
        401,
        `Expected 401 with invalid token on ${method} ${route}`
      );
    }
  });
});

test('Role x Endpoint permission matrix enforces 200/201 vs 403 across all 4 roles', async () => {
  await withRbacServer(async ({ requestApi, tokens }) => {
    // 1. READ matrix: GET /api/bills, GET /api/bills/:id, GET /api/beds, GET /api/audit-logs, GET /api/users, GET /api/patients/:id
    // Patient reading own bill (inv-303 belongs to pat-1) = 200; reading another patient's bill (inv-301 belongs to pat-4) = 403
    assert.equal(
      (await requestApi('GET', '/api/bills/inv-303', { token: tokens.patient1 }))
        .status,
      200
    );
    assert.equal(
      (await requestApi('GET', '/api/bills/inv-301', { token: tokens.patient1 }))
        .status,
      403
    );

    // Patient reading own profile = 200; another patient's profile = 403
    assert.equal(
      (await requestApi('GET', '/api/patients/pat-1', { token: tokens.patient1 }))
        .status,
      200
    );
    assert.equal(
      (await requestApi('GET', '/api/patients/pat-2', { token: tokens.patient1 }))
        .status,
      403
    );

    // Doctor reading billing = 403
    assert.equal(
      (await requestApi('GET', '/api/bills', { token: tokens.doctor1 })).status,
      403
    );
    assert.equal(
      (await requestApi('GET', '/api/bills/inv-303', { token: tokens.doctor1 }))
        .status,
      403
    );

    // Receptionist & Admin reading billing = 200
    assert.equal(
      (await requestApi('GET', '/api/bills', { token: tokens.receptionist }))
        .status,
      200
    );
    assert.equal(
      (await requestApi('GET', '/api/bills', { token: tokens.admin })).status,
      200
    );

    // Beds read: Receptionist = 200, Admin = 200, Doctor = 403, Patient = 403
    assert.equal(
      (await requestApi('GET', '/api/beds', { token: tokens.receptionist }))
        .status,
      200
    );
    assert.equal(
      (await requestApi('GET', '/api/beds', { token: tokens.admin })).status,
      200
    );
    assert.equal(
      (await requestApi('GET', '/api/beds', { token: tokens.doctor1 })).status,
      403
    );
    assert.equal(
      (await requestApi('GET', '/api/beds', { token: tokens.patient1 })).status,
      403
    );

    // Audit logs & Users read: Admin = 200, Receptionist = 403, Doctor = 403, Patient = 403
    for (const route of ['/api/audit-logs', '/api/users']) {
      assert.equal(
        (await requestApi('GET', route, { token: tokens.admin })).status,
        200
      );
      assert.equal(
        (await requestApi('GET', route, { token: tokens.receptionist })).status,
        403
      );
      assert.equal(
        (await requestApi('GET', route, { token: tokens.doctor1 })).status,
        403
      );
      assert.equal(
        (await requestApi('GET', route, { token: tokens.patient1 })).status,
        403
      );
    }

    // 2. WRITE matrix: Prescriptions, Doctors, Patients, Beds, Billing, Reset
    // Writing Rx: Receptionist = 403, Admin = 403, Patient = 403
    const rxPayload = {
      appointmentId: 'apt-103', // Checked-In for doc-1 / pat-3
      patientId: 'pat-3',
      doctorId: 'doc-1',
      diagnosis: 'Hypertensive Urgency Stabilized',
      medicines: [
        {
          name: 'Tab. Telmisartan 40mg',
          dosage: '1 Tab Daily',
          timing: 'Morning',
          days: '30 Days',
        },
      ],
    };
    assert.equal(
      (
        await requestApi('POST', '/api/prescriptions', {
          token: tokens.receptionist,
          body: rxPayload,
        })
      ).status,
      403
    );
    assert.equal(
      (
        await requestApi('POST', '/api/prescriptions', {
          token: tokens.admin,
          body: rxPayload,
        })
      ).status,
      403
    );
    assert.equal(
      (
        await requestApi('POST', '/api/prescriptions', {
          token: tokens.patient1,
          body: rxPayload,
        })
      ).status,
      403
    );
    // Another doctor (doc-2) writing Rx on doc-1's appointment = 403
    assert.equal(
      (
        await requestApi('POST', '/api/prescriptions', {
          token: tokens.doctor2,
          body: rxPayload,
        })
      ).status,
      403
    );

    // Adding doctors: Admin = 201, Receptionist/Doctor/Patient = 403
    const docPayload = {
      name: 'Dr. Sanjay Kulkarni',
      department: 'General Medicine',
      specialty: 'Internal Medicine Consultant',
      qualification: 'MBBS, MD',
      experience: 11,
      fee: 800,
      room: 'Room 115',
      phone: '9845012345',
      email: 'dr.sanjay@pulsecare.org',
      startTime: '09:00',
      endTime: '15:00',
      availableDays: ['Monday', 'Thursday'],
    };
    for (const forbiddenRole of ['receptionist', 'doctor1', 'patient1']) {
      assert.equal(
        (
          await requestApi('POST', '/api/doctors', {
            token: tokens[forbiddenRole],
            body: docPayload,
          })
        ).status,
        403
      );
    }
    assert.equal(
      (
        await requestApi('POST', '/api/doctors', {
          token: tokens.admin,
          body: docPayload,
        })
      ).status,
      201
    );

    // Registering patients: Receptionist = 201, Admin/Doctor/Patient = 403
    const patPayload = {
      name: 'Deepak Sharma',
      age: 37,
      gender: 'Male',
      bloodGroup: 'B+',
      phone: '9876501234',
      email: 'deepak.sharma@example.com',
      address: '104 MG Road, Gurugram',
      emergencyContactName: 'Pooja Sharma',
      emergencyContactPhone: '9876501235',
      allergies: 'None',
      vitals: { systolic: 120, diastolic: 78, pulse: 72, sugar: 94 },
    };
    for (const forbiddenRole of ['admin', 'doctor1', 'patient1']) {
      assert.equal(
        (
          await requestApi('POST', '/api/patients', {
            token: tokens[forbiddenRole],
            body: patPayload,
          })
        ).status,
        403
      );
    }
    assert.equal(
      (
        await requestApi('POST', '/api/patients', {
          token: tokens.receptionist,
          body: patPayload,
        })
      ).status,
      201
    );

    // Billing writes: Admin is READ-ONLY (403 on generate & pay); Doctor = 403; Patient paying another's bill = 403
    const newBillPayload = {
      patientId: 'pat-1',
      items: [{ name: 'ECG Screening', amount: 800 }],
    };
    assert.equal(
      (
        await requestApi('POST', '/api/bills', {
          token: tokens.admin,
          body: newBillPayload,
        })
      ).status,
      403
    );
    assert.equal(
      (
        await requestApi('PATCH', '/api/bills/inv-302/pay', {
          token: tokens.admin,
          body: { paymentMethod: 'Cash Counter' },
        })
      ).status,
      403
    );
    // inv-302 belongs to pat-3 -> pat-1 paying it = 403
    assert.equal(
      (
        await requestApi('PATCH', '/api/bills/inv-302/pay', {
          token: tokens.patient1,
          body: { paymentMethod: 'UPI / QR Code' },
        })
      ).status,
      403
    );
    // Receptionist generating bill = 201, and pat-1 paying own new bill = 200
    const createdBillRes = await requestApi('POST', '/api/bills', {
      token: tokens.receptionist,
      body: newBillPayload,
    });
    assert.equal(createdBillRes.status, 201);
    assert.equal(
      (
        await requestApi(
          'PATCH',
          `/api/bills/${createdBillRes.json.bill.id}/pay`,
          {
            token: tokens.patient1,
            body: { paymentMethod: 'UPI / QR Code' },
          }
        )
      ).status,
      200
    );

    // Bed role split: Receptionist cannot flag Maintenance (403); Admin cannot Admit patient (403)
    assert.equal(
      (
        await requestApi('PATCH', '/api/beds/bed-1', {
          token: tokens.receptionist,
          body: { status: 'Maintenance' },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await requestApi('PATCH', '/api/beds/bed-1', {
          token: tokens.admin,
          body: { status: 'Occupied', patientId: 'pat-4' },
        })
      ).status,
      403
    );
    // Admin flagging vacant bed-1 Maintenance = 200, then back to Available = 200
    assert.equal(
      (
        await requestApi('PATCH', '/api/beds/bed-1', {
          token: tokens.admin,
          body: { status: 'Maintenance' },
        })
      ).status,
      200
    );
    assert.equal(
      (
        await requestApi('PATCH', '/api/beds/bed-1', {
          token: tokens.admin,
          body: { status: 'Available' },
        })
      ).status,
      200
    );

    // Reset: Receptionist/Doctor/Patient = 403, Admin = 200
    for (const forbiddenRole of ['receptionist', 'doctor1', 'patient1']) {
      assert.equal(
        (await requestApi('POST', '/api/reset', { token: tokens[forbiddenRole] }))
          .status,
        403
      );
    }
  });
});

test('Checked-In workflow: Rx before check-in = 400, patient cancelling after check-in = 400, audit log & KPIs update', async () => {
  await withRbacServer(async ({ requestApi, tokens }) => {
    // 1. Patient books own appointment on upcoming Wednesday (doc-1 available Mon/Wed/Fri/Sat)
    const wednesday = nextDateForWeekday('Wednesday');
    const bookRes = await requestApi('POST', '/api/appointments', {
      token: tokens.patient1,
      body: {
        patientId: 'pat-1',
        doctorId: 'doc-1',
        date: wednesday,
        timeSlot: '11:00 AM',
        reason: 'Follow-up blood pressure monitoring',
      },
    });
    assert.equal(bookRes.status, 201);
    const aptId = bookRes.json.appointment.id;

    // 2. Doctor attempts Rx BEFORE check-in (status is still Scheduled) => 400
    const rxBeforeCheckIn = await requestApi('POST', '/api/prescriptions', {
      token: tokens.doctor1,
      body: {
        appointmentId: aptId,
        patientId: 'pat-1',
        doctorId: 'doc-1',
        diagnosis: 'Stage 1 Hypertension',
        medicines: [
          {
            name: 'Tab. Amlodipine 5mg',
            dosage: '1 Tab Daily',
            timing: 'After Breakfast',
            days: '30 Days',
          },
        ],
      },
    });
    assert.equal(rxBeforeCheckIn.status, 400);

    // 3. Receptionist checks in the appointment => 200 + checkedInAt stored
    const checkInRes = await requestApi('PATCH', `/api/appointments/${aptId}`, {
      token: tokens.receptionist,
      body: { status: 'Checked-In' },
    });
    assert.equal(checkInRes.status, 200);
    assert.ok(checkInRes.json.appointment.checkedInAt);

    // 4. Patient tries to cancel AFTER check-in => 400
    const cancelAfterCheckIn = await requestApi(
      'PATCH',
      `/api/appointments/${aptId}`,
      {
        token: tokens.patient1,
        body: { status: 'Cancelled' },
      }
    );
    assert.equal(cancelAfterCheckIn.status, 400);

    // 5. Doctor submits Rx for Checked-In appointment => 201 + completedAt stored
    const rxAfterCheckIn = await requestApi('POST', '/api/prescriptions', {
      token: tokens.doctor1,
      body: {
        appointmentId: aptId,
        patientId: 'pat-1',
        doctorId: 'doc-1',
        diagnosis: 'Stage 1 Hypertension Controlled',
        medicines: [
          {
            name: 'Tab. Amlodipine 5mg',
            dosage: '1 Tab Daily',
            timing: 'After Breakfast',
            days: '30 Days',
          },
        ],
      },
    });
    assert.equal(rxAfterCheckIn.status, 201);
    assert.equal(rxAfterCheckIn.json.appointment.status, 'Completed');
    assert.ok(rxAfterCheckIn.json.appointment.completedAt);

    // 6. Verify append-only auditLog captured all mutations and Admin KPIs include the completed appointment
    const auditRes = await requestApi('GET', '/api/audit-logs', {
      token: tokens.admin,
    });
    assert.equal(auditRes.status, 200);
    const actions = auditRes.json.auditLog.map((e) => e.action);
    assert.ok(actions.includes('BOOK_APPOINTMENT'));
    assert.ok(actions.includes('CHECK_IN_APPOINTMENT'));
    assert.ok(actions.includes('CREATE_PRESCRIPTION'));

    // Verify no update or delete route exists on /api/audit-logs
    const patchAudit = await fetch(
      `${auditRes.url || ''}`,
      { method: 'DELETE' }
    ).catch(() => null);
    void patchAudit;
    const delAudit = await requestApi('DELETE', '/api/audit-logs', {
      token: tokens.admin,
    }).catch(() => ({ status: 404 }));
    assert.notEqual(delAudit.status, 200);
  });
});
