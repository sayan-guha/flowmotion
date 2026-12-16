import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type {
  AdminUserSummary,
  AuditLogEntry,
  AuthUser,
  DeletedUserVideoDisposition,
  UserRole,
  UserStatus,
} from '../renderer/auth/types.js';

export interface UserManagementModalProps {
  currentUser: AuthUser;
  initialSelfSignupEnabled: boolean;
  onSelfSignupChanged: (enabled: boolean) => void;
  onVideosMutated: () => void;
  onClose: () => void;
}

/**
 * Admin-only modal for managing Studio users (create, role/status toggle, password reset,
 * user deletion with explicit video disposition), toggling Member self-signup, and inspecting
 * chronological audit logs. Single scroll owner per tab, zero nested scrollbars.
 */
export function UserManagementModal({
  currentUser,
  initialSelfSignupEnabled,
  onSelfSignupChanged,
  onVideosMutated,
  onClose,
}: UserManagementModalProps) {
  const [tab, setTab] = useState<'users' | 'create' | 'audit'>('users');

  // Users tab state
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [selfSignupEnabled, setSelfSignupEnabled] = useState(initialSelfSignupEnabled);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | UserStatus>('all');
  const [usersError, setUsersError] = useState<string | null>(null);
  const [usersNotice, setUsersNotice] = useState<string | null>(null);

  // Inline password reset & delete confirmation
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState('');
  const [deleteTargetUser, setDeleteTargetUser] = useState<AdminUserSummary | null>(null);
  const [deleteDisposition, setDeleteDisposition] =
    useState<DeletedUserVideoDisposition>('reassign_to_admin');
  const [busyAction, setBusyAction] = useState(false);

  // Create user tab state
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('member');
  const [newPassword, setNewPassword] = useState('');
  const [creatingUser, setCreatingUser] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createNotice, setCreateNotice] = useState<string | null>(null);

  // Audit log tab state
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [auditQuery, setAuditQuery] = useState('');
  const [auditActionFilter, setAuditActionFilter] = useState('all');

  const fetchUsers = useCallback(async () => {
    setLoadingUsers(true);
    setUsersError(null);
    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      if (roleFilter !== 'all') params.set('role', roleFilter);
      if (statusFilter !== 'all') params.set('status', statusFilter);
      const res = await fetch(`/__flowmotion/api/auth/admin/users?${params.toString()}`);
      const data = (await res.json()) as {
        users?: AdminUserSummary[];
        selfSignupEnabled?: boolean;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || `Failed to load users (${res.status})`);
      }
      setUsers(Array.isArray(data.users) ? data.users : []);
      if (typeof data.selfSignupEnabled === 'boolean') {
        setSelfSignupEnabled(data.selfSignupEnabled);
      }
    } catch (err) {
      setUsersError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingUsers(false);
    }
  }, [searchQuery, roleFilter, statusFilter]);

  const fetchAuditLogs = useCallback(async () => {
    setLoadingAudit(true);
    try {
      const params = new URLSearchParams();
      params.set('limit', '100');
      if (auditActionFilter !== 'all') params.set('action', auditActionFilter);
      if (auditQuery.trim()) params.set('q', auditQuery.trim());
      const res = await fetch(`/__flowmotion/api/auth/admin/audit-logs?${params.toString()}`);
      if (!res.ok) return;
      const data = (await res.json()) as { logs?: AuditLogEntry[] };
      setAuditLogs(Array.isArray(data.logs) ? data.logs : []);
    } catch {
      // Ignore transient error
    } finally {
      setLoadingAudit(false);
    }
  }, [auditActionFilter, auditQuery]);

  useEffect(() => {
    if (tab === 'users') {
      void fetchUsers();
    } else if (tab === 'audit') {
      void fetchAuditLogs();
    }
  }, [tab, fetchUsers, fetchAuditLogs]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busyAction && !creatingUser) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busyAction, creatingUser, onClose]);

  const handleToggleSelfSignup = async (next: boolean) => {
    setUsersError(null);
    setUsersNotice(null);
    try {
      const res = await fetch('/__flowmotion/api/auth/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ selfSignupEnabled: next }),
      });
      const data = (await res.json()) as { selfSignupEnabled?: boolean; error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Failed to update settings (${res.status})`);
      }
      const resolved = Boolean(data.selfSignupEnabled);
      setSelfSignupEnabled(resolved);
      onSelfSignupChanged(resolved);
      setUsersNotice(
        resolved ? 'Member self-signup enabled.' : 'Member self-signup disabled.',
      );
    } catch (err) {
      setUsersError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleUpdateUser = async (
    userId: string,
    patch: { role?: UserRole; status?: UserStatus },
  ) => {
    setBusyAction(true);
    setUsersError(null);
    setUsersNotice(null);
    try {
      const res = await fetch(`/__flowmotion/api/auth/admin/users/${encodeURIComponent(userId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = (await res.json()) as { user?: AdminUserSummary; error?: string };
      if (!res.ok || !data.user) {
        throw new Error(data.error || `Failed to update user (${res.status})`);
      }
      setUsers((prev) => prev.map((u) => (u.id === userId ? data.user! : u)));
      setUsersNotice(`Updated "${data.user.username}".`);
    } catch (err) {
      setUsersError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetTargetId) return;
    setBusyAction(true);
    setUsersError(null);
    setUsersNotice(null);
    try {
      const res = await fetch(
        `/__flowmotion/api/auth/admin/users/${encodeURIComponent(resetTargetId)}/reset-password`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ newPassword: resetPasswordValue }),
        },
      );
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Failed to reset password (${res.status})`);
      }
      setResetTargetId(null);
      setResetPasswordValue('');
      setUsersNotice('Password reset and user sessions revoked.');
    } catch (err) {
      setUsersError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!deleteTargetUser) return;
    setBusyAction(true);
    setUsersError(null);
    setUsersNotice(null);
    try {
      const res = await fetch(
        `/__flowmotion/api/auth/admin/users/${encodeURIComponent(deleteTargetUser.id)}`,
        {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ videoDisposition: deleteDisposition }),
        },
      );
      const data = (await res.json()) as { deletedUsername?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Failed to delete user (${res.status})`);
      }
      setUsers((prev) => prev.filter((u) => u.id !== deleteTargetUser.id));
      setDeleteTargetUser(null);
      onVideosMutated();
      setUsersNotice(`Deleted "${data.deletedUsername ?? 'user'}".`);
    } catch (err) {
      setUsersError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    setCreatingUser(true);
    setCreateError(null);
    setCreateNotice(null);
    try {
      const res = await fetch('/__flowmotion/api/auth/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: newDisplayName.trim() || newUsername.trim(),
          username: newUsername.trim(),
          email: newEmail.trim(),
          role: newRole,
          password: newPassword,
        }),
      });
      const data = (await res.json()) as { user?: AdminUserSummary; error?: string };
      if (!res.ok || !data.user) {
        throw new Error(data.error || `Failed to create user (${res.status})`);
      }
      setCreateNotice(`Created ${data.user.role} "${data.user.username}".`);
      setNewDisplayName('');
      setNewUsername('');
      setNewEmail('');
      setNewPassword('');
      setNewRole('member');
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : String(err));
    } finally {
      setCreatingUser(false);
    }
  };

  return (
    <div className="fm-modal-backdrop">
      <div
        className="fm-modal-card fm-admin-modal fm-admin-modal-wide"
        role="dialog"
        aria-modal="true"
        aria-label="User Management"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="fm-text-popup-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontWeight: 700, fontSize: 15, color: 'var(--fm-text)' }}>
              User Management
            </span>
            <span className="fm-meta-pill">
              {users.length} {users.length === 1 ? 'user' : 'users'}
            </span>
          </div>
          <button
            type="button"
            className="fm-attach-remove"
            aria-label="Close user management"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <div className="fm-auth-tabs" role="tablist" aria-label="User management sections">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'users'}
            className={tab === 'users' ? 'fm-tab-btn active' : 'fm-tab-btn'}
            onClick={() => setTab('users')}
          >
            Users
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'create'}
            className={tab === 'create' ? 'fm-tab-btn active' : 'fm-tab-btn'}
            onClick={() => setTab('create')}
          >
            Create User
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'audit'}
            className={tab === 'audit' ? 'fm-tab-btn active' : 'fm-tab-btn'}
            onClick={() => setTab('audit')}
          >
            Audit Log
          </button>
        </div>

        {tab === 'users' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 }}>
            <div className="fm-admin-controls">
              <input
                type="text"
                className="fm-search-input"
                placeholder="Search users by name, username, or email..."
                aria-label="Search users"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ flex: 1, minWidth: 180 }}
              />
              <select
                className="fm-select"
                aria-label="Filter users by role"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRole)}
              >
                <option value="all">All roles</option>
                <option value="admin">Admin</option>
                <option value="member">Member</option>
              </select>
              <select
                className="fm-select"
                aria-label="Filter users by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | UserStatus)}
              >
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="disabled">Disabled</option>
              </select>
              <label className="fm-admin-signup-toggle">
                <input
                  type="checkbox"
                  checked={selfSignupEnabled}
                  onChange={(e) => void handleToggleSelfSignup(e.target.checked)}
                />
                <span>Allow self-signup</span>
              </label>
            </div>

            {usersError && <div className="fm-error-box">{usersError}</div>}
            {usersNotice && <div className="fm-notice-ok">{usersNotice}</div>}

            {resetTargetId && (
              <form className="fm-inline-banner" onSubmit={(e) => void handleConfirmResetPassword(e)}>
                <input
                  type="password"
                  className="fm-search-input"
                  aria-label="New password for user"
                  placeholder="Enter new password (min 8 chars)"
                  value={resetPasswordValue}
                  onChange={(e) => setResetPasswordValue(e.target.value)}
                  disabled={busyAction}
                  required
                  style={{ flex: 1 }}
                />
                <button type="submit" className="fm-btn-primary" disabled={busyAction}>
                  Set Password
                </button>
                <button
                  type="button"
                  className="fm-btn"
                  disabled={busyAction}
                  onClick={() => {
                    setResetTargetId(null);
                    setResetPasswordValue('');
                  }}
                >
                  Cancel
                </button>
              </form>
            )}

            {deleteTargetUser && (
              <div className="fm-inline-banner" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
                <div style={{ fontSize: 12, color: 'var(--fm-text)' }}>
                  Delete account <strong>{deleteTargetUser.username}</strong> ({deleteTargetUser.videoCount}{' '}
                  {deleteTargetUser.videoCount === 1 ? 'video' : 'videos'})?
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <select
                    className="fm-select"
                    aria-label="Deleted user video disposition"
                    value={deleteDisposition}
                    onChange={(e) =>
                      setDeleteDisposition(e.target.value as DeletedUserVideoDisposition)
                    }
                    disabled={busyAction}
                  >
                    <option value="reassign_to_admin">Reassign videos to me</option>
                    <option value="delete">Delete user&apos;s videos from project</option>
                  </select>
                  <button
                    type="button"
                    className="fm-btn-danger"
                    disabled={busyAction}
                    onClick={() => void handleConfirmDeleteUser()}
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    className="fm-btn"
                    disabled={busyAction}
                    onClick={() => setDeleteTargetUser(null)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            <div className="fm-admin-list">
              {loadingUsers ? (
                <div className="fm-comp-sub" style={{ padding: 12 }}>
                  Loading users...
                </div>
              ) : users.length === 0 ? (
                <div className="fm-comp-sub" style={{ padding: 12 }}>
                  No matching users found.
                </div>
              ) : (
                users.map((u) => {
                  const isSelf = u.id === currentUser.id;
                  return (
                    <div key={u.id} className="fm-admin-row">
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: 12.5, color: 'var(--fm-text)' }}>
                            {u.displayName}
                          </strong>
                          <span className="fm-comp-sub">@{u.username}</span>
                          <span className={`fm-role-badge ${u.role}`}>{u.role}</span>
                          <span className={`fm-status-badge ${u.status}`}>{u.status}</span>
                          {isSelf && <span className="fm-comp-sub">(you)</span>}
                        </div>
                        <div className="fm-comp-sub">
                          {u.email} · {u.videoCount} {u.videoCount === 1 ? 'video' : 'videos'} ·{' '}
                          {u.lastLoginAt
                            ? `Last login ${new Date(u.lastLoginAt).toLocaleDateString()}`
                            : 'Never signed in'}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="fm-btn"
                          disabled={busyAction}
                          onClick={() =>
                            void handleUpdateUser(u.id, {
                              role: u.role === 'admin' ? 'member' : 'admin',
                            })
                          }
                        >
                          {u.role === 'admin' ? 'Make Member' : 'Make Admin'}
                        </button>
                        <button
                          type="button"
                          className="fm-btn"
                          disabled={busyAction}
                          onClick={() =>
                            void handleUpdateUser(u.id, {
                              status: u.status === 'active' ? 'disabled' : 'active',
                            })
                          }
                        >
                          {u.status === 'active' ? 'Disable' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          className="fm-btn"
                          disabled={busyAction}
                          onClick={() => {
                            setResetTargetId(u.id);
                            setResetPasswordValue('');
                            setDeleteTargetUser(null);
                          }}
                        >
                          Reset PW
                        </button>
                        {!isSelf && (
                          <button
                            type="button"
                            className="fm-btn-danger"
                            disabled={busyAction}
                            onClick={() => {
                              setDeleteTargetUser(u);
                              setResetTargetId(null);
                            }}
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {tab === 'create' && (
          <form onSubmit={(e) => void handleCreateUser(e)} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div className="fm-narration-field">
                <label className="fm-kv-label" htmlFor="fm-create-display">
                  Display Name
                </label>
                <input
                  id="fm-create-display"
                  type="text"
                  className="fm-search-input"
                  placeholder="Alice Chen"
                  value={newDisplayName}
                  onChange={(e) => setNewDisplayName(e.target.value)}
                  disabled={creatingUser}
                  required
                />
              </div>
              <div className="fm-narration-field">
                <label className="fm-kv-label" htmlFor="fm-create-username">
                  Username
                </label>
                <input
                  id="fm-create-username"
                  type="text"
                  className="fm-search-input"
                  placeholder="alice"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  disabled={creatingUser}
                  required
                />
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 8 }}>
              <div className="fm-narration-field">
                <label className="fm-kv-label" htmlFor="fm-create-email">
                  Email Address
                </label>
                <input
                  id="fm-create-email"
                  type="email"
                  className="fm-search-input"
                  placeholder="alice@example.com"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  disabled={creatingUser}
                  required
                />
              </div>
              <div className="fm-narration-field">
                <label className="fm-kv-label" htmlFor="fm-create-role">
                  Role
                </label>
                <select
                  id="fm-create-role"
                  className="fm-select"
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as UserRole)}
                  disabled={creatingUser}
                >
                  <option value="member">Member</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            </div>
            <div className="fm-narration-field">
              <label className="fm-kv-label" htmlFor="fm-create-password">
                Initial Password
              </label>
              <input
                id="fm-create-password"
                type="password"
                className="fm-search-input"
                placeholder="Minimum 8 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                disabled={creatingUser}
                required
              />
            </div>

            {createError && <div className="fm-error-box">{createError}</div>}
            {createNotice && <div className="fm-notice-ok">{createNotice}</div>}

            <div className="fm-modal-actions">
              <button type="button" className="fm-btn" onClick={() => setTab('users')}>
                Back to Users
              </button>
              <button type="submit" className="fm-btn-primary" disabled={creatingUser}>
                {creatingUser ? 'Creating...' : 'Create User'}
              </button>
            </div>
          </form>
        )}

        {tab === 'audit' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 }}>
            <div className="fm-admin-controls">
              <input
                type="text"
                className="fm-search-input"
                aria-label="Filter audit log"
                placeholder="Search actor, action, or target..."
                value={auditQuery}
                onChange={(e) => setAuditQuery(e.target.value)}
                style={{ flex: 1 }}
              />
              <select
                className="fm-select"
                aria-label="Filter audit action"
                value={auditActionFilter}
                onChange={(e) => setAuditActionFilter(e.target.value)}
              >
                <option value="all">All events</option>
                <option value="auth.setup_admin">auth.setup_admin</option>
                <option value="auth.login">auth.login</option>
                <option value="auth.login_failed">auth.login_failed</option>
                <option value="auth.logout">auth.logout</option>
                <option value="auth.register">auth.register</option>
                <option value="user.create">user.create</option>
                <option value="user.update">user.update</option>
                <option value="user.disable">user.disable</option>
                <option value="user.delete">user.delete</option>
                <option value="settings.update">settings.update</option>
                <option value="video.create">video.create</option>
                <option value="video.delete">video.delete</option>
                <option value="video.export">video.export</option>
              </select>
              <button type="button" className="fm-btn" onClick={() => void fetchAuditLogs()}>
                Refresh
              </button>
            </div>

            <div className="fm-audit-list">
              {loadingAudit ? (
                <div className="fm-comp-sub" style={{ padding: 12 }}>
                  Loading audit logs...
                </div>
              ) : auditLogs.length === 0 ? (
                <div className="fm-comp-sub" style={{ padding: 12 }}>
                  No audit events recorded yet.
                </div>
              ) : (
                auditLogs.map((log) => (
                  <div key={log.id} className="fm-audit-row">
                    <span className="fm-audit-action">{log.action}</span>
                    <span style={{ fontSize: 12, color: 'var(--fm-text)', flex: 1, minWidth: 0 }}>
                      <strong>{log.actorUsername || 'system'}</strong>
                      {log.targetId ? ` → ${log.targetType ?? 'target'}:${log.targetId}` : ''}
                    </span>
                    <span className="fm-comp-sub">
                      {new Date(log.timestamp).toLocaleString()}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
