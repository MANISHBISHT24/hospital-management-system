import React, { useState } from 'react';
import { X, Printer, CreditCard, CheckCircle2, ShieldCheck } from 'lucide-react';
import { useHospital } from '../context/HospitalContext';
import { PAYMENT_METHODS } from '../../shared/validation';

export default function InvoiceModal({ bill, onClose, readOnly = false }) {
  const { data, currentRole, payBill } = useHospital();
  const [paying, setPaying] = useState(false);
  const [selectedMethod, setSelectedMethod] = useState(PAYMENT_METHODS[0]);
  const [paymentError, setPaymentError] = useState('');

  const currentBill =
    data?.bills?.find((b) => b.id === bill?.id) || bill;

  if (!currentBill) return null;

  const canSettlePayment =
    !readOnly &&
    (currentRole === 'receptionist' || currentRole === 'patient');

  const handlePrint = () => {
    window.print();
  };

  const handleProcessPayment = async () => {
    setPaymentError('');
    setPaying(true);
    try {
      await payBill(currentBill.id, selectedMethod);
    } catch (err) {
      setPaymentError(err?.message || 'Unable to process payment');
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content print-only-sheet"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '680px' }}
      >
        {/* Header toolbar */}
        <div className="modal-header no-print">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <CreditCard size={20} color="var(--primary)" />
            <h3 style={{ margin: 0 }}>Hospital Tax Invoice</h3>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handlePrint}
            >
              <Printer size={15} />
              <span>Print Bill</span>
            </button>
            <button type="button" className="icon-btn" onClick={onClose}>
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Invoice Body */}
        <div className="modal-body" style={{ padding: '2rem' }}>
          {/* Hospital Info & Invoice Status */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              borderBottom: '1px solid var(--border-subtle)',
              paddingBottom: '1.25rem',
              marginBottom: '1.5rem',
            }}
          >
            <div>
              <h2
                style={{
                  fontSize: '1.4rem',
                  color: 'var(--primary)',
                  fontWeight: 800,
                }}
              >
                PulseCare Super-Speciality Hospital
              </h2>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                GSTIN: 07AAACP1294K1Z8 • Reg No: DL/HOSP/2022/9410
              </p>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-dim)' }}>
                Medical Enclave, New Delhi - 110029
              </p>
            </div>

            <div style={{ textAlign: 'right' }}>
              <span
                className={`badge ${currentBill.status === 'Paid' ? 'badge-paid' : 'badge-pending'}`}
                style={{ fontSize: '0.9rem', padding: '0.35rem 0.9rem' }}
              >
                {currentBill.status === 'Paid'
                  ? '✓ PAID IN FULL'
                  : '⚠ PAYMENT PENDING'}
              </span>
              <div
                style={{
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  color: 'var(--text-main)',
                  marginTop: '0.5rem',
                }}
              >
                {currentBill.invoiceNo}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Date: {currentBill.date}
              </div>
            </div>
          </div>

          {/* Billed To */}
          <div
            style={{
              background: 'var(--bg-surface-elevated)',
              padding: '1rem 1.25rem',
              borderRadius: 'var(--radius-md)',
              marginBottom: '1.5rem',
            }}
          >
            <div
              style={{
                fontSize: '0.74rem',
                textTransform: 'uppercase',
                color: 'var(--text-muted)',
                fontWeight: 700,
              }}
            >
              Billed To (Patient)
            </div>
            <div
              style={{
                fontSize: '1.1rem',
                fontWeight: 800,
                color: 'var(--text-main)',
                marginTop: '0.2rem',
              }}
            >
              {currentBill.patientName}
            </div>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Patient ID: {currentBill.patientId} • Discharge / Inpatient Care
              Account
            </div>
          </div>

          {/* Items breakdown */}
          <div className="table-wrapper" style={{ marginBottom: '1.5rem' }}>
            <table className="table-custom">
              <thead>
                <tr>
                  <th>Particulars / Healthcare Service</th>
                  <th style={{ textAlign: 'right' }}>Amount (INR)</th>
                </tr>
              </thead>
              <tbody>
                {currentBill.items?.map((item, idx) => (
                  <tr key={idx}>
                    <td style={{ color: 'var(--text-main)' }}>{item.name}</td>
                    <td style={{ textAlign: 'right', fontWeight: 700 }}>
                      ₹{item.amount.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0.4rem',
              alignItems: 'flex-end',
              borderTop: '1px solid var(--border-subtle)',
              paddingTop: '1rem',
            }}
          >
            <div
              style={{
                display: 'flex',
                gap: '2rem',
                fontSize: '0.88rem',
                color: 'var(--text-muted)',
              }}
            >
              <span>Subtotal:</span>
              <span style={{ fontWeight: 600, color: 'var(--text-main)' }}>
                ₹{currentBill.subtotal.toLocaleString()}
              </span>
            </div>
            <div
              style={{
                display: 'flex',
                gap: '2rem',
                fontSize: '0.88rem',
                color: 'var(--text-muted)',
              }}
            >
              <span>Hospital Cess & GST (5%):</span>
              <span style={{ fontWeight: 600, color: 'var(--text-main)' }}>
                ₹{currentBill.tax.toLocaleString()}
              </span>
            </div>
            <div
              style={{
                display: 'flex',
                gap: '2rem',
                fontSize: '1.25rem',
                fontWeight: 800,
                color: 'var(--primary)',
                marginTop: '0.3rem',
              }}
            >
              <span>Total Payable:</span>
              <span>₹{currentBill.total.toLocaleString()}</span>
            </div>

            {currentBill.status === 'Paid' && (
              <div
                style={{
                  fontSize: '0.82rem',
                  color: 'var(--accent-green)',
                  fontWeight: 700,
                  marginTop: '0.4rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                }}
              >
                <CheckCircle2 size={16} />
                <span>Paid via {currentBill.paymentMethod}</span>
              </div>
            )}
          </div>

          {/* Payment Section for Pending Bills — hidden in read-only / Admin mode */}
          {canSettlePayment && currentBill.status !== 'Paid' && (
            <div
              className="no-print"
              style={{
                marginTop: '1.5rem',
                padding: '1.2rem',
                background: 'var(--bg-surface-elevated)',
                borderRadius: 'var(--radius-md)',
                border: '1px dashed var(--border-hover)',
              }}
            >
              <div
                style={{
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  marginBottom: '0.65rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                }}
              >
                <ShieldCheck size={16} color="var(--primary)" />
                <span>Settle Bill Online / Counter Simulator</span>
              </div>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '0.75rem',
                  marginBottom: '1rem',
                }}
              >
                {PAYMENT_METHODS.map((method) => (
                  <button
                    key={method}
                    type="button"
                    className={`btn btn-sm ${selectedMethod === method ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setSelectedMethod(method)}
                  >
                    {method}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="btn btn-success"
                style={{ width: '100%' }}
                onClick={handleProcessPayment}
                disabled={paying}
              >
                <CheckCircle2 size={16} />
                <span>
                  {paying
                    ? 'Processing Payment...'
                    : `Complete Payment of ₹${currentBill.total.toLocaleString()}`}
                </span>
              </button>
              {paymentError && (
                <span className="form-error">{paymentError}</span>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="modal-footer no-print">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onClose}
          >
            Close
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handlePrint}
          >
            <Printer size={16} />
            <span>Print Invoice</span>
          </button>
        </div>
      </div>
    </div>
  );
}
