import React, { useState } from 'react';
import {
  Activity,
  ShieldCheck,
  ClipboardList,
  Stethoscope,
  User,
  Lock,
  Mail,
  LogIn,
  Sun,
  Moon,
} from 'lucide-react';
import { useHospital } from '../context/HospitalContext';

const DEMO_USERS = [
  {
    roleLabel: 'Hospital Admin',
    subLabel: 'Dr. Arvind Mehra',
    email: 'admin@pulsecare.org',
    password: 'Admin@123',
    icon: ShieldCheck,
    accent: 'var(--accent-purple)',
  },
  {
    roleLabel: 'Receptionist',
    subLabel: 'Neha Kulkarni',
    email: 'reception@pulsecare.org',
    password: 'Reception@123',
    icon: ClipboardList,
    accent: 'var(--accent-teal)',
  },
  {
    roleLabel: 'Doctor',
    subLabel: 'Dr. Priya Sharma',
    email: 'dr.priya@pulsecare.org',
    password: 'Doctor@123',
    icon: Stethoscope,
    accent: 'var(--primary)',
  },
  {
    roleLabel: 'Patient',
    subLabel: 'Rahul Mehta',
    email: 'rahul.mehta@example.com',
    password: 'Patient@123',
    icon: User,
    accent: 'var(--accent-green)',
  },
];

export default function LoginScreen() {
  const { login, theme, toggleTheme } = useHospital();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const performLogin = async (targetEmail, targetPassword) => {
    const cleanEmail = targetEmail.trim();
    const nextErrors = {};
    if (!cleanEmail) nextErrors.email = 'Email address is required';
    if (!targetPassword) nextErrors.password = 'Password is required';
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      await login(cleanEmail, targetPassword);
    } catch (err) {
      setErrors({
        credentials: err?.message || 'Invalid email or password',
        ...(err?.fieldErrors || {}),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    performLogin(email, password);
  };

  const handleDemoLogin = (demo) => {
    setEmail(demo.email);
    setPassword(demo.password);
    performLogin(demo.email, demo.password);
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.5rem',
        position: 'relative',
      }}
    >
      <div style={{ position: 'fixed', top: '1.25rem', right: '1.5rem' }}>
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
      </div>

      <div className="card" style={{ maxWidth: '480px', width: '100%' }}>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            marginBottom: '1.5rem',
          }}
        >
          <div
            className="brand-logo-icon"
            style={{ width: '52px', height: '52px', marginBottom: '0.85rem' }}
          >
            <Activity size={28} strokeWidth={2.6} />
          </div>
          <h1 style={{ fontSize: '1.5rem', marginBottom: '0.25rem' }}>
            PulseCare HMS
          </h1>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Role-Based Hospital Operations & Healthcare Portal
          </p>
        </div>

        {errors.credentials && (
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
              {errors.credentials}
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label className="form-label">Email Address</label>
            <div style={{ position: 'relative' }}>
              <Mail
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
                type="email"
                name="email"
                autoComplete="username"
                style={{ paddingLeft: '2.35rem' }}
                className={`form-control ${errors.email ? 'input-error' : ''}`}
                placeholder="Enter your hospital email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            {errors.email && <span className="form-error">{errors.email}</span>}
          </div>

          <div className="form-group">
            <label className="form-label">Password</label>
            <div style={{ position: 'relative' }}>
              <Lock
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
                type="password"
                name="password"
                autoComplete="current-password"
                style={{ paddingLeft: '2.35rem' }}
                className={`form-control ${errors.password ? 'input-error' : ''}`}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            {errors.password && (
              <span className="form-error">{errors.password}</span>
            )}
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', marginTop: '0.25rem' }}
            disabled={submitting}
          >
            <LogIn size={16} />
            <span>{submitting ? 'Signing In...' : 'Sign In to Portal'}</span>
          </button>
        </form>

        <div
          style={{
            marginTop: '1.5rem',
            paddingTop: '1.25rem',
            borderTop: '1px solid var(--border-subtle)',
          }}
        >
          <div
            style={{
              fontSize: '0.76rem',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              color: 'var(--text-muted)',
              marginBottom: '0.75rem',
              textAlign: 'center',
            }}
          >
            Quick Demo Login (4 Stakeholder Roles)
          </div>

          <div className="grid-2" style={{ gap: '0.65rem' }}>
            {DEMO_USERS.map((demo) => {
              const IconComponent = demo.icon;
              return (
                <button
                  key={demo.roleLabel}
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={submitting}
                  onClick={() => handleDemoLogin(demo)}
                  style={{
                    justifyContent: 'flex-start',
                    padding: '0.6rem 0.75rem',
                    textAlign: 'left',
                  }}
                >
                  <IconComponent
                    size={16}
                    style={{ color: demo.accent, flexShrink: 0 }}
                  />
                  <div style={{ lineHeight: 1.2 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.8rem' }}>
                      {demo.roleLabel}
                    </div>
                    <div
                      style={{
                        fontSize: '0.68rem',
                        color: 'var(--text-muted)',
                      }}
                    >
                      {demo.subLabel}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
