import { createHash } from 'node:crypto';

const DAY = 86400000;
const hash = id => createHash('sha256').update(id.toLowerCase()).digest('hex');
const uuid = id => typeof id === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id);

// The committed orders table is the event log. One cursor per opted-in order
// covers both webhook and sync, including refunds before purchase delivery.
export function createGa4(db, env, now, transport = fetch) {
  const measurement = env.GA4_MEASUREMENT_ID?.trim() || 'G-DBH08EMN3B';
  const secret = env.GA4_API_SECRET?.trim();
  const enabled = !!secret && /^G-[A-Z0-9]+$/.test(measurement);
  db.exec(`CREATE TABLE IF NOT EXISTS ga4_queue (
    order_id TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
    consent TEXT NOT NULL, client TEXT NOT NULL, session INTEGER NOT NULL, ads INTEGER NOT NULL,
    stage TEXT NOT NULL DEFAULT 'purchase', attempts INTEGER NOT NULL DEFAULT 0,
    due INTEGER NOT NULL DEFAULT 0, expires INTEGER NOT NULL, refund_cents INTEGER
  );
  CREATE INDEX IF NOT EXISTS ga4_consent ON ga4_queue(consent);
  CREATE INDEX IF NOT EXISTS ga4_due ON ga4_queue(due);
  CREATE TABLE IF NOT EXISTS ga4_revoked (consent TEXT PRIMARY KEY, expires INTEGER NOT NULL);`);
  let busy = false, closed = false, active;
  function remember(orderId, g) {
    if (!enabled || !uuid(g?.consent_id) || typeof g.ad_user_data !== 'boolean' ||
        typeof g.client_id !== 'string' || !/^\d{1,20}\.\d{1,20}$/.test(g.client_id) ||
        !['string','number'].includes(typeof g.session_id) || !/^[1-9]\d{0,14}$/.test(g.session_id)) return;
    const consent = hash(g.consent_id);
    db.prepare(`INSERT OR IGNORE INTO ga4_queue(order_id,consent,client,session,ads,expires)
      SELECT id,?,?,?,?,? FROM orders WHERE id=? AND provider='pancake_live' AND amount_cents>0
      AND NOT EXISTS (SELECT 1 FROM ga4_revoked WHERE consent=?)`)
      .run(consent, g.client_id, Number(g.session_id), Number(g.ad_user_data), now()+90*DAY, orderId, consent);
  }
  function revoke(id) {
    if (!uuid(id)) return false;
    const consent = hash(id);
    // Block checkouts still awaiting a provider response when consent changed.
    db.prepare('INSERT OR REPLACE INTO ga4_revoked VALUES (?,?)').run(consent, now()+90*DAY);
    db.prepare('DELETE FROM ga4_queue WHERE consent=?').run(consent);
    if (active?.consent === consent) active.controller.abort();
    return true;
  }
  function cleanup() {
    db.prepare('DELETE FROM ga4_revoked WHERE expires<=?').run(now());
    db.prepare(`DELETE FROM ga4_queue WHERE expires<=? OR order_id IN (
      SELECT o.id FROM orders o JOIN ga4_queue q ON o.id=q.order_id WHERE
      (o.paid_at IS NULL AND o.created_at<=?) OR
      (q.stage='purchase' AND o.paid_at<=?) OR (q.stage='refund' AND o.refunded_at<=?))`)
      .run(now(), now()-3*DAY, now()-3*DAY, now()-3*DAY);
  }
  async function flush() {
    if (busy || closed) return;
    busy = true;
    try {
      cleanup();
      if (!enabled) return;
      for (let i=0; i<20 && !closed; i++) {
        const r = db.prepare(`SELECT q.*,o.sku,o.currency,o.amount_cents,o.paid_at,o.refunded_at
          FROM ga4_queue q JOIN orders o ON o.id=q.order_id
          WHERE q.due<=? AND o.provider='pancake_live' AND o.status IN ('paid','refunded')
          AND (q.stage='purchase' OR o.status='refunded') ORDER BY q.due LIMIT 1`).get(now());
        if (!r) break;
        const purchase = r.stage === 'purchase';
        const value = (purchase ? r.amount_cents : (r.refund_cents ?? r.amount_cents))/100;
        const params = { transaction_id:r.order_id, currency:r.currency, value,
          items:[{item_id:r.sku,price:value,quantity:1}], ...(purchase ? {session_id:r.session} : {}) };
        const payload = { client_id:r.client, timestamp_micros:(purchase ? r.paid_at : r.refunded_at)*1000,
          consent:{ad_user_data:r.ads ? 'GRANTED':'DENIED',ad_personalization:'DENIED'},
          events:[{name:r.stage,params}] };
        // Atomic lease prevents concurrent workers; a crashed worker loses its lease.
        const lease = now()+30000;
        if (!db.prepare('UPDATE ga4_queue SET due=? WHERE order_id=? AND stage=? AND due=?')
          .run(lease,r.order_id,r.stage,r.due).changes) continue;
        const controller = new AbortController();
        active = {controller,consent:r.consent};
        const timeout = setTimeout(()=>controller.abort(),5000);
        let ok = false;
        try {
          const query = new URLSearchParams({measurement_id:measurement,api_secret:secret});
          const res = await transport(`https://www.google-analytics.com/mp/collect?${query}`, {
            method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload),
            redirect:'error', signal:controller.signal });
          ok = res.ok;
        } catch { /* Do not log URLs, API secrets or identifiers. */ }
        finally { clearTimeout(timeout); active = null; }
        if (closed) break;
        if (!ok) {
          db.prepare('UPDATE ga4_queue SET attempts=attempts+1,due=? WHERE order_id=? AND due=?')
            .run(now()+Math.min(3600000,30000*2**r.attempts),r.order_id,lease);
        } else if (purchase) {
          db.prepare("UPDATE ga4_queue SET stage='refund',attempts=0,due=0 WHERE order_id=? AND due=?").run(r.order_id,lease);
        } else db.prepare('DELETE FROM ga4_queue WHERE order_id=? AND due=?').run(r.order_id,lease);
      }
    } finally { busy = false; }
  }
  const timer = setInterval(()=>flush().catch(()=>console.warn('GA4 queue unavailable')), enabled ? 15000 : 3600000);
  timer.unref();
  return { remember, revoke, flush, close() { closed=true; clearInterval(timer); active?.controller.abort(); } };
}
