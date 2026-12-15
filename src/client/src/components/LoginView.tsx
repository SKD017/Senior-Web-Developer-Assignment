import { useEffect, useState, type FormEvent } from 'react';
import { LogIn, School } from 'lucide-react';
import { api } from '../api.ts';
import { ApiError, type AuthenticatedUser, type DemoAccount } from '../types.ts';

export function LoginView({
  onLoggedIn,
}: {
  onLoggedIn: (user: AuthenticatedUser) => void;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('Password123!');
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getDemoAccounts()
      .then((res) => setDemoAccounts(res.accounts))
      .catch(() => {
        // non-blocking
      });
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.login(email, password);
      onLoggedIn(res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in');
    } finally {
      setLoading(false);
    }
  }

  async function quickSignIn(accountEmail: string) {
    setEmail(accountEmail);
    setPassword('Password123!');
    setError(null);
    setLoading(true);
    try {
      const res = await api.login(accountEmail, 'Password123!');
      onLoggedIn(res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-layout">
      <section className="card" aria-labelledby="login-heading">
        <div className="brand" style={{ marginBottom: '1rem' }}>
          <div className="brand-icon" aria-hidden="true">
            <School size={20} />
          </div>
          <div>
            <h1 id="login-heading" className="section-title">
              School ERP Sign In
            </h1>
            <p className="brand-sub">Attendance Correction Workflow</p>
          </div>
        </div>

        {error && (
          <div className="alert alert-error" role="alert">
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="form-grid">
          <div className="field">
            <label htmlFor="email-input">Email</label>
            <input
              id="email-input"
              type="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="teacher.oak.5a@schoolerp.test"
              required
              autoComplete="username"
            />
          </div>

          <div className="field">
            <label htmlFor="password-input">Password</label>
            <input
              id="password-input"
              type="password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={loading}>
            <LogIn size={16} aria-hidden="true" />
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
      </section>

      <section className="card" aria-labelledby="demo-accounts-heading">
        <h2 id="demo-accounts-heading" className="section-title" style={{ fontSize: '1.08rem' }}>
          Seeded Sample Accounts
        </h2>
        <p className="section-desc" style={{ marginBottom: '0.9rem' }}>
          Two fictional schools are seeded. Click any account below for instant sign-in (password:{' '}
          <code>Password123!</code>).
        </p>

        <div className="form-grid">
          {demoAccounts.map((acc) => (
            <button
              key={acc.email}
              type="button"
              className="demo-account-btn"
              onClick={() => quickSignIn(acc.email)}
              disabled={loading}
            >
              <div>
                <div style={{ fontWeight: 700 }}>{acc.name}</div>
                <div style={{ fontSize: '0.82rem', color: '#475569' }}>
                  {acc.school} &middot; {acc.classes}
                </div>
                <div style={{ fontSize: '0.78rem', color: '#64748b' }}>{acc.email}</div>
              </div>
              <span className="role-tag">{acc.role}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
