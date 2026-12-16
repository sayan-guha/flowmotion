import { useState } from 'react';
import type { FormEvent } from 'react';
import type { AuthSuccessResponse, AuthUser } from '../renderer/auth/types.js';

export interface AuthGateProps {
  initialized: boolean;
  selfSignupEnabled: boolean;
  onAuthenticated: (res: AuthSuccessResponse) => void;
}

/**
 * Full-screen setup & sign-in gate rendered before Studio when authentication is enabled
 * and no valid user session is active.
 */
export function AuthGate({
  initialized,
  selfSignupEnabled,
  onAuthenticated,
}: AuthGateProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSetup = !initialized;
  const activeTab = isSetup ? 'setup' : selfSignupEnabled ? mode : 'login';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    if ((activeTab === 'setup' || activeTab === 'register') && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      let endpoint = '/__flowmotion/api/auth/login';
      let payload: Record<string, unknown> = {
        identifier: identifier.trim(),
        password,
      };

      if (activeTab === 'setup') {
        endpoint = '/__flowmotion/api/auth/setup';
        payload = {
          displayName: displayName.trim() || username.trim(),
          username: username.trim(),
          email: email.trim(),
          password,
        };
      } else if (activeTab === 'register') {
        endpoint = '/__flowmotion/api/auth/register';
        payload = {
          displayName: displayName.trim() || username.trim(),
          username: username.trim(),
          email: email.trim(),
          password,
        };
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as Partial<AuthSuccessResponse> & { error?: string };
      if (!res.ok || !data.user) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      onAuthenticated({
        user: data.user as AuthUser,
        initialized: data.initialized ?? true,
        selfSignupEnabled: Boolean(data.selfSignupEnabled),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fm-auth-shell">
      <div className="fm-auth-card" role="region" aria-label="Flowmotion Studio Authentication">
        <div className="fm-auth-brand">
          <span className="fm-brand-badge">F</span>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <strong style={{ fontSize: 15, letterSpacing: '-0.02em', color: 'var(--fm-text)' }}>
              Flowmotion Studio
            </strong>
            <span className="fm-comp-sub">
              {isSetup ? 'Initial Admin Setup' : 'Workspace Access'}
            </span>
          </div>
        </div>

        {!isSetup && selfSignupEnabled && (
          <div className="fm-auth-tabs" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={mode === 'login' ? 'fm-tab-btn active' : 'fm-tab-btn'}
              onClick={() => {
                setMode('login');
                setError(null);
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={mode === 'register' ? 'fm-tab-btn active' : 'fm-tab-btn'}
              onClick={() => {
                setMode('register');
                setError(null);
              }}
            >
              Create Account
            </button>
          </div>
        )}

        {isSetup ? (
          <div className="fm-auth-hint">
            Create the initial administrator account to secure Studio. Existing project compositions
            will be linked to this Admin workspace.
          </div>
        ) : (
          <div className="fm-auth-hint">
            {activeTab === 'register'
              ? 'Create a Member account with your own isolated video library, AI chats, and settings.'
              : selfSignupEnabled
                ? 'Sign in with your username or email address.'
                : 'Sign in with your account credentials. Account provisioning is managed by the Studio admin.'}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {activeTab === 'login' ? (
            <div className="fm-narration-field">
              <label className="fm-kv-label" htmlFor="fm-auth-identifier">
                Username or Email
              </label>
              <input
                id="fm-auth-identifier"
                type="text"
                autoComplete="username"
                className="fm-search-input"
                placeholder="admin or you@company.com"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                disabled={submitting}
                required
              />
            </div>
          ) : (
            <>
              <div className="fm-narration-field">
                <label className="fm-kv-label" htmlFor="fm-auth-displayname">
                  Display Name
                </label>
                <input
                  id="fm-auth-displayname"
                  type="text"
                  autoComplete="name"
                  className="fm-search-input"
                  placeholder="Alex Rivera"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  disabled={submitting}
                  required
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div className="fm-narration-field">
                  <label className="fm-kv-label" htmlFor="fm-auth-username">
                    Username
                  </label>
                  <input
                    id="fm-auth-username"
                    type="text"
                    autoComplete="username"
                    className="fm-search-input"
                    placeholder="alex"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    disabled={submitting}
                    required
                  />
                </div>
                <div className="fm-narration-field">
                  <label className="fm-kv-label" htmlFor="fm-auth-email">
                    Email
                  </label>
                  <input
                    id="fm-auth-email"
                    type="email"
                    autoComplete="email"
                    className="fm-search-input"
                    placeholder="alex@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={submitting}
                    required
                  />
                </div>
              </div>
            </>
          )}

          <div className="fm-narration-field">
            <label className="fm-kv-label" htmlFor="fm-auth-password">
              Password
            </label>
            <input
              id="fm-auth-password"
              type="password"
              autoComplete={activeTab === 'login' ? 'current-password' : 'new-password'}
              className="fm-search-input"
              placeholder={activeTab === 'login' ? 'Enter password' : 'Minimum 8 characters'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={submitting}
              required
            />
          </div>

          {(activeTab === 'setup' || activeTab === 'register') && (
            <div className="fm-narration-field">
              <label className="fm-kv-label" htmlFor="fm-auth-confirm">
                Confirm Password
              </label>
              <input
                id="fm-auth-confirm"
                type="password"
                autoComplete="new-password"
                className="fm-search-input"
                placeholder="Re-enter password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={submitting}
                required
              />
            </div>
          )}

          {error && <div className="fm-error-box">{error}</div>}

          <button
            type="submit"
            className="fm-btn-primary"
            disabled={submitting}
            style={{ marginTop: 4, padding: '8px 12px' }}
          >
            {submitting
              ? 'Please wait...'
              : activeTab === 'setup'
                ? 'Create Admin Account'
                : activeTab === 'register'
                  ? 'Create Account'
                  : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}
