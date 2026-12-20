import React, { useState } from 'react';
import {
  Users,
  Calendar,
  Bed,
  CreditCard,
  Plus,
  Search,
  Eye,
  UserCheck,
  Trash2,
  X,
  CheckCircle,
} from 'lucide-react';
import { useHospital } from '../context/HospitalContext';
import { validateBillCreate } from '../../shared/validation';
import AddPatientModal from './AddPatientModal';
import BedModal from './BedModal';
import BookAppointmentModal from './BookAppointmentModal';
import InvoiceModal from './InvoiceModal';

function GenerateBillModal({ patients, onCreateBill, onClose }) {
  const [patientId, setPatientId] = useState(patients[0]?.id || '');
  const [items, setItems] = useState([{ name: '', amount: '' }]);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const handleAddLine = () => {
    if (items.length >= 20) return;
    setItems((prev) => [...prev, { name: '', amount: '' }]);
  };

  const handleRemoveLine = (idx) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleItemChange = (idx, field, val) => {
    setItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: val } : item))
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const payload = {
      patientId,
      items: items.map((it) => ({
        name: it.name.trim(),
        amount: it.amount,
      })),
    };
    const check = validateBillCreate(payload, { patients });
    if (!check.valid) {
      setErrors(check.errors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      await onCreateBill(payload);
      onClose();
    } catch (err) {
      if (err?.fieldErrors) {
        setErrors(err.fieldErrors);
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
            <CreditCard size={20} color="var(--primary)" />
            <h3 style={{ margin: 0 }}>Generate Hospital Invoice</h3>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="modal-body">
            <div className="form-group">
              <label className="form-label">Select Patient *</label>
              <select
                className={`form-control ${errors.patientId ? 'input-error' : ''}`}
                value={patientId}
                onChange={(e) => setPatientId(e.target.value)}
              >
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.id} • {p.phone})
                  </option>
                ))}
              </select>
              {errors.patientId && (
                <span className="form-error">{errors.patientId}</span>
              )}
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '0.5rem',
                }}
              >
                <label className="form-label" style={{ margin: 0 }}>
                  Billable Services / Particulars * (5% GST auto-applied)
                </label>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleAddLine}
                >
                  <Plus size={14} />
                  <span>Add Item</span>
                </button>
              </div>

              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.6rem',
                }}
              >
                {items.map((item, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '2fr 1fr auto',
                      gap: '0.5rem',
                      alignItems: 'start',
                    }}
                  >
                    <div>
                      <input
                        type="text"
                        maxLength={120}
                        className={`form-control ${errors[`items.${idx}.name`] ? 'input-error' : ''}`}
                        placeholder="Service / Particular (e.g. OPD Consultation)"
                        value={item.name}
                        onChange={(e) =>
                          handleItemChange(idx, 'name', e.target.value)
                        }
                      />
                      {errors[`items.${idx}.name`] && (
                        <span className="form-error">
                          {errors[`items.${idx}.name`]}
                        </span>
                      )}
                    </div>
                    <div>
                      <input
                        type="number"
                        min={1}
                        max={1000000}
                        step={1}
                        inputMode="numeric"
                        className={`form-control ${errors[`items.${idx}.amount`] ? 'input-error' : ''}`}
                        placeholder="Amount (₹)"
                        value={item.amount}
                        onChange={(e) =>
                          handleItemChange(idx, 'amount', e.target.value)
                        }
                      />
                      {errors[`items.${idx}.amount`] && (
                        <span className="form-error">
                          {errors[`items.${idx}.amount`]}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ color: 'var(--accent-rose)' }}
                      disabled={items.length === 1}
                      onClick={() => handleRemoveLine(idx)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
              {errors.items &&
                !Object.keys(errors).some((k) => k.startsWith('items.')) && (
                  <span className="form-error">{errors.items}</span>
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
                {submitting ? 'Generating...' : 'Generate Tax Invoice'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function ReceptionPortal() {
  const { data, updateAppointmentStatus, createBill } = useHospital();

  const [activeTab, setActiveTab] = useState('appointments'); // 'patients' | 'appointments' | 'beds' | 'billing'
  const [searchQuery, setSearchQuery] = useState('');

  const [showAddPatient, setShowAddPatient] = useState(false);
  const [showBookApt, setShowBookApt] = useState(false);
  const [showGenerateBill, setShowGenerateBill] = useState(false);
  const [selectedBed, setSelectedBed] = useState(null);
  const [viewInvoice, setViewInvoice] = useState(null);

  if (!data) return null;

  const totalPatients = data.patients.length;
  const scheduledCount = data.appointments.filter(
    (a) => a.status === 'Scheduled'
  ).length;
  const checkedInCount = data.appointments.filter(
    (a) => a.status === 'Checked-In'
  ).length;
  const availableBeds = data.beds.filter(
    (b) => b.status === 'Available'
  ).length;
  const pendingBills = data.bills.filter((b) => b.status === 'Pending').length;

  const filteredPatients = data.patients.filter(
    (p) =>
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.bloodGroup.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.phone.includes(searchQuery)
  );

  return (
    <div>
      {/* Banner */}
      <div className="portal-header-banner">
        <div className="banner-left">
          <h2>Front-Desk & Reception Operations</h2>
          <p>
            Patient registration, appointment booking & check-in, ward
            admissions/discharges, and counter billing.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setShowBookApt(true)}
          >
            <Calendar size={16} />
            <span>Book Appointment</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setShowAddPatient(true)}
          >
            <Plus size={16} />
            <span>Register Patient</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setShowGenerateBill(true)}
          >
            <CreditCard size={16} />
            <span>Generate Bill</span>
          </button>
        </div>
      </div>

      {/* Quick Reception Stats */}
      <div className="stats-grid">
        <div className="stat-card">
          <div
            className="stat-icon-wrapper"
            style={{
              background: 'var(--primary-light)',
              color: 'var(--primary)',
            }}
          >
            <Users size={26} />
          </div>
          <div className="stat-info">
            <span className="stat-value">{totalPatients}</span>
            <span className="stat-title">Registered Patients</span>
          </div>
        </div>

        <div className="stat-card">
          <div
            className="stat-icon-wrapper"
            style={{
              background: 'var(--accent-amber-light)',
              color: 'var(--accent-amber)',
            }}
          >
            <Calendar size={26} />
          </div>
          <div className="stat-info">
            <span className="stat-value">{scheduledCount}</span>
            <span className="stat-title">
              Awaiting Check-In ({checkedInCount} Checked-In)
            </span>
          </div>
        </div>

        <div className="stat-card">
          <div
            className="stat-icon-wrapper"
            style={{
              background: 'var(--accent-green-light)',
              color: 'var(--accent-green)',
            }}
          >
            <Bed size={26} />
          </div>
          <div className="stat-info">
            <span className="stat-value">{availableBeds}</span>
            <span className="stat-title">Vacant Beds Ready</span>
          </div>
        </div>

        <div className="stat-card">
          <div
            className="stat-icon-wrapper"
            style={{
              background: 'var(--accent-rose-light)',
              color: 'var(--accent-rose)',
            }}
          >
            <CreditCard size={26} />
          </div>
          <div className="stat-info">
            <span className="stat-value">{pendingBills}</span>
            <span className="stat-title">Pending Invoices</span>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="tabs-nav">
        <button
          type="button"
          className={`tab-btn ${activeTab === 'patients' ? 'active' : ''}`}
          onClick={() => setActiveTab('patients')}
        >
          <Users size={16} />
          <span>Patients ({data.patients.length})</span>
        </button>

        <button
          type="button"
          className={`tab-btn ${activeTab === 'appointments' ? 'active' : ''}`}
          onClick={() => setActiveTab('appointments')}
        >
          <Calendar size={16} />
          <span>Appointments ({data.appointments.length})</span>
        </button>

        <button
          type="button"
          className={`tab-btn ${activeTab === 'beds' ? 'active' : ''}`}
          onClick={() => setActiveTab('beds')}
        >
          <Bed size={16} />
          <span>Beds ({data.beds.length})</span>
        </button>

        <button
          type="button"
          className={`tab-btn ${activeTab === 'billing' ? 'active' : ''}`}
          onClick={() => setActiveTab('billing')}
        >
          <CreditCard size={16} />
          <span>Billing ({data.bills.length})</span>
        </button>
      </div>

      {/* TAB 1: PATIENTS */}
      {activeTab === 'patients' && (
        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '1.5rem',
              gap: '1rem',
            }}
          >
            <div style={{ position: 'relative', width: '320px' }}>
              <Search
                size={16}
                style={{
                  position: 'absolute',
                  left: '12px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)',
                }}
              />
              <input
                type="text"
                className="form-control"
                placeholder="Search patient by name, blood, phone..."
                style={{ paddingLeft: '2.4rem' }}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setShowAddPatient(true)}
            >
              <Plus size={16} />
              <span>Register Patient</span>
            </button>
          </div>

          <div className="table-wrapper">
            <table className="table-custom">
              <thead>
                <tr>
                  <th>Patient Name & ID</th>
                  <th>Age / Gender</th>
                  <th>Blood Group</th>
                  <th>Vitals (BP / Pulse / Sugar)</th>
                  <th>Allergies</th>
                  <th>Admission Status</th>
                  <th>Emergency Contact</th>
                </tr>
              </thead>
              <tbody>
                {filteredPatients.map((pat) => (
                  <tr key={pat.id}>
                    <td>
                      <div
                        style={{ fontWeight: 700, color: 'var(--text-main)' }}
                      >
                        {pat.name}
                      </div>
                      <div
                        style={{ fontSize: '0.74rem', color: 'var(--text-dim)' }}
                      >
                        ID: {pat.id} • {pat.phone}
                      </div>
                    </td>
                    <td>
                      {pat.age} yrs / {pat.gender}
                    </td>
                    <td>
                      <span
                        className="badge badge-occupied"
                        style={{ fontSize: '0.78rem' }}
                      >
                        {pat.bloodGroup}
                      </span>
                    </td>
                    <td>
                      <div style={{ fontSize: '0.8rem' }}>
                        BP: <strong>{pat.vitals?.bp}</strong> | Pulse:{' '}
                        <strong>{pat.vitals?.heartRate}</strong>
                      </div>
                      <div
                        style={{ fontSize: '0.74rem', color: 'var(--text-dim)' }}
                      >
                        Sugar: {pat.vitals?.sugar}
                      </div>
                    </td>
                    <td>
                      <div
                        style={{
                          fontSize: '0.78rem',
                          color: 'var(--accent-amber)',
                        }}
                      >
                        {pat.allergies?.length
                          ? pat.allergies.join(', ')
                          : 'None'}
                      </div>
                    </td>
                    <td>
                      {pat.admitted ? (
                        <span className="badge badge-occupied">
                          Admitted: {pat.admittedWard}
                        </span>
                      ) : (
                        <span className="badge badge-available">
                          Outpatient (OPD)
                        </span>
                      )}
                    </td>
                    <td
                      style={{
                        fontSize: '0.8rem',
                        color: 'var(--text-muted)',
                      }}
                    >
                      {pat.emergencyContact}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: APPOINTMENTS */}
      {activeTab === 'appointments' && (
        <div className="card">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '1.25rem',
            }}
          >
            <h3 style={{ fontSize: '1.15rem', margin: 0 }}>
              OPD Appointments & Patient Check-In Desk
            </h3>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setShowBookApt(true)}
            >
              <Plus size={14} />
              <span>Book Appointment</span>
            </button>
          </div>

          <div className="table-wrapper">
            <table className="table-custom">
              <thead>
                <tr>
                  <th>Token / Patient</th>
                  <th>Specialist Doctor</th>
                  <th>Date & Time</th>
                  <th>Reason</th>
                  <th>Status</th>
                  <th>Front-Desk Action</th>
                </tr>
              </thead>
              <tbody>
                {data.appointments.map((apt) => (
                  <tr key={apt.id}>
                    <td>
                      <div
                        style={{ fontWeight: 700, color: 'var(--text-main)' }}
                      >
                        {apt.patientName}
                      </div>
                      <div
                        style={{
                          fontSize: '0.74rem',
                          color: 'var(--primary)',
                          fontWeight: 600,
                        }}
                      >
                        Token: {apt.tokenNumber}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{apt.doctorName}</div>
                      <div
                        style={{
                          fontSize: '0.74rem',
                          color: 'var(--text-muted)',
                        }}
                      >
                        {apt.department}
                      </div>
                    </td>
                    <td>
                      <div>{apt.date}</div>
                      <div
                        style={{
                          fontSize: '0.74rem',
                          color: 'var(--text-muted)',
                        }}
                      >
                        {apt.timeSlot}
                      </div>
                    </td>
                    <td
                      style={{
                        fontSize: '0.8rem',
                        color: 'var(--text-muted)',
                        maxWidth: '240px',
                      }}
                    >
                      {apt.reason}
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          apt.status === 'Completed'
                            ? 'badge-completed'
                            : apt.status === 'Cancelled'
                              ? 'badge-cancelled'
                              : apt.status === 'Checked-In'
                                ? 'badge-consultation'
                                : 'badge-scheduled'
                        }`}
                      >
                        {apt.status}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.4rem' }}>
                        {apt.status === 'Scheduled' && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() =>
                              updateAppointmentStatus(
                                apt.id,
                                'Checked-In'
                              ).catch(() => {})
                            }
                          >
                            <UserCheck size={13} />
                            <span>Check-In</span>
                          </button>
                        )}
                        {(apt.status === 'Scheduled' ||
                          apt.status === 'Checked-In') && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ color: 'var(--accent-rose)' }}
                            onClick={() =>
                              updateAppointmentStatus(
                                apt.id,
                                'Cancelled'
                              ).catch(() => {})
                            }
                          >
                            Cancel
                          </button>
                        )}
                        {(apt.status === 'Completed' ||
                          apt.status === 'Cancelled') && (
                          <span
                            style={{
                              fontSize: '0.76rem',
                              color: 'var(--text-dim)',
                            }}
                          >
                            Closed
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: BEDS (Admit / Discharge only) */}
      {activeTab === 'beds' && (
        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '1.5rem',
            }}
          >
            <div>
              <h3 style={{ fontSize: '1.2rem', margin: 0 }}>
                Ward Admissions & Discharges
              </h3>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                Admit patients into vacant beds or discharge admitted patients.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <span className="badge badge-available">
                Available ({availableBeds})
              </span>
              <span className="badge badge-occupied">
                Occupied (
                {data.beds.filter((b) => b.status === 'Occupied').length})
              </span>
            </div>
          </div>

          <div className="bed-grid">
            {data.beds.map((bed) => {
              const isMaintenance = bed.status === 'Maintenance';
              return (
                <div
                  key={bed.id}
                  className="bed-card"
                  onClick={() => {
                    if (!isMaintenance) setSelectedBed(bed);
                  }}
                  style={{ cursor: isMaintenance ? 'default' : 'pointer' }}
                >
                  <div className="bed-header">
                    <div className="bed-title">{bed.bedNumber}</div>
                    <span
                      className={`badge ${
                        bed.status === 'Available'
                          ? 'badge-available'
                          : bed.status === 'Occupied'
                            ? 'badge-occupied'
                            : 'badge-maintenance'
                      }`}
                    >
                      {bed.status}
                    </span>
                  </div>

                  <div
                    style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}
                  >
                    <strong>{bed.ward}</strong>
                    <div
                      style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}
                    >
                      {bed.floor} • Type: {bed.type}
                    </div>
                  </div>

                  {bed.status === 'Occupied' ? (
                    <div
                      style={{
                        background: 'var(--bg-surface-elevated)',
                        padding: '0.65rem',
                        borderRadius: 'var(--radius-sm)',
                        fontSize: '0.78rem',
                      }}
                    >
                      <div style={{ color: 'var(--text-dim)' }}>
                        Patient Admitted:
                      </div>
                      <div
                        style={{ fontWeight: 700, color: 'var(--text-main)' }}
                      >
                        {bed.patientName}
                      </div>
                      <div
                        style={{
                          fontSize: '0.72rem',
                          color: 'var(--accent-rose)',
                        }}
                      >
                        Since: {bed.admittedDate}
                      </div>
                    </div>
                  ) : isMaintenance ? (
                    <div
                      style={{
                        background: 'var(--bg-surface-elevated)',
                        padding: '0.65rem',
                        borderRadius: 'var(--radius-sm)',
                        fontSize: '0.78rem',
                        color: 'var(--accent-purple)',
                      }}
                    >
                      Under Sanitization / Maintenance
                    </div>
                  ) : (
                    <div
                      style={{
                        background: 'var(--bg-surface-elevated)',
                        padding: '0.65rem',
                        borderRadius: 'var(--radius-sm)',
                        fontSize: '0.78rem',
                        color: 'var(--accent-green)',
                      }}
                    >
                      Ready for Admission • Daily Rate: ₹{bed.dailyRate}
                    </div>
                  )}

                  {!isMaintenance && (
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'flex-end',
                        marginTop: '0.2rem',
                      }}
                    >
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ width: '100%' }}
                      >
                        {bed.status === 'Occupied'
                          ? 'Discharge Patient'
                          : 'Admit Patient'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: BILLING */}
      {activeTab === 'billing' && (
        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '1.5rem',
            }}
          >
            <div>
              <h3 style={{ fontSize: '1.2rem', margin: 0 }}>
                Counter Billing & Payment Collection
              </h3>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                Generate itemized hospital invoices and record patient payments.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setShowGenerateBill(true)}
            >
              <Plus size={16} />
              <span>Generate Invoice</span>
            </button>
          </div>

          <div className="table-wrapper">
            <table className="table-custom">
              <thead>
                <tr>
                  <th>Invoice No & Date</th>
                  <th>Patient Name</th>
                  <th>Healthcare Line Items</th>
                  <th>Total Amount</th>
                  <th>Status</th>
                  <th>Payment Mode</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.bills.map((bill) => (
                  <tr key={bill.id}>
                    <td>
                      <div
                        style={{ fontWeight: 700, color: 'var(--text-main)' }}
                      >
                        {bill.invoiceNo}
                      </div>
                      <div
                        style={{
                          fontSize: '0.74rem',
                          color: 'var(--text-muted)',
                        }}
                      >
                        {bill.date}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{bill.patientName}</div>
                      <div
                        style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}
                      >
                        ID: {bill.patientId}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontSize: '0.8rem' }}>
                        {bill.items?.map((item, idx) => (
                          <div key={idx}>• {item.name}</div>
                        ))}
                      </div>
                    </td>
                    <td>
                      <div
                        style={{
                          fontSize: '1.05rem',
                          fontWeight: 800,
                          color: 'var(--primary)',
                        }}
                      >
                        ₹{bill.total.toLocaleString()}
                      </div>
                    </td>
                    <td>
                      <span
                        className={`badge ${bill.status === 'Paid' ? 'badge-paid' : 'badge-pending'}`}
                      >
                        {bill.status}
                      </span>
                    </td>
                    <td
                      style={{
                        fontSize: '0.82rem',
                        color: 'var(--text-muted)',
                      }}
                    >
                      {bill.paymentMethod || 'Pending'}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setViewInvoice(bill)}
                      >
                        <Eye size={13} />
                        <span>
                          {bill.status === 'Paid'
                            ? 'Receipt'
                            : 'Collect Payment'}
                        </span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modals */}
      {showAddPatient && (
        <AddPatientModal onClose={() => setShowAddPatient(false)} />
      )}
      {showBookApt && (
        <BookAppointmentModal onClose={() => setShowBookApt(false)} />
      )}
      {showGenerateBill && (
        <GenerateBillModal
          patients={data.patients}
          onCreateBill={createBill}
          onClose={() => setShowGenerateBill(false)}
        />
      )}
      {selectedBed && (
        <BedModal bed={selectedBed} onClose={() => setSelectedBed(null)} />
      )}
      {viewInvoice && (
        <InvoiceModal bill={viewInvoice} onClose={() => setViewInvoice(null)} />
      )}
    </div>
  );
}
