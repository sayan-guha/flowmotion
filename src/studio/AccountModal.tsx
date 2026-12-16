import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { AuthSessionInfo, AuthUser } from '../renderer/auth/types.js';

export interface AccountModalProps {
  user: AuthUser;
  onUserUpdated: (user: AuthUser) => void;
  onClose: () => void;
}

/**
 * Self-service account dialog for updating display name/email, changing password,
 * and revoking active sessions. Uses persistent modal backdrop rules.
 */
export function AccountModal({ user, onUserUpdated, onClose }: AccountModalProps) {
  const [tab, setTab] = useState<'profile' | 'security'>('profile');

  // Profile fields
  const [displayName, setDisplayName] = useState(user.displayName);
  const [email, setEmail] = useState(user.email);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Security / password fields
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Sessions
  const [sessions, setSessions] = useState<AuthSessionInfo[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);

  const loadSessions = useCallback(async () => {
    setLoadingSessions(true);
    try {
      const res = await fetch('/__flowmotion/api/auth/me/sessions');
      if (!res.ok) return;
      const data = (await res.json()) as { sessions?: AuthSessionInfo[] };
      if (Array.isArray(data.sessions)) {
        setSessions(data.sessions);
      }
    } catch {
      // Ignore transient session load error
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  useEffect(() => {
    setDisplayName(user.displayName);
    setEmail(user.email);
  }, [user.displayName, user.email]);

  useEffect(() => {
    if (tab === 'security') {
      void loadSessions();
    }
  }, [tab, loadSessions]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !savingProfile && !savingPassword) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [savingProfile, savingPassword, onClose]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileError(null);
    setProfileNotice(null);
    try {
      const res = await fetch('/__flowmotion/api/auth/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: displayName.trim(),
          email: email.trim(),
        }),
      });
      const data = (await res.json()) as { user?: AuthUser; error?: string };
      if (!res.ok || !data.user) {
        throw new Error(data.error || `Profile update failed (${res.status})`);
      }
      onUserUpdated(data.user);
      setProfileNotice('Profile saved.');
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordNotice(null);
    if (newPassword !== confirmNewPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }
    setSavingPassword(true);
    try {
      const res = await fetch('/__flowmotion/api/auth/me/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Password update failed (${res.status})`);
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPasswordNotice('Password changed. Other sessions were signed out.');
      void loadSessions();
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingPassword(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    try {
      const res = await fetch(
        `/__flowmotion/api/auth/me/sessions/${encodeURIComponent(sessionId)}`,
        { method: 'DELETE' },
      );
      if (res.ok) {
        setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      }
    } catch {
      // Ignore error
    }
  };

  return (
    <div className="fm-modal-backdrop">
      <div
        className="fm-modal-card fm-admin-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Profile & Security"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="fm-text-popup-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontWeight: 700, fontSize: 15, color: 'var(--fm-text)' }}>
              Profile &amp; Security
            </span>
            <span className={`fm-role-badge ${user.role}`}>{user.role}</span>
          </div>
          <button
            type="button"
            className="fm-attach-remove"
            aria-label="Close account modal"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <div className="fm-auth-tabs" role="tablist" aria-label="Account sections">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'profile'}
            className={tab === 'profile' ? 'fm-tab-btn active' : 'fm-tab-btn'}
            onClick={() => setTab('profile')}
          >
            Profile
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'security'}
            className={tab === 'security' ? 'fm-tab-btn active' : 'fm-tab-btn'}
            onClick={() => setTab('security')}
          >
            Security &amp; Sessions
          </button>
        </div>

        {tab === 'profile' ? (
          <form onSubmit={(e) => void handleSaveProfile(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="fm-narration-field">
              <label className="fm-kv-label" htmlFor="fm-acc-username">
                Username
              </label>
              <input
                id="fm-acc-username"
                type="text"
                className="fm-search-input"
                value={user.username}
                disabled
              />
            </div>
            <div className="fm-narration-field">
              <label className="fm-kv-label" htmlFor="fm-acc-display">
                Display Name
              </label>
              <input
                id="fm-acc-display"
                type="text"
                className="fm-search-input"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                disabled={savingProfile}
                required
              />
            </div>
            <div className="fm-narration-field">
              <label className="fm-kv-label" htmlFor="fm-acc-email">
                Email Address
              </label>
              <input
                id="fm-acc-email"
                type="email"
                className="fm-search-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={savingProfile}
                required
              />
            </div>

            {profileError && <div className="fm-error-box">{profileError}</div>}
            {profileNotice && <div className="fm-notice-ok">{profileNotice}</div>}

            <div className="fm-modal-actions">
              <button type="button" className="fm-btn" onClick={onClose}>
                Close
              </button>
              <button type="submit" className="fm-btn-primary" disabled={savingProfile}>
                {savingProfile ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          </form>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <form onSubmit={(e) => void handleChangePassword(e)} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="fm-narration-field">
                <label className="fm-kv-label" htmlFor="fm-acc-cur-pw">
                  Current Password
                </label>
                <input
                  id="fm-acc-cur-pw"
                  type="password"
                  className="fm-search-input"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  disabled={savingPassword}
                  required
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div className="fm-narration-field">
                  <label className="fm-kv-label" htmlFor="fm-acc-new-pw">
                    New Password
                  </label>
                  <input
                    id="fm-acc-new-pw"
                    type="password"
                    className="fm-search-input"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    disabled={savingPassword}
                    required
                  />
                </div>
                <div className="fm-narration-field">
                  <label className="fm-kv-label" htmlFor="fm-acc-confirm-pw">
                    Confirm New Password
                  </label>
                  <input
                    id="fm-acc-confirm-pw"
                    type="password"
                    className="fm-search-input"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    disabled={savingPassword}
                    required
                  />
                </div>
              </div>
              {passwordError && <div className="fm-error-box">{passwordError}</div>}
              {passwordNotice && <div className="fm-notice-ok">{passwordNotice}</div>}
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" className="fm-btn-primary" disabled={savingPassword}>
                  {savingPassword ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>

            <div className="fm-narration-field">
              <span className="fm-kv-label">Active Sessions</span>
              <div className="fm-admin-list" style={{ maxHeight: 180 }}>
                {loadingSessions ? (
                  <div className="fm-comp-sub" style={{ padding: 8 }}>
                    Loading sessions...
                  </div>
                ) : sessions.length === 0 ? (
                  <div className="fm-comp-sub" style={{ padding: 8 }}>
                    No active sessions found.
                  </div>
                ) : (
                  sessions.map((s) => (
                    <div key={s.id} className="fm-admin-row">
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--fm-text)' }}>
                          {s.current ? 'Current Browser Session' : 'Browser Session'}{' '}
                          {s.ipAddress ? `· ${s.ipAddress}` : ''}
                        </div>
                        <div className="fm-comp-sub" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {s.userAgent || 'Unknown client'} · Active{' '}
                          {new Date(s.lastSeenAt).toLocaleString()}
                        </div>
                      </div>
                      {!s.current && (
                        <button
                          type="button"
                          className="fm-btn"
                          onClick={() => void handleRevokeSession(s.id)}
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
