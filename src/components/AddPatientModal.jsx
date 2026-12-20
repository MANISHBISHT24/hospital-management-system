import React, { useRef, useState } from 'react';
import { X, UserPlus, HeartPulse, CheckCircle } from 'lucide-react';
import { useHospital } from '../context/HospitalContext';
import {
  BLOOD_GROUPS,
  GENDERS,
  validatePatient,
} from '../../shared/validation';

const FIELD_ORDER = [
  'name',
  'gender',
  'age',
  'bloodGroup',
  'phone',
  'email',
  'address',
  'emergencyContactName',
  'emergencyContactPhone',
  'allergies',
  'systolic',
  'diastolic',
  'pulse',
  'sugar',
];

export default function AddPatientModal({ onClose }) {
  const { data, registerPatient } = useHospital();
  const formRef = useRef(null);

  const [form, setForm] = useState({
    name: '',
    gender: 'Male',
    age: '',
    bloodGroup: 'B+',
    phone: '',
    email: '',
    address: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    allergies: '',
    systolic: '',
    diastolic: '',
    pulse: '',
    sugar: '',
  });
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const buildPayload = (values) => ({
    name: values.name.trim(),
    gender: values.gender,
    age: values.age,
    bloodGroup: values.bloodGroup,
    phone: values.phone.trim(),
    email: values.email.trim(),
    address: values.address.trim(),
    emergencyContactName: values.emergencyContactName.trim(),
    emergencyContactPhone: values.emergencyContactPhone.trim(),
    allergies: values.allergies.trim(),
    vitals: {
      systolic: values.systolic,
      diastolic: values.diastolic,
      pulse: values.pulse,
      sugar: values.sugar,
    },
  });

  const focusFirstInvalid = (errMap) => {
    const firstKey =
      FIELD_ORDER.find((k) => errMap[k]) || Object.keys(errMap)[0];
    if (!firstKey || !formRef.current) return;
    const el = formRef.current.querySelector(`[name="${firstKey}"]`);
    if (el && typeof el.focus === 'function') {
      el.focus();
    }
  };

  const handleChange = (field, value) => {
    const next = { ...form, [field]: value };
    setForm(next);
    if (touched[field] || errors[field]) {
      const check = validatePatient(buildPayload(next), {
        patients: data?.patients || [],
      });
      setErrors((prev) => {
        const updated = { ...prev };
        if (check.errors[field]) {
          updated[field] = check.errors[field];
        } else {
          delete updated[field];
        }
        // Keep cross-field errors in sync (systolic/diastolic & emergency phone vs phone)
        if (field === 'diastolic' || field === 'systolic') {
          if (check.errors.systolic) updated.systolic = check.errors.systolic;
          else if (touched.systolic) delete updated.systolic;
        }
        if (field === 'phone' || field === 'emergencyContactPhone') {
          if (check.errors.emergencyContactPhone && touched.emergencyContactPhone) {
            updated.emergencyContactPhone = check.errors.emergencyContactPhone;
          } else if (!check.errors.emergencyContactPhone) {
            delete updated.emergencyContactPhone;
          }
        }
        return updated;
      });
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

    setTouched((prev) => ({ ...prev, [field]: true }));
    const check = validatePatient(buildPayload(nextForm), {
      patients: data?.patients || [],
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    const allTouched = FIELD_ORDER.reduce((acc, k) => {
      acc[k] = true;
      return acc;
    }, {});
    setTouched(allTouched);

    const payload = buildPayload(form);
    const check = validatePatient(payload, {
      patients: data?.patients || [],
    });

    if (!check.valid) {
      setErrors(check.errors);
      focusFirstInvalid(check.errors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      await registerPatient(payload);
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
            <h3 style={{ margin: 0 }}>Register New Patient</h3>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form ref={formRef} onSubmit={handleSubmit} noValidate>
          <div className="modal-body">
            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Patient Full Name *</label>
                <input
                  type="text"
                  name="name"
                  maxLength={60}
                  className={`form-control ${errors.name ? 'input-error' : ''}`}
                  aria-invalid={Boolean(errors.name)}
                  placeholder="e.g. Ramesh Kumar"
                  value={form.name}
                  onChange={(e) => handleChange('name', e.target.value)}
                  onBlur={() => handleBlur('name')}
                />
                {errors.name && <span className="form-error">{errors.name}</span>}
              </div>

              <div className="form-group">
                <label className="form-label">Gender *</label>
                <select
                  name="gender"
                  className={`form-control ${errors.gender ? 'input-error' : ''}`}
                  aria-invalid={Boolean(errors.gender)}
                  value={form.gender}
                  onChange={(e) => handleChange('gender', e.target.value)}
                  onBlur={() => handleBlur('gender')}
                >
                  {GENDERS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
                {errors.gender && (
                  <span className="form-error">{errors.gender}</span>
                )}
              </div>
            </div>

            <div className="grid-3">
              <div className="form-group">
                <label className="form-label">Age (Years) *</label>
                <input
                  type="number"
                  name="age"
                  min={0}
                  max={120}
                  step={1}
                  inputMode="numeric"
                  className={`form-control ${errors.age ? 'input-error' : ''}`}
                  aria-invalid={Boolean(errors.age)}
                  placeholder="e.g. 28"
                  value={form.age}
                  onChange={(e) => handleChange('age', e.target.value)}
                  onBlur={() => handleBlur('age')}
                />
                {errors.age && <span className="form-error">{errors.age}</span>}
              </div>

              <div className="form-group">
                <label className="form-label">Blood Group *</label>
                <select
                  name="bloodGroup"
                  className={`form-control ${errors.bloodGroup ? 'input-error' : ''}`}
                  aria-invalid={Boolean(errors.bloodGroup)}
                  value={form.bloodGroup}
                  onChange={(e) => handleChange('bloodGroup', e.target.value)}
                  onBlur={() => handleBlur('bloodGroup')}
                >
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>
                      {bg}
                    </option>
                  ))}
                </select>
                {errors.bloodGroup && (
                  <span className="form-error">{errors.bloodGroup}</span>
                )}
              </div>

              <div className="form-group">
                <label className="form-label">Contact Phone *</label>
                <input
                  type="tel"
                  name="phone"
                  inputMode="tel"
                  maxLength={16}
                  className={`form-control ${errors.phone ? 'input-error' : ''}`}
                  aria-invalid={Boolean(errors.phone)}
                  placeholder="e.g. +91 98765 43210"
                  value={form.phone}
                  onChange={(e) => handleChange('phone', e.target.value)}
                  onBlur={() => handleBlur('phone')}
                />
                {errors.phone && (
                  <span className="form-error">{errors.phone}</span>
                )}
              </div>
            </div>

            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Email Address *</label>
                <input
                  type="email"
                  name="email"
                  inputMode="email"
                  maxLength={120}
                  className={`form-control ${errors.email ? 'input-error' : ''}`}
                  aria-invalid={Boolean(errors.email)}
                  placeholder="e.g. ramesh.kumar@example.com"
                  value={form.email}
                  onChange={(e) => handleChange('email', e.target.value)}
                  onBlur={() => handleBlur('email')}
                />
                {errors.email && (
                  <span className="form-error">{errors.email}</span>
                )}
              </div>

              <div className="form-group">
                <label className="form-label">Residential Address *</label>
                <input
                  type="text"
                  name="address"
                  maxLength={200}
                  className={`form-control ${errors.address ? 'input-error' : ''}`}
                  aria-invalid={Boolean(errors.address)}
                  placeholder="e.g. B-12, Medical Colony, New Delhi"
                  value={form.address}
                  onChange={(e) => handleChange('address', e.target.value)}
                  onBlur={() => handleBlur('address')}
                />
                {errors.address && (
                  <span className="form-error">{errors.address}</span>
                )}
              </div>
            </div>

            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Emergency Contact Name *</label>
                <input
                  type="text"
                  name="emergencyContactName"
                  maxLength={60}
                  className={`form-control ${errors.emergencyContactName ? 'input-error' : ''}`}
                  aria-invalid={Boolean(errors.emergencyContactName)}
                  placeholder="e.g. Sunita Kumar"
                  value={form.emergencyContactName}
                  onChange={(e) =>
                    handleChange('emergencyContactName', e.target.value)
                  }
                  onBlur={() => handleBlur('emergencyContactName')}
                />
                {errors.emergencyContactName && (
                  <span className="form-error">
                    {errors.emergencyContactName}
                  </span>
                )}
              </div>

              <div className="form-group">
                <label className="form-label">Emergency Contact Phone *</label>
                <input
                  type="tel"
                  name="emergencyContactPhone"
                  inputMode="tel"
                  maxLength={16}
                  className={`form-control ${errors.emergencyContactPhone ? 'input-error' : ''}`}
                  aria-invalid={Boolean(errors.emergencyContactPhone)}
                  placeholder="e.g. +91 98765 43211"
                  value={form.emergencyContactPhone}
                  onChange={(e) =>
                    handleChange('emergencyContactPhone', e.target.value)
                  }
                  onBlur={() => handleBlur('emergencyContactPhone')}
                />
                {errors.emergencyContactPhone && (
                  <span className="form-error">
                    {errors.emergencyContactPhone}
                  </span>
                )}
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">
                Known Allergies (comma-separated)
              </label>
              <input
                type="text"
                name="allergies"
                maxLength={300}
                className={`form-control ${errors.allergies ? 'input-error' : ''}`}
                aria-invalid={Boolean(errors.allergies)}
                placeholder="e.g. Penicillin, Sulfa drugs (or None)"
                value={form.allergies}
                onChange={(e) => handleChange('allergies', e.target.value)}
                onBlur={() => handleBlur('allergies')}
              />
              {errors.allergies && (
                <span className="form-error">{errors.allergies}</span>
              )}
            </div>

            {/* Initial Vitals */}
            <div
              style={{
                background: 'var(--bg-surface-elevated)',
                padding: '1rem',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div
                style={{
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  marginBottom: '0.75rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                }}
              >
                <HeartPulse size={16} color="var(--primary)" />
                <span>Initial Triage Vitals *</span>
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, 1fr)',
                  gap: '0.75rem',
                }}
              >
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Systolic (mmHg)</label>
                  <input
                    type="number"
                    name="systolic"
                    min={70}
                    max={250}
                    step={1}
                    inputMode="numeric"
                    className={`form-control ${errors.systolic ? 'input-error' : ''}`}
                    aria-invalid={Boolean(errors.systolic)}
                    placeholder="70-250"
                    value={form.systolic}
                    onChange={(e) => handleChange('systolic', e.target.value)}
                    onBlur={() => handleBlur('systolic')}
                  />
                  {errors.systolic && (
                    <span className="form-error">{errors.systolic}</span>
                  )}
                </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Diastolic (mmHg)</label>
                  <input
                    type="number"
                    name="diastolic"
                    min={40}
                    max={150}
                    step={1}
                    inputMode="numeric"
                    className={`form-control ${errors.diastolic ? 'input-error' : ''}`}
                    aria-invalid={Boolean(errors.diastolic)}
                    placeholder="40-150"
                    value={form.diastolic}
                    onChange={(e) => handleChange('diastolic', e.target.value)}
                    onBlur={() => handleBlur('diastolic')}
                  />
                  {errors.diastolic && (
                    <span className="form-error">{errors.diastolic}</span>
                  )}
                </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Pulse (bpm)</label>
                  <input
                    type="number"
                    name="pulse"
                    min={30}
                    max={220}
                    step={1}
                    inputMode="numeric"
                    className={`form-control ${errors.pulse ? 'input-error' : ''}`}
                    aria-invalid={Boolean(errors.pulse)}
                    placeholder="30-220"
                    value={form.pulse}
                    onChange={(e) => handleChange('pulse', e.target.value)}
                    onBlur={() => handleBlur('pulse')}
                  />
                  {errors.pulse && (
                    <span className="form-error">{errors.pulse}</span>
                  )}
                </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Sugar (mg/dL)</label>
                  <input
                    type="number"
                    name="sugar"
                    min={20}
                    max={600}
                    step={1}
                    inputMode="numeric"
                    className={`form-control ${errors.sugar ? 'input-error' : ''}`}
                    aria-invalid={Boolean(errors.sugar)}
                    placeholder="20-600"
                    value={form.sugar}
                    onChange={(e) => handleChange('sugar', e.target.value)}
                    onBlur={() => handleBlur('sugar')}
                  />
                  {errors.sugar && (
                    <span className="form-error">{errors.sugar}</span>
                  )}
                </div>
              </div>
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
              <span>{submitting ? 'Registering...' : 'Register Patient'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
