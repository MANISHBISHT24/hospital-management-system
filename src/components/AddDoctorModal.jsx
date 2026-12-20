import React, { useRef, useState } from 'react';
import { X, UserPlus, CheckCircle } from 'lucide-react';
import { useHospital } from '../context/HospitalContext';
import {
  DEPARTMENTS,
  WEEKDAYS,
  parseTimingRange,
  validateDoctor,
} from '../../shared/validation';

const FIELD_ORDER = [
  'name',
  'department',
  'specialty',
  'qualification',
  'experience',
  'fee',
  'room',
  'phone',
  'email',
  'timing',
  'availableDays',
];

function minutesTo24Hour(totalMinutes) {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function buildInitialDoctorForm(doctor) {
  if (!doctor) {
    return {
      name: '',
      department: DEPARTMENTS[0],
      specialty: '',
      qualification: '',
      experience: '',
      fee: '',
      room: '',
      phone: '',
      email: '',
      startTime: '',
      endTime: '',
      availableDays: [],
    };
  }
  const expMatch = /^(\d+(?:\.\d+)?)/.exec(String(doctor.experience || ''));
  const timingParsed = parseTimingRange(doctor.timing);
  return {
    name: doctor.name || '',
    department: doctor.department || DEPARTMENTS[0],
    specialty: doctor.specialty || '',
    qualification: doctor.qualification || '',
    experience: expMatch ? expMatch[1] : '',
    fee: doctor.fee !== undefined ? String(doctor.fee) : '',
    room: doctor.room || '',
    phone: doctor.phone || '',
    email: doctor.email || '',
    startTime: timingParsed.valid
      ? minutesTo24Hour(timingParsed.startMinutes)
      : '',
    endTime: timingParsed.valid
      ? minutesTo24Hour(timingParsed.endMinutes)
      : '',
    availableDays: Array.isArray(doctor.availableDays)
      ? [...doctor.availableDays]
      : [],
  };
}

export default function AddDoctorModal({ doctor = null, onClose }) {
  const { data, addDoctor, updateDoctor } = useHospital();
  const formRef = useRef(null);
  const isEditMode = Boolean(doctor);

  const [form, setForm] = useState(() => buildInitialDoctorForm(doctor));
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const buildPayload = (values) => ({
    name: values.name.trim(),
    department: values.department,
    specialty: values.specialty.trim(),
    qualification: values.qualification.trim(),
    experience: values.experience,
    fee: values.fee,
    room: values.room.trim(),
    phone: values.phone.trim(),
    email: values.email.trim(),
    startTime: values.startTime,
    endTime: values.endTime,
    availableDays: values.availableDays,
  });

  const focusFirstInvalid = (errMap) => {
    const firstKey =
      FIELD_ORDER.find((k) => errMap[k]) || Object.keys(errMap)[0];
    if (!firstKey || !formRef.current) return;
    const selector =
      firstKey === 'timing'
        ? '[name="startTime"]'
        : firstKey === 'availableDays'
          ? '[name="availableDays"]'
          : `[name="${firstKey}"]`;
    const el = formRef.current.querySelector(selector);
    if (el && typeof el.focus === 'function') {
      el.focus();
    }
  };

  const syncFieldValidation = (nextForm, errorKey) => {
    const check = validateDoctor(buildPayload(nextForm), {
      doctors: data?.doctors || [],
      excludeDoctorId: doctor?.id || null,
    });
    setErrors((prev) => {
      const updated = { ...prev };
      if (check.errors[errorKey]) {
        updated[errorKey] = check.errors[errorKey];
      } else {
        delete updated[errorKey];
      }
      return updated;
    });
  };

  const handleChange = (field, value) => {
    const next = { ...form, [field]: value };
    setForm(next);
    const errorKey =
      field === 'startTime' || field === 'endTime' ? 'timing' : field;
    if (touched[errorKey] || errors[errorKey]) {
      syncFieldValidation(next, errorKey);
    }
  };

  const handleBlur = (field) => {
    const rawVal = form[field];
    const trimmedVal = typeof rawVal === 'string' ? rawVal.trim() : rawVal;
    const nextForm =
      trimmedVal !== rawVal ? { ...form, [field]: trimmedVal } : form;
    if (trimmedVal !== rawVal) {
      setForm(nextForm);
    }

    const errorKey =
      field === 'startTime' || field === 'endTime' ? 'timing' : field;

    if (
      errorKey === 'timing' &&
      field === 'startTime' &&
      !nextForm.endTime &&
      !touched.timing
    ) {
      return;
    }

    setTouched((prev) => ({ ...prev, [errorKey]: true }));
    syncFieldValidation(nextForm, errorKey);
  };

  const handleToggleDay = (day) => {
    const exists = form.availableDays.includes(day);
    const nextDays = exists
      ? form.availableDays.filter((d) => d !== day)
      : [...form.availableDays, day];
    const nextForm = { ...form, availableDays: nextDays };
    setForm(nextForm);
    setTouched((prev) => ({ ...prev, availableDays: true }));
    syncFieldValidation(nextForm, 'availableDays');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const allTouched = FIELD_ORDER.reduce((acc, k) => {
      acc[k] = true;
      return acc;
    }, {});
    setTouched(allTouched);

    const payload = buildPayload(form);
    const check = validateDoctor(payload, {
      doctors: data?.doctors || [],
      excludeDoctorId: doctor?.id || null,
    });

    if (!check.valid) {
      setErrors(check.errors);
      focusFirstInvalid(check.errors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      if (isEditMode) {
        await updateDoctor(doctor.id, payload);
      } else {
        await addDoctor(payload);
      }
      onClose();
    } catch (err) {
      if (err?.fieldErrors && Object.keys(err.fieldErrors).length > 0) {
        setErrors(err.fieldErrors);
        focusFirstInvalid(err.fieldErrors);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '640px' }}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <UserPlus size={20} color="var(--primary)" />
            <h3 style={{ margin: 0 }}>
              {isEditMode ? 'Edit Doctor Roster Profile' : 'Register New Doctor'}
            </h3>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form ref={formRef} onSubmit={handleSubmit} noValidate>
          <div className="modal-body">
            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Doctor Full Name *</label>
                <input
                  type="text"
                  name="name"
                  maxLength={60}
                  className={`form-control ${errors.name ? 'input-error' : ''}`}
                  aria-invalid={Boolean(errors.name)}
                  placeholder="e.g. Dr. Alok Nath"
                  value={form.name}
                  onChange={(e) => handleChange('name', e.target.value)}
                  onBlur={() => handleBlur('name')}
                />
                {errors.name && <span className="form-error">{errors.name}</span>}
              </div>

              <div className="form-group">
                <label className="form-label">Medical Department *</label>
                <select
                  name="department"
                  className={`form-control ${errors.department ? 'input-error' : ''}`}
                  aria-invalid={Boolean(errors.department)}
                  value={form.department}
                  onChange={(e) => handleChange('department', e.target.value)}
                  onBlur={() => handleBlur('department')}
                >
                  {DEPARTMENTS.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
                {errors.department && (
                  <span className="form-error">{errors.department}</span>
                )}
              </div>
            </div>

            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Specialty / Sub-specialty *</label>
                <input
                  type="text"
                  name="specialty"
                  maxLength={80}
                  className={`form-control ${errors.specialty ? 'input-error' : ''}`}
                  aria-invalid={Boolean(errors.specialty)}
                  placeholder="e.g. Senior Cardiac Surgeon"
                  value={form.specialty}
                  onChange={(e) => handleChange('specialty', e.target.value)}
                  onBlur={() => handleBlur('specialty')}
                />
                {errors.specialty && (
                  <span className="form-error">{errors.specialty}</span>
                )}
              </div>

              <div className="form-group">
                <label className="form-label">Qualifications *</label>
                <input
                  type="text"
                  name="qualification"
                  maxLength={80}
                  className={`form-control ${errors.qualification ? 'input-error' : ''}`}
                  aria-invalid={Boolean(errors.qualification)}
                  placeholder="e.g. MBBS, MS, MCh"
                  value={form.qualification}
                  onChange={(e) =>
                    handleChange('qualification', e.target.value)
                  }
                  onBlur={() => handleBlur('qualification')}
                />
                {errors.qualification && (
                  <span className="form-error">{errors.qualification}</span>
                )}
              </div>
            </div>

            <div className="grid-3">
              <div className="form-group">
                <label className="form-label">Experience (Years) *</label>
                <input
                  type="number"
                  name="experience"
                  min={0}
                  max={60}
                  step="any"
                  inputMode="numeric"
                  className={`form-control ${errors.experience ? 'input-error' : ''}`}
                  aria-invalid={Boolean(errors.experience)}
                  placeholder="e.g. 10"
                  value={form.experience}
                  onChange={(e) => handleChange('experience', e.target.value)}
                  onBlur={() => handleBlur('experience')}
                />
                {errors.experience && (
                  <span className="form-error">{errors.experience}</span>
                )}
              </div>

              <div className="form-group">
                <label className="form-label">Consultation Fee (₹) *</label>
                <input
                  type="number"
                  name="fee"
                  min={100}
                  max={20000}
                  step={1}
                  inputMode="numeric"
                  className={`form-control ${errors.fee ? 'input-error' : ''}`}
                  aria-invalid={Boolean(errors.fee)}
                  placeholder="e.g. 1000"
                  value={form.fee}
                  onChange={(e) => handleChange('fee', e.target.value)}
                  onBlur={() => handleBlur('fee')}
                />
                {errors.fee && <span className="form-error">{errors.fee}</span>}
              </div>

              <div className="form-group">
                <label className="form-label">OPD Room *</label>
                <input
                  type="text"
                  name="room"
                  maxLength={60}
                  className={`form-control ${errors.room ? 'input-error' : ''}`}
                  aria-invalid={Boolean(errors.room)}
                  placeholder="e.g. OPD Room 204"
                  value={form.room}
                  onChange={(e) => handleChange('room', e.target.value)}
                  onBlur={() => handleBlur('room')}
                />
                {errors.room && <span className="form-error">{errors.room}</span>}
              </div>
            </div>

            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Contact Phone *</label>
                <input
                  type="tel"
                  name="phone"
                  inputMode="tel"
                  maxLength={16}
                  className={`form-control ${errors.phone ? 'input-error' : ''}`}
                  aria-invalid={Boolean(errors.phone)}
                  placeholder="e.g. +91 98111 22334"
                  value={form.phone}
                  onChange={(e) => handleChange('phone', e.target.value)}
                  onBlur={() => handleBlur('phone')}
                />
                {errors.phone && (
                  <span className="form-error">{errors.phone}</span>
                )}
              </div>

              <div className="form-group">
                <label className="form-label">Email Address *</label>
                <input
                  type="email"
                  name="email"
                  inputMode="email"
                  maxLength={120}
                  className={`form-control ${errors.email ? 'input-error' : ''}`}
                  aria-invalid={Boolean(errors.email)}
                  placeholder="e.g. dr.alok@pulsecare.org"
                  value={form.email}
                  onChange={(e) => handleChange('email', e.target.value)}
                  onBlur={() => handleBlur('email')}
                />
                {errors.email && (
                  <span className="form-error">{errors.email}</span>
                )}
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">OPD Timings (Start & End) *</label>
              <div className="grid-2">
                <div>
                  <input
                    type="time"
                    name="startTime"
                    className={`form-control ${errors.timing ? 'input-error' : ''}`}
                    aria-invalid={Boolean(errors.timing)}
                    value={form.startTime}
                    onChange={(e) => handleChange('startTime', e.target.value)}
                    onBlur={() => handleBlur('startTime')}
                  />
                </div>
                <div>
                  <input
                    type="time"
                    name="endTime"
                    className={`form-control ${errors.timing ? 'input-error' : ''}`}
                    aria-invalid={Boolean(errors.timing)}
                    value={form.endTime}
                    onChange={(e) => handleChange('endTime', e.target.value)}
                    onBlur={() => handleBlur('endTime')}
                  />
                </div>
              </div>
              {errors.timing && (
                <span className="form-error">{errors.timing}</span>
              )}
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Available OPD Days *</label>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '0.5rem',
                  padding: '0.65rem 0.85rem',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-surface-elevated)',
                  border: `1px solid ${errors.availableDays ? 'var(--accent-rose)' : 'var(--border-subtle)'}`,
                }}
              >
                {WEEKDAYS.map((day) => {
                  const checked = form.availableDays.includes(day);
                  return (
                    <label
                      key={day}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        padding: '0.3rem 0.6rem',
                        borderRadius: 'var(--radius-sm)',
                        cursor: 'pointer',
                        background: checked
                          ? 'var(--primary-light)'
                          : 'transparent',
                        color: checked ? 'var(--primary)' : 'var(--text-muted)',
                        border: `1px solid ${checked ? 'rgba(14, 165, 233, 0.35)' : 'var(--border-subtle)'}`,
                      }}
                    >
                      <input
                        type="checkbox"
                        name="availableDays"
                        checked={checked}
                        onChange={() => handleToggleDay(day)}
                        style={{ accentColor: 'var(--primary)' }}
                      />
                      <span>{day.slice(0, 3)}</span>
                    </label>
                  );
                })}
              </div>
              {errors.availableDays && (
                <span className="form-error">{errors.availableDays}</span>
              )}
            </div>
          </div>

          <div className="modal-footer">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
            >
              <CheckCircle size={16} />
              <span>
                {submitting
                  ? 'Saving...'
                  : isEditMode
                    ? 'Save Doctor Changes'
                    : 'Add Doctor to Roster'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
