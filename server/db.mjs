// SQLite 持久层：用户、会话、游玩记录（按 playId 幂等）、玩具授权规则。
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  pass_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('guest', 'user')),
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  CHECK ((kind = 'guest' AND user_id IS NULL) OR (kind = 'user' AND user_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS plays (
  owner_key TEXT NOT NULL,
  play_id TEXT NOT NULL,
  toy_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (owner_key, play_id)
);
CREATE INDEX IF NOT EXISTS idx_plays_owner_toy ON plays(owner_key, toy_id);

CREATE INDEX IF NOT EXISTS idx_plays_time ON plays(created_at,owner_key);
CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS admins (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS rule_audit (
  id INTEGER PRIMARY KEY, actor TEXT NOT NULL, username TEXT, toy_id TEXT NOT NULL,
  allowed INTEGER, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS toy_rules (
  scope TEXT NOT NULL CHECK (scope IN ('global', 'user')),
  subject TEXT NOT NULL,
  toy_id TEXT NOT NULL,
  allowed INTEGER NOT NULL CHECK (allowed IN (0, 1)),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (scope, subject, toy_id)
);

CREATE TABLE IF NOT EXISTS trial_progress (
  owner_key TEXT NOT NULL,
  toy_id TEXT NOT NULL,
  max_pct INTEGER NOT NULL DEFAULT 0 CHECK (max_pct >= 0 AND max_pct <= 100),
  consumed_at INTEGER,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (owner_key, toy_id)
);
CREATE INDEX IF NOT EXISTS idx_trial_owner ON trial_progress(owner_key);

CREATE TABLE IF NOT EXISTS trial_toys (
  toy_id TEXT PRIMARY KEY,
  enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)),
  updated_at INTEGER NOT NULL
);
`;

export class Store {
  constructor(dbPath) {
    if (dbPath !== ':memory:') mkdirSync(dirname(dbPath), { recursive: true });
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 1500;');
    if (dbPath !== ':memory:') this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec(SCHEMA);
    // One-time backfill for existing installs. Guest merges insert then delete;
    // paired triggers keep all-time totals correct without rescanning plays.
    if (!this.db.prepare("SELECT 1 FROM sqlite_master WHERE name='toy_totals'").get()) {
      this.db.exec(`BEGIN IMMEDIATE;
        CREATE TABLE IF NOT EXISTS toy_totals(toy_id TEXT PRIMARY KEY, total INTEGER NOT NULL);
        INSERT OR IGNORE INTO toy_totals SELECT toy_id, COUNT(*) FROM plays GROUP BY toy_id;
        CREATE TRIGGER IF NOT EXISTS count_play AFTER INSERT ON plays BEGIN
          INSERT INTO toy_totals VALUES (NEW.toy_id,1) ON CONFLICT(toy_id) DO UPDATE SET total=total+1;
        END;
        CREATE TRIGGER IF NOT EXISTS uncount_play AFTER DELETE ON plays BEGIN
          UPDATE toy_totals SET total=total-1 WHERE toy_id=OLD.toy_id;
        END;
        COMMIT;`);
    }
  }

  close() {
    this.db.close();
  }

  // ── 用户 ──────────────────────────────────────────────
  findUserByUsername(username) {
    const row = this.db
      .prepare('SELECT id, username, pass_hash FROM users WHERE username = ?')
      .get(username);
    if (!row) return null;
    return { id: Number(row.id), username: row.username, passHash: row.pass_hash };
  }

  findUserById(id) {
    const row = this.db.prepare('SELECT id, username FROM users WHERE id = ?').get(id);
    if (!row) return null;
    return { id: Number(row.id), username: row.username };
  }

  createUser(username, passHash, now) {
    const r = this.db
      .prepare('INSERT INTO users (username, pass_hash, created_at) VALUES (?, ?, ?)')
      .run(username, passHash, now);
    return { id: Number(r.lastInsertRowid), username };
  }

  listUsernames() {
    return this.db
      .prepare('SELECT username FROM users ORDER BY username COLLATE NOCASE ASC')
      .all()
      .map(r => r.username);
  }

  // ── 会话 ──────────────────────────────────────────────
  createSession(kind, userId, tokenHash, now, ttlMs) {
    const r = this.db
      .prepare(
        'INSERT INTO sessions (token_hash, kind, user_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?)'
      )
      .run(tokenHash, kind, userId == null ? null : userId, now, now + ttlMs);
    return Number(r.lastInsertRowid);
  }

  // 过期的会话顺手删掉，返回 null
  findSessionByTokenHash(tokenHash, now) {
    const row = this.db
      .prepare(
        `SELECT s.id, s.kind, s.user_id, s.expires_at, u.username
           FROM sessions s LEFT JOIN users u ON u.id = s.user_id
          WHERE s.token_hash = ?`
      )
      .get(tokenHash);
    if (!row) return null;
    if (Number(row.expires_at) <= now) {
      this.db.prepare('DELETE FROM sessions WHERE id = ?').run(row.id);
      return null;
    }
    return {
      id: Number(row.id),
      kind: row.kind,
      userId: row.user_id == null ? null : Number(row.user_id),
      username: row.username == null ? null : row.username,
    };
  }

  deleteSession(id) {
    this.db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
  }

  // ── 游玩记录 ──────────────────────────────────────────
  // 把游客身份下的记录迁移合并到账号（playId 撞车时以账号已有记录为准）
  migratePlays(fromOwner, toOwner) {
    const db = this.db;
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        `INSERT OR IGNORE INTO plays (owner_key, play_id, toy_id, created_at)
         SELECT ?, play_id, toy_id, created_at FROM plays WHERE owner_key = ?`
      ).run(toOwner, fromOwner);
      db.prepare('DELETE FROM plays WHERE owner_key = ?').run(fromOwner);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }

  // 返回 'recorded' | 'duplicate' | 'conflict'
  recordPlay(ownerKey, playId, toyId, now) {
    const existing = this.db
      .prepare('SELECT toy_id FROM plays WHERE owner_key = ? AND play_id = ?')
      .get(ownerKey, playId);
    if (existing) return existing.toy_id === toyId ? 'duplicate' : 'conflict';
    this.db
      .prepare('INSERT INTO plays (owner_key, play_id, toy_id, created_at) VALUES (?, ?, ?, ?)')
      .run(ownerKey, playId, toyId, now);
    return 'recorded';
  }

  history(ownerKey) {
    return this.db
      .prepare(
        `SELECT toy_id AS toyId, COUNT(*) AS cnt, MAX(created_at) AS lastPlayedAt
           FROM plays WHERE owner_key = ?
          GROUP BY toy_id
          ORDER BY lastPlayedAt DESC, toy_id ASC`
      )
      .all(ownerKey)
      .map(r => ({
        toyId: r.toyId,
        count: Number(r.cnt),
        lastPlayedAt: new Date(Number(r.lastPlayedAt)).toISOString(),
      }));
  }

  // ── 免费试玩进度（单次完整体验）────────────────────────
  migrateTrials(fromOwner, toOwner) {
    const db = this.db;
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        `INSERT INTO trial_progress (owner_key, toy_id, max_pct, consumed_at, updated_at)
         SELECT ?, toy_id, max_pct, consumed_at, updated_at FROM trial_progress WHERE owner_key = ?
         ON CONFLICT(owner_key, toy_id) DO UPDATE SET
           max_pct = MAX(trial_progress.max_pct, excluded.max_pct),
           consumed_at = CASE
             WHEN trial_progress.consumed_at IS NULL THEN excluded.consumed_at
             WHEN excluded.consumed_at IS NULL THEN trial_progress.consumed_at
             ELSE MIN(trial_progress.consumed_at, excluded.consumed_at)
           END,
           updated_at = MAX(trial_progress.updated_at, excluded.updated_at)`
      ).run(toOwner, fromOwner);
      db.prepare('DELETE FROM trial_progress WHERE owner_key = ?').run(fromOwner);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }

  getTrialProgress(ownerKey, toyId) {
    const row = this.db
      .prepare('SELECT max_pct, consumed_at, updated_at FROM trial_progress WHERE owner_key = ? AND toy_id = ?')
      .get(ownerKey, toyId);
    if (!row) return null;
    return {
      toyId,
      maxPct: Number(row.max_pct),
      consumedAt: row.consumed_at == null ? null : Number(row.consumed_at),
      updatedAt: Number(row.updated_at),
    };
  }

  listTrialProgress(ownerKey) {
    return this.db
      .prepare('SELECT toy_id, max_pct, consumed_at, updated_at FROM trial_progress WHERE owner_key = ?')
      .all(ownerKey)
      .map(r => ({
        toyId: r.toy_id,
        maxPct: Number(r.max_pct),
        consumedAt: r.consumed_at == null ? null : Number(r.consumed_at),
        updatedAt: Number(r.updated_at),
      }));
  }

  recordTrialProgress(ownerKey, toyId, pct, threshold, now) {
    const clamped = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
    const consumedNow = clamped >= threshold ? now : null;
    this.db
      .prepare(
        `INSERT INTO trial_progress (owner_key, toy_id, max_pct, consumed_at, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(owner_key, toy_id) DO UPDATE SET
           max_pct = MAX(trial_progress.max_pct, excluded.max_pct),
           consumed_at = COALESCE(trial_progress.consumed_at, excluded.consumed_at),
           updated_at = excluded.updated_at`
      )
      .run(ownerKey, toyId, clamped, consumedNow, now);
    return this.getTrialProgress(ownerKey, toyId);
  }

  // ── 可配置的免费单次试玩名单 ────────────────────────────
  initDefaultTrialToys(defaultToyIds, now) {
    const count = this.db.prepare('SELECT COUNT(*) AS n FROM trial_toys').get().n;
    if (count > 0) return;
    const stmt = this.db.prepare(
      'INSERT OR IGNORE INTO trial_toys (toy_id, enabled, updated_at) VALUES (?, 1, ?)'
    );
    for (const id of defaultToyIds) stmt.run(id, now);
  }

  isTrialToyEnabled(toyId) {
    const row = this.db.prepare('SELECT enabled FROM trial_toys WHERE toy_id = ?').get(toyId);
    return Boolean(row && Number(row.enabled) === 1);
  }

  listEnabledTrialToys() {
    return this.db
      .prepare('SELECT toy_id FROM trial_toys WHERE enabled = 1 ORDER BY toy_id ASC')
      .all()
      .map(r => r.toy_id);
  }

  setTrialToy(toyId, enabled, now) {
    this.db
      .prepare(
        `INSERT INTO trial_toys (toy_id, enabled, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(toy_id)
         DO UPDATE SET enabled = excluded.enabled, updated_at = excluded.updated_at`
      )
      .run(toyId, enabled ? 1 : 0, now);
  }

  // ── 授权规则 ──────────────────────────────────────────
  getRule(scope, subject, toyId) {
    const row = this.db
      .prepare('SELECT allowed FROM toy_rules WHERE scope = ? AND subject = ? AND toy_id = ?')
      .get(scope, subject, toyId);
    return row ? Number(row.allowed) === 1 : undefined;
  }

  setRule(scope, subject, toyId, allowed, now) {
    this.db
      .prepare(
        `INSERT INTO toy_rules (scope, subject, toy_id, allowed, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(scope, subject, toy_id)
         DO UPDATE SET allowed = excluded.allowed, updated_at = excluded.updated_at`
      )
      .run(scope, subject, toyId, allowed ? 1 : 0, now);
  }

  deleteRule(scope, subject, toyId) {
    return Number(
      this.db
        .prepare('DELETE FROM toy_rules WHERE scope = ? AND subject = ? AND toy_id = ?')
        .run(scope, subject, toyId).changes
    );
  }

  deleteUserRules(username) {
    return Number(
      this.db
        .prepare('DELETE FROM toy_rules WHERE scope = ? AND subject = ?')
        .run('user', username.toLowerCase()).changes
    );
  }

  listRules() {
    return this.db
      .prepare(
        `SELECT scope, subject, toy_id AS toyId, allowed, updated_at AS updatedAt
           FROM toy_rules ORDER BY scope, subject, toy_id`
      )
      .all()
      .map(r => ({
        scope: r.scope,
        subject: r.subject,
        toyId: r.toyId,
        allowed: Number(r.allowed) === 1,
        updatedAt: new Date(Number(r.updatedAt)).toISOString(),
      }));
  }
}
