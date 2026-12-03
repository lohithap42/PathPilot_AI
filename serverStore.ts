import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export type ThemePreference = 'light' | 'dark';

export interface StoredUserRecord {
  id: string;
  fullName: string;
  email: string;
  createdAt: string;
}

export interface StoredSessionRecord {
  sessionId: string;
  user: StoredUserRecord;
  expiresAt: number;
}

export interface StoredUserDataRecord {
  userId: string;
  state: unknown | null;
  themePreference: ThemePreference;
  updatedAt: string;
}

export class StoreConflictError extends Error {
  readonly status = 409;
  constructor(message: string) {
    super(message);
    this.name = 'StoreConflictError';
  }
}

const SCRYPT_KEY_LENGTH = 64;
const SCRYPT_OPTIONS: crypto.ScryptOptions = { N: 16384, r: 8, p: 1 };
// Precomputed dummy scrypt digest used to keep invalid-email login timing balanced
const DUMMY_SALT_HEX = '00112233445566778899aabbccddeeff';
const DUMMY_HASH_HEX = crypto
  .scryptSync('PathPilot-Dummy-Timing-Guard-Password', DUMMY_SALT_HEX, SCRYPT_KEY_LENGTH, SCRYPT_OPTIONS)
  .toString('hex');

export const SESSION_COOKIE_NAME = 'pp_session';
export const DEFAULT_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, SCRYPT_KEY_LENGTH, SCRYPT_OPTIONS, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `scrypt:${salt}:${derived.toString('hex')}`;
}

export async function verifyPassword(
  password: string,
  storedHash: string
): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    await verifyDummyPassword(password);
    return false;
  }
  const [, saltHex, hashHex] = parts;
  if (!saltHex || !hashHex) {
    await verifyDummyPassword(password);
    return false;
  }

  let expectedBuf: Buffer;
  try {
    expectedBuf = Buffer.from(hashHex, 'hex');
  } catch {
    await verifyDummyPassword(password);
    return false;
  }

  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, saltHex, expectedBuf.length, SCRYPT_OPTIONS, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });

  if (derived.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, expectedBuf);
}

async function verifyDummyPassword(password: string): Promise<void> {
  const expectedBuf = Buffer.from(DUMMY_HASH_HEX, 'hex');
  await new Promise<void>((resolve) => {
    crypto.scrypt(password, DUMMY_SALT_HEX, expectedBuf.length, SCRYPT_OPTIONS, (_err, key) => {
      if (key && key.length === expectedBuf.length) {
        crypto.timingSafeEqual(key, expectedBuf);
      }
      resolve();
    });
  });
}

interface SessionTokenPayload {
  sid: string;
  uid: string;
  iat: number;
  exp: number;
}

export function signSessionToken(
  payload: SessionTokenPayload,
  secret: string
): string {
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

export function verifySignedSessionToken(
  token: string,
  secret: string,
  nowMs = Date.now()
): SessionTokenPayload | null {
  if (typeof token !== 'string' || !token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    );
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    const obj = parsed as Record<string, unknown>;
    if (
      typeof obj.sid !== 'string' ||
      !obj.sid ||
      typeof obj.uid !== 'string' ||
      !obj.uid ||
      typeof obj.iat !== 'number' ||
      typeof obj.exp !== 'number' ||
      !Number.isFinite(obj.exp) ||
      obj.exp <= nowMs
    ) {
      return null;
    }
    return {
      sid: obj.sid,
      uid: obj.uid,
      iat: obj.iat,
      exp: obj.exp,
    };
  } catch {
    return null;
  }
}

export interface ServerDataStoreOptions {
  dbPath?: string;
  sessionSecret?: string;
  sessionTtlMs?: number;
}

export class ServerDataStore {
  private readonly db: DatabaseSync;
  private readonly sessionSecret: string;
  private readonly sessionTtlMs: number;

  constructor(options: ServerDataStoreOptions = {}) {
    const resolvedPath =
      options.dbPath ??
      process.env.PATHPILOT_DB_PATH ??
      path.resolve(process.cwd(), '.data', 'pathpilot.db');

    if (resolvedPath !== ':memory:') {
      fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
    }

    this.db = new DatabaseSync(resolvedPath);
    this.sessionSecret =
      options.sessionSecret ??
      process.env.SESSION_SECRET ??
      crypto.randomBytes(32).toString('hex');
    this.sessionTtlMs = options.sessionTtlMs ?? DEFAULT_SESSION_TTL_MS;

    this.initSchema(resolvedPath !== ':memory:');
  }

  private initSchema(enableWal: boolean): void {
    this.db.exec('PRAGMA foreign_keys = ON;');
    if (enableWal) {
      this.db.exec('PRAGMA journal_mode = WAL;');
    }

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        full_name TEXT NOT NULL,
        email TEXT NOT NULL,
        email_normalized TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        revoked_at INTEGER,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);

      CREATE TABLE IF NOT EXISTS user_data (
        user_id TEXT PRIMARY KEY,
        state_json TEXT,
        theme_preference TEXT NOT NULL DEFAULT 'dark',
        updated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
    `);
  }

  close(): void {
    this.db.close();
  }

  async createUser(input: {
    fullName: string;
    email: string;
    password: string;
    themePreference?: ThemePreference;
  }): Promise<StoredUserRecord> {
    const emailTrimmed = input.email.trim();
    const emailNormalized = emailTrimmed.toLowerCase();

    const existing = this.db
      .prepare('SELECT id FROM users WHERE email_normalized = ?')
      .get(emailNormalized) as { id?: string } | undefined;
    if (existing?.id) {
      throw new StoreConflictError(
        'An account with this email address already exists.'
      );
    }

    const passwordHash = await hashPassword(input.password);
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const theme: ThemePreference =
      input.themePreference === 'light' ? 'light' : 'dark';

    try {
      this.db.exec('BEGIN IMMEDIATE');
      this.db
        .prepare(
          'INSERT INTO users (id, full_name, email, email_normalized, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .run(
          id,
          input.fullName.trim(),
          emailTrimmed,
          emailNormalized,
          passwordHash,
          createdAt
        );

      this.db
        .prepare(
          'INSERT INTO user_data (user_id, state_json, theme_preference, updated_at) VALUES (?, ?, ?, ?)'
        )
        .run(id, null, theme, createdAt);
      this.db.exec('COMMIT');
    } catch (err) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // Ignore rollback failure
      }
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('UNIQUE constraint failed')) {
        throw new StoreConflictError(
          'An account with this email address already exists.'
        );
      }
      throw err;
    }

    return {
      id,
      fullName: input.fullName.trim(),
      email: emailTrimmed,
      createdAt,
    };
  }

  async verifyCredentials(
    email: string,
    password: string
  ): Promise<StoredUserRecord | null> {
    const emailNormalized = email.trim().toLowerCase();
    const row = this.db
      .prepare(
        'SELECT id, full_name, email, password_hash, created_at FROM users WHERE email_normalized = ?'
      )
      .get(emailNormalized) as
      | {
          id: string;
          full_name: string;
          email: string;
          password_hash: string;
          created_at: string;
        }
      | undefined;

    if (!row) {
      await verifyDummyPassword(password);
      return null;
    }

    const matches = await verifyPassword(password, row.password_hash);
    if (!matches) {
      return null;
    }

    return {
      id: row.id,
      fullName: row.full_name,
      email: row.email,
      createdAt: row.created_at,
    };
  }

  getUserById(userId: string): StoredUserRecord | null {
    const row = this.db
      .prepare('SELECT id, full_name, email, created_at FROM users WHERE id = ?')
      .get(userId) as
      | {
          id: string;
          full_name: string;
          email: string;
          created_at: string;
        }
      | undefined;
    if (!row) return null;
    return {
      id: row.id,
      fullName: row.full_name,
      email: row.email,
      createdAt: row.created_at,
    };
  }

  createSession(
    userId: string,
    ttlMs = this.sessionTtlMs
  ): { sessionId: string; token: string; expiresAt: number } {
    const now = Date.now();
    const sessionId = crypto.randomUUID();
    const expiresAt = now + Math.max(1_000, ttlMs);

    // Opportunistically clean expired sessions for this user
    this.db
      .prepare('DELETE FROM sessions WHERE user_id = ? AND expires_at <= ?')
      .run(userId, now);

    this.db
      .prepare(
        'INSERT INTO sessions (id, user_id, expires_at, revoked_at, created_at) VALUES (?, ?, ?, NULL, ?)'
      )
      .run(sessionId, userId, expiresAt, now);

    const token = signSessionToken(
      { sid: sessionId, uid: userId, iat: now, exp: expiresAt },
      this.sessionSecret
    );

    return { sessionId, token, expiresAt };
  }

  verifySessionToken(
    token: string | undefined,
    nowMs = Date.now()
  ): StoredSessionRecord | null {
    if (!token) return null;
    const payload = verifySignedSessionToken(token, this.sessionSecret, nowMs);
    if (!payload) return null;

    const row = this.db
      .prepare(
        `SELECT s.id AS session_id, s.expires_at, s.revoked_at,
                u.id AS user_id, u.full_name, u.email, u.created_at
         FROM sessions s
         INNER JOIN users u ON u.id = s.user_id
         WHERE s.id = ? AND s.user_id = ?`
      )
      .get(payload.sid, payload.uid) as
      | {
          session_id: string;
          expires_at: number;
          revoked_at: number | null;
          user_id: string;
          full_name: string;
          email: string;
          created_at: string;
        }
      | undefined;

    if (!row) return null;
    if (row.revoked_at !== null) return null;
    if (row.expires_at <= nowMs) return null;

    return {
      sessionId: row.session_id,
      expiresAt: row.expires_at,
      user: {
        id: row.user_id,
        fullName: row.full_name,
        email: row.email,
        createdAt: row.created_at,
      },
    };
  }

  revokeSession(sessionId: string): void {
    this.db
      .prepare('UPDATE sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL')
      .run(Date.now(), sessionId);
  }

  getUserData(userId: string): StoredUserDataRecord | null {
    const row = this.db
      .prepare(
        'SELECT user_id, state_json, theme_preference, updated_at FROM user_data WHERE user_id = ?'
      )
      .get(userId) as
      | {
          user_id: string;
          state_json: string | null;
          theme_preference: string;
          updated_at: string;
        }
      | undefined;

    if (!row) {
      const user = this.getUserById(userId);
      if (!user) return null;
      const nowIso = new Date().toISOString();
      this.db
        .prepare(
          'INSERT OR IGNORE INTO user_data (user_id, state_json, theme_preference, updated_at) VALUES (?, NULL, ?, ?)'
        )
        .run(userId, 'dark', nowIso);
      return {
        userId,
        state: null,
        themePreference: 'dark',
        updatedAt: nowIso,
      };
    }

    let parsedState: unknown | null = null;
    if (typeof row.state_json === 'string' && row.state_json.trim()) {
      try {
        parsedState = JSON.parse(row.state_json);
      } catch {
        parsedState = null;
      }
    }

    return {
      userId: row.user_id,
      state: parsedState,
      themePreference: row.theme_preference === 'light' ? 'light' : 'dark',
      updatedAt: row.updated_at,
    };
  }

  saveUserData(
    userId: string,
    input: {
      state?: unknown | null;
      themePreference?: ThemePreference;
    }
  ): StoredUserDataRecord {
    const existing = this.getUserData(userId);
    const updatedAt = new Date().toISOString();

    const nextTheme: ThemePreference =
      input.themePreference === 'light' || input.themePreference === 'dark'
        ? input.themePreference
        : existing?.themePreference ?? 'dark';

    const hasStateField = input.state !== undefined;
    const nextState = hasStateField ? input.state : existing?.state ?? null;
    const nextStateJson =
      nextState === null || nextState === undefined
        ? null
        : JSON.stringify(nextState);

    this.db
      .prepare(
        `INSERT INTO user_data (user_id, state_json, theme_preference, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           state_json = excluded.state_json,
           theme_preference = excluded.theme_preference,
           updated_at = excluded.updated_at`
      )
      .run(userId, nextStateJson, nextTheme, updatedAt);

    return {
      userId,
      state: nextState ?? null,
      themePreference: nextTheme,
      updatedAt,
    };
  }
}
