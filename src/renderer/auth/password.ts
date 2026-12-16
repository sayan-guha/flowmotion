import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEY_LEN = 64;

/**
 * Hashes a plaintext password using scrypt with a per-user 16-byte random salt.
 */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, SCRYPT_KEY_LEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt}$${derived.toString('hex')}`;
}

/**
 * Verifies a plaintext password against a stored `scrypt$...` hash in constant time.
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') {
    return false;
  }
  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const salt = parts[4];
  const hexDigest = parts[5];
  if (
    !Number.isFinite(n) ||
    !Number.isFinite(r) ||
    !Number.isFinite(p) ||
    !salt ||
    !hexDigest
  ) {
    return false;
  }
  try {
    const expected = Buffer.from(hexDigest, 'hex');
    const actual = scryptSync(password, salt, expected.length, { N: n, r, p });
    if (actual.length !== expected.length) {
      return false;
    }
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

/**
 * Generates a 32-byte cryptographically random opaque session token.
 */
export function generateSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

/**
 * Computes the SHA-256 hex digest stored in SQLite for an opaque session token.
 */
export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

/**
 * Validates and normalizes a username (`3-32` chars `[a-zA-Z0-9._-]`).
 */
export function validateUsername(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new Error('Username is required.');
  }
  const trimmed = raw.trim();
  if (trimmed.length < 3 || trimmed.length > 32) {
    throw new Error('Username must be between 3 and 32 characters.');
  }
  if (!/^[a-zA-Z0-9._-]+$/.test(trimmed)) {
    throw new Error('Username may only contain letters, numbers, ".", "_", and "-".');
  }
  return trimmed;
}

/**
 * Validates and normalizes an email address.
 */
export function validateEmail(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new Error('Email address is required.');
  }
  const trimmed = raw.trim().toLowerCase();
  if (trimmed.length < 5 || trimmed.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    throw new Error('Please enter a valid email address.');
  }
  return trimmed;
}

/**
 * Validates password strength (`8-128` characters).
 */
export function validatePassword(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new Error('Password is required.');
  }
  if (raw.length < 8) {
    throw new Error('Password must be at least 8 characters long.');
  }
  if (raw.length > 128) {
    throw new Error('Password must be 128 characters or fewer.');
  }
  return raw;
}

/**
 * Validates and trims a display name.
 */
export function validateDisplayName(raw: unknown, fallback?: string): string {
  const candidate = typeof raw === 'string' && raw.trim() ? raw.trim() : fallback?.trim() ?? '';
  if (!candidate) {
    throw new Error('Display name is required.');
  }
  if (candidate.length > 80) {
    throw new Error('Display name must be 80 characters or fewer.');
  }
  return candidate;
}
