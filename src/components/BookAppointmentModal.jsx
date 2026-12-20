import React, { useMemo, useRef, useState } from 'react';
import { X, Calendar, Clock, User, CheckCircle } from 'lucide-react';
import { useHospital } from '../context/HospitalContext';
import {
  DEPARTMENTS,
  TIME_SLOTS,
  formatLocalDate,
  getWeekdayName,
  isSlotWithinDoctorTiming,
  parseTimeToMinutes,
  validateAppointment,
} from '../../shared/validation';

const FIELD_ORDER = ['patientId', 'doctorId', 'date', 'timeSlot', 'reason'];
const EMPTY_LIST = [];

function findNextAvailableLocalDate(doctor) {
  const now = new Date();
  for (let offset = 1; offset <= 14; offset += 1) {
    const candidate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + offset
    );
    const dateStr = formatLocalDate(candidate);
    if (
      !doctor?.availableDays?.length ||
      doctor.availableDays.includes(getWeekdayName(dateStr))
    ) {
      return dateStr;
    }
  }
  const tomorrow = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1
  );
  return formatLocalDate(tomorrow);
}

export default function BookAppointmentModal({ onClose }) {
  const { data, bookAppointment, currentRole, currentUser } = useHospital();
  const formRef = useRef(null);

  const doctors = data?.doctors || EMPTY_LIST;
  const patients = data?.patients || EMPTY_LIST;
  const appointments = data?.appointments || EMPTY_LIST;

  // Build department list dynamically from doctors data
  const departmentOptions = useMemo(() => {
    const fromDoctors = [
      ...new Set(doctors.map((d) => d.department).filter(Boolean)),
    ];
    return fromDoctors.length > 0 ? fromDoctors : [...DEPARTMENTS];
  }, [doctors]);

  const initialDoctor = doctors[0] || null;
  const [department, setDepartment] = useState(
    initialDoctor?.department || departmentOptions[0] || 'Cardiology'
  );
  const [selectedDoctorId, setSelectedDoctorId] = useState(
    initialDoctor?.id || ''
  );
  const [patientId, setPatientId] = useState(
    currentRole === 'patient' && currentUser
      ? currentUser.id
      : patients[0]?.id || ''
  );
  const [date, setDate] = useState(() =>
    findNextAvailableLocalDate(initialDoctor)
  );
  const [timeSlot, setTimeSlot] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const filteredDoctors = doctors.filter(
    (d) => !department || d.department === department
  );
  const selectedDoctor =
    doctors.find((d) => d.id === selectedDoctorId) || filteredDoctors[0] || null;

  const effectivePatientId =
    currentRole === 'patient' && currentUser ? currentUser.id : patientId;

  const [mountNow] = useState(() => new Date());
  const todayStr = formatLocalDate(mountNow);
  const maxDateStr = formatLocalDate(
    new Date(mountNow.getFullYear(), mountNow.getMonth(), mountNow.getDate() + 90)
  );
  const nowMinutes = mountNow.getHours() * 60 + mountNow.getMinutes();

  const getSlotDisableReason = (slot, targetDoc = selectedDoctor, targetDate = date, targetPatId = effectivePatientId) => {
    if (targetDoc?.timing && !isSlotWithinDoctorTiming(slot, targetDoc.timing)) {
      return `Outside ${targetDoc.name}'s OPD hours (${targetDoc.timing})`;
    }
    if (targetDate === todayStr) {
      const slotMins = parseTimeToMinutes(slot);
      if (slotMins !== null && slotMins <= nowMinutes) {
        return 'Time slot has already passed today';
      }
    }
    const doctorBooked = appointments.some(
      (a) =>
        a.status !== 'Cancelled' &&
        a.doctorId === targetDoc?.id &&
        a.date === targetDate &&
        a.timeSlot === slot
    );
    if (doctorBooked) {
      return 'Already booked for this doctor';
    }
    const patientBooked = appointments.some(
      (a) =>
        a.status !== 'Cancelled' &&
        a.patientId === targetPatId &&
        a.date === targetDate &&
        a.timeSlot === slot
    );
    if (patientBooked) {
      return 'Patient already has an appointment at this slot';
    }
    return null;
  };

  const buildPayload = (overrides = {}) => ({
    patientId: overrides.patientId ?? effectivePatientId,
    doctorId: overrides.doctorId ?? (selectedDoctor?.id || ''),
    date: overrides.date ?? date,
    timeSlot: overrides.timeSlot ?? timeSlot,
    reason: (overrides.reason ?? reason).trim(),
  });

  const runFieldValidation = (field, overrides = {}) => {
    const check = validateAppointment(buildPayload(overrides), {
      patients,
      doctors,
      appointments,
    });
    setErrors((prev) => {
      const updated = { ...prev };
      if (check.errors[field]) {
        updated[field] = check.errors[field];
      } else {
        delete updated[field];
      }
      return updated;
    });
  };

  const focusFirstInvalid = (errMap) => {
    const firstKey =
      FIELD_ORDER.find((k) => errMap[k]) || Object.keys(errMap)[0];
    if (!firstKey || !formRef.current) return;
    const selector =
      firstKey === 'timeSlot'
        ? '[data-slot-btn="true"]:not(:disabled)'
        : `[name="${firstKey}"]`;
    const el = formRef.current.querySelector(selector);
    if (el && typeof el.focus === 'function') {
      el.focus();
    }
  };

  const handleDepartmentChange = (dept) => {
    setDepartment(dept);
    const docsInDept = doctors.filter((d) => d.department === dept);
    const nextDoc = docsInDept[0] || null;
    const nextDocId = nextDoc?.id || '';
    setSelectedDoctorId(nextDocId);

    const nextDate = nextDoc ? findNextAvailableLocalDate(nextDoc) : date;
    setDate(nextDate);

    if (timeSlot && getSlotDisableReason(timeSlot, nextDoc, nextDate)) {
      setTimeSlot('');
    }
  };

  const handleDoctorChange = (docId) => {
    setSelectedDoctorId(docId);
    const nextDoc = doctors.find((d) => d.id === docId) || null;
    if (timeSlot && getSlotDisableReason(timeSlot, nextDoc, date)) {
      setTimeSlot('');
    }
    if (touched.date || errors.date) {
      runFieldValidation('date', { doctorId: docId });
    }
    if (touched.timeSlot || errors.timeSlot) {
      runFieldValidation('timeSlot', { doctorId: docId });
    }
  };

  const handleDateChange = (nextDate) => {
    setDate(nextDate);
    let nextSlot = timeSlot;
    if (timeSlot && getSlotDisableReason(timeSlot, selectedDoctor, nextDate)) {
      nextSlot = '';
      setTimeSlot('');
    }
    if (touched.date || errors.date) {
      runFieldValidation('date', { date: nextDate, timeSlot: nextSlot });
    }
    if (touched.timeSlot || errors.timeSlot) {
      runFieldValidation('timeSlot', { date: nextDate, timeSlot: nextSlot });
    }
  };

  const handleSelectSlot = (slot) => {
    if (getSlotDisableReason(slot)) return;
    setTimeSlot(slot);
    setTouched((prev) => ({ ...prev, timeSlot: true }));
    runFieldValidation('timeSlot', { timeSlot: slot });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const allTouched = FIELD_ORDER.reduce((acc, k) => {
      acc[k] = true;
      return acc;
    }, {});
    setTouched(allTouched);

    const payload = buildPayload();
    const check = validateAppointment(payload, {
      patients,
      doctors,
      appointments,
    });

    if (!check.valid) {
      setErrors(check.errors);
      focusFirstInvalid(check.errors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      await bookAppointment(payload);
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
        style={{ maxWidth: '620px' }}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Calendar size={20} color="var(--primary)" />
            <h3 style={{ margin: 0 }}>Book Medical Consultation</h3>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form ref={formRef} onSubmit={handleSubmit} noValidate>
          <div className="modal-body">
            {/* Patient Selection */}
            {currentRole !== 'patient' ? (
              <div className="form-group">
                <label className="form-label">Select Patient *</label>
                <select
                  name="patientId"
                  className={`form-control ${errors.patientId ? 'input-error' : ''}`}
                  aria-invalid={Boolean(errors.patientId)}
                  value={patientId}
                  onChange={(e) => {
                    const nextPatId = e.target.value;
                    setPatientId(nextPatId);
                    if (
                      timeSlot &&
                      getSlotDisableReason(
                        timeSlot,
                        selectedDoctor,
                        date,
                        nextPatId
                      )
                    ) {
                      setTimeSlot('');
                    }
                    if (touched.patientId || errors.patientId) {
                      runFieldValidation('patientId', { patientId: nextPatId });
                    }
                  }}
                  onBlur={() => {
                    setTouched((prev) => ({ ...prev, patientId: true }));
                    runFieldValidation('patientId');
                  }}
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.gender}, {p.age}y - Blood: {p.bloodGroup})
                    </option>
                  ))}
                </select>
                {errors.patientId && (
                  <span className="form-error">{errors.patientId}</span>
                )}
              </div>
            ) : (
              <div
                style={{
                  background: 'var(--primary-light)',
                  padding: '0.85rem 1rem',
                  borderRadius: 'var(--radius-md)',
                  marginBottom: '1.25rem',
                  border: '1px solid rgba(14, 165, 233, 0.25)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.75rem',
                }}
              >
                <User size={18} color="var(--primary)" />
                <div>
                  <div
                    style={{
                      fontSize: '0.88rem',
                      fontWeight: 700,
                      color: 'var(--text-main)',
                    }}
                  >
                    Booking for: {currentUser?.name}
                  </div>
                  <div
                    style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}
                  >
                    Patient ID: {currentUser?.id} • Blood Group:{' '}
                    {currentUser?.bloodGroup}
                  </div>
                </div>
              </div>
            )}

            {/* Department & Doctor Grid */}
            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Medical Department *</label>
                <select
                  name="department"
                  className="form-control"
                  value={department}
                  onChange={(e) => handleDepartmentChange(e.target.value)}
                >
                  {departmentOptions.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Consulting Specialist *</label>
                <select
                  name="doctorId"
                  className={`form-control ${errors.doctorId ? 'input-error' : ''}`}
                  aria-invalid={Boolean(errors.doctorId)}
                  value={selectedDoctor?.id || ''}
                  onChange={(e) => handleDoctorChange(e.target.value)}
                  onBlur={() => {
                    setTouched((prev) => ({ ...prev, doctorId: true }));
                    runFieldValidation('doctorId');
                  }}
                >
                  {filteredDoctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} — ₹{d.fee}
                    </option>
                  ))}
                </select>
                {errors.doctorId && (
                  <span className="form-error">{errors.doctorId}</span>
                )}
              </div>
            </div>

            {/* Doctor Info card */}
            {selectedDoctor && (
              <div
                style={{
                  background: 'var(--bg-surface-elevated)',
                  padding: '0.85rem 1rem',
                  borderRadius: 'var(--radius-md)',
                  marginBottom: '1.25rem',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                  }}
                >
                  <img
                    src={selectedDoctor.avatar}
                    alt={selectedDoctor.name}
                    style={{
                      width: '42px',
                      height: '42px',
                      borderRadius: 'var(--radius-full)',
                      objectFit: 'cover',
                    }}
                  />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                      {selectedDoctor.name}
                    </div>
                    <div
                      style={{
                        fontSize: '0.74rem',
                        color: 'var(--text-muted)',
                      }}
                    >
                      {selectedDoctor.specialty} • {selectedDoctor.experience}{' '}
                      Exp
                    </div>
                    <div
                      style={{
                        fontSize: '0.72rem',
                        color: 'var(--primary)',
                        marginTop: '0.15rem',
                      }}
                    >
                      OPD: {selectedDoctor.timing} •{' '}
                      {selectedDoctor.availableDays?.join(', ')}
                    </div>
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div
                    style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}
                  >
                    OPD Fee
                  </div>
                  <div
                    style={{
                      fontSize: '1.1rem',
                      fontWeight: 800,
                      color: 'var(--accent-green)',
                    }}
                  >
                    ₹{selectedDoctor.fee}
                  </div>
                </div>
              </div>
            )}

            {/* Date & Time slots */}
            <div className="form-group">
              <label className="form-label">Appointment Date *</label>
              <input
                type="date"
                name="date"
                className={`form-control ${errors.date ? 'input-error' : ''}`}
                aria-invalid={Boolean(errors.date)}
                value={date}
                min={todayStr}
                max={maxDateStr}
                onChange={(e) => handleDateChange(e.target.value)}
                onBlur={() => {
                  setTouched((prev) => ({ ...prev, date: true }));
                  runFieldValidation('date');
                }}
              />
              {errors.date && <span className="form-error">{errors.date}</span>}
            </div>

            <div className="form-group">
              <label className="form-label">Available Time Slots *</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                {TIME_SLOTS.filter((slot) =>
                  selectedDoctor?.timing
                    ? isSlotWithinDoctorTiming(slot, selectedDoctor.timing)
                    : true
                ).map((slot) => {
                  const disableReason = getSlotDisableReason(slot);
                  const isDisabled = Boolean(disableReason);
                  return (
                    <button
                      key={slot}
                      type="button"
                      data-slot-btn="true"
                      disabled={isDisabled}
                      title={disableReason || `Select ${slot}`}
                      className={`btn btn-sm ${timeSlot === slot ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => handleSelectSlot(slot)}
                    >
                      <Clock size={12} />
                      <span>{slot}</span>
                    </button>
                  );
                })}
              </div>
              {errors.timeSlot && (
                <span className="form-error">{errors.timeSlot}</span>
              )}
            </div>

            {/* Reason for consultation */}
            <div className="form-group">
              <label className="form-label">
                Primary Symptoms / Reason for Visit *
              </label>
              <textarea
                name="reason"
                className={`form-control ${errors.reason ? 'input-error' : ''}`}
                aria-invalid={Boolean(errors.reason)}
                rows={3}
                maxLength={300}
                placeholder="Describe your health symptoms, discomfort or consultation reason (5-300 characters)..."
                value={reason}
                onChange={(e) => {
                  const val = e.target.value;
                  setReason(val);
                  if (touched.reason || errors.reason) {
                    runFieldValidation('reason', { reason: val });
                  }
                }}
                onBlur={() => {
                  const trimmed = reason.trim();
                  if (trimmed !== reason) setReason(trimmed);
                  setTouched((prev) => ({ ...prev, reason: true }));
                  runFieldValidation('reason', { reason: trimmed });
                }}
              />
              {errors.reason && (
                <span className="form-error">{errors.reason}</span>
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
                {submitting ? 'Confirming...' : 'Confirm Appointment'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
