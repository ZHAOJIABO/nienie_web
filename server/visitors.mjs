import { isIP } from 'node:net';

const DAY = 86400000;
function expireMetadata(db, now) {
  db.prepare('UPDATE guest_visits SET ip=NULL,ua=NULL WHERE last_at < ? AND (ip IS NOT NULL OR ua IS NOT NULL)').run(now - 30 * DAY);
}

export function initVisitors({ db }, now) {
  db.exec(`CREATE TABLE IF NOT EXISTS guest_visits (
    guest TEXT PRIMARY KEY, first_at INTEGER NOT NULL, last_at INTEGER NOT NULL,
    ip TEXT, ua TEXT, account TEXT, outcome TEXT, tracked INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS guest_origins (
    guest TEXT NOT NULL, play_id TEXT NOT NULL, PRIMARY KEY(guest,play_id)
  );
  CREATE INDEX IF NOT EXISTS guest_account ON guest_visits(account);
  CREATE INDEX IF NOT EXISTS guest_expiry ON guest_visits(last_at) WHERE ip IS NOT NULL OR ua IS NOT NULL;
  INSERT OR IGNORE INTO guest_visits(guest,first_at,last_at,tracked)
    SELECT owner_key,MIN(created_at),MAX(created_at),0 FROM plays
    WHERE owner_key GLOB 'guest:*' GROUP BY owner_key;`);
  expireMetadata(db, now);
}

export function noteGuest({ db }, guest, req, now) {
  expireMetadata(db, now);
  // Same trusted last hop as the server rate limiter; never trust arbitrary client headers.
  const forwarded = process.env.TRUST_PROXY === '1' && req.headers['x-forwarded-for']?.split(',').at(-1).trim();
  const ip = (forwarded || req.socket.remoteAddress || '').replace(/^::ffff:(?=\d+\.)/i, '');
  const ua = (req.headers['user-agent'] || '').slice(0, 512);
  db.prepare(`INSERT INTO guest_visits(guest,first_at,last_at,ip,ua,tracked) VALUES(?,?,?,?,?,1)
    ON CONFLICT(guest) DO UPDATE SET last_at=excluded.last_at,ip=excluded.ip,ua=excluded.ua`)
    .run(guest, now, now, isIP(ip) ? ip : null, ua);
}

// Save attribution before the existing login flow moves plays and durations to the account.
export function linkGuest({ db }, guest, account, outcome) {
  db.prepare(`INSERT OR IGNORE INTO guest_origins SELECT owner_key,play_id FROM plays WHERE owner_key=?`).run(guest);
  db.prepare('UPDATE guest_visits SET account=?,outcome=? WHERE guest=?').run(account,outcome,guest);
}

export function visitors({ db }, now, offset, page) {
  expireMetadata(db, now);
  const size = 20;
  const day = t => Math.floor((t + offset) / DAY);
  const daily = Array.from({ length: 14 }, (_, i) => ({
    date: new Date((day(now) - 13 + i) * DAY).toISOString().slice(0,10), count: 0,
  }));
  const groups = new Map();
  const accounts = db.prepare("SELECT COUNT(DISTINCT owner_key) n FROM plays WHERE owner_key GLOB 'user:*'").get().n;
  const users = db.prepare('SELECT COUNT(*) n FROM users').get().n;
  let tracked = 0, registered = 0, sessions = 0;
  for (const v of db.prepare('SELECT * FROM guest_visits ORDER BY last_at DESC,guest').iterate()) {
    sessions++;
    const bucket = daily[13 + day(v.first_at) - day(now)];
    if (bucket) bucket.count++;
    tracked += v.tracked;
    if (v.tracked && v.outcome === 'register') registered++;
    const key = v.ip && v.ua ? JSON.stringify([v.ip,v.ua]) : v.guest;
    if (!groups.has(key)) groups.set(key, { ip:v.ip, ua:v.ua, first:v.first_at, last:v.last_at, members:[] });
    const g = groups.get(key);
    g.first = Math.min(g.first,v.first_at);
    g.members.push(v);
  }
  const all = [...groups.values()];
  const estimated = accounts + all.filter(g => !g.members.some(v => v.account)).length;
  const breakdown = db.prepare(`SELECT p.toy_id toy, COUNT(*) plays, SUM(a.duration_ms) ms
    FROM plays p LEFT JOIN play_activity a USING(owner_key,play_id,toy_id)
    WHERE p.owner_key=? AND (? IS NULL OR p.play_id IN (SELECT play_id FROM guest_origins WHERE guest=?))
    GROUP BY p.toy_id`);
  const rows = all.slice((page-1)*size,page*size).map(({members,...g}) => {
    const toys = new Map();
    for (const v of members) {
      for (const r of breakdown.all(v.account || v.guest,v.account,v.guest)) {
        const t = toys.get(r.toy) || { toy:r.toy, plays:0, ms:null };
        t.plays += r.plays;
        if (r.ms != null) t.ms += r.ms;
        toys.set(r.toy,t);
      }
    }
    return {...g, sessions:members.length, registrations:members.filter(v=>v.outcome==='register').length,
      logins:members.filter(v=>v.outcome==='login').length, toys:[...toys.values()]};
  });
  const totals = db.prepare(`SELECT COUNT(*) plays,SUM(a.duration_ms) ms FROM plays p
    LEFT JOIN play_activity a USING(owner_key,play_id,toy_id)
    WHERE p.owner_key GLOB 'guest:*' OR EXISTS (SELECT 1 FROM guest_visits v JOIN guest_origins o USING(guest)
      WHERE v.account=p.owner_key AND o.play_id=p.play_id)`).get();
  return { estimated, accounts, users, sessions, tracked, registered, daily, groups:groups.size,
    ...totals, rows, page, more:page*size<groups.size };
}
