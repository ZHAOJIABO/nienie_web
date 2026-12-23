// User behavior analytics: active play duration, popular toys, and D1/D7 retention.
// Zero third-party dependencies, built on SQLite.

const DAY = 86400000;
const DEFAULT_TZ_OFFSET_MS = 8 * 3600 * 1000; // 默认北京时间 UTC+8
const MAX_PLAY_DURATION_MS = 4 * 3600 * 1000; // Cap single play duration at 4h to prevent anomalous client values.
const dayStr = (ms, tzOffsetMs = DEFAULT_TZ_OFFSET_MS) => new Date(ms + tzOffsetMs).toISOString().slice(0, 10);

const ANALYTICS_SCHEMA = `
CREATE TABLE IF NOT EXISTS play_activity (
  owner_key TEXT NOT NULL,
  play_id TEXT NOT NULL,
  toy_id TEXT NOT NULL,
  duration_ms INTEGER NOT NULL DEFAULT 0 CHECK (duration_ms >= 0),
  started_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (owner_key, play_id)
);
CREATE INDEX IF NOT EXISTS idx_activity_time ON play_activity(started_at, owner_key);
CREATE INDEX IF NOT EXISTS idx_activity_toy ON play_activity(toy_id, started_at);
`;

export function initAnalytics(store) {
  store.db.exec(ANALYTICS_SCHEMA);
}

export function migrateActivity(store, fromOwner, toOwner) {
  const db = store.db;
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      `INSERT INTO play_activity (owner_key, play_id, toy_id, duration_ms, started_at, updated_at)
       SELECT ?, play_id, toy_id, duration_ms, started_at, updated_at
         FROM play_activity WHERE owner_key = ?
       ON CONFLICT(owner_key, play_id) DO UPDATE SET
         duration_ms = MAX(play_activity.duration_ms, excluded.duration_ms),
         updated_at = MAX(play_activity.updated_at, excluded.updated_at)`
    ).run(toOwner, fromOwner);
    db.prepare('DELETE FROM play_activity WHERE owner_key = ?').run(fromOwner);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

export function recordActivity(store, ownerKey, playId, toyId, durationMs, now) {
  if (!Number.isFinite(durationMs) || durationMs < 0) return 'invalid_duration';
  const clamped = Math.min(MAX_PLAY_DURATION_MS, Math.round(durationMs));
  const existing = store.db
    .prepare('SELECT toy_id, duration_ms FROM play_activity WHERE owner_key = ? AND play_id = ?')
    .get(ownerKey, playId);
  if (existing) {
    if (existing.toy_id !== toyId) return 'conflict';
    const next = Math.max(Number(existing.duration_ms), clamped);
    store.db
      .prepare('UPDATE play_activity SET duration_ms = ?, updated_at = ? WHERE owner_key = ? AND play_id = ?')
      .run(next, now, ownerKey, playId);
    return 'updated';
  }
  store.db
    .prepare(
      `INSERT INTO play_activity (owner_key, play_id, toy_id, duration_ms, started_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(ownerKey, playId, toyId, clamped, now, now);
  return 'recorded';
}

export function adminAnalytics(store, catalog, daysWindow, now, tzOffsetMs = DEFAULT_TZ_OFFSET_MS) {
  const db = store.db;
  const days = Math.max(7, Math.min(30, Number(daysWindow) || 14));
  const todayStart = Math.floor((now + tzOffsetMs) / DAY) * DAY - tzOffsetMs;
  const windowStart = todayStart - (days - 1) * DAY;

  // 1. Daily trend: plays, unique players, active duration (ms)
  const daily = Array.from({ length: days }, (_, i) => ({
    date: dayStr(windowStart + i * DAY, tzOffsetMs),
    plays: 0,
    players: 0,
    durationMs: 0,
  }));

  for (const r of db
    .prepare(
      `SELECT CAST((created_at - ?) / 86400000 AS INTEGER) AS bucket,
              COUNT(*) AS plays,
              COUNT(DISTINCT owner_key) AS players
         FROM plays
        WHERE created_at BETWEEN ? AND ?
        GROUP BY bucket`
    )
    .all(windowStart, windowStart, now)) {
    const idx = Number(r.bucket);
    if (idx >= 0 && idx < days) {
      daily[idx].plays = Number(r.plays);
      daily[idx].players = Number(r.players);
    }
  }

  for (const r of db
    .prepare(
      `SELECT CAST((started_at - ?) / 86400000 AS INTEGER) AS bucket,
              COALESCE(SUM(duration_ms), 0) AS dur
         FROM play_activity
        WHERE started_at BETWEEN ? AND ?
        GROUP BY bucket`
    )
    .all(windowStart, windowStart, now)) {
    const idx = Number(r.bucket);
    if (idx >= 0 && idx < days) {
      daily[idx].durationMs = Number(r.dur);
    }
  }

  // 2. Popular toys (window + all-time plays + duration)
  const allTimeMap = new Map(
    db.prepare('SELECT toy_id, total FROM toy_totals').all().map(r => [r.toy_id, Number(r.total)])
  );
  const recentPlaysMap = new Map(
    db
      .prepare(
        `SELECT toy_id, COUNT(*) AS plays, COUNT(DISTINCT owner_key) AS players
           FROM plays
          WHERE created_at BETWEEN ? AND ?
          GROUP BY toy_id`
      )
      .all(windowStart, now)
      .map(r => [r.toy_id, { plays: Number(r.plays), players: Number(r.players) }])
  );
  const durMap = new Map(
    db
      .prepare(
        `SELECT toy_id, COUNT(*) AS sessions, COALESCE(SUM(duration_ms), 0) AS total_ms
           FROM play_activity
          WHERE started_at BETWEEN ? AND ? AND duration_ms > 0
          GROUP BY toy_id`
      )
      .all(windowStart, now)
      .map(r => [r.toy_id, { sessions: Number(r.sessions), totalMs: Number(r.total_ms) }])
  );

  const popularToys = catalog
    .map(toyId => {
      const rp = recentPlaysMap.get(toyId) || { plays: 0, players: 0 };
      const dm = durMap.get(toyId) || { sessions: 0, totalMs: 0 };
      return {
        toyId,
        allTimePlays: allTimeMap.get(toyId) || 0,
        recentPlays: rp.plays,
        uniquePlayers: rp.players,
        totalDurationMs: dm.totalMs,
        avgDurationMs: dm.sessions ? Math.round(dm.totalMs / dm.sessions) : 0,
      };
    })
    .sort((a, b) => b.recentPlays - a.recentPlays || b.allTimePlays - a.allTimePlays);

  // 3. Summary duration metrics
  const durTotals = db
    .prepare(
      `SELECT COUNT(*) AS sessions,
              COALESCE(SUM(duration_ms), 0) AS total_ms
         FROM play_activity
        WHERE started_at BETWEEN ? AND ? AND duration_ms > 0`
    )
    .get(windowStart, now);
  const todayDur = db
    .prepare(
      `SELECT COALESCE(SUM(duration_ms), 0) AS total_ms
         FROM play_activity
        WHERE started_at BETWEEN ? AND ?`
    )
    .get(todayStart, now);

  // 4. D1 & D7 Retention based on each owner_key's first local (default UTC+8) play day
  const firstDays = db
    .prepare(
      `SELECT owner_key, CAST((MIN(created_at) + ?) / 86400000 AS INTEGER) AS first_day
         FROM plays
        GROUP BY owner_key`
    )
    .all(tzOffsetMs);

  const activeDaysByOwner = new Map();
  for (const r of db
    .prepare(
      `SELECT DISTINCT owner_key, CAST((created_at + ?) / 86400000 AS INTEGER) AS play_day
         FROM plays`
    )
    .all(tzOffsetMs)) {
    let set = activeDaysByOwner.get(r.owner_key);
    if (!set) {
      set = new Set();
      activeDaysByOwner.set(r.owner_key, set);
    }
    set.add(Number(r.play_day));
  }

  const todayBucket = Math.floor((now + tzOffsetMs) / DAY);
  let d1Eligible = 0;
  let d1Retained = 0;
  let d7Eligible = 0;
  let d7Retained = 0;

  const cohortMap = new Map(); // dayBucket -> { size, d1, d7 }
  for (const row of firstDays) {
    const fd = Number(row.first_day);
    const daysActive = activeDaysByOwner.get(row.owner_key);
    if (!daysActive) continue;
    const hasD1 = daysActive.has(fd + 1);
    const hasD7 = daysActive.has(fd + 7);

    if (fd <= todayBucket - 1) {
      d1Eligible++;
      if (hasD1) d1Retained++;
    }
    if (fd <= todayBucket - 7) {
      d7Eligible++;
      if (hasD7) d7Retained++;
    }

    if (fd >= todayBucket - 13 && fd <= todayBucket) {
      let c = cohortMap.get(fd);
      if (!c) {
        c = { date: new Date(fd * DAY).toISOString().slice(0, 10), size: 0, d1Eligible: fd <= todayBucket - 1, d1: 0, d7Eligible: fd <= todayBucket - 7, d7: 0 };
        cohortMap.set(fd, c);
      }
      c.size++;
      if (hasD1) c.d1++;
      if (hasD7) c.d7++;
    }
  }

  const cohorts = [...cohortMap.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([, c]) => ({
      date: c.date,
      size: c.size,
      d1Rate: c.d1Eligible && c.size ? Number(((c.d1 / c.size) * 100).toFixed(1)) : null,
      d7Rate: c.d7Eligible && c.size ? Number(((c.d7 / c.size) * 100).toFixed(1)) : null,
    }));

  return {
    windowDays: days,
    summary: {
      todayDurationMs: Number(todayDur.total_ms),
      windowDurationMs: Number(durTotals.total_ms),
      avgSessionDurationMs: Number(durTotals.sessions)
        ? Math.round(Number(durTotals.total_ms) / Number(durTotals.sessions))
        : 0,
      trackedSessions: Number(durTotals.sessions),
    },
    retention: {
      d1: {
        eligible: d1Eligible,
        retained: d1Retained,
        rate: d1Eligible ? Number(((d1Retained / d1Eligible) * 100).toFixed(1)) : null,
      },
      d7: {
        eligible: d7Eligible,
        retained: d7Retained,
        rate: d7Eligible ? Number(((d7Retained / d7Eligible) * 100).toFixed(1)) : null,
      },
      cohorts,
    },
    popularToys,
    daily,
  };
}
