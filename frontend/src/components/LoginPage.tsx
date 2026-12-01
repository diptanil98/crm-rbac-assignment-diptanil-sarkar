import { useState } from 'react';
import { Button, Alert } from './ui';

const demoAccounts = [
  { organization: 'ABC Technologies', role: 'Owner', email: 'ava.owner@abc-technologies.example.com', password: 'Ava-Owner-CRM-26!' },
  { organization: 'ABC Technologies', role: 'Member', email: 'noah.member@abc-technologies.example.com', password: 'Noah-Member-CRM-26!' },
  { organization: 'ABC Technologies', role: 'Member', email: 'mia.member@abc-technologies.example.com', password: 'Mia-Member-CRM-26!' },
  { organization: 'ABC Technologies', role: 'Member', email: 'kabir.member@abc-technologies.example.com', password: 'Kabir-Member-CRM-26!' },
  { organization: 'XYZ Solutions', role: 'Owner', email: 'oliver.owner@xyz-solutions.example.com', password: 'Oliver-Owner-CRM-26!' },
  { organization: 'XYZ Solutions', role: 'Member', email: 'ella.member@xyz-solutions.example.com', password: 'Ella-Member-CRM-26!' },
];

export function LoginPage({ onLogin, notice }: { onLogin: (email: string, password: string) => Promise<void>; notice?: string }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      await onLogin(email, password);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not sign in. Try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-page">
      <div className="login-container">
        <div className="login-brand">
          <span className="brand-mark">L</span>
          <span>LeadZam CRM</span>
        </div>

        <section className="login-card">
          <div className="login-card-heading">
            <h1>Sign in to your workspace</h1>
            <p>Access your organisation’s leads and permission settings.</p>
          </div>

          {notice && <Alert tone="info">{notice}</Alert>}
          {error && <Alert>{error}</Alert>}

          <form className="form-stack" onSubmit={submit}>
            <label className="field">
              <span>Email address</span>
              <input
                type="email"
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@company.com"
                required
              />
            </label>
            <label className="field">
              <span>Password</span>
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Enter your password"
                required
              />
            </label>
            <Button type="submit" className="full-width" disabled={loading}>
              {loading ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>

          <details className="demo-accounts">
            <summary>Demo accounts</summary>
            <div className="demo-account-list">
              {demoAccounts.map((account) => (
                <button
                  key={account.email}
                  type="button"
                  className="demo-account"
                  onClick={() => {
                    setEmail(account.email);
                    setPassword(account.password);
                    setError('');
                  }}
                >
                  <span>
                    <strong>
                      {account.organization} · {account.role}
                    </strong>
                    <small>{account.email}</small>
                  </span>
                  <span className="demo-use">Fill</span>
                </button>
              ))}
            </div>
          </details>
        </section>

        <p className="login-security">
          Permissions and organisation membership are verified on every request.
        </p>
      </div>
    </main>
  );
}
