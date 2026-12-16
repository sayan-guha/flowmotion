export { AuthHttpError, UserAuthStore } from './store.js';
export {
  SESSION_COOKIE_NAME,
  STUDIO_AUTH_BASE_PATH,
  createStudioAuthMiddleware,
} from './middleware.js';
export type { AuthConnectMiddleware, AuthenticatedRequest } from './middleware.js';
export {
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  validateDisplayName,
  validateEmail,
  validatePassword,
  validateUsername,
  verifyPassword,
} from './password.js';
export type {
  AdminCreateUserRequest,
  AdminDeleteUserRequest,
  AdminResetPasswordRequest,
  AdminSettingsUpdateRequest,
  AdminUpdateUserRequest,
  AdminUserSummary,
  AuditLogEntry,
  AuditLogQuery,
  AuthLoginRequest,
  AuthRegisterRequest,
  AuthSessionInfo,
  AuthSetupRequest,
  AuthStatusResponse,
  AuthSuccessResponse,
  AuthUser,
  ChangePasswordRequest,
  DeletedUserVideoDisposition,
  UpdateProfileRequest,
  UserRole,
  UserStatus,
} from './types.js';
