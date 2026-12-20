import React from 'react';
import {
  Activity,
  Sun,
  Moon,
  RotateCcw,
  Bed,
  LogOut,
  UserCheck,
} from 'lucide-react';
import { useHospital } from '../context/HospitalContext';
import { ROLE_LABELS } from '../../shared/validation';

export default function Navbar() {
  const {
    authUser,
    currentRole,
    logout,
    data,
    theme,
    toggleTheme,
    resetData,
  } = useHospital();

  const availableBeds =
    data?.beds?.filter((b) => b.status === 'Available').length || 0;
  const showBedsIndicator =
    currentRole === 'receptionist' || currentRole === 'admin';
  const roleLabel = ROLE_LABELS[currentRole] || currentRole;

  return (
    <header className="navbar">
      <div className="navbar-container">
        {/* Brand */}
        <div className="brand-section" style={{ cursor: 'default' }}>
          <div className="brand-logo-icon">
            <Activity size={24} strokeWidth={2.6} />
          </div>
          <div className="brand-text">
            <h1>PulseCare HMS</h1>
            <p>Smart Hospital Portal</p>
          </div>
        </div>

        {/* Right Actions & Logged-In User Identity */}
        <div className="nav-actions">
          {showBedsIndicator && (
            <div
              title="Live Bed Availability"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.4rem 0.75rem',
                borderRadius: 'var(--radius-full)',
                background: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-subtle)',
                fontSize: '0.78rem',
                fontWeight: 600,
                color:
                  availableBeds > 0
                    ? 'var(--accent-green)'
                    : 'var(--accent-rose)',
              }}
            >
              <Bed size={14} />
              <span>{availableBeds} Beds Vacant</span>
            </div>
          )}

          {authUser && (
            <div
              className="user-profile-badge"
              style={{ padding: '0.38rem 0.85rem', gap: '0.6rem' }}
            >
              <UserCheck size={16} color="var(--primary)" />
              <div className="user-badge-text">
                <span className="user-badge-name">{authUser.name}</span>
                <span className="user-badge-role">{authUser.email}</span>
              </div>
              <span
                className={`badge ${
                  currentRole === 'admin'
                    ? 'badge-maintenance'
                    : currentRole === 'receptionist'
                      ? 'badge-available'
                      : currentRole === 'doctor'
                        ? 'badge-scheduled'
                        : 'badge-consultation'
                }`}
                style={{ marginLeft: '0.25rem' }}
              >
                {roleLabel}
              </span>
            </div>
          )}

          {/* Theme Toggle */}
          <button
            type="button"
            className="icon-btn"
            onClick={toggleTheme}
            title={
              theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'
            }
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>

          {/* Reset Demo Data button — Hospital Admin ONLY */}
          {currentRole === 'admin' && (
            <button
              type="button"
              className="icon-btn"
              onClick={() => {
                if (
                  window.confirm(
                    'Reset all demo hospital records (doctors, appointments, patients, bills) to initial state?'
                  )
                ) {
                  resetData();
                }
              }}
              title="Reset Sample Hospital Data"
            >
              <RotateCcw size={17} />
            </button>
          )}

          {/* Logout button */}
          {authUser && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={logout}
              title="Sign out"
            >
              <LogOut size={15} />
              <span>Logout</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
