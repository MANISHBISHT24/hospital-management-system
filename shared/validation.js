// Shared validation rules and domain constants for PulseCare HMS
// Used identically by Express backend (server/index.js) and React frontend (src/)

export const DEPARTMENTS = Object.freeze([
  'Cardiology',
  'Orthopedics',
  'Pediatrics',
  'Neurology',
  'General Medicine',
  'Gynecology',
  'Dermatology',
]);

export const BLOOD_GROUPS = Object.freeze([
  'A+',
  'A-',
  'B+',
  'B-',
  'AB+',
  'AB-',
  'O+',
  'O-',
]);

export const GENDERS = Object.freeze(['Male', 'Female', 'Other']);

export const ROLES = Object.freeze([
  'patient',
  'receptionist',
  'doctor',
  'admin',
]);

export const ROLE_LABELS = Object.freeze({
  admin: 'Hospital Admin',
  receptionist: 'Receptionist',
  doctor: 'Doctor',
  patient: 'Patient',
});

export const APPOINTMENT_STATUSES = Object.freeze([
  'Scheduled',
  'Checked-In',
  'Completed',
  'Cancelled',
]);

export const BED_STATUSES = Object.freeze([
  'Available',
  'Occupied',
  'Maintenance',
]);

export const PAYMENT_METHODS = Object.freeze([
  'UPI / QR Code',
  'Credit/Debit Card',
  'Cash Counter',
  'Health Insurance / TPA',
]);

export const TIME_SLOTS = Object.freeze([
  '08:30 AM',
  '09:00 AM',
  '09:30 AM',
  '10:00 AM',
  '10:30 AM',
  '11:00 AM',
  '11:30 AM',
  '12:00 PM',
  '12:30 PM',
  '01:00 PM',
  '01:30 PM',
  '02:00 PM',
  '02:30 PM',
  '03:00 PM',
  '03:30 PM',
  '04:00 PM',
  '04:30 PM',
  '05:00 PM',
  '05:30 PM',
  '06:00 PM',
]);

export const WEEKDAYS = Object.freeze([
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
]);

export const ALLERGY_DRUG_MAP = Object.freeze({
  penicillin: [
    'penicillin',
    'amoxicillin',
    'ampicillin',
    'augmentin',
    'amoxyclav',
    'piperacillin',
    'cloxacillin',
    'dicloxacillin',
    'flucloxacillin',
  ],
  sulfa: [
    'sulfa',
    'sulfamethoxazole',
    'cotrimoxazole',
    'co-trimoxazole',
    'bactrim',
    'septran',
    'sulfasalazine',
    'sulfadiazine',
    'sulfisoxazole',
  ],
  aspirin: ['aspirin', 'acetylsalicylic', 'ecosprin', 'disprin'],
  ibuprofen: ['ibuprofen', 'brufen', 'combiflam'],
  nsaid: [
    'ibuprofen',
    'naproxen',
    'diclofenac',
    'ketorolac',
    'indomethacin',
    'piroxicam',
    'etoricoxib',
    'celecoxib',
    'aspirin',
  ],
  cephalosporin: [
    'cefadroxil',
    'cephalexin',
    'cefixime',
    'ceftriaxone',
    'cefuroxime',
    'cefpodoxime',
    'cefotaxime',
  ],
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function formatLocalDate(d = new Date()) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseLocalDate(dateStr) {
  if (typeof dateStr !== 'string') return null;
  const trimmed = dateStr.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

export function getWeekdayName(dateStr) {
  const parsed = parseLocalDate(dateStr);
  if (!parsed) return null;
  const days = [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ];
  return days[parsed.getDay()];
}

export function parseTimeToMinutes(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const match24 = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(trimmed);
  if (match24) {
    return Number(match24[1]) * 60 + Number(match24[2]);
  }
  const match12 = /^(0?[1-9]|1[0-2]):([0-5]\d)\s*(AM|PM)$/i.exec(trimmed);
  if (match12) {
    let hours = Number(match12[1]);
    const mins = Number(match12[2]);
    const period = match12[3].toUpperCase();
    if (period === 'AM' && hours === 12) hours = 0;
    if (period === 'PM' && hours !== 12) hours += 12;
    return hours * 60 + mins;
  }
  return null;
}

export function formatMinutesTo12Hour(totalMinutes) {
  const clamped = Math.max(0, Math.min(1439, Math.floor(totalMinutes)));
  const hours24 = Math.floor(clamped / 60);
  const mins = clamped % 60;
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${String(hours12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${period}`;
}

export function parseTimingRange(timingInput, startTime, endTime) {
  let rawStart = startTime;
  let rawEnd = endTime;

  if (
    (rawStart === undefined || rawStart === '') &&
    (rawEnd === undefined || rawEnd === '')
  ) {
    if (timingInput && typeof timingInput === 'object') {
      rawStart = timingInput.start ?? timingInput.startTime;
      rawEnd = timingInput.end ?? timingInput.endTime;
    } else if (typeof timingInput === 'string' && timingInput.trim()) {
      const parts = timingInput.split(/\s*-\s*/);
      if (parts.length === 2) {
        rawStart = parts[0];
        rawEnd = parts[1];
      } else {
        return { valid: false, error: 'Timing must include start and end time (e.g. 09:00 AM - 02:00 PM)' };
      }
    }
  }

  if (!rawStart || !rawEnd) {
    return { valid: false, error: 'Both OPD start time and end time are required' };
  }

  const startMinutes = parseTimeToMinutes(String(rawStart));
  const endMinutes = parseTimeToMinutes(String(rawEnd));

  if (startMinutes === null || endMinutes === null) {
    return { valid: false, error: 'Invalid time format for OPD timings' };
  }
  if (startMinutes >= endMinutes) {
    return { valid: false, error: 'OPD end time must be after start time' };
  }

  return {
    valid: true,
    startMinutes,
    endMinutes,
    formatted: `${formatMinutesTo12Hour(startMinutes)} - ${formatMinutesTo12Hour(endMinutes)}`,
  };
}

export function normalizeIndianPhone(raw) {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null;
  const s = String(raw).trim();
  if (!s || !/^\+?[0-9\s-]+$/.test(s)) return null;
  let compact = s.replace(/[\s-]+/g, '');
  if (compact.startsWith('+')) {
    if (!compact.startsWith('+91')) return null;
    compact = compact.slice(3);
  }
  if (!/^[6-9]\d{9}$/.test(compact)) return null;
  return `+91 ${compact.slice(0, 5)} ${compact.slice(5)}`;
}

export function isValidEmail(raw) {
  if (typeof raw !== 'string') return false;
  const s = raw.trim().toLowerCase();
  if (!s || s.length > 120 || /\s/.test(s) || s.includes('..')) return false;
  const parts = s.split('@');
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (!local || !domain || local.startsWith('.') || local.endsWith('.')) return false;
  if (!/^[a-z0-9._%+-]+$/.test(local)) return false;
  const labels = domain.split('.');
  if (labels.length < 2) return false;
  const tld = labels[labels.length - 1];
  if (!/^[a-z]{2,}$/.test(tld)) return false;
  return labels.every(
    (lbl) =>
      lbl.length > 0 &&
      !lbl.startsWith('-') &&
      !lbl.endsWith('-') &&
      /^[a-z0-9-]+$/.test(lbl)
  );
}

function parseStrictNumber(raw) {
  if (raw === null || raw === undefined || typeof raw === 'boolean') return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed || !/^-?\d+(\.\d+)?$/.test(trimmed)) return null;
    const num = Number(trimmed);
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

function validatePersonName(raw, { stripDoctorPrefix = false, label = 'Name' } = {}) {
  let s = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : '';
  if (stripDoctorPrefix) {
    s = s.replace(/^(?:dr\.?\s*)+/i, '').trim();
  }
  if (!s) {
    return { valid: false, error: `${label} is required` };
  }
  if (s.length < 2 || s.length > 60) {
    return { valid: false, error: `${label} must be between 2 and 60 characters` };
  }
  if (!/^[A-Za-z][A-Za-z\s.'-]*$/.test(s)) {
    return {
      valid: false,
      error: `${label} may only contain letters, spaces, periods, apostrophes, and hyphens`,
    };
  }
  const letterCount = (s.match(/[A-Za-z]/g) || []).length;
  if (letterCount < 2) {
    return { valid: false, error: `${label} must contain at least 2 letters` };
  }
  return {
    valid: true,
    value: stripDoctorPrefix ? `Dr. ${s}` : s,
  };
}

// ---------------------------------------------------------------------------
// 1. Patient Validator & Duplicate Check
// ---------------------------------------------------------------------------

export function findPatientConflicts(cleanPatient, existingPatients = []) {
  const errors = {};
  if (!cleanPatient || !Array.isArray(existingPatients)) return errors;

  const targetPhone = cleanPatient.phone;
  const targetEmail = cleanPatient.email?.toLowerCase();

  for (const pat of existingPatients) {
    const existingPhone = normalizeIndianPhone(pat.phone) || pat.phone;
    if (targetPhone && existingPhone === targetPhone && !errors.phone) {
      errors.phone = 'A patient with this phone number is already registered';
    }
    if (
      targetEmail &&
      typeof pat.email === 'string' &&
      pat.email.trim().toLowerCase() === targetEmail &&
      !errors.email
    ) {
      errors.email = 'A patient with this email address is already registered';
    }
  }
  return errors;
}

export function validatePatient(input = {}, options = {}) {
  const errors = {};
  const src = input && typeof input === 'object' ? input : {};

  // Name
  const nameCheck = validatePersonName(src.name, { label: 'Patient name' });
  if (!nameCheck.valid) errors.name = nameCheck.error;

  // Age (integer 0 - 120)
  const ageNum = parseStrictNumber(src.age);
  if (ageNum === null) {
    errors.age = 'Age is required and must be a whole number';
  } else if (!Number.isInteger(ageNum) || ageNum < 0 || ageNum > 120) {
    errors.age = 'Age must be an integer between 0 and 120';
  }

  // Gender & Blood Group
  const gender = typeof src.gender === 'string' ? src.gender.trim() : '';
  if (!GENDERS.includes(gender)) {
    errors.gender = `Gender must be one of: ${GENDERS.join(', ')}`;
  }

  const bloodGroup = typeof src.bloodGroup === 'string' ? src.bloodGroup.trim() : '';
  if (!BLOOD_GROUPS.includes(bloodGroup)) {
    errors.bloodGroup = `Blood group must be one of: ${BLOOD_GROUPS.join(', ')}`;
  }

  // Phone
  const cleanPhone = normalizeIndianPhone(src.phone);
  if (!cleanPhone) {
    errors.phone = 'Enter a valid 10-digit Indian mobile number starting with 6-9';
  }

  // Email (required, real format check)
  const rawEmail = typeof src.email === 'string' ? src.email.trim().toLowerCase() : '';
  if (!rawEmail) {
    errors.email = 'Email address is required';
  } else if (!isValidEmail(rawEmail)) {
    errors.email = 'Enter a valid email address (e.g. name@domain.com)';
  }

  // Address (5 - 200 chars)
  const cleanAddress =
    typeof src.address === 'string' ? src.address.trim().replace(/\s+/g, ' ') : '';
  if (!cleanAddress) {
    errors.address = 'Residential address is required';
  } else if (cleanAddress.length < 5 || cleanAddress.length > 200) {
    errors.address = 'Address must be between 5 and 200 characters';
  }

  // Emergency contact: supports { emergencyContactName, emergencyContactPhone },
  // emergencyContact: { name, phone }, or "Name - Phone"
  let rawEcName = src.emergencyContactName;
  let rawEcPhone = src.emergencyContactPhone;
  const usedCombinedEc =
    rawEcName === undefined &&
    rawEcPhone === undefined &&
    typeof src.emergencyContact === 'string';

  if (
    rawEcName === undefined &&
    rawEcPhone === undefined &&
    src.emergencyContact &&
    typeof src.emergencyContact === 'object'
  ) {
    rawEcName = src.emergencyContact.name;
    rawEcPhone = src.emergencyContact.phone;
  } else if (usedCombinedEc) {
    const combined = src.emergencyContact.trim();
    const sepIdx = combined.lastIndexOf(' - ');
    if (sepIdx !== -1) {
      rawEcName = combined.slice(0, sepIdx);
      rawEcPhone = combined.slice(sepIdx + 3);
    } else {
      rawEcName = '';
      rawEcPhone = '';
    }
  }

  const ecNameCheck = validatePersonName(rawEcName, {
    label: 'Emergency contact name',
  });
  if (!ecNameCheck.valid) {
    errors.emergencyContactName = ecNameCheck.error;
  }

  const cleanEcPhone = normalizeIndianPhone(rawEcPhone);
  if (!cleanEcPhone) {
    errors.emergencyContactPhone =
      'Enter a valid 10-digit Indian mobile number for emergency contact';
  } else if (cleanPhone && cleanEcPhone === cleanPhone) {
    errors.emergencyContactPhone =
      'Emergency contact phone must be different from patient phone';
  }

  if (usedCombinedEc && (errors.emergencyContactName || errors.emergencyContactPhone)) {
    errors.emergencyContact =
      errors.emergencyContactName || errors.emergencyContactPhone;
  }

  // Allergies: comma-separated string or array, each 2-40 chars, max 10, "None" => []
  const cleanAllergies = [];
  if (src.allergies !== undefined && src.allergies !== null && src.allergies !== '') {
    let items = [];
    if (typeof src.allergies === 'string') {
      const trimmedAllergies = src.allergies.trim();
      if (trimmedAllergies && !/^none$/i.test(trimmedAllergies)) {
        items = trimmedAllergies.split(',').map((item) => item.trim());
        if (items.some((item) => item === '')) {
          errors.allergies = 'Allergy entries cannot be empty around commas';
        }
      }
    } else if (Array.isArray(src.allergies)) {
      if (
        !(
          src.allergies.length === 1 &&
          typeof src.allergies[0] === 'string' &&
          /^none$/i.test(src.allergies[0].trim())
        )
      ) {
        items = src.allergies.map((item) =>
          typeof item === 'string' ? item.trim() : ''
        );
        if (items.some((item) => !item)) {
          errors.allergies = 'Each allergy must be a non-empty text item';
        }
      }
    } else {
      errors.allergies = 'Allergies must be a comma-separated list';
    }

    if (!errors.allergies && items.length > 0) {
      if (items.length > 10) {
        errors.allergies = 'A maximum of 10 allergies can be recorded';
      } else {
        const seen = new Set();
        for (const item of items) {
          if (/^none$/i.test(item)) continue;
          if (item.length < 2 || item.length > 40) {
            errors.allergies = 'Each allergy must be between 2 and 40 characters';
            break;
          }
          const lower = item.toLowerCase();
          if (!seen.has(lower)) {
            seen.add(lower);
            cleanAllergies.push(item);
          }
        }
      }
    }
  }

  // Vitals: systolic 70-250, diastolic 40-150 (systolic > diastolic), pulse 30-220, sugar 20-600
  const vitalsSrc =
    src.vitals && typeof src.vitals === 'object' ? src.vitals : {};
  let rawSystolic = vitalsSrc.systolic ?? src.systolic;
  let rawDiastolic = vitalsSrc.diastolic ?? src.diastolic;
  const rawBp = vitalsSrc.bp ?? src.bp;

  if (
    (rawSystolic === undefined || rawSystolic === '') &&
    (rawDiastolic === undefined || rawDiastolic === '') &&
    typeof rawBp === 'string' &&
    rawBp.trim()
  ) {
    const bpMatch = /^(-?\d+(?:\.\d+)?)\s*\/\s*(-?\d+(?:\.\d+)?)(?:\s*mmhg)?$/i.exec(
      rawBp.trim()
    );
    if (bpMatch) {
      rawSystolic = bpMatch[1];
      rawDiastolic = bpMatch[2];
    } else {
      errors.systolic = 'Blood pressure must contain valid systolic and diastolic numbers';
      errors.bp = errors.systolic;
    }
  }

  const rawPulse = vitalsSrc.pulse ?? src.pulse ?? vitalsSrc.heartRate ?? src.heartRate;
  const rawSugar = vitalsSrc.sugar ?? src.sugar;

  const systolicNum = parseStrictNumber(rawSystolic);
  const diastolicNum = parseStrictNumber(rawDiastolic);
  const pulseNum = parseStrictNumber(rawPulse);
  const sugarNum = parseStrictNumber(rawSugar);

  if (!errors.systolic) {
    if (systolicNum === null || !Number.isInteger(systolicNum)) {
      errors.systolic = 'Systolic BP is required (whole number 70-250 mmHg)';
    } else if (systolicNum < 70 || systolicNum > 250) {
      errors.systolic = 'Systolic BP must be between 70 and 250 mmHg';
    }
  }

  if (diastolicNum === null || !Number.isInteger(diastolicNum)) {
    errors.diastolic = 'Diastolic BP is required (whole number 40-150 mmHg)';
  } else if (diastolicNum < 40 || diastolicNum > 150) {
    errors.diastolic = 'Diastolic BP must be between 40 and 150 mmHg';
  }

  if (
    !errors.systolic &&
    !errors.diastolic &&
    systolicNum <= diastolicNum
  ) {
    errors.systolic = 'Systolic BP must be greater than diastolic BP';
  }

  if (pulseNum === null || !Number.isInteger(pulseNum)) {
    errors.pulse = 'Pulse rate is required (whole number 30-220 bpm)';
  } else if (pulseNum < 30 || pulseNum > 220) {
    errors.pulse = 'Pulse rate must be between 30 and 220 bpm';
  }

  if (sugarNum === null) {
    errors.sugar = 'Blood sugar is required (20-600 mg/dL)';
  } else if (sugarNum < 20 || sugarNum > 600) {
    errors.sugar = 'Blood sugar must be between 20 and 600 mg/dL';
  }

  const candidateClean = {
    name: nameCheck.value,
    age: ageNum,
    gender,
    bloodGroup,
    phone: cleanPhone,
    email: rawEmail,
    address: cleanAddress,
    emergencyContact:
      ecNameCheck.valid && cleanEcPhone
        ? `${ecNameCheck.value} - ${cleanEcPhone}`
        : '',
    allergies: cleanAllergies,
    vitals:
      systolicNum !== null &&
      diastolicNum !== null &&
      pulseNum !== null &&
      sugarNum !== null
        ? {
            systolic: systolicNum,
            diastolic: diastolicNum,
            pulse: pulseNum,
            bp: `${systolicNum}/${diastolicNum} mmHg`,
            heartRate: `${pulseNum} bpm`,
            sugar: `${sugarNum} mg/dL`,
          }
        : null,
  };

  if (Array.isArray(options.patients)) {
    const conflicts = findPatientConflicts(candidateClean, options.patients);
    Object.assign(errors, conflicts);
  }

  const valid = Object.keys(errors).length === 0;
  return {
    valid,
    errors,
    clean: valid ? candidateClean : null,
  };
}

// ---------------------------------------------------------------------------
// 2. Doctor Validator & Duplicate Check
// ---------------------------------------------------------------------------

export function findDoctorConflicts(
  cleanDoctor,
  existingDoctors = [],
  excludeDoctorId = null
) {
  const errors = {};
  if (!cleanDoctor || !Array.isArray(existingDoctors)) return errors;

  const targetPhone = cleanDoctor.phone;
  const targetEmail = cleanDoctor.email?.toLowerCase();

  for (const doc of existingDoctors) {
    if (excludeDoctorId && doc.id === excludeDoctorId) continue;
    const existingPhone = normalizeIndianPhone(doc.phone) || doc.phone;
    if (targetPhone && existingPhone === targetPhone && !errors.phone) {
      errors.phone = 'A doctor with this phone number is already registered';
    }
    if (
      targetEmail &&
      typeof doc.email === 'string' &&
      doc.email.trim().toLowerCase() === targetEmail &&
      !errors.email
    ) {
      errors.email = 'A doctor with this email address is already registered';
    }
  }
  return errors;
}

export function validateDoctor(input = {}, options = {}) {
  const errors = {};
  const src = input && typeof input === 'object' ? input : {};

  // Name: normalize leading "Dr."/"dr." case-insensitively (never "Dr. Dr.")
  const nameCheck = validatePersonName(src.name, {
    stripDoctorPrefix: true,
    label: 'Doctor name',
  });
  if (!nameCheck.valid) errors.name = nameCheck.error;

  // Department
  const department = typeof src.department === 'string' ? src.department.trim() : '';
  if (!DEPARTMENTS.includes(department)) {
    errors.department = `Department must be one of: ${DEPARTMENTS.join(', ')}`;
  }

  // Specialty (2 - 80 chars)
  const cleanSpecialty =
    typeof src.specialty === 'string' ? src.specialty.trim().replace(/\s+/g, ' ') : '';
  if (!cleanSpecialty) {
    errors.specialty = 'Specialty is required';
  } else if (cleanSpecialty.length < 2 || cleanSpecialty.length > 80) {
    errors.specialty = 'Specialty must be between 2 and 80 characters';
  }

  // Qualification (2 - 80 chars)
  const cleanQualification =
    typeof src.qualification === 'string'
      ? src.qualification.trim().replace(/\s+/g, ' ')
      : '';
  if (!cleanQualification) {
    errors.qualification = 'Qualifications are required';
  } else if (cleanQualification.length < 2 || cleanQualification.length > 80) {
    errors.qualification = 'Qualifications must be between 2 and 80 characters';
  }

  // Experience (number 0 - 60)
  const expNum = parseStrictNumber(src.experience);
  if (expNum === null) {
    errors.experience = 'Experience is required as a number of years (0-60)';
  } else if (expNum < 0 || expNum > 60) {
    errors.experience = 'Experience must be between 0 and 60 years';
  }

  // Fee (integer 100 - 20000)
  const feeNum = parseStrictNumber(src.fee);
  if (feeNum === null || !Number.isInteger(feeNum)) {
    errors.fee = 'Consultation fee is required and must be a whole number';
  } else if (feeNum < 100 || feeNum > 20000) {
    errors.fee = 'Consultation fee must be an integer between ₹100 and ₹20,000';
  }

  // Room (required)
  const cleanRoom =
    typeof src.room === 'string' ? src.room.trim().replace(/\s+/g, ' ') : '';
  if (!cleanRoom) {
    errors.room = 'OPD room is required';
  } else if (cleanRoom.length < 2 || cleanRoom.length > 60) {
    errors.room = 'OPD room must be between 2 and 60 characters';
  }

  // Phone & Email
  const cleanPhone = normalizeIndianPhone(src.phone);
  if (!cleanPhone) {
    errors.phone = 'Enter a valid 10-digit Indian mobile number starting with 6-9';
  }

  const rawEmail = typeof src.email === 'string' ? src.email.trim().toLowerCase() : '';
  if (!rawEmail) {
    errors.email = 'Email address is required';
  } else if (!isValidEmail(rawEmail)) {
    errors.email = 'Enter a valid email address';
  }

  // Timing (start < end)
  const timingCheck = parseTimingRange(src.timing, src.startTime, src.endTime);
  if (!timingCheck.valid) {
    errors.timing = timingCheck.error;
  }

  // Available days (at least one valid weekday)
  let cleanDays = [];
  if (!Array.isArray(src.availableDays) || src.availableDays.length === 0) {
    errors.availableDays = 'Select at least one available OPD weekday';
  } else {
    const trimmedDays = src.availableDays.map((d) =>
      typeof d === 'string' ? d.trim() : ''
    );
    const invalidDay = trimmedDays.find((d) => !WEEKDAYS.includes(d));
    if (invalidDay !== undefined) {
      errors.availableDays = 'Available days must be valid weekdays (Monday-Sunday)';
    } else {
      cleanDays = WEEKDAYS.filter((day) => trimmedDays.includes(day));
      if (cleanDays.length === 0) {
        errors.availableDays = 'Select at least one available OPD weekday';
      }
    }
  }

  const candidateClean = {
    name: nameCheck.value,
    department,
    specialty: cleanSpecialty,
    qualification: cleanQualification,
    experience:
      expNum !== null ? `${expNum} ${expNum === 1 ? 'Year' : 'Years'}` : '',
    fee: feeNum,
    room: cleanRoom,
    phone: cleanPhone,
    email: rawEmail,
    timing: timingCheck.valid ? timingCheck.formatted : '',
    availableDays: cleanDays,
  };

  if (Array.isArray(options.doctors)) {
    const conflicts = findDoctorConflicts(
      candidateClean,
      options.doctors,
      options.excludeDoctorId || null
    );
    Object.assign(errors, conflicts);
  }

  const valid = Object.keys(errors).length === 0;
  return {
    valid,
    errors,
    clean: valid ? candidateClean : null,
  };
}

// ---------------------------------------------------------------------------
// 3. Appointment Validator, Double-Booking & Status Transition
// ---------------------------------------------------------------------------

export function generateTokenNumber(doctor, date, existingAppointments = []) {
  const prefix = String(doctor?.department || 'GEN')
    .replace(/[^A-Za-z]/g, '')
    .slice(0, 3)
    .toUpperCase()
    .padEnd(3, 'X');
  const countForDoctorOnDate = existingAppointments.filter(
    (apt) => apt.doctorId === doctor?.id && apt.date === date
  ).length;
  return `${prefix}-${String(countForDoctorOnDate + 1).padStart(2, '0')}`;
}

export function findAppointmentConflicts(cleanAppointment, existingAppointments = []) {
  const errors = {};
  if (!cleanAppointment || !Array.isArray(existingAppointments)) return errors;

  const { doctorId, patientId, date, timeSlot } = cleanAppointment;
  for (const apt of existingAppointments) {
    if (apt.status === 'Cancelled') continue;
    if (apt.date === date && apt.timeSlot === timeSlot) {
      if (apt.doctorId === doctorId) {
        errors.timeSlot =
          'This doctor is already booked for the selected date and time slot';
        break;
      }
      if (apt.patientId === patientId) {
        errors.timeSlot =
          'This patient already has an appointment in the selected date and time slot';
        break;
      }
    }
  }
  return errors;
}

export function isSlotWithinDoctorTiming(timeSlot, doctorTiming) {
  const slotMinutes = parseTimeToMinutes(timeSlot);
  if (slotMinutes === null) return false;
  const range = parseTimingRange(doctorTiming);
  if (!range.valid) return true;
  return slotMinutes >= range.startMinutes && slotMinutes < range.endMinutes;
}

export function validateAppointment(input = {}, options = {}) {
  const errors = {};
  const src = input && typeof input === 'object' ? input : {};
  const now = options.now instanceof Date ? options.now : new Date();

  const patientId = typeof src.patientId === 'string' ? src.patientId.trim() : '';
  if (!patientId) {
    errors.patientId = 'Patient selection is required';
  }

  const doctorId = typeof src.doctorId === 'string' ? src.doctorId.trim() : '';
  if (!doctorId) {
    errors.doctorId = 'Consulting doctor selection is required';
  }

  let patient = options.patient || null;
  if (!patient && patientId && Array.isArray(options.patients)) {
    patient = options.patients.find((p) => p.id === patientId) || null;
    if (!patient) {
      errors.patientId = 'Selected patient does not exist';
    }
  }

  let doctor = options.doctor || null;
  if (!doctor && doctorId && Array.isArray(options.doctors)) {
    doctor = options.doctors.find((d) => d.id === doctorId) || null;
    if (!doctor) {
      errors.doctorId = 'Selected doctor does not exist';
    }
  }

  // Date: valid local date, not in past, max 90 days ahead, weekday in doctor.availableDays
  const rawDate = typeof src.date === 'string' ? src.date.trim() : '';
  const todayStr = formatLocalDate(now);
  const maxDateObj = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 90
  );
  const maxDateStr = formatLocalDate(maxDateObj);

  if (!rawDate) {
    errors.date = 'Appointment date is required';
  } else if (!parseLocalDate(rawDate)) {
    errors.date = 'Enter a valid calendar date (YYYY-MM-DD)';
  } else if (rawDate < todayStr) {
    errors.date = 'Appointment date cannot be in the past';
  } else if (rawDate > maxDateStr) {
    errors.date = 'Appointment date cannot be more than 90 days ahead';
  } else if (
    doctor &&
    Array.isArray(doctor.availableDays) &&
    doctor.availableDays.length > 0
  ) {
    const weekday = getWeekdayName(rawDate);
    if (!doctor.availableDays.includes(weekday)) {
      errors.date = `${doctor.name} is not available on ${weekday} (Available: ${doctor.availableDays.join(', ')})`;
    }
  }

  // TimeSlot: from whitelist, inside doctor.timing, in future if today
  const timeSlot = typeof src.timeSlot === 'string' ? src.timeSlot.trim() : '';
  if (!timeSlot) {
    errors.timeSlot = 'Please select an available time slot';
  } else if (!TIME_SLOTS.includes(timeSlot)) {
    errors.timeSlot = 'Selected time slot is not valid';
  } else {
    if (doctor && doctor.timing && !isSlotWithinDoctorTiming(timeSlot, doctor.timing)) {
      errors.timeSlot = `Time slot ${timeSlot} is outside ${doctor.name}'s OPD timing (${doctor.timing})`;
    } else if (rawDate === todayStr && !errors.date) {
      const slotMinutes = parseTimeToMinutes(timeSlot);
      const currentMinutes = now.getHours() * 60 + now.getMinutes();
      if (slotMinutes !== null && slotMinutes <= currentMinutes) {
        errors.timeSlot = 'Selected time slot has already passed for today';
      }
    }
  }

  // Reason: 5 - 300 chars
  const cleanReason =
    typeof src.reason === 'string' ? src.reason.trim().replace(/\s+/g, ' ') : '';
  if (!cleanReason) {
    errors.reason = 'Primary symptoms / reason for visit is required';
  } else if (cleanReason.length < 5 || cleanReason.length > 300) {
    errors.reason = 'Reason for visit must be between 5 and 300 characters';
  }

  const candidateClean = {
    patientId,
    ...(patient ? { patientName: patient.name } : {}),
    doctorId,
    ...(doctor
      ? {
          doctorName: doctor.name,
          department: doctor.department,
          fee: doctor.fee,
        }
      : {}),
    date: rawDate,
    timeSlot,
    reason: cleanReason,
  };

  if (
    !errors.timeSlot &&
    !errors.date &&
    !errors.doctorId &&
    !errors.patientId &&
    Array.isArray(options.appointments)
  ) {
    const conflicts = findAppointmentConflicts(
      candidateClean,
      options.appointments
    );
    Object.assign(errors, conflicts);
  }

  const valid = Object.keys(errors).length === 0;
  return {
    valid,
    errors,
    clean: valid ? candidateClean : null,
  };
}

export function validateAppointmentStatus(
  input = {},
  existingAppointment = null,
  actorRole = null
) {
  const errors = {};
  const src = input && typeof input === 'object' ? input : {};
  const status = typeof src.status === 'string' ? src.status.trim() : '';

  if (!APPOINTMENT_STATUSES.includes(status)) {
    errors.status = `Status must be one of: ${APPOINTMENT_STATUSES.join(', ')}`;
  } else if (status === 'Scheduled') {
    errors.status =
      'Cannot transition an appointment back to Scheduled';
  } else if (actorRole === 'patient') {
    if (status !== 'Cancelled') {
      errors.status = 'Patients may only cancel their Scheduled appointments';
    } else if (
      existingAppointment &&
      existingAppointment.status !== 'Scheduled'
    ) {
      errors.status = `Patients can only cancel an appointment while Scheduled (current status: ${existingAppointment.status})`;
    }
  } else if (existingAppointment) {
    const current = existingAppointment.status;
    if (status === 'Checked-In' && current !== 'Scheduled') {
      errors.status = `Only Scheduled appointments can be Checked-In (current status: ${current})`;
    } else if (status === 'Completed' && current !== 'Checked-In') {
      errors.status = `Only Checked-In appointments can be Completed (current status: ${current})`;
    } else if (
      status === 'Cancelled' &&
      current !== 'Scheduled' &&
      current !== 'Checked-In'
    ) {
      errors.status = `Cannot cancel an appointment with status ${current}`;
    }
  }

  const valid = Object.keys(errors).length === 0;
  return {
    valid,
    errors,
    clean: valid ? { status } : null,
  };
}

// ---------------------------------------------------------------------------
// 4. Prescription Validator & Drug Allergy Checker
// ---------------------------------------------------------------------------

export function detectAllergyConflicts(medicines = [], patientAllergies = []) {
  if (!Array.isArray(medicines) || !Array.isArray(patientAllergies)) return [];

  const activeAllergies = patientAllergies
    .filter((a) => typeof a === 'string' && a.trim() && !/^none(\s+reported)?$/i.test(a.trim()))
    .map((a) => a.trim());

  if (activeAllergies.length === 0) return [];

  const conflicts = [];
  const seenPairs = new Set();

  for (const med of medicines) {
    const medName = typeof med?.name === 'string' ? med.name.trim() : '';
    if (!medName) continue;
    const medLower = medName.toLowerCase();

    for (const allergy of activeAllergies) {
      const allergyLower = allergy.toLowerCase();
      let matched = false;

      // 1. Direct case-insensitive substring match
      if (
        medLower.includes(allergyLower) ||
        (medLower.length >= 3 && allergyLower.includes(medLower))
      ) {
        matched = true;
      }

      // 2. Drug-class / cross-reactivity map (e.g. Penicillin -> amoxicillin/ampicillin, Sulfa -> sulfamethoxazole)
      if (!matched) {
        for (const [groupKey, relatedDrugs] of Object.entries(ALLERGY_DRUG_MAP)) {
          if (allergyLower.includes(groupKey)) {
            if (relatedDrugs.some((drug) => medLower.includes(drug))) {
              matched = true;
              break;
            }
          }
        }
      }

      if (matched) {
        const pairKey = `${medLower}::${allergyLower}`;
        if (!seenPairs.has(pairKey)) {
          seenPairs.add(pairKey);
          conflicts.push({
            medicine: medName,
            allergy,
            message: `"${medName}" conflicts with patient's recorded allergy "${allergy}"`,
          });
        }
      }
    }
  }

  return conflicts;
}

export function validatePrescription(input = {}, options = {}) {
  const errors = {};
  const src = input && typeof input === 'object' ? input : {};
  const now = options.now instanceof Date ? options.now : new Date();
  const todayStr = formatLocalDate(now);

  // Appointment check
  const appointmentId =
    typeof src.appointmentId === 'string' ? src.appointmentId.trim() : '';
  if (!appointmentId) {
    errors.appointmentId = 'A scheduled appointment is required to issue a prescription';
  }

  let appointment = options.appointment || null;
  if (!appointment && appointmentId && Array.isArray(options.appointments)) {
    appointment = options.appointments.find((a) => a.id === appointmentId) || null;
    if (!appointment) {
      errors.appointmentId = 'Referenced appointment does not exist';
    }
  }

  if (appointment && appointment.status !== 'Checked-In') {
    if (appointment.status === 'Scheduled') {
      errors.appointmentId =
        'Patient must be Checked-In by Reception before a prescription can be issued';
    } else {
      errors.appointmentId = `Prescription can only be issued for a Checked-In appointment (current status: ${appointment.status})`;
    }
  }

  // Doctor & Patient must match appointment
  const rawPatientId =
    typeof src.patientId === 'string' ? src.patientId.trim() : '';
  const rawDoctorId =
    typeof src.doctorId === 'string' ? src.doctorId.trim() : '';

  if (appointment) {
    if (rawPatientId && rawPatientId !== appointment.patientId) {
      errors.patientId = 'Patient does not match the selected appointment';
    }
    if (rawDoctorId && rawDoctorId !== appointment.doctorId) {
      errors.doctorId = 'Doctor does not match the selected appointment';
    }
  } else {
    if (!rawPatientId) errors.patientId = 'Patient ID is required';
    if (!rawDoctorId) errors.doctorId = 'Doctor ID is required';
  }

  const resolvedPatientId = appointment ? appointment.patientId : rawPatientId;
  const resolvedDoctorId = appointment ? appointment.doctorId : rawDoctorId;

  let patient = options.patient || null;
  if (!patient && resolvedPatientId && Array.isArray(options.patients)) {
    patient = options.patients.find((p) => p.id === resolvedPatientId) || null;
    if (!patient && !errors.patientId) {
      errors.patientId = 'Patient record not found';
    }
  }

  let doctor = options.doctor || null;
  if (!doctor && resolvedDoctorId && Array.isArray(options.doctors)) {
    doctor = options.doctors.find((d) => d.id === resolvedDoctorId) || null;
    if (!doctor && !errors.doctorId) {
      errors.doctorId = 'Doctor record not found';
    }
  }

  // Diagnosis: 3 - 200 chars
  const cleanDiagnosis =
    typeof src.diagnosis === 'string'
      ? src.diagnosis.trim().replace(/\s+/g, ' ')
      : '';
  if (!cleanDiagnosis) {
    errors.diagnosis = 'Clinical diagnosis is required';
  } else if (cleanDiagnosis.length < 3 || cleanDiagnosis.length > 200) {
    errors.diagnosis = 'Clinical diagnosis must be between 3 and 200 characters';
  }

  // Medicines: 1 - 20 items, each with name (2-60), dosage, timing, days required
  const cleanMedicines = [];
  if (!Array.isArray(src.medicines) || src.medicines.length === 0) {
    errors.medicines = 'At least 1 prescribed medicine is required';
  } else if (src.medicines.length > 20) {
    errors.medicines = 'Cannot prescribe more than 20 medicines in one prescription';
  } else {
    src.medicines.forEach((med, idx) => {
      const m = med && typeof med === 'object' ? med : {};
      const name =
        typeof m.name === 'string' ? m.name.trim().replace(/\s+/g, ' ') : '';
      const dosage =
        typeof m.dosage === 'string' ? m.dosage.trim().replace(/\s+/g, ' ') : '';
      const timing =
        typeof m.timing === 'string' ? m.timing.trim().replace(/\s+/g, ' ') : '';
      const rawDays =
        typeof m.days === 'string' || typeof m.days === 'number'
          ? String(m.days).trim().replace(/\s+/g, ' ')
          : '';
      const instructions =
        typeof m.instructions === 'string'
          ? m.instructions.trim().replace(/\s+/g, ' ')
          : '';

      if (!name) {
        errors[`medicines.${idx}.name`] = 'Medicine name is required';
      } else if (name.length < 2 || name.length > 60) {
        errors[`medicines.${idx}.name`] = 'Medicine name must be 2-60 characters';
      }

      if (!dosage) {
        errors[`medicines.${idx}.dosage`] = 'Dosage is required';
      } else if (dosage.length > 60) {
        errors[`medicines.${idx}.dosage`] = 'Dosage must be at most 60 characters';
      }

      if (!timing) {
        errors[`medicines.${idx}.timing`] = 'Timing / frequency is required';
      } else if (timing.length < 2 || timing.length > 60) {
        errors[`medicines.${idx}.timing`] = 'Timing must be 2-60 characters';
      }

      if (!rawDays) {
        errors[`medicines.${idx}.days`] = 'Duration is required (e.g. 7 Days)';
      } else if (
        rawDays.length > 40 ||
        !/^[1-9]\d*(?:\s*(?:day|days|week|weeks|month|months))?$/i.test(rawDays)
      ) {
        errors[`medicines.${idx}.days`] =
          'Enter a valid positive duration (e.g. 7 Days)';
      }

      if (instructions.length > 200) {
        errors[`medicines.${idx}.instructions`] =
          'Instructions must be at most 200 characters';
      }

      const normalizedDays = /^\d+$/.test(rawDays)
        ? `${rawDays} ${Number(rawDays) === 1 ? 'Day' : 'Days'}`
        : rawDays;

      cleanMedicines.push({
        name,
        dosage,
        timing,
        days: normalizedDays,
        instructions,
      });
    });

    const hasMedicineFieldError = Object.keys(errors).some((k) =>
      k.startsWith('medicines.')
    );
    if (hasMedicineFieldError && !errors.medicines) {
      errors.medicines = 'Please complete all required fields for each medicine';
    }
  }

  // Lab tests (optional array or comma-separated string)
  const cleanLabTests = [];
  if (src.labTests !== undefined && src.labTests !== null && src.labTests !== '') {
    let rawTests = [];
    if (typeof src.labTests === 'string') {
      rawTests = src.labTests
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (Array.isArray(src.labTests)) {
      rawTests = src.labTests
        .map((s) => (typeof s === 'string' ? s.trim() : ''))
        .filter(Boolean);
    } else {
      errors.labTests = 'Lab tests must be a comma-separated string or list';
    }

    if (!errors.labTests) {
      if (rawTests.length > 20) {
        errors.labTests = 'A maximum of 20 lab tests can be ordered at once';
      } else {
        for (const testName of rawTests) {
          if (testName.length < 2 || testName.length > 80) {
            errors.labTests = 'Each lab test name must be between 2 and 80 characters';
            break;
          }
          cleanLabTests.push(testName);
        }
      }
    }
  }

  // Advice (optional, no fake default)
  const cleanAdvice =
    typeof src.advice === 'string' ? src.advice.trim().replace(/\s+/g, ' ') : '';
  if (cleanAdvice.length > 500) {
    errors.advice = 'Clinical advice must be at most 500 characters';
  }

  // Follow-up date (optional, not in the past)
  const rawFollowUp =
    typeof src.followUpDate === 'string' ? src.followUpDate.trim() : '';
  if (rawFollowUp) {
    if (!parseLocalDate(rawFollowUp)) {
      errors.followUpDate = 'Enter a valid follow-up date (YYYY-MM-DD)';
    } else if (rawFollowUp < todayStr) {
      errors.followUpDate = 'Follow-up date cannot be in the past';
    }
  }

  // Allergy check
  const patientAllergies =
    options.patientAllergies || (patient ? patient.allergies : []) || [];
  const allergyConflicts = detectAllergyConflicts(cleanMedicines, patientAllergies);
  const allergyWarnings = allergyConflicts.map((c) => c.message);
  const acknowledgeAllergyRisk = Boolean(src.acknowledgeAllergyRisk);

  if (allergyConflicts.length > 0 && !acknowledgeAllergyRisk) {
    errors.allergyWarning = `Allergy risk detected: ${allergyWarnings.join('; ')}. Explicit acknowledgment is required.`;
  }

  const valid = Object.keys(errors).length === 0;
  return {
    valid,
    errors,
    clean: valid
      ? {
          appointmentId,
          patientId: resolvedPatientId,
          ...(patient ? { patientName: patient.name } : {}),
          doctorId: resolvedDoctorId,
          ...(doctor ? { doctorName: doctor.name } : {}),
          diagnosis: cleanDiagnosis,
          medicines: cleanMedicines,
          labTests: cleanLabTests,
          advice: cleanAdvice,
          followUpDate: rawFollowUp,
          ...(allergyWarnings.length > 0
            ? {
                allergyWarnings,
                acknowledgeAllergyRisk: true,
              }
            : {}),
        }
      : null,
  };
}

// ---------------------------------------------------------------------------
// 5. Bed Update Validator
// ---------------------------------------------------------------------------

export function validateBedUpdate(input = {}, options = {}) {
  const errors = {};
  const src = input && typeof input === 'object' ? input : {};
  const status = typeof src.status === 'string' ? src.status.trim() : '';

  if (!BED_STATUSES.includes(status)) {
    errors.status = `Bed status must be one of: ${BED_STATUSES.join(', ')}`;
    return { valid: false, errors, clean: null };
  }

  const bed = options.bed || null;
  let patient = null;
  let cleanPatientId = null;

  if (status === 'Occupied') {
    cleanPatientId =
      typeof src.patientId === 'string' ? src.patientId.trim() : '';
    if (!cleanPatientId) {
      errors.patientId = 'Please select an existing patient to admit';
    } else if (Array.isArray(options.patients)) {
      patient = options.patients.find((p) => p.id === cleanPatientId) || null;
      if (!patient) {
        errors.patientId = 'Selected patient does not exist';
      }
    }

    if (bed && bed.status !== 'Available') {
      errors.status = `Bed ${bed.bedNumber} is currently ${bed.status} and must be Available before admitting a patient`;
    }

    if (cleanPatientId && !errors.patientId) {
      if (Array.isArray(options.beds)) {
        const occupiedBed = options.beds.find(
          (b) =>
            (!bed || b.id !== bed.id) &&
            b.status === 'Occupied' &&
            b.patientId === cleanPatientId
        );
        if (occupiedBed) {
          errors.patientId = `${patient?.name || 'Patient'} is already admitted in bed ${occupiedBed.bedNumber}`;
        }
      }
      if (
        !errors.patientId &&
        patient &&
        patient.admitted &&
        patient.admittedWard &&
        (!bed || patient.admittedWard !== bed.bedNumber)
      ) {
        errors.patientId = `${patient.name} is already admitted in ward ${patient.admittedWard}`;
      }
    }
  } else if (status === 'Maintenance') {
    if (bed && bed.status === 'Occupied') {
      errors.status =
        'Cannot move an Occupied bed directly to Maintenance. Discharge the patient first.';
    }
  }

  const valid = Object.keys(errors).length === 0;
  return {
    valid,
    errors,
    clean: valid
      ? {
          status,
          patientId: status === 'Occupied' ? cleanPatientId : null,
          patientName:
            status === 'Occupied' && patient ? patient.name : null,
        }
      : null,
  };
}

// ---------------------------------------------------------------------------
// 6. Payment Validator
// ---------------------------------------------------------------------------

export function validatePayment(input = {}, options = {}) {
  const errors = {};
  const src = input && typeof input === 'object' ? input : {};
  const paymentMethod =
    typeof src.paymentMethod === 'string' ? src.paymentMethod.trim() : '';

  if (!paymentMethod) {
    errors.paymentMethod = 'Payment method is required';
  } else if (!PAYMENT_METHODS.includes(paymentMethod)) {
    errors.paymentMethod = `Payment method must be one of: ${PAYMENT_METHODS.join(', ')}`;
  }

  if (options.bill && options.bill.status === 'Paid') {
    errors.status = 'This invoice has already been paid';
  }

  const valid = Object.keys(errors).length === 0;
  return {
    valid,
    errors,
    clean: valid ? { paymentMethod } : null,
  };
}

// ---------------------------------------------------------------------------
// 7. Bill Generation, User Management & Operational KPI Helpers
// ---------------------------------------------------------------------------

export function validateBillCreate(input = {}, options = {}) {
  const errors = {};
  const src = input && typeof input === 'object' ? input : {};

  const patientId =
    typeof src.patientId === 'string' ? src.patientId.trim() : '';
  if (!patientId) {
    errors.patientId = 'Patient selection is required';
  }

  let patient = options.patient || null;
  if (!patient && patientId && Array.isArray(options.patients)) {
    patient = options.patients.find((p) => p.id === patientId) || null;
    if (!patient) {
      errors.patientId = 'Selected patient does not exist';
    }
  }

  const cleanItems = [];
  if (!Array.isArray(src.items) || src.items.length === 0) {
    errors.items = 'At least one billable item is required';
  } else if (src.items.length > 20) {
    errors.items = 'A maximum of 20 line items is allowed per invoice';
  } else {
    src.items.forEach((rawItem, idx) => {
      const it = rawItem && typeof rawItem === 'object' ? rawItem : {};
      const name =
        typeof it.name === 'string'
          ? it.name.trim().replace(/\s+/g, ' ')
          : '';
      const amountNum = parseStrictNumber(it.amount);

      if (!name || name.length < 2 || name.length > 120) {
        errors[`items.${idx}.name`] =
          'Particular name must be between 2 and 120 characters';
      }
      if (
        amountNum === null ||
        !Number.isInteger(amountNum) ||
        amountNum <= 0 ||
        amountNum > 1000000
      ) {
        errors[`items.${idx}.amount`] =
          'Amount must be a positive whole number up to ₹10,00,000';
      }

      cleanItems.push({
        name,
        amount: amountNum ?? 0,
      });
    });

    if (
      Object.keys(errors).some((k) => k.startsWith('items.')) &&
      !errors.items
    ) {
      errors.items = 'Please enter valid descriptions and amounts for all items';
    }
  }

  const valid = Object.keys(errors).length === 0;
  if (!valid) {
    return { valid: false, errors, clean: null };
  }

  const subtotal = cleanItems.reduce((sum, item) => sum + item.amount, 0);
  const tax = Math.round(subtotal * 0.05);
  const total = subtotal + tax;

  return {
    valid: true,
    errors: {},
    clean: {
      patientId,
      ...(patient ? { patientName: patient.name } : {}),
      items: cleanItems,
      subtotal,
      tax,
      total,
    },
  };
}

export function validateUserAccount(input = {}, options = {}) {
  const errors = {};
  const src = input && typeof input === 'object' ? input : {};
  const isUpdate = Boolean(options.isUpdate);

  const nameCheck = validatePersonName(src.name, { label: 'User full name' });
  if (!nameCheck.valid) {
    errors.name = nameCheck.error;
  }

  const email =
    typeof src.email === 'string' ? src.email.trim().toLowerCase() : '';
  if (!email) {
    errors.email = 'Email address is required';
  } else if (!isValidEmail(email)) {
    errors.email = 'Enter a valid email address';
  } else if (Array.isArray(options.users)) {
    const duplicate = options.users.find(
      (u) =>
        u.id !== options.excludeUserId &&
        typeof u.email === 'string' &&
        u.email.trim().toLowerCase() === email
    );
    if (duplicate) {
      errors.email = 'A user account with this email already exists';
    }
  }

  const role = typeof src.role === 'string' ? src.role.trim() : '';
  if (!ROLES.includes(role)) {
    errors.role = `Role must be one of: ${ROLES.join(', ')}`;
  }

  const password = typeof src.password === 'string' ? src.password : '';
  if (!isUpdate || password.length > 0) {
    if (!password || password.length < 6 || password.length > 100) {
      errors.password = 'Password must be between 6 and 100 characters';
    }
  }

  let linkedId =
    typeof src.linkedId === 'string' && src.linkedId.trim()
      ? src.linkedId.trim()
      : null;
  if (role === 'doctor') {
    if (!linkedId) {
      errors.linkedId = 'Doctor user must be linked to a doctor profile';
    } else if (
      Array.isArray(options.doctors) &&
      !options.doctors.some((d) => d.id === linkedId)
    ) {
      errors.linkedId = 'Linked doctor record does not exist';
    }
  } else if (role === 'patient') {
    if (!linkedId) {
      errors.linkedId = 'Patient user must be linked to a patient profile';
    } else if (
      Array.isArray(options.patients) &&
      !options.patients.some((p) => p.id === linkedId)
    ) {
      errors.linkedId = 'Linked patient record does not exist';
    }
  } else {
    linkedId = null;
  }

  const valid = Object.keys(errors).length === 0;
  return {
    valid,
    errors,
    clean: valid
      ? {
          name: nameCheck.value,
          email,
          role,
          linkedId,
          ...(password ? { password } : {}),
        }
      : null,
  };
}

export function computeAdminKpis(data = {}) {
  const beds = Array.isArray(data.beds) ? data.beds : [];
  const appointments = Array.isArray(data.appointments) ? data.appointments : [];
  const bills = Array.isArray(data.bills) ? data.bills : [];

  const totalBeds = beds.length;
  const occupiedBeds = beds.filter((b) => b.status === 'Occupied').length;
  const bedOccupancyRate =
    totalBeds > 0 ? Math.round((occupiedBeds / totalBeds) * 100) : 0;

  // Average OPD wait = completedAt - checkedInAt (in minutes)
  const opdDurationsMs = [];
  for (const apt of appointments) {
    if (apt.checkedInAt && apt.completedAt) {
      const start = Date.parse(apt.checkedInAt);
      const end = Date.parse(apt.completedAt);
      if (Number.isFinite(start) && Number.isFinite(end) && end >= start) {
        opdDurationsMs.push(end - start);
      }
    }
  }
  const avgOpdWaitMinutes =
    opdDurationsMs.length > 0
      ? Math.round(
          opdDurationsMs.reduce((a, b) => a + b, 0) /
            opdDurationsMs.length /
            6000
        ) / 10
      : 0;

  // Billing turnaround = paidAt - generatedAt (in minutes)
  const billDurationsMs = [];
  for (const bill of bills) {
    if (bill.status === 'Paid' && bill.generatedAt && bill.paidAt) {
      const start = Date.parse(bill.generatedAt);
      const end = Date.parse(bill.paidAt);
      if (Number.isFinite(start) && Number.isFinite(end) && end >= start) {
        billDurationsMs.push(end - start);
      }
    }
  }
  const avgBillingTurnaroundMinutes =
    billDurationsMs.length > 0
      ? Math.round(
          billDurationsMs.reduce((a, b) => a + b, 0) /
            billDurationsMs.length /
            6000
        ) / 10
      : 0;

  return {
    totalBeds,
    occupiedBeds,
    bedOccupancyRate,
    avgOpdWaitMinutes,
    opdSampleCount: opdDurationsMs.length,
    avgBillingTurnaroundMinutes,
    billingSampleCount: billDurationsMs.length,
  };
}
