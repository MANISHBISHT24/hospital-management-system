import React, { useState } from 'react';
import {
  Users,
  Stethoscope,
  Bed,
  CreditCard,
  Plus,
  Search,
  Eye,
  Clock,
  ShieldCheck,
  RotateCcw,
  Edit3,
  X,
  CheckCircle,
  Wrench,
} from 'lucide-react';
import { useHospital } from '../context/HospitalContext';
import {
  ROLES,
  ROLE_LABELS,
  computeAdminKpis,
  validateUserAccount,
} from '../../shared/validation';
import AddDoctorModal from './AddDoctorModal';
import BedModal from './BedModal';
import InvoiceModal from './InvoiceModal';

function UserAccountModal({
  user = null,
  users = [],
  doctors = [],
  patients = [],
  onSave,
  onClose,
}) {
  const isEdit = Boolean(user);
  const [form, setForm] = useState({
    name: user?.name || '',
    email: user?.email || '',
    role: user?.role || 'receptionist',
    linkedId: user?.linkedId || '',
    password: '',
  });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (field, value) => {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (field === 'role') {
        if (value === 'doctor') {
          next.linkedId = doctors[0]?.id || '';
        } else if (value === 'patient') {
          next.linkedId = patients[0]?.id || '';
        } else {
          next.linkedId = '';
        }
      }
      return next;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const payload = {
      name: form.name.trim(),
      email: form.email.trim(),
      role: form.role,
      linkedId:
        form.role === 'doctor' || form.role === 'patient'
          ? form.linkedId
          : null,
      password: form.password,
    };

    const check = validateUserAccount(payload, {
      isUpdate: isEdit,
      excludeUserId: user?.id || null,
      users,
      doctors,
      patients,
    });
    if (!check.valid) {
      setErrors(check.errors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      await onSave(payload);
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
        style={{ maxWidth: '520px' }}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Users size={20} color="var(--primary)" />
            <h3 style={{ margin: 0 }}>
              {isEdit ? 'Edit User Account' : 'Create Staff / User Account'}
            </h3>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="modal-body">
            <div className="form-group">
              <label className="form-label">Full Name *</label>
              <input
                type="text"
                maxLength={60}
                className={`form-control ${errors.name ? 'input-error' : ''}`}
                placeholder="e.g. Kiran Kulkarni"
                value={form.name}
                onChange={(e) => handleChange('name', e.target.value)}
              />
              {errors.name && <span className="form-error">{errors.name}</span>}
            </div>

            <div className="form-group">
              <label className="form-label">Email Address *</label>
              <input
                type="email"
                maxLength={120}
                className={`form-control ${errors.email ? 'input-error' : ''}`}
                placeholder="e.g. staff@pulsecare.org"
                value={form.email}
                onChange={(e) => handleChange('email', e.target.value)}
              />
              {errors.email && (
                <span className="form-error">{errors.email}</span>
              )}
            </div>

            <div className="grid-2">
              <div className="form-group">
                <label className="form-label">Role *</label>
                <select
                  className={`form-control ${errors.role ? 'input-error' : ''}`}
                  value={form.role}
                  onChange={(e) => handleChange('role', e.target.value)}
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
                {errors.role && (
                  <span className="form-error">{errors.role}</span>
                )}
              </div>

              {(form.role === 'doctor' || form.role === 'patient') && (
                <div className="form-group">
                  <label className="form-label">
                    Linked {form.role === 'doctor' ? 'Doctor' : 'Patient'} *
                  </label>
                  <select
                    className={`form-control ${errors.linkedId ? 'input-error' : ''}`}
                    value={form.linkedId}
                    onChange={(e) => handleChange('linkedId', e.target.value)}
                  >
                    <option value="">-- Select Profile --</option>
                    {(form.role === 'doctor' ? doctors : patients).map(
                      (item) => (
                        <option key={item.id} value={item.id}>
                          {item.name} ({item.id})
                        </option>
                      )
                    )}
                  </select>
                  {errors.linkedId && (
                    <span className="form-error">{errors.linkedId}</span>
                  )}
                </div>
              )}
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">
                {isEdit
                  ? 'New Password (leave blank to keep existing)'
                  : 'Password * (min 6 characters)'}
              </label>
              <input
                type="password"
                maxLength={100}
                className={`form-control ${errors.password ? 'input-error' : ''}`}
                placeholder={
                  isEdit ? 'Leave blank to keep unchanged' : 'Min 6 characters'
                }
                value={form.password}
                onChange={(e) => handleChange('password', e.target.value)}
              />
              {errors.password && (
                <span className="form-error">{errors.password}</span>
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
                  : isEdit
                    ? 'Update User'
                    : 'Create Account'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function AdminPortal() {
  const { data, createUser, updateUser, resetData } = useHospital();

  const [activeTab, setActiveTab] = useState('doctors'); // 'doctors' | 'users' | 'beds' | 'billing' | 'audit'
  const [searchQuery, setSearchQuery] = useState('');

  const [showAddDoctor, setShowAddDoctor] = useState(false);
  const [editingDoctor, setEditingDoctor] = useState(null);
  const [showUserModal, setShowUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [selectedBed, setSelectedBed] = useState(null);
  const [viewInvoice, setViewInvoice] = useState(null);

  if (!data) return null;

  const kpis = data.kpis || computeAdminKpis(data);
  const totalDoctors = data.doctors.length;
  const totalRevenue = data.bills
    .filter((b) => b.status === 'Paid')
    .reduce((sum, b) => sum + b.total, 0);
  const pendingRevenue = data.bills
    .filter((b) => b.status === 'Pending')
    .reduce((sum, b) => sum + b.total, 0);

  const filteredDoctors = data.doctors.filter(
    (d) =>
      d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.department.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const auditEntries = [...(data.auditLog || [])].reverse();
  const filteredAudit = auditEntries.filter(
    (entry) =>
      entry.action.toLowerCase().includes(searchQuery.toLowerCase()) ||
      entry.role.toLowerCase().includes(searchQuery.toLowerCase()) ||
      entry.entity.toLowerCase().includes(searchQuery.toLowerCase()) ||
      String(entry.userId).toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div>
      {/* Banner */}
      <div className="portal-header-banner">
        <div className="banner-left">
          <h2>Hospital Admin Governance & KPI Command</h2>
          <p>
            Operational KPIs, specialist doctor & user governance, bed
            maintenance flags, read-only financial audit, and immutable security
            logs.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setEditingDoctor(null);
              setShowAddDoctor(true);
            }}
          >
            <Plus size={16} />
            <span>New Doctor</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setEditingUser(null);
              setShowUserModal(true);
            }}
          >
            <Plus size={16} />
            <span>New User</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              if (
                window.confirm(
                  'Reset all demo hospital records to initial sample state?'
                )
              ) {
                resetData();
              }
            }}
          >
            <RotateCcw size={16} />
            <span>Reset Demo Data</span>
          </button>
        </div>
      </div>

      {/* Live Timestamp-Driven KPI Stats Grid */}
      <div className="stats-grid">
        <div className="stat-card">
          <div
            className="stat-icon-wrapper"
            style={{
              background: 'var(--accent-rose-light)',
              color: 'var(--accent-rose)',
            }}
          >
            <Bed size={26} />
          </div>
          <div className="stat-info">
            <span className="stat-value">{kpis.bedOccupancyRate}%</span>
            <span className="stat-title">
              Bed Occupancy ({kpis.occupiedBeds}/{kpis.totalBeds})
            </span>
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
            <Clock size={26} />
          </div>
          <div className="stat-info">
            <span className="stat-value">{kpis.avgOpdWaitMinutes} min</span>
            <span className="stat-title">
              Avg OPD Wait ({kpis.opdSampleCount} Completed)
            </span>
          </div>
        </div>

        <div className="stat-card">
          <div
            className="stat-icon-wrapper"
            style={{
              background: 'var(--primary-light)',
              color: 'var(--primary)',
            }}
          >
            <CreditCard size={26} />
          </div>
          <div className="stat-info">
            <span className="stat-value">
              {kpis.avgBillingTurnaroundMinutes} min
            </span>
            <span className="stat-title">
              Billing Turnaround ({kpis.billingSampleCount} Paid)
            </span>
          </div>
        </div>

        <div className="stat-card">
          <div
            className="stat-icon-wrapper"
            style={{
              background: 'var(--accent-teal-light)',
              color: 'var(--accent-teal)',
            }}
          >
            <Stethoscope size={26} />
          </div>
          <div className="stat-info">
            <span className="stat-value">{totalDoctors}</span>
            <span className="stat-title">Consultant Doctors</span>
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
            <CreditCard size={26} />
          </div>
          <div className="stat-info">
            <span className="stat-value">
              ₹{totalRevenue.toLocaleString()}
            </span>
            <span className="stat-title">
              Revenue (Pending: ₹{pendingRevenue.toLocaleString()})
            </span>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="tabs-nav">
        <button
          type="button"
          className={`tab-btn ${activeTab === 'doctors' ? 'active' : ''}`}
          onClick={() => {
            setSearchQuery('');
            setActiveTab('doctors');
          }}
        >
          <Stethoscope size={16} />
          <span>Doctors Roster ({data.doctors.length})</span>
        </button>

        <button
          type="button"
          className={`tab-btn ${activeTab === 'users' ? 'active' : ''}`}
          onClick={() => {
            setSearchQuery('');
            setActiveTab('users');
          }}
        >
          <Users size={16} />
          <span>Users & Access ({data.users?.length || 0})</span>
        </button>

        <button
          type="button"
          className={`tab-btn ${activeTab === 'beds' ? 'active' : ''}`}
          onClick={() => {
            setSearchQuery('');
            setActiveTab('beds');
          }}
        >
          <Wrench size={16} />
          <span>Bed Maintenance ({data.beds.length})</span>
        </button>

        <button
          type="button"
          className={`tab-btn ${activeTab === 'billing' ? 'active' : ''}`}
          onClick={() => {
            setSearchQuery('');
            setActiveTab('billing');
          }}
        >
          <CreditCard size={16} />
          <span>Billing Ledger (Read-Only)</span>
        </button>

        <button
          type="button"
          className={`tab-btn ${activeTab === 'audit' ? 'active' : ''}`}
          onClick={() => {
            setSearchQuery('');
            setActiveTab('audit');
          }}
        >
          <ShieldCheck size={16} />
          <span>Audit Log ({data.auditLog?.length || 0})</span>
        </button>
      </div>

      {/* TAB 1: DOCTORS ROSTER */}
      {activeTab === 'doctors' && (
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
            <div style={{ position: 'relative', width: '300px' }}>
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
                placeholder="Search doctors by name or dept..."
                style={{ paddingLeft: '2.4rem' }}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setEditingDoctor(null);
                setShowAddDoctor(true);
              }}
            >
              <Plus size={16} />
              <span>Register Doctor</span>
            </button>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
              gap: '1.5rem',
            }}
          >
            {filteredDoctors.map((doc) => (
              <div
                key={doc.id}
                className="card"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '1rem',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: '0.75rem',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      gap: '1rem',
                      alignItems: 'center',
                    }}
                  >
                    <img
                      src={doc.avatar}
                      alt={doc.name}
                      style={{
                        width: '64px',
                        height: '64px',
                        borderRadius: 'var(--radius-md)',
                        objectFit: 'cover',
                        border: '2px solid var(--primary)',
                      }}
                    />
                    <div>
                      <h4 style={{ fontSize: '1.1rem', margin: 0 }}>
                        {doc.name}
                      </h4>
                      <div
                        style={{
                          fontSize: '0.82rem',
                          color: 'var(--primary)',
                          fontWeight: 600,
                        }}
                      >
                        {doc.department}
                      </div>
                      <div
                        style={{
                          fontSize: '0.74rem',
                          color: 'var(--text-muted)',
                        }}
                      >
                        {doc.specialty}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setEditingDoctor(doc);
                      setShowAddDoctor(true);
                    }}
                    title="Edit Doctor"
                  >
                    <Edit3 size={13} />
                    <span>Edit</span>
                  </button>
                </div>

                <div
                  style={{
                    background: 'var(--bg-surface-elevated)',
                    padding: '0.75rem',
                    borderRadius: 'var(--radius-sm)',
                    fontSize: '0.8rem',
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '0.5rem',
                  }}
                >
                  <div>
                    <span style={{ color: 'var(--text-dim)' }}>
                      Qualification:
                    </span>
                    <div style={{ fontWeight: 600 }}>{doc.qualification}</div>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-dim)' }}>
                      Experience:
                    </span>
                    <div style={{ fontWeight: 600 }}>{doc.experience}</div>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-dim)' }}>OPD Fee:</span>
                    <div
                      style={{
                        fontWeight: 700,
                        color: 'var(--accent-green)',
                      }}
                    >
                      ₹{doc.fee}
                    </div>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-dim)' }}>Room:</span>
                    <div style={{ fontWeight: 600 }}>{doc.room}</div>
                  </div>
                </div>

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: '0.78rem',
                    color: 'var(--text-muted)',
                  }}
                >
                  <span>Timings: {doc.timing}</span>
                  <span className="badge badge-available">★ {doc.rating}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: USERS & ACCESS */}
      {activeTab === 'users' && (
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
                Hospital Portal Users & Role Assignments
              </h3>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                Manage authentication accounts across Hospital Admin,
                Receptionist, Doctor, and Patient stakeholders.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setEditingUser(null);
                setShowUserModal(true);
              }}
            >
              <Plus size={16} />
              <span>Add User Account</span>
            </button>
          </div>

          <div className="table-wrapper">
            <table className="table-custom">
              <thead>
                <tr>
                  <th>User Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Linked Record</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {(data.users || []).map((u) => (
                  <tr key={u.id}>
                    <td style={{ fontWeight: 700 }}>{u.name}</td>
                    <td style={{ color: 'var(--text-muted)' }}>{u.email}</td>
                    <td>
                      <span
                        className={`badge ${
                          u.role === 'admin'
                            ? 'badge-maintenance'
                            : u.role === 'receptionist'
                              ? 'badge-available'
                              : u.role === 'doctor'
                                ? 'badge-scheduled'
                                : 'badge-consultation'
                        }`}
                      >
                        {ROLE_LABELS[u.role] || u.role}
                      </span>
                    </td>
                    <td
                      style={{
                        fontSize: '0.8rem',
                        color: 'var(--text-dim)',
                      }}
                    >
                      {u.linkedId || '—'}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          setEditingUser(u);
                          setShowUserModal(true);
                        }}
                      >
                        <Edit3 size={13} />
                        <span>Edit</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: BED MAINTENANCE (Admin can toggle Available <-> Maintenance only) */}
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
                Ward Maintenance & Sanitization Control
              </h3>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                Flag vacant beds for sanitization/maintenance or return them to
                service. Patient admissions are handled by Reception.
              </p>
            </div>
          </div>

          <div className="bed-grid">
            {data.beds.map((bed) => {
              const isOccupied = bed.status === 'Occupied';
              return (
                <div
                  key={bed.id}
                  className="bed-card"
                  onClick={() => {
                    if (!isOccupied) setSelectedBed(bed);
                  }}
                  style={{ cursor: isOccupied ? 'default' : 'pointer' }}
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

                  {isOccupied ? (
                    <div
                      style={{
                        background: 'var(--bg-surface-elevated)',
                        padding: '0.65rem',
                        borderRadius: 'var(--radius-sm)',
                        fontSize: '0.78rem',
                      }}
                    >
                      <div style={{ color: 'var(--text-dim)' }}>
                        Occupied (Reception Managed):
                      </div>
                      <div
                        style={{ fontWeight: 700, color: 'var(--text-main)' }}
                      >
                        {bed.patientName}
                      </div>
                    </div>
                  ) : (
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
                        {bed.status === 'Maintenance'
                          ? 'Mark Available'
                          : 'Flag Maintenance'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: READ-ONLY BILLING LEDGER */}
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
                Hospital Billing & Revenue Ledger
              </h3>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                Read-only financial audit of generated invoices, turnaround
                timestamps, and payment records.
              </p>
            </div>
            <span className="badge badge-scheduled">Read-Only Audit Mode</span>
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
                  <th>Audit View</th>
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
                        <span>View Invoice</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: APPEND-ONLY AUDIT LOG */}
      {activeTab === 'audit' && (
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
            <div>
              <h3 style={{ fontSize: '1.2rem', margin: 0 }}>
                Immutable Security & Operations Audit Log
              </h3>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                Append-only record of every create and update operation across
                all roles.
              </p>
            </div>
            <div style={{ position: 'relative', width: '300px' }}>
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
                placeholder="Filter by action, role, entity..."
                style={{ paddingLeft: '2.4rem' }}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          <div className="table-wrapper">
            <table className="table-custom">
              <thead>
                <tr>
                  <th>Timestamp (ISO)</th>
                  <th>Actor Role</th>
                  <th>User ID</th>
                  <th>Action</th>
                  <th>Entity</th>
                  <th>Entity ID</th>
                </tr>
              </thead>
              <tbody>
                {filteredAudit.map((entry) => (
                  <tr key={entry.id}>
                    <td
                      style={{
                        fontFamily: 'monospace',
                        fontSize: '0.78rem',
                        color: 'var(--text-muted)',
                      }}
                    >
                      {entry.time}
                    </td>
                    <td>
                      <span className="badge badge-scheduled">
                        {ROLE_LABELS[entry.role] || entry.role}
                      </span>
                    </td>
                    <td
                      style={{
                        fontFamily: 'monospace',
                        fontSize: '0.78rem',
                      }}
                    >
                      {entry.userId}
                    </td>
                    <td style={{ fontWeight: 700, color: 'var(--primary)' }}>
                      {entry.action}
                    </td>
                    <td style={{ textTransform: 'capitalize' }}>
                      {entry.entity}
                    </td>
                    <td
                      style={{
                        fontFamily: 'monospace',
                        fontSize: '0.78rem',
                        color: 'var(--text-dim)',
                      }}
                    >
                      {entry.entityId}
                    </td>
                  </tr>
                ))}
                {filteredAudit.length === 0 && (
                  <tr>
                    <td
                      colSpan="6"
                      style={{
                        textAlign: 'center',
                        padding: '2rem',
                        color: 'var(--text-muted)',
                      }}
                    >
                      No audit entries match your filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modals */}
      {showAddDoctor && (
        <AddDoctorModal
          doctor={editingDoctor}
          onClose={() => {
            setShowAddDoctor(false);
            setEditingDoctor(null);
          }}
        />
      )}
      {showUserModal && (
        <UserAccountModal
          user={editingUser}
          users={data.users || []}
          doctors={data.doctors || []}
          patients={data.patients || []}
          onSave={(payload) =>
            editingUser
              ? updateUser(editingUser.id, payload)
              : createUser(payload)
          }
          onClose={() => {
            setShowUserModal(false);
            setEditingUser(null);
          }}
        />
      )}
      {selectedBed && (
        <BedModal bed={selectedBed} onClose={() => setSelectedBed(null)} />
      )}
      {viewInvoice && (
        <InvoiceModal
          bill={viewInvoice}
          readOnly
          onClose={() => setViewInvoice(null)}
        />
      )}
    </div>
  );
}
