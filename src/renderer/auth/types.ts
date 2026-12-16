export type UserRole = 'admin' | 'member';

export type UserStatus = 'active' | 'disabled';

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: UserStatus;
  createdAt: number;
  updatedAt: number;
  lastLoginAt: number | null;
}

export interface AdminUserSummary extends AuthUser {
  videoCount: number;
}

export interface AuthSessionInfo {
  id: string;
  createdAt: number;
  expiresAt: number;
  lastSeenAt: number;
  userAgent: string | null;
  ipAddress: string | null;
  current: boolean;
}

export interface AuditLogEntry {
  id: string;
  timestamp: number;
  actorUserId: string | null;
  actorUsername: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  details: Record<string, unknown> | null;
  ipAddress: string | null;
}

export interface AuthStatusResponse {
  authEnabled: boolean;
  initialized: boolean;
  selfSignupEnabled: boolean;
  user: AuthUser | null;
}

export interface AuthSetupRequest {
  username: string;
  email: string;
  displayName: string;
  password: string;
}

export interface AuthLoginRequest {
  identifier: string;
  password: string;
}

export interface AuthRegisterRequest {
  username: string;
  email: string;
  displayName: string;
  password: string;
}

export interface AuthSuccessResponse {
  user: AuthUser;
  initialized: boolean;
  selfSignupEnabled: boolean;
}

export interface UpdateProfileRequest {
  displayName?: string;
  email?: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface AdminCreateUserRequest {
  username: string;
  email: string;
  displayName: string;
  role: UserRole;
  password: string;
}

export interface AdminUpdateUserRequest {
  displayName?: string;
  email?: string;
  role?: UserRole;
  status?: UserStatus;
}

export interface AdminResetPasswordRequest {
  newPassword: string;
}

export type DeletedUserVideoDisposition = 'delete' | 'reassign_to_admin';

export interface AdminDeleteUserRequest {
  videoDisposition?: DeletedUserVideoDisposition;
}

export interface AdminSettingsUpdateRequest {
  selfSignupEnabled: boolean;
}

export interface AuditLogQuery {
  action?: string;
  actor?: string;
  q?: string;
  limit?: number;
  offset?: number;
}
