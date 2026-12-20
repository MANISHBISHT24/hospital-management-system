import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APPOINTMENT_STATUSES,
  BED_STATUSES,
  BLOOD_GROUPS,
  DEPARTMENTS,
  GENDERS,
  PAYMENT_METHODS,
  ROLES,
  TIME_SLOTS,
  computeAdminKpis,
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

// Fixed reference clock: Wednesday, 2026-12-23 at 10:15 AM local time
const FIXED_NOW = new Date(2026, 11, 23, 10, 15, 0);

const SAMPLE_DOCTOR = {
  id: 'doc-1',
  name: 'Dr. Priya Sharma',
  department: 'Cardiology',
  fee: 1200,
  availableDays: ['Monday', 'Wednesday', 'Friday', 'Saturday'],
  timing: '09:00 AM - 02:00 PM',
};

const SAMPLE_PATIENT = {
  id: 'pat-1',
  name: 'Rahul Mehta',
  age: 29,
  gender: 'Male',
  bloodGroup: 'O+',
  phone: '+91 99112 23344',
  email: 'rahul.mehta@example.com',
  allergies: ['Penicillin', 'Sulfa drugs'],
  admitted: false,
  admittedWard: null,
};

test('shared constants export expected non-empty whitelists', () => {
  assert.ok(DEPARTMENTS.includes('Cardiology'));
  assert.ok(DEPARTMENTS.includes('Dermatology'));
  assert.deepEqual(GENDERS, ['Male', 'Female', 'Other']);
  assert.deepEqual(ROLES, ['patient', 'receptionist', 'doctor', 'admin']);
  assert.equal(BLOOD_GROUPS.length, 8);
  assert.deepEqual(APPOINTMENT_STATUSES, [
    'Scheduled',
    'Checked-In',
    'Completed',
    'Cancelled',
  ]);
  assert.deepEqual(BED_STATUSES, ['Available', 'Occupied', 'Maintenance']);
  assert.ok(PAYMENT_METHODS.length >= 4);
  assert.ok(TIME_SLOTS.includes('10:00 AM'));
  const earlyLocalMorning = new Date(2026, 11, 25, 1, 15, 0);
  assert.equal(formatLocalDate(earlyLocalMorning), '2026-12-25');
});

test('validatePatient accepts valid input, normalizes fields, and strips extra properties', () => {
  const result = validatePatient({
    id: 'hacker-id',
    admitted: true,
    name: '  Ramesh   Kumar  ',
    age: '34',
    gender: 'Male',
    bloodGroup: 'B+',
    phone: '9876543210',
    email: '  Ramesh.Kumar@Example.COM ',
    address: '  42 Green Park Extension, New Delhi ',
    emergencyContactName: 'Sunita Kumar',
    emergencyContactPhone: '+91-98765-43219',
    allergies: 'None',
    vitals: {
      systolic: '122',
      diastolic: '78',
      pulse: '72',
      sugar: '96',
    },
  });

  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, {});
  assert.equal(result.clean.id, undefined);
  assert.equal(result.clean.admitted, undefined);
  assert.equal(result.clean.name, 'Ramesh Kumar');
  assert.equal(result.clean.age, 34);
  assert.equal(result.clean.phone, '+91 98765 43210');
  assert.equal(result.clean.email, 'ramesh.kumar@example.com');
  assert.equal(result.clean.emergencyContact, 'Sunita Kumar - +91 98765 43219');
  assert.deepEqual(result.clean.allergies, []);
  assert.equal(result.clean.vitals.bp, '122/78 mmHg');
  assert.equal(result.clean.vitals.heartRate, '72 bpm');
  assert.equal(result.clean.vitals.sugar, '96 mg/dL');
});

test('validatePatient rejects invalid names, ages, phones, emails, BP, and duplicates', () => {
  const baseValid = {
    name: 'Anjali Verma',
    age: 28,
    gender: 'Female',
    bloodGroup: 'A+',
    phone: '9812345678',
    email: 'anjali@example.com',
    address: '14 Civil Lines, Delhi',
    emergencyContactName: 'Rohit Verma',
    emergencyContactPhone: '9812345679',
    allergies: 'Dust, Pollen',
    vitals: { systolic: 118, diastolic: 76, pulse: 70, sugar: 90 },
  };

  for (const badAge of [-5, 999, 12.5, 'abc', '']) {
    const res = validatePatient({ ...baseValid, age: badAge });
    assert.equal(res.valid, false, `Expected age ${badAge} to be rejected`);
    assert.ok(res.errors.age);
  }

  for (const badName of ['1234', '@@@', 'A', '']) {
    const res = validatePatient({ ...baseValid, name: badName });
    assert.equal(res.valid, false, `Expected name "${badName}" to be rejected`);
    assert.ok(res.errors.name);
  }

  for (const badPhone of ['abc', '12345', '5876543210', '+1 9876543210']) {
    const res = validatePatient({ ...baseValid, phone: badPhone });
    assert.equal(res.valid, false, `Expected phone "${badPhone}" to be rejected`);
    assert.ok(res.errors.phone);
  }

  for (const badEmail of ['abc@', '', 'plainaddress', 'a@b.c']) {
    const res = validatePatient({ ...baseValid, email: badEmail });
    assert.equal(res.valid, false, `Expected email "${badEmail}" to be rejected`);
    assert.ok(res.errors.email);
  }

  const badBpString = validatePatient({
    ...baseValid,
    vitals: { bp: '300/20', pulse: 72, sugar: 90 },
  });
  assert.equal(badBpString.valid, false);
  assert.ok(badBpString.errors.systolic);
  assert.ok(badBpString.errors.diastolic);

  const invertedBp = validatePatient({
    ...baseValid,
    vitals: { systolic: 90, diastolic: 100, pulse: 72, sugar: 90 },
  });
  assert.equal(invertedBp.valid, false);
  assert.ok(invertedBp.errors.systolic);

  const sameEcPhone = validatePatient({
    ...baseValid,
    emergencyContactPhone: '+91 98123 45678',
  });
  assert.equal(sameEcPhone.valid, false);
  assert.ok(sameEcPhone.errors.emergencyContactPhone);

  const dupPhone = validatePatient(
    { ...baseValid, phone: '9911223344' },
    { patients: [SAMPLE_PATIENT] }
  );
  assert.equal(dupPhone.valid, false);
  assert.ok(dupPhone.errors.phone);

  const dupEmail = validatePatient(
    { ...baseValid, email: 'RAHUL.MEHTA@EXAMPLE.COM' },
    { patients: [SAMPLE_PATIENT] }
  );
  assert.equal(dupEmail.valid, false);
  assert.ok(dupEmail.errors.email);
});

test('validateDoctor normalizes Dr. prefix without doubling and rejects invalid fields', () => {
  const validDoc = {
    id: 'override-attempt',
    rating: 1.0,
    status: 'Offline',
    name: 'dr. Alok Nath',
    department: 'Dermatology',
    specialty: 'Clinical Dermatologist',
    qualification: 'MBBS, MD (Dermatology)',
    experience: 12,
    fee: 1500,
    room: 'OPD Room 110',
    phone: '9811122334',
    email: 'Dr.Alok@PulseCare.org',
    startTime: '09:30',
    endTime: '14:30',
    availableDays: ['Friday', 'Monday'],
  };

  const res = validateDoctor(validDoc);
  assert.equal(res.valid, true);
  assert.equal(res.clean.name, 'Dr. Alok Nath');
  assert.equal(res.clean.timing, '09:30 AM - 02:30 PM');
  assert.deepEqual(res.clean.availableDays, ['Monday', 'Friday']);
  assert.equal(res.clean.id, undefined);
  assert.equal(res.clean.rating, undefined);
  assert.equal(res.clean.status, undefined);

  const doublePrefix = validateDoctor({ ...validDoc, name: 'Dr. Dr. Alok Nath' });
  assert.equal(doublePrefix.valid, true);
  assert.equal(doublePrefix.clean.name, 'Dr. Alok Nath');

  for (const badFee of [-100, 0, 50, 25000, 500.5]) {
    const bad = validateDoctor({ ...validDoc, fee: badFee });
    assert.equal(bad.valid, false, `Expected fee ${badFee} to be rejected`);
    assert.ok(bad.errors.fee);
  }

  const badTiming = validateDoctor({
    ...validDoc,
    startTime: '15:00',
    endTime: '10:00',
  });
  assert.equal(badTiming.valid, false);
  assert.ok(badTiming.errors.timing);

  const noDays = validateDoctor({ ...validDoc, availableDays: [] });
  assert.equal(noDays.valid, false);
  assert.ok(noDays.errors.availableDays);
});

test('validateAppointment enforces date/weekday/slot/reason, Checked-In lifecycle, and double-booking rules', () => {
  const validInput = {
    patientId: 'pat-1',
    doctorId: 'doc-1',
    doctorName: 'Fake Client Doctor',
    department: 'Fake Dept',
    fee: 1,
    date: '2026-12-25',
    timeSlot: '10:30 AM',
    reason: 'Persistent chest discomfort on exertion',
  };

  const ok = validateAppointment(validInput, {
    now: FIXED_NOW,
    patients: [SAMPLE_PATIENT],
    doctors: [SAMPLE_DOCTOR],
    appointments: [],
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.clean.doctorName, 'Dr. Priya Sharma');
  assert.equal(ok.clean.department, 'Cardiology');
  assert.equal(ok.clean.fee, 1200);
  assert.equal(ok.clean.patientName, 'Rahul Mehta');

  const t1 = generateTokenNumber(SAMPLE_DOCTOR, '2026-12-25', []);
  const t2 = generateTokenNumber(SAMPLE_DOCTOR, '2026-12-25', [
    { doctorId: 'doc-1', date: '2026-12-25', tokenNumber: t1 },
  ]);
  assert.equal(t1, 'CAR-01');
  assert.equal(t2, 'CAR-02');

  const past = validateAppointment(
    { ...validInput, date: '2026-12-22' },
    { now: FIXED_NOW, patients: [SAMPLE_PATIENT], doctors: [SAMPLE_DOCTOR] }
  );
  assert.equal(past.valid, false);

  const doubleDoc = validateAppointment(validInput, {
    now: FIXED_NOW,
    patients: [SAMPLE_PATIENT],
    doctors: [SAMPLE_DOCTOR],
    appointments: [
      {
        id: 'apt-existing',
        doctorId: 'doc-1',
        patientId: 'pat-99',
        date: '2026-12-25',
        timeSlot: '10:30 AM',
        status: 'Scheduled',
      },
    ],
  });
  assert.equal(doubleDoc.valid, false);
  assert.ok(doubleDoc.errors.timeSlot);

  // Checked-In flow: Scheduled -> Checked-In -> Completed, and patient cancels only while Scheduled
  assert.equal(
    validateAppointmentStatus(
      { status: 'Checked-In' },
      { status: 'Scheduled' },
      'receptionist'
    ).valid,
    true
  );
  assert.equal(
    validateAppointmentStatus(
      { status: 'Cancelled' },
      { status: 'Scheduled' },
      'patient'
    ).valid,
    true
  );
  assert.equal(
    validateAppointmentStatus(
      { status: 'Cancelled' },
      { status: 'Checked-In' },
      'patient'
    ).valid,
    false
  );
  assert.equal(
    validateAppointmentStatus(
      { status: 'Cancelled' },
      { status: 'Completed' },
      'receptionist'
    ).valid,
    false
  );
});

test('validatePrescription requires Checked-In status and enforces drug allergy acknowledgment', () => {
  const scheduledApt = {
    id: 'apt-101',
    patientId: 'pat-1',
    doctorId: 'doc-1',
    status: 'Scheduled',
  };
  const checkedInApt = { ...scheduledApt, status: 'Checked-In' };
  const completedApt = { ...scheduledApt, status: 'Completed' };

  // Before check-in (Scheduled) -> rejected
  const beforeCheckIn = validatePrescription(
    {
      appointmentId: 'apt-101',
      patientId: 'pat-1',
      doctorId: 'doc-1',
      diagnosis: 'Essential Hypertension',
      medicines: [
        {
          name: 'Tab. Amlodipine 5mg',
          dosage: '1 Tab Daily',
          timing: 'After Breakfast',
          days: '30 Days',
        },
      ],
    },
    {
      now: FIXED_NOW,
      appointments: [scheduledApt],
      patients: [SAMPLE_PATIENT],
      doctors: [SAMPLE_DOCTOR],
    }
  );
  assert.equal(beforeCheckIn.valid, false);
  assert.match(beforeCheckIn.errors.appointmentId, /Checked-In/i);

  // Checked-In safe Rx -> valid
  const safeRx = validatePrescription(
    {
      appointmentId: 'apt-101',
      patientId: 'pat-1',
      doctorId: 'doc-1',
      diagnosis: 'Essential Hypertension',
      medicines: [
        {
          name: 'Tab. Amlodipine 5mg',
          dosage: '1 Tab Daily',
          timing: 'After Breakfast',
          days: '30 Days',
        },
      ],
      followUpDate: '2027-01-05',
    },
    {
      now: FIXED_NOW,
      appointments: [checkedInApt],
      patients: [SAMPLE_PATIENT],
      doctors: [SAMPLE_DOCTOR],
    }
  );
  assert.equal(safeRx.valid, true);

  // Already Completed -> rejected
  const onCompleted = validatePrescription(
    {
      appointmentId: 'apt-101',
      patientId: 'pat-1',
      doctorId: 'doc-1',
      diagnosis: 'Essential Hypertension',
      medicines: [
        {
          name: 'Tab. Amlodipine 5mg',
          dosage: '1 Tab',
          timing: 'Morning',
          days: '10 Days',
        },
      ],
    },
    {
      now: FIXED_NOW,
      appointments: [completedApt],
      patients: [SAMPLE_PATIENT],
      doctors: [SAMPLE_DOCTOR],
    }
  );
  assert.equal(onCompleted.valid, false);

  // Amoxicillin without acknowledgment -> rejected
  const unackAllergy = validatePrescription(
    {
      appointmentId: 'apt-101',
      patientId: 'pat-1',
      doctorId: 'doc-1',
      diagnosis: 'Acute Bacterial Sinusitis',
      medicines: [
        {
          name: 'Cap. Amoxicillin 500mg',
          dosage: '1 Cap TID',
          timing: 'After Meals',
          days: '7 Days',
        },
      ],
    },
    {
      now: FIXED_NOW,
      appointments: [checkedInApt],
      patients: [SAMPLE_PATIENT],
      doctors: [SAMPLE_DOCTOR],
    }
  );
  assert.equal(unackAllergy.valid, false);
  assert.ok(unackAllergy.errors.allergyWarning);

  // Amoxicillin WITH acknowledgment -> valid + warnings
  const ackAllergy = validatePrescription(
    {
      appointmentId: 'apt-101',
      patientId: 'pat-1',
      doctorId: 'doc-1',
      diagnosis: 'Acute Bacterial Sinusitis',
      medicines: [
        {
          name: 'Cap. Amoxicillin 500mg',
          dosage: '1 Cap TID',
          timing: 'After Meals',
          days: '7 Days',
        },
      ],
      acknowledgeAllergyRisk: true,
    },
    {
      now: FIXED_NOW,
      appointments: [checkedInApt],
      patients: [SAMPLE_PATIENT],
      doctors: [SAMPLE_DOCTOR],
    }
  );
  assert.equal(ackAllergy.valid, true);
  assert.equal(ackAllergy.clean.allergyWarnings.length, 1);
});

test('validateBedUpdate, validatePayment, validateBillCreate, validateUserAccount, and computeAdminKpis work properly', () => {
  const availableBed = { id: 'bed-1', bedNumber: 'ICU-01', status: 'Available' };
  const occupiedBed = {
    id: 'bed-2',
    bedNumber: 'ICU-02',
    status: 'Occupied',
    patientId: 'pat-3',
  };
  const patients = [
    SAMPLE_PATIENT,
    { id: 'pat-3', name: 'Vikram Singh', admitted: true, admittedWard: 'ICU-02' },
  ];

  assert.equal(
    validateBedUpdate(
      { status: 'Occupied', patientId: 'pat-3' },
      { bed: availableBed, beds: [availableBed, occupiedBed], patients }
    ).valid,
    false
  );

  assert.equal(
    validatePayment(
      { paymentMethod: 'Cash Counter' },
      { bill: { id: 'inv-1', status: 'Paid' } }
    ).valid,
    false
  );

  const billCheck = validateBillCreate(
    {
      patientId: 'pat-1',
      items: [{ name: 'Cardiology Consultation', amount: 2000 }],
    },
    { patients }
  );
  assert.equal(billCheck.valid, true);
  assert.equal(billCheck.clean.tax, 100);
  assert.equal(billCheck.clean.total, 2100);

  const userCheck = validateUserAccount(
    {
      name: 'Neha Kulkarni',
      email: 'reception2@pulsecare.org',
      role: 'receptionist',
      password: 'Password@123',
    },
    { users: [] }
  );
  assert.equal(userCheck.valid, true);

  const kpis = computeAdminKpis({
    beds: [availableBed, occupiedBed],
    appointments: [
      {
        status: 'Completed',
        checkedInAt: '2026-12-20T10:00:00.000Z',
        completedAt: '2026-12-20T10:30:00.000Z',
      },
    ],
    bills: [
      {
        status: 'Paid',
        generatedAt: '2026-12-20T11:00:00.000Z',
        paidAt: '2026-12-20T11:45:00.000Z',
      },
    ],
  });
  assert.equal(kpis.bedOccupancyRate, 50);
  assert.equal(kpis.avgOpdWaitMinutes, 30);
  assert.equal(kpis.avgBillingTurnaroundMinutes, 45);
});
