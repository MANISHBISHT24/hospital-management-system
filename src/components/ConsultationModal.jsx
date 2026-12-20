import React, { useMemo, useRef, useState } from 'react';
import {
  X,
  Stethoscope,
  Plus,
  Trash2,
  Pill,
  FileCheck,
  AlertTriangle,
} from 'lucide-react';
import { useHospital } from '../context/HospitalContext';
import {
  detectAllergyConflicts,
  formatLocalDate,
  validatePrescription,
} from '../../shared/validation';

const EMPTY_MEDICINE = {
  name: '',
  dosage: '',
  timing: '',
  days: '',
  instructions: '',
};

export default function ConsultationModal({
  appointment,
  onClose,
  onPrescriptionCreated,
}) {
  const { data, savePrescription } = useHospital();
  const formRef = useRef(null);

  const patient = data?.patients?.find((p) => p.id === appointment?.patientId);

  const [diagnosis, setDiagnosis] = useState('');
  const [medicines, setMedicines] = useState([{ ...EMPTY_MEDICINE }]);
  const [labTests, setLabTests] = useState('');
  const [advice, setAdvice] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [acknowledgeAllergyRisk, setAcknowledgeAllergyRisk] = useState(false);
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const todayStr = formatLocalDate();

  const allergyConflicts = useMemo(
    () => detectAllergyConflicts(medicines, patient?.allergies || []),
    [medicines, patient?.allergies]
  );

  const buildPayload = (overrides = {}) => ({
    appointmentId: appointment?.id || '',
    patientId: appointment?.patientId || '',
    doctorId: appointment?.doctorId || '',
    diagnosis: (overrides.diagnosis ?? diagnosis).trim(),
    medicines: (overrides.medicines ?? medicines).map((m) => ({
      name: m.name.trim(),
      dosage: m.dosage.trim(),
      timing: m.timing.trim(),
      days: m.days.trim(),
      instructions: m.instructions.trim(),
    })),
    labTests: (overrides.labTests ?? labTests).trim(),
    advice: (overrides.advice ?? advice).trim(),
    followUpDate: (overrides.followUpDate ?? followUpDate).trim(),
    acknowledgeAllergyRisk:
      overrides.acknowledgeAllergyRisk ?? acknowledgeAllergyRisk,
  });

  const runValidation = (overrides = {}) =>
    validatePrescription(buildPayload(overrides), {
      appointments: data?.appointments || [],
      patients: data?.patients || [],
      doctors: data?.doctors || [],
    });

  const focusFirstInvalid = (errMap) => {
    if (!formRef.current) return;
    const orderedKeys = [
      'appointmentId',
      'diagnosis',
      ...medicines.flatMap((_, idx) => [
        `medicines.${idx}.name`,
        `medicines.${idx}.dosage`,
        `medicines.${idx}.timing`,
        `medicines.${idx}.days`,
        `medicines.${idx}.instructions`,
      ]),
      'labTests',
      'followUpDate',
      'advice',
      'allergyWarning',
    ];
    const firstKey =
      orderedKeys.find((k) => errMap[k]) || Object.keys(errMap)[0];
    if (!firstKey) return;
    const el = formRef.current.querySelector(`[name="${firstKey}"]`);
    if (el && typeof el.focus === 'function') {
      el.focus();
    }
  };

  const handleAddMedicine = () => {
    if (medicines.length >= 20) return;
    setMedicines((prev) => [...prev, { ...EMPTY_MEDICINE }]);
  };

  const handleRemoveMedicine = (index) => {
    const nextMedicines = medicines.filter((_, idx) => idx !== index);
    setMedicines(nextMedicines);

    const prevSig = allergyConflicts
      .map((c) => `${c.medicine}:${c.allergy}`)
      .join('|');
    const nextSig = detectAllergyConflicts(
      nextMedicines,
      patient?.allergies || []
    )
      .map((c) => `${c.medicine}:${c.allergy}`)
      .join('|');
    const nextAck = prevSig === nextSig ? acknowledgeAllergyRisk : false;
    if (nextAck !== acknowledgeAllergyRisk) {
      setAcknowledgeAllergyRisk(nextAck);
    }

    const check = runValidation({
      medicines: nextMedicines,
      acknowledgeAllergyRisk: nextAck,
    });
    setErrors((prev) => {
      const cleaned = {};
      for (const k of Object.keys(prev)) {
        if (!k.startsWith('medicines.') && k !== 'medicines') {
          if (check.errors[k]) cleaned[k] = check.errors[k];
        }
      }
      return cleaned;
    });
  };

  // Immutable update (fixes previous in-place state mutation bug)
  const handleMedicineChange = (index, field, value) => {
    const nextMedicines = medicines.map((med, idx) =>
      idx === index ? { ...med, [field]: value } : med
    );
    setMedicines(nextMedicines);

    let nextAck = acknowledgeAllergyRisk;
    if (field === 'name') {
      const prevSig = allergyConflicts
        .map((c) => `${c.medicine}:${c.allergy}`)
        .join('|');
      const nextSig = detectAllergyConflicts(
        nextMedicines,
        patient?.allergies || []
      )
        .map((c) => `${c.medicine}:${c.allergy}`)
        .join('|');
      if (prevSig !== nextSig) {
        nextAck = false;
        setAcknowledgeAllergyRisk(false);
      }
    }

    const fieldKey = `medicines.${index}.${field}`;
    if (touched[fieldKey] || errors[fieldKey]) {
      const check = runValidation({
        medicines: nextMedicines,
        acknowledgeAllergyRisk: nextAck,
      });
      setErrors((prev) => {
        const updated = { ...prev };
        if (check.errors[fieldKey]) {
          updated[fieldKey] = check.errors[fieldKey];
        } else {
          delete updated[fieldKey];
        }
        if (!check.errors.medicines) {
          delete updated.medicines;
        }
        return updated;
      });
    }
  };

  const handleMedicineBlur = (index, field) => {
    const rawVal = medicines[index]?.[field] || '';
    const trimmedVal = rawVal.trim();
    const nextMedicines =
      trimmedVal !== rawVal
        ? medicines.map((med, idx) =>
            idx === index ? { ...med, [field]: trimmedVal } : med
          )
        : medicines;
    if (trimmedVal !== rawVal) {
      setMedicines(nextMedicines);
    }

    const fieldKey = `medicines.${index}.${field}`;
    setTouched((prev) => ({ ...prev, [fieldKey]: true }));
    const check = runValidation({ medicines: nextMedicines });
    setErrors((prev) => {
      const updated = { ...prev };
      if (check.errors[fieldKey]) {
        updated[fieldKey] = check.errors[fieldKey];
      } else {
        delete updated[fieldKey];
      }
      return updated;
    });
  };

  const handleSimpleBlur = (field, value, setter) => {
    const trimmed = typeof value === 'string' ? value.trim() : value;
    if (trimmed !== value && setter) {
      setter(trimmed);
    }
    setTouched((prev) => ({ ...prev, [field]: true }));
    const check = runValidation({ [field]: trimmed });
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
    const check = runValidation();
    if (!check.valid) {
      setErrors(check.errors);
      focusFirstInvalid(check.errors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const newRx = await savePrescription(buildPayload());
      onClose();
      if (onPrescriptionCreated) {
        onPrescriptionCreated(newRx);
      }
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
        style={{ maxWidth: '780px' }}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Stethoscope size={20} color="var(--primary)" />
            <h3 style={{ margin: 0 }}>Doctor Consultation & Rx Prescription</h3>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form ref={formRef} onSubmit={handleSubmit} noValidate>
          <div className="modal-body">
            {errors.appointmentId && (
              <div
                style={{
                  marginBottom: '1rem',
                  padding: '0.75rem 1rem',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--accent-rose-light)',
                  border: '1px solid var(--accent-rose)',
                }}
              >
                <span className="form-error" style={{ marginTop: 0 }}>
                  {errors.appointmentId}
                </span>
              </div>
            )}

            {/* Patient Overview & Vitals Bar */}
            <div
              style={{
                background: 'var(--bg-surface-elevated)',
                padding: '1.25rem',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-subtle)',
                marginBottom: '1.5rem',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '0.75rem',
                }}
              >
                <div>
                  <h4 style={{ fontSize: '1.1rem', margin: 0 }}>
                    {appointment?.patientName}
                  </h4>
                  <div
                    style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}
                  >
                    Token #{appointment?.tokenNumber} • Reason:{' '}
                    <em>"{appointment?.reason}"</em>
                  </div>
                </div>
                <span className="badge badge-consultation">
                  Active Consultation
                </span>
              </div>

              {patient?.vitals && (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))',
                    gap: '0.65rem',
                    background: 'var(--bg-surface)',
                    padding: '0.75rem',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontSize: '0.7rem',
                        color: 'var(--text-dim)',
                        textTransform: 'uppercase',
                      }}
                    >
                      BP
                    </div>
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: '0.86rem',
                        color: 'var(--text-main)',
                      }}
                    >
                      {patient.vitals.bp}
                    </div>
                  </div>
                  <div>
                    <div
                      style={{
                        fontSize: '0.7rem',
                        color: 'var(--text-dim)',
                        textTransform: 'uppercase',
                      }}
                    >
                      Heart Rate
                    </div>
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: '0.86rem',
                        color: 'var(--text-main)',
                      }}
                    >
                      {patient.vitals.heartRate}
                    </div>
                  </div>
                  <div>
                    <div
                      style={{
                        fontSize: '0.7rem',
                        color: 'var(--text-dim)',
                        textTransform: 'uppercase',
                      }}
                    >
                      Blood Sugar
                    </div>
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: '0.86rem',
                        color: 'var(--text-main)',
                      }}
                    >
                      {patient.vitals.sugar}
                    </div>
                  </div>
                  <div>
                    <div
                      style={{
                        fontSize: '0.7rem',
                        color: 'var(--text-dim)',
                        textTransform: 'uppercase',
                      }}
                    >
                      Blood Group
                    </div>
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: '0.86rem',
                        color: 'var(--accent-rose)',
                      }}
                    >
                      {patient.bloodGroup}
                    </div>
                  </div>
                  <div>
                    <div
                      style={{
                        fontSize: '0.7rem',
                        color: 'var(--text-dim)',
                        textTransform: 'uppercase',
                      }}
                    >
                      Allergies
                    </div>
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: '0.82rem',
                        color: 'var(--accent-amber)',
                      }}
                    >
                      {patient.allergies?.length
                        ? patient.allergies.join(', ')
                        : 'None'}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Diagnosis Input */}
            <div className="form-group">
              <label className="form-label">Clinical Diagnosis *</label>
              <input
                type="text"
                name="diagnosis"
                maxLength={200}
                className={`form-control ${errors.diagnosis ? 'input-error' : ''}`}
                aria-invalid={Boolean(errors.diagnosis)}
                placeholder="e.g. Stage 1 Hypertension with episodic tachycardia / Acute Bronchitis"
                value={diagnosis}
                onChange={(e) => {
                  const val = e.target.value;
                  setDiagnosis(val);
                  if (touched.diagnosis || errors.diagnosis) {
                    const check = runValidation({ diagnosis: val });
                    setErrors((prev) => {
                      const updated = { ...prev };
                      if (check.errors.diagnosis) {
                        updated.diagnosis = check.errors.diagnosis;
                      } else {
                        delete updated.diagnosis;
                      }
                      return updated;
                    });
                  }
                }}
                onBlur={() =>
                  handleSimpleBlur('diagnosis', diagnosis, setDiagnosis)
                }
              />
              {errors.diagnosis && (
                <span className="form-error">{errors.diagnosis}</span>
              )}
            </div>

            {/* Medicines List */}
            <div className="form-group">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '0.5rem',
                }}
              >
                <label className="form-label" style={{ margin: 0 }}>
                  <Pill
                    size={14}
                    style={{ display: 'inline', marginRight: '4px' }}
                  />
                  Prescribed Medications * (1–20)
                </label>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleAddMedicine}
                  disabled={medicines.length >= 20}
                >
                  <Plus size={14} />
                  <span>Add Medicine</span>
                </button>
              </div>

              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.75rem',
                }}
              >
                {medicines.map((med, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '2fr 1.2fr 1.5fr 1fr 1.8fr auto',
                      gap: '0.5rem',
                      alignItems: 'start',
                      background: 'var(--bg-surface-elevated)',
                      padding: '0.6rem 0.75rem',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div>
                      <input
                        type="text"
                        name={`medicines.${idx}.name`}
                        maxLength={60}
                        className={`form-control ${errors[`medicines.${idx}.name`] ? 'input-error' : ''}`}
                        aria-invalid={Boolean(errors[`medicines.${idx}.name`])}
                        placeholder="Medicine / Drug *"
                        value={med.name}
                        onChange={(e) =>
                          handleMedicineChange(idx, 'name', e.target.value)
                        }
                        onBlur={() => handleMedicineBlur(idx, 'name')}
                      />
                      {errors[`medicines.${idx}.name`] && (
                        <span className="form-error">
                          {errors[`medicines.${idx}.name`]}
                        </span>
                      )}
                    </div>

                    <div>
                      <input
                        type="text"
                        name={`medicines.${idx}.dosage`}
                        maxLength={60}
                        className={`form-control ${errors[`medicines.${idx}.dosage`] ? 'input-error' : ''}`}
                        aria-invalid={Boolean(
                          errors[`medicines.${idx}.dosage`]
                        )}
                        placeholder="Dosage (500mg) *"
                        value={med.dosage}
                        onChange={(e) =>
                          handleMedicineChange(idx, 'dosage', e.target.value)
                        }
                        onBlur={() => handleMedicineBlur(idx, 'dosage')}
                      />
                      {errors[`medicines.${idx}.dosage`] && (
                        <span className="form-error">
                          {errors[`medicines.${idx}.dosage`]}
                        </span>
                      )}
                    </div>

                    <div>
                      <input
                        type="text"
                        name={`medicines.${idx}.timing`}
                        maxLength={60}
                        className={`form-control ${errors[`medicines.${idx}.timing`] ? 'input-error' : ''}`}
                        aria-invalid={Boolean(
                          errors[`medicines.${idx}.timing`]
                        )}
                        placeholder="Timing (After Meals) *"
                        value={med.timing}
                        onChange={(e) =>
                          handleMedicineChange(idx, 'timing', e.target.value)
                        }
                        onBlur={() => handleMedicineBlur(idx, 'timing')}
                      />
                      {errors[`medicines.${idx}.timing`] && (
                        <span className="form-error">
                          {errors[`medicines.${idx}.timing`]}
                        </span>
                      )}
                    </div>

                    <div>
                      <input
                        type="text"
                        name={`medicines.${idx}.days`}
                        maxLength={40}
                        className={`form-control ${errors[`medicines.${idx}.days`] ? 'input-error' : ''}`}
                        aria-invalid={Boolean(errors[`medicines.${idx}.days`])}
                        placeholder="Days (7 Days) *"
                        value={med.days}
                        onChange={(e) =>
                          handleMedicineChange(idx, 'days', e.target.value)
                        }
                        onBlur={() => handleMedicineBlur(idx, 'days')}
                      />
                      {errors[`medicines.${idx}.days`] && (
                        <span className="form-error">
                          {errors[`medicines.${idx}.days`]}
                        </span>
                      )}
                    </div>

                    <div>
                      <input
                        type="text"
                        name={`medicines.${idx}.instructions`}
                        maxLength={200}
                        className={`form-control ${errors[`medicines.${idx}.instructions`] ? 'input-error' : ''}`}
                        aria-invalid={Boolean(
                          errors[`medicines.${idx}.instructions`]
                        )}
                        placeholder="Instructions (optional)"
                        value={med.instructions}
                        onChange={(e) =>
                          handleMedicineChange(
                            idx,
                            'instructions',
                            e.target.value
                          )
                        }
                        onBlur={() => handleMedicineBlur(idx, 'instructions')}
                      />
                      {errors[`medicines.${idx}.instructions`] && (
                        <span className="form-error">
                          {errors[`medicines.${idx}.instructions`]}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      className="icon-btn"
                      style={{ color: 'var(--accent-rose)' }}
                      onClick={() => handleRemoveMedicine(idx)}
                      disabled={medicines.length === 1}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
              {errors.medicines &&
                !Object.keys(errors).some((k) => k.startsWith('medicines.')) && (
                  <span className="form-error">{errors.medicines}</span>
                )}
            </div>

            {/* Blocking Drug Allergy Warning */}
            {allergyConflicts.length > 0 && (
              <div
                style={{
                  marginBottom: '1.25rem',
                  padding: '1rem 1.15rem',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--accent-rose-light)',
                  border: '1px solid var(--accent-rose)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    fontWeight: 700,
                    fontSize: '0.88rem',
                    color: 'var(--accent-rose)',
                    marginBottom: '0.4rem',
                  }}
                >
                  <AlertTriangle size={18} />
                  <span>Drug Allergy Risk Alert — Action Required</span>
                </div>
                <ul
                  style={{
                    margin: '0 0 0.75rem 1.25rem',
                    fontSize: '0.82rem',
                    color: 'var(--text-main)',
                  }}
                >
                  {allergyConflicts.map((c, idx) => (
                    <li key={idx}>{c.message}</li>
                  ))}
                </ul>
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    fontSize: '0.83rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    color: 'var(--text-main)',
                  }}
                >
                  <input
                    type="checkbox"
                    name="allergyWarning"
                    checked={acknowledgeAllergyRisk}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setAcknowledgeAllergyRisk(checked);
                      if (checked) {
                        setErrors((prev) => {
                          const updated = { ...prev };
                          delete updated.allergyWarning;
                          return updated;
                        });
                      }
                    }}
                    style={{ accentColor: 'var(--accent-rose)' }}
                  />
                  <span>I acknowledge the allergy risk</span>
                </label>
                {errors.allergyWarning && (
                  <span className="form-error">{errors.allergyWarning}</span>
                )}
              </div>
            )}

            {/* Lab Investigations & Follow up */}
            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">
                  Lab Tests Recommended (Comma-separated)
                </label>
                <input
                  type="text"
                  name="labTests"
                  maxLength={300}
                  className={`form-control ${errors.labTests ? 'input-error' : ''}`}
                  aria-invalid={Boolean(errors.labTests)}
                  placeholder="e.g. Complete Blood Count (CBC), Lipid Profile, ECG"
                  value={labTests}
                  onChange={(e) => setLabTests(e.target.value)}
                  onBlur={() =>
                    handleSimpleBlur('labTests', labTests, setLabTests)
                  }
                />
                {errors.labTests && (
                  <span className="form-error">{errors.labTests}</span>
                )}
              </div>

              <div className="form-group">
                <label className="form-label">
                  Follow-up Consultation Date
                </label>
                <input
                  type="date"
                  name="followUpDate"
                  min={todayStr}
                  className={`form-control ${errors.followUpDate ? 'input-error' : ''}`}
                  aria-invalid={Boolean(errors.followUpDate)}
                  value={followUpDate}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFollowUpDate(val);
                    if (touched.followUpDate || errors.followUpDate) {
                      const check = runValidation({ followUpDate: val });
                      setErrors((prev) => {
                        const updated = { ...prev };
                        if (check.errors.followUpDate) {
                          updated.followUpDate = check.errors.followUpDate;
                        } else {
                          delete updated.followUpDate;
                        }
                        return updated;
                      });
                    }
                  }}
                  onBlur={() =>
                    handleSimpleBlur(
                      'followUpDate',
                      followUpDate,
                      setFollowUpDate
                    )
                  }
                />
                {errors.followUpDate && (
                  <span className="form-error">{errors.followUpDate}</span>
                )}
              </div>
            </div>

            {/* Advice */}
            <div className="form-group">
              <label className="form-label">
                Clinical Advice & Instructions
              </label>
              <textarea
                name="advice"
                className={`form-control ${errors.advice ? 'input-error' : ''}`}
                aria-invalid={Boolean(errors.advice)}
                rows={2}
                maxLength={500}
                placeholder="Lifestyle guidance, dietary restrictions, hydration, warning signs..."
                value={advice}
                onChange={(e) => setAdvice(e.target.value)}
                onBlur={() => handleSimpleBlur('advice', advice, setAdvice)}
              />
              {errors.advice && (
                <span className="form-error">{errors.advice}</span>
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
              <FileCheck size={16} />
              <span>
                {submitting
                  ? 'Generating Rx...'
                  : 'Complete & Issue Prescription'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
