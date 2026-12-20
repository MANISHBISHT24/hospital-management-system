import React, { useMemo, useRef, useState } from 'react';
import { X, Bed, CheckCircle, AlertCircle } from 'lucide-react';
import { useHospital } from '../context/HospitalContext';
import { validateBedUpdate } from '../../shared/validation';

const FIELD_ORDER = ['status', 'patientId'];
const EMPTY_LIST = [];

export default function BedModal({ bed, onClose }) {
  const { data, currentRole, updateBedStatus } = useHospital();
  const formRef = useRef(null);

  const patients = data?.patients || EMPTY_LIST;
  const beds = data?.beds || EMPTY_LIST;
  const isAdmin = currentRole === 'admin';

  // Map patientId -> bedNumber for patients already admitted in ANOTHER bed
  const admittedElsewhereMap = useMemo(() => {
    const map = new Map();
    for (const b of beds) {
      if (b.id !== bed?.id && b.status === 'Occupied' && b.patientId) {
        map.set(b.patientId, b.bedNumber);
      }
    }
    for (const p of patients) {
      if (
        p.admitted &&
        p.admittedWard &&
        p.admittedWard !== bed?.bedNumber &&
        !map.has(p.id)
      ) {
        map.set(p.id, p.admittedWard);
      }
    }
    return map;
  }, [beds, patients, bed?.id, bed?.bedNumber]);

  const firstUnadmittedPatient = patients.find(
    (p) => !admittedElsewhereMap.has(p.id)
  );

  const initialStatus = isAdmin
    ? bed?.status === 'Available'
      ? 'Maintenance'
      : 'Available'
    : bed?.status === 'Available'
      ? 'Occupied'
      : 'Available';

  const [status, setStatus] = useState(initialStatus);
  const [patientId, setPatientId] = useState(
    bed?.patientId || firstUnadmittedPatient?.id || ''
  );
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [submitting, setSubmitting] = useState(false);

  if (!bed) return null;

  const allowedStatuses = isAdmin
    ? [
        { value: 'Available', label: 'Available (Ready for Admission)' },
        { value: 'Maintenance', label: 'Maintenance / Sanitization' },
      ]
    : [
        { value: 'Available', label: 'Available (Discharge / Vacant)' },
        { value: 'Occupied', label: 'Occupied (Admit Patient)' },
      ];

  const runValidation = (nextStatus = status, nextPatientId = patientId) =>
    validateBedUpdate(
      {
        status: nextStatus,
        patientId: nextStatus === 'Occupied' ? nextPatientId : null,
      },
      {
        bed,
        beds,
        patients,
      }
    );

  const focusFirstInvalid = (errMap) => {
    const firstKey =
      FIELD_ORDER.find((k) => errMap[k]) || Object.keys(errMap)[0];
    if (!firstKey || !formRef.current) return;
    const el = formRef.current.querySelector(`[name="${firstKey}"]`);
    if (el && typeof el.focus === 'function') {
      el.focus();
    }
  };

  const handleStatusChange = (nextStatus) => {
    setStatus(nextStatus);
    const nextPatId =
      nextStatus === 'Occupied'
        ? patientId || firstUnadmittedPatient?.id || ''
        : '';
    if (nextStatus === 'Occupied' && !patientId && nextPatId) {
      setPatientId(nextPatId);
    }
    if (touched.status || errors.status || errors.patientId) {
      const check = runValidation(nextStatus, nextPatId);
      setErrors(check.errors);
    }
  };

  const handlePatientChange = (nextPatientId) => {
    setPatientId(nextPatientId);
    if (touched.patientId || errors.patientId) {
      const check = runValidation(status, nextPatientId);
      setErrors((prev) => {
        const updated = { ...prev };
        if (check.errors.patientId) {
          updated.patientId = check.errors.patientId;
        } else {
          delete updated.patientId;
        }
        return updated;
      });
    }
  };

  const handleBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const check = runValidation();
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
    setTouched({ status: true, patientId: true });

    const check = runValidation();
    if (!check.valid) {
      setErrors(check.errors);
      focusFirstInvalid(check.errors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      await updateBedStatus(bed.id, {
        status: check.clean.status,
        patientId: check.clean.patientId,
      });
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
        style={{ maxWidth: '520px' }}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Bed size={20} color="var(--primary)" />
            <h3 style={{ margin: 0 }}>
              {isAdmin ? 'Bed Maintenance Flag' : 'Manage Bed'}: {bed.bedNumber}
            </h3>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form ref={formRef} onSubmit={handleSubmit} noValidate>
          <div className="modal-body">
            <div
              style={{
                background: 'var(--bg-surface-elevated)',
                padding: '1rem',
                borderRadius: 'var(--radius-md)',
                marginBottom: '1.25rem',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ fontSize: '0.88rem', fontWeight: 700 }}>
                {bed.ward} ({bed.floor})
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                Type: {bed.type} • Current Status: <strong>{bed.status}</strong>{' '}
                • Daily Tariff: ₹{bed.dailyRate.toLocaleString()}
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Bed Status *</label>
              <select
                name="status"
                className={`form-control ${errors.status ? 'input-error' : ''}`}
                aria-invalid={Boolean(errors.status)}
                value={status}
                onChange={(e) => handleStatusChange(e.target.value)}
                onBlur={() => handleBlur('status')}
              >
                {allowedStatuses.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {errors.status && (
                <span className="form-error">{errors.status}</span>
              )}
            </div>

            {!isAdmin && status === 'Occupied' && (
              <div className="form-group">
                <label className="form-label">Assign Patient *</label>
                <select
                  name="patientId"
                  className={`form-control ${errors.patientId ? 'input-error' : ''}`}
                  aria-invalid={Boolean(errors.patientId)}
                  value={patientId}
                  onChange={(e) => handlePatientChange(e.target.value)}
                  onBlur={() => handleBlur('patientId')}
                >
                  <option value="">-- Select an eligible patient --</option>
                  {patients.map((p) => {
                    const otherWard = admittedElsewhereMap.get(p.id);
                    const disabled = Boolean(otherWard);
                    return (
                      <option key={p.id} value={p.id} disabled={disabled}>
                        {p.name} ({p.age}y - Blood: {p.bloodGroup})
                        {disabled ? ` — Admitted in ${otherWard}` : ''}
                      </option>
                    );
                  })}
                </select>
                {errors.patientId && (
                  <span className="form-error">{errors.patientId}</span>
                )}
              </div>
            )}

            {bed.status === 'Occupied' && status === 'Available' && (
              <div
                style={{
                  background: 'rgba(244, 63, 94, 0.1)',
                  padding: '0.85rem',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid rgba(244, 63, 94, 0.25)',
                  display: 'flex',
                  gap: '0.5rem',
                  fontSize: '0.82rem',
                  color: 'var(--accent-rose)',
                }}
              >
                <AlertCircle size={16} style={{ flexShrink: 0 }} />
                <span>
                  Marking this bed available will formally discharge{' '}
                  <strong>{bed.patientName}</strong> from this ward.
                </span>
              </div>
            )}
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
                  ? 'Updating...'
                  : isAdmin
                    ? 'Save Maintenance Status'
                    : 'Update Bed Allocation'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
