import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { setAdmin } from '../admin.mjs';
import { createMockWebhookHeaders } from '../pancake.mjs';
import { createApp } from '../server.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

async function startServer({ env = {}, now = () => Date.now() } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'squishy-phase-'));
  const dbPath = join(dir, 'app.db');
  const app = createApp({ root: ROOT, dbPath, env, now });
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
  const { port } = app.server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  return {
    app,
    baseUrl,
    cleanup: async () => {
      await new Promise(resolve => app.server.close(resolve));
      app.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

class Client {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
    this.cookie = '';
  }
  async req(path, { method = 'GET', body, rawBody, headers = {} } = {}) {
    const h = { Origin: this.baseUrl, ...headers };
    if (this.cookie) h.Cookie = this.cookie;
    let payload;
    if (rawBody !== undefined) {
      payload = rawBody;
    } else if (body !== undefined) {
      h['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    const res = await fetch(`${this.baseUrl}${path}`, { method, headers: h, body: payload });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) this.cookie = setCookie.split(';')[0];
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {}
    return { status: res.status, json, text };
  }
}

test('shop defaults all toys free and products inactive; checkout, webhook entitlement, idempotency and refund work end-to-end', async () => {
  let clock = Date.UTC(2026, 11, 20, 12, 0, 0);
  const mockSecret = 'sandbox-secret-for-unit-testing-12345';
  const srv = await startServer({
    now: () => clock,
    env: {
      PANCAKE_MODE: 'mock',
      PANCAKE_MOCK_SECRET: mockSecret,
      LEGAL_OPERATOR: 'Test Studio',
      SUPPORT_EMAIL: 'support@example.com',
      LEGAL_EFFECTIVE_DATE: '2026-12-23',
    },
  });

  try {
    const admin = new Client(srv.baseUrl);
    const buyer = new Client(srv.baseUrl);

    // Legal config endpoint exposes env fields
    const legalRes = await buyer.req('/api/legal');
    assert.equal(legalRes.status, 200);
    assert.equal(legalRes.json.operator, 'Test Studio');
    assert.equal(legalRes.json.supportEmail, 'support@example.com');

    // Register admin & re-login after promotion (setAdmin invalidates prior session)
    assert.equal((await admin.req('/api/register', { method: 'POST', body: { username: 'boss', password: 'password123' } })).status, 200);
    setAdmin(srv.app.store, srv.app.store.findUserByUsername('boss'), true);
    assert.equal((await admin.req('/api/login', { method: 'POST', body: { username: 'boss', password: 'password123' } })).status, 200);

    assert.equal((await buyer.req('/api/register', { method: 'POST', body: { username: 'player1', password: 'password123' } })).status, 200);

    // All products default inactive and all toys default allowed
    const shopInitial = await buyer.req('/api/shop');
    assert.equal(shopInitial.status, 200);
    assert.equal(shopInitial.json.sandbox, true);
    assert.equal(shopInitial.json.products.length, 0);

    // Admin view lists all seeded products with defaults (inactive, USD prices)
    const adminShop0 = await admin.req('/api/admin/shop?page=1');
    assert.equal(adminShop0.status, 200);
    assert.ok(adminShop0.json.products.every(p => p.active === false));
    const fruitPack = adminShop0.json.products.find(p => p.sku === 'fruit');
    const foodPack = adminShop0.json.products.find(p => p.sku === 'food');
    const diyPack = adminShop0.json.products.find(p => p.sku === 'diy');
    const ultimate = adminShop0.json.products.find(p => p.sku === 'ultimate');
    const singlePeach = adminShop0.json.products.find(p => p.sku === 'single:peach');
    assert.equal(fruitPack.amountCents, 399);
    assert.equal(foodPack.amountCents, 699);
    assert.equal(diyPack.amountCents, 399);
    assert.equal(ultimate.amountCents, 1299);
    assert.equal(singlePeach.amountCents, 99);

    // Inactive product cannot be checked out
    const blockedCheckout = await buyer.req('/api/shop/checkout', {
      method: 'POST',
      body: { sku: 'fruit', requestId: crypto.randomUUID() },
    });
    assert.equal(blockedCheckout.status, 400);

    // Admin activates fruit pack & ultimate and locks mango globally to test paid entitlement bypass & separate value math
    assert.equal((await admin.req('/api/admin/product', { method: 'POST', body: { sku: 'fruit', amountCents: 399, active: true } })).status, 200);
    assert.equal((await admin.req('/api/admin/product', { method: 'POST', body: { sku: 'ultimate', amountCents: 1299, active: true } })).status, 200);
    const shopWithUltimate = await buyer.req('/api/shop');
    const ult = shopWithUltimate.json.products.find(p => p.sku === 'ultimate');
    assert.equal(ult.separateTotalCents, 32 * 99 + 399); // $35.67 = 32 * $0.99 + $3.99 DIY
    assert.equal(ult.savePct, 64);
    assert.equal((await admin.req('/api/admin/rule', { method: 'POST', body: { username: null, toyId: 'mango', allowed: false } })).status, 200);

    // Before purchase, buyer cannot access locked mango
    assert.equal((await buyer.req('/api/access', { method: 'POST', body: { toyId: 'mango' } })).status, 403);

    // Buyer creates sandbox checkout idempotently
    const reqId = crypto.randomUUID();
    const c1 = await buyer.req('/api/shop/checkout', { method: 'POST', body: { sku: 'fruit', requestId: reqId } });
    const c2 = await buyer.req('/api/shop/checkout', { method: 'POST', body: { sku: 'fruit', requestId: reqId } });
    assert.equal(c1.status, 200);
    assert.equal(c1.json.orderId, c2.json.orderId);

    // Send signed mock PAID webhook
    const paidPayload = JSON.stringify({
      eventId: 'evt-paid-1',
      eventType: 'order.completed',
      mode: 'test',
      data: {
        orderMerchantExternalId: c1.json.orderId,
        orderId: 'po-paid-1',
        chargedAmount: '3.99',
        currency: 'USD',
      },
    });
    const paidBuf = Buffer.from(paidPayload, 'utf8');
    const paidHeaders = createMockWebhookHeaders(paidBuf, mockSecret, clock, 'order.completed');
    const wh1 = await buyer.req('/api/shop/webhook', { method: 'POST', rawBody: paidBuf, headers: paidHeaders });
    assert.equal(wh1.status, 200);
    assert.equal(wh1.json.status, 'paid');

    // Duplicate webhook event is safely idempotent
    const whDup = await buyer.req('/api/shop/webhook', { method: 'POST', rawBody: paidBuf, headers: paidHeaders });
    assert.equal(whDup.status, 200);
    assert.equal(whDup.json.duplicate, true);

    // After payment, buyer now has entitlement for mango even though global rule locked it
    assert.equal((await buyer.req('/api/access', { method: 'POST', body: { toyId: 'mango' } })).status, 200);
    const meAfter = await buyer.req('/api/me');
    assert.ok(meAfter.json.entitlements.includes('mango'));

    // Admin shop overview reflects revenue and order
    const adminShop1 = await admin.req('/api/admin/shop?page=1');
    assert.equal(adminShop1.status, 200);
    assert.equal(adminShop1.json.revenue.grossCents, 399);
    assert.equal(adminShop1.json.revenue.netCents, 399);
    assert.equal(adminShop1.json.orders.length, 1);

    // Admin triggers local sandbox refund -> revokes entitlement
    assert.equal((await admin.req('/api/admin/refund', { method: 'POST', body: { orderId: c1.json.orderId } })).status, 200);
    assert.equal((await buyer.req('/api/access', { method: 'POST', body: { toyId: 'mango' } })).status, 403);
    const adminShop2 = await admin.req('/api/admin/shop?page=1');
    assert.equal(adminShop2.json.revenue.refundCents, 399);
    assert.equal(adminShop2.json.revenue.netCents, 0);
  } finally {
    await srv.cleanup();
  }
});

test('POST /api/shop/sync reconciles completed sandbox orders via GraphQL fallback and unlocks entitlements', async () => {
  const clock = Date.UTC(2026, 11, 23, 14, 50, 0);
  const fakePancake = {
    mode: 'sandbox',
    enabled: true,
    sandbox: true,
    async createCheckout({ orderId }) {
      return {
        checkoutId: `cs_test_${orderId}`,
        checkoutUrl: `https://pancake.waffo.ai/checkout/${orderId}#token=abc`,
        sandbox: true,
        provider: 'pancake_sandbox',
      };
    },
    async verifyWebhook() {
      throw new Error('unused');
    },
    async fetchSandboxOrder(externalOrderId) {
      return {
        provider: 'pancake_sandbox',
        providerOrderId: 'ORD_remote_paid_1',
        orderId: externalOrderId,
        currency: 'USD',
        status: 'paid',
        subtotalCents: 399,
        totalCents: 425,
      };
    },
  };
  const dir = mkdtempSync(join(tmpdir(), 'squishy-sync-'));
  const dbPath = join(dir, 'app.db');
  const app = createApp({ root: ROOT, dbPath, now: () => clock, pancake: fakePancake });
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
  const { port } = app.server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const admin = new Client(baseUrl);
    const buyer = new Client(baseUrl);
    assert.equal((await admin.req('/api/register', { method: 'POST', body: { username: 'boss', password: 'password123' } })).status, 200);
    setAdmin(app.store, app.store.findUserByUsername('boss'), true);
    assert.equal((await admin.req('/api/login', { method: 'POST', body: { username: 'boss', password: 'password123' } })).status, 200);
    assert.equal((await admin.req('/api/admin/product', { method: 'POST', body: { sku: 'fruit', amountCents: 399, active: true } })).status, 200);
    assert.equal((await admin.req('/api/admin/rule', { method: 'POST', body: { username: null, toyId: 'mango', allowed: false } })).status, 200);

    assert.equal((await buyer.req('/api/register', { method: 'POST', body: { username: 'localbuyer', password: 'password123' } })).status, 200);
    assert.equal((await buyer.req('/api/access', { method: 'POST', body: { toyId: 'mango' } })).status, 403);

    const checkout = await buyer.req('/api/shop/checkout', {
      method: 'POST',
      body: { sku: 'fruit', requestId: crypto.randomUUID() },
    });
    assert.equal(checkout.status, 200);
    assert.equal(checkout.json.status, 'pending');

    const syncRes = await buyer.req('/api/shop/sync', { method: 'POST', body: {} });
    assert.equal(syncRes.status, 200);
    assert.equal(syncRes.json.synced, 1);
    assert.ok(syncRes.json.me.entitlements.includes('mango'));
    assert.equal(syncRes.json.shop.orders[0].status, 'paid');
    assert.equal((await buyer.req('/api/access', { method: 'POST', body: { toyId: 'mango' } })).status, 200);
  } finally {
    await new Promise(resolve => app.server.close(resolve));
    app.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('admin can edit product toy list and create custom bundle products with validation', async () => {
  const srv = await startServer({
    env: { PANCAKE_MODE: 'mock', PANCAKE_MOCK_SECRET: 'test-secret-123456' },
  });
  try {
    const admin = new Client(srv.baseUrl);
    const guest = new Client(srv.baseUrl);
    assert.equal((await admin.req('/api/register', { method: 'POST', body: { username: 'boss', password: 'password123' } })).status, 200);
    setAdmin(srv.app.store, srv.app.store.findUserByUsername('boss'), true);
    assert.equal((await admin.req('/api/login', { method: 'POST', body: { username: 'boss', password: 'password123' } })).status, 200);

    // Edit existing product's name and included toys
    const editRes = await admin.req('/api/admin/product', {
      method: 'POST',
      body: {
        sku: 'fruit',
        name: 'Tropical Fruit Trio',
        description: 'Mango, peach and melon',
        toyIds: ['mango', 'peach', 'melon'],
        amountCents: 299,
        active: true,
      },
    });
    assert.equal(editRes.status, 200);

    // Create custom bundle
    const createRes = await admin.req('/api/admin/product/create', {
      method: 'POST',
      body: {
        sku: 'starter_trio',
        name: 'Starter Trio',
        description: 'Three favorites',
        toyIds: ['sweetpotato', 'mango', 'cat'],
        amountCents: 199,
        active: true,
      },
    });
    assert.equal(createRes.status, 201);
    assert.equal(createRes.json.product.sku, 'starter_trio');
    assert.deepEqual(createRes.json.product.toyIds, ['sweetpotato', 'mango', 'cat']);

    // Duplicate SKU rejected with 409; empty/invalid toyIds rejected with 400
    assert.equal(
      (await admin.req('/api/admin/product/create', {
        method: 'POST',
        body: { sku: 'starter_trio', name: 'Dup', toyIds: ['cat'], amountCents: 199 },
      })).status,
      409,
    );
    assert.equal(
      (await admin.req('/api/admin/product/create', {
        method: 'POST',
        body: { sku: 'bad_toys', name: 'Bad', toyIds: ['nonexistent'], amountCents: 199 },
      })).status,
      400,
    );
    assert.equal(
      (await admin.req('/api/admin/product', {
        method: 'POST',
        body: { sku: 'fruit', toyIds: [] },
      })).status,
      400,
    );

    // Public shop returns both active packs with updated toyIds
    const shopRes = await guest.req('/api/shop');
    assert.equal(shopRes.status, 200);
    const mangoPacks = shopRes.json.products.filter(p => p.toyIds.includes('mango'));
    assert.deepEqual(mangoPacks.map(p => p.sku).sort(), ['fruit', 'starter_trio']);
  } finally {
    await srv.cleanup();
  }
});

test('analytics tracks popular toys, play duration, guest migration and D1 retention cohorts', async () => {
  const day0 = Date.UTC(2026, 11, 10, 10, 0, 0);
  let clock = day0;
  const srv = await startServer({ now: () => clock });

  try {
    const admin = new Client(srv.baseUrl);
    assert.equal((await admin.req('/api/register', { method: 'POST', body: { username: 'boss', password: 'password123' } })).status, 200);
    setAdmin(srv.app.store, srv.app.store.findUserByUsername('boss'), true);
    assert.equal((await admin.req('/api/login', { method: 'POST', body: { username: 'boss', password: 'password123' } })).status, 200);

    const guest = new Client(srv.baseUrl);
    const play1 = crypto.randomUUID();
    assert.equal((await guest.req('/api/play', { method: 'POST', body: { toyId: 'peach', playId: play1 } })).status, 200);
    assert.equal((await guest.req('/api/activity', { method: 'POST', body: { toyId: 'peach', playId: play1, durationMs: 45000 } })).status, 200);
    // Monotonic update keeps max duration
    assert.equal((await guest.req('/api/activity', { method: 'POST', body: { toyId: 'peach', playId: play1, durationMs: 65000 } })).status, 200);

    // Register migrates guest plays and activity to user
    assert.equal((await guest.req('/api/register', { method: 'POST', body: { username: 'd1user', password: 'password123' } })).status, 200);

    // Day +1 return visit
    clock = day0 + 24 * 3600 * 1000;
    const play2 = crypto.randomUUID();
    assert.equal((await guest.req('/api/play', { method: 'POST', body: { toyId: 'peach', playId: play2 } })).status, 200);
    assert.equal((await guest.req('/api/activity', { method: 'POST', body: { toyId: 'peach', playId: play2, durationMs: 35000 } })).status, 200);

    // Advance to Day +2 so Day 0 D1 cohort is mature; re-login admin because admin TTL is 8h
    clock = day0 + 2 * 24 * 3600 * 1000;
    assert.equal((await admin.req('/api/login', { method: 'POST', body: { username: 'boss', password: 'password123' } })).status, 200);
    const res = await admin.req('/api/admin/analytics?days=14');
    assert.equal(res.status, 200);
    const peach = res.json.popularToys.find(p => p.toyId === 'peach');
    assert.ok(peach);
    assert.equal(peach.recentPlays, 2);
    assert.equal(peach.totalDurationMs, 100000);
    assert.equal(peach.avgDurationMs, 50000);
    assert.equal(res.json.summary.windowDurationMs, 100000);
    assert.equal(res.json.retention.d1.eligible, 1);
    assert.equal(res.json.retention.d1.retained, 1);
    assert.equal(res.json.retention.d1.rate, 100);
  } finally {
    await srv.cleanup();
  }
});

test('free trial allows 1 full play (60% threshold), gates reset after consumption, migrates guest trials, and unlocks on purchase or grant', async () => {
  const clock = Date.UTC(2026, 11, 24, 10, 0, 0);
  const mockSecret = 'trial-secret-for-unit-testing-12345';
  const srv = await startServer({
    now: () => clock,
    env: { PANCAKE_MODE: 'mock', PANCAKE_MOCK_SECRET: mockSecret },
  });

  try {
    const admin = new Client(srv.baseUrl);
    const guest = new Client(srv.baseUrl);

    assert.equal((await admin.req('/api/register', { method: 'POST', body: { username: 'boss', password: 'password123' } })).status, 200);
    setAdmin(srv.app.store, srv.app.store.findUserByUsername('boss'), true);
    assert.equal((await admin.req('/api/login', { method: 'POST', body: { username: 'boss', password: 'password123' } })).status, 200);
    assert.equal((await admin.req('/api/admin/product', { method: 'POST', body: { sku: 'fruit', active: true } })).status, 200);

    // 1. Opening a trial toy does NOT consume trial; /api/me exposes 4 trial toys with threshold 60
    const me0 = await guest.req('/api/me');
    assert.equal(me0.status, 200);
    assert.equal(me0.json.trialThreshold, 60);
    assert.deepEqual(Object.keys(me0.json.trials).sort(), ['diy', 'peach', 'pineapple', 'sweetpotato']);
    assert.equal(me0.json.trials.peach.consumed, false);
    assert.equal(me0.json.trials.peach.canReset, true);

    assert.equal((await guest.req('/api/access', { method: 'POST', body: { toyId: 'peach' } })).status, 200);
    assert.equal((await guest.req('/api/access', { method: 'POST', body: { toyId: 'peach', action: 'reset' } })).status, 200);

    // 2. Light / accidental touch (< 60%) does NOT consume trial; reset still allowed
    const pLow = await guest.req('/api/trial', { method: 'POST', body: { toyId: 'peach', pct: 35 } });
    assert.equal(pLow.status, 200);
    assert.equal(pLow.json.consumed, false);
    assert.equal(pLow.json.canReset, true);
    assert.equal(pLow.json.maxPct, 35);
    assert.equal((await guest.req('/api/access', { method: 'POST', body: { toyId: 'peach', action: 'reset' } })).status, 200);

    // Invalid progress rejected
    assert.equal((await guest.req('/api/trial', { method: 'POST', body: { toyId: 'peach', pct: 150 } })).status, 400);
    assert.equal((await guest.req('/api/trial', { method: 'POST', body: { toyId: 'peach', pct: -1 } })).status, 400);

    // 3. Reaching >= 60% marks trial consumed: re-entering (resume) still allowed, Reset blocked with trial_consumed
    const pDone = await guest.req('/api/trial', { method: 'POST', body: { toyId: 'peach', pct: 60 } });
    assert.equal(pDone.status, 200);
    assert.equal(pDone.json.consumed, true);
    assert.equal(pDone.json.canReset, false);

    assert.equal((await guest.req('/api/access', { method: 'POST', body: { toyId: 'peach' } })).status, 200);
    const resetBlocked = await guest.req('/api/access', { method: 'POST', body: { toyId: 'peach', action: 'reset' } });
    assert.equal(resetBlocked.status, 403);
    assert.equal(resetBlocked.json.error, 'trial_consumed');

    // Other trial toys remain unconsumed
    assert.equal((await guest.req('/api/access', { method: 'POST', body: { toyId: 'sweetpotato', action: 'reset' } })).status, 200);
    assert.equal((await guest.req('/api/access', { method: 'POST', body: { toyId: 'diy', action: 'reset' } })).status, 200);

    // 4. DIY trial follows the exact same 60% consumption rule
    const diyDone = await guest.req('/api/trial', { method: 'POST', body: { toyId: 'diy', pct: 72 } });
    assert.equal(diyDone.status, 200);
    assert.equal(diyDone.json.consumed, true);
    const diyResetBlocked = await guest.req('/api/access', { method: 'POST', body: { toyId: 'diy', action: 'reset' } });
    assert.equal(diyResetBlocked.status, 403);
    assert.equal(diyResetBlocked.json.error, 'trial_consumed');

    // 5. Guest registering migrates consumed trial state (no free reset via sign-up)
    const reg = await guest.req('/api/register', { method: 'POST', body: { username: 'trialplayer', password: 'password123' } });
    assert.equal(reg.status, 200);
    assert.equal(reg.json.trials.peach.consumed, true);
    assert.equal(reg.json.trials.diy.consumed, true);
    assert.equal(reg.json.trials.sweetpotato.consumed, false);
    assert.equal((await guest.req('/api/access', { method: 'POST', body: { toyId: 'peach', action: 'reset' } })).status, 403);

    // 6. Purchasing fruit pack unlocks unlimited resets for peach (removes peach from trials)
    const checkout = await guest.req('/api/shop/checkout', {
      method: 'POST',
      body: { sku: 'fruit', requestId: crypto.randomUUID() },
    });
    assert.equal(checkout.status, 200);
    const paidBuf = Buffer.from(JSON.stringify({
      eventId: 'evt-trial-paid-1',
      eventType: 'order.completed',
      mode: 'test',
      data: {
        orderMerchantExternalId: checkout.json.orderId,
        orderId: 'po-trial-1',
        chargedAmount: '3.99',
        currency: 'USD',
      },
    }), 'utf8');
    const wh = await guest.req('/api/shop/webhook', {
      method: 'POST',
      rawBody: paidBuf,
      headers: createMockWebhookHeaders(paidBuf, mockSecret, clock, 'order.completed'),
    });
    assert.equal(wh.status, 200);

    const mePaid = await guest.req('/api/me');
    assert.equal(mePaid.json.trials.peach, undefined);
    assert.equal(mePaid.json.trials.diy.consumed, true);
    assert.equal((await guest.req('/api/access', { method: 'POST', body: { toyId: 'peach', action: 'reset' } })).status, 200);
    assert.equal((await guest.req('/api/access', { method: 'POST', body: { toyId: 'diy', action: 'reset' } })).status, 403);

    // 7. Admin granting user-level override for diy also unlocks unlimited resets
    assert.equal((await admin.req('/api/admin/rule', { method: 'POST', body: { username: 'trialplayer', toyId: 'diy', allowed: true } })).status, 200);
    assert.equal((await guest.req('/api/access', { method: 'POST', body: { toyId: 'diy', action: 'reset' } })).status, 200);
    const meGranted = await guest.req('/api/me');
    assert.equal(meGranted.json.trials.diy, undefined);
  } finally {
    await srv.cleanup();
  }
});

test('Ultimate Collection upgrade credit deducts eligible prior purchases, avoids double counting, reverses on refund, and supports $0 instant upgrade', async () => {
  const clock = Date.UTC(2026, 11, 24, 12, 0, 0);
  const mockSecret = 'upgrade-credit-secret-unit-test-12345';
  const srv = await startServer({
    now: () => clock,
    env: { PANCAKE_MODE: 'mock', PANCAKE_MOCK_SECRET: mockSecret },
  });

  async function buyAndPay(client, sku, expectedCents, eventId) {
    const co = await client.req('/api/shop/checkout', {
      method: 'POST',
      body: { sku, requestId: crypto.randomUUID() },
    });
    assert.equal(co.status, 200);
    assert.equal(co.json.amountCents, expectedCents);
    const paidBuf = Buffer.from(JSON.stringify({
      eventId,
      eventType: 'order.completed',
      mode: 'test',
      data: {
        orderMerchantExternalId: co.json.orderId,
        orderId: `po-${eventId}`,
        chargedAmount: (expectedCents / 100).toFixed(2),
        currency: 'USD',
      },
    }), 'utf8');
    const wh = await client.req('/api/shop/webhook', {
      method: 'POST',
      rawBody: paidBuf,
      headers: createMockWebhookHeaders(paidBuf, mockSecret, clock, 'order.completed'),
    });
    assert.equal(wh.status, 200);
    return co.json.orderId;
  }

  async function getUltimate(client) {
    const shop = await client.req('/api/shop');
    assert.equal(shop.status, 200);
    return shop.json.products.find(p => p.sku === 'ultimate');
  }

  try {
    const admin = new Client(srv.baseUrl);
    assert.equal((await admin.req('/api/register', { method: 'POST', body: { username: 'boss', password: 'password123' } })).status, 200);
    setAdmin(srv.app.store, srv.app.store.findUserByUsername('boss'), true);
    assert.equal((await admin.req('/api/login', { method: 'POST', body: { username: 'boss', password: 'password123' } })).status, 200);

    for (const sku of ['ultimate', 'diy', 'food', 'fruit', 'single:peach', 'single:cat']) {
      assert.equal((await admin.req('/api/admin/product', { method: 'POST', body: { sku, active: true } })).status, 200);
    }

    // 1. Fresh user: $12.99
    const u1 = new Client(srv.baseUrl);
    assert.equal((await u1.req('/api/register', { method: 'POST', body: { username: 'u_single', password: 'password123' } })).status, 200);
    assert.equal((await getUltimate(u1)).amountCents, 1299);
    assert.equal((await getUltimate(u1)).creditCents, undefined);

    // Buy 1 single ($0.99) -> Ultimate becomes $12.00
    await buyAndPay(u1, 'single:cat', 99, 'evt-u1-single');
    let ult = await getUltimate(u1);
    assert.equal(ult.baseAmountCents, 1299);
    assert.equal(ult.creditCents, 99);
    assert.equal(ult.amountCents, 1200);

    // Checkout Ultimate at $12.00 and pay -> owned
    await buyAndPay(u1, 'ultimate', 1200, 'evt-u1-ult');
    ult = await getUltimate(u1);
    assert.equal(ult.owned, true);

    // 2. Buy DIY ($3.99) -> Ultimate becomes $9.00
    const uDiy = new Client(srv.baseUrl);
    assert.equal((await uDiy.req('/api/register', { method: 'POST', body: { username: 'u_diy', password: 'password123' } })).status, 200);
    await buyAndPay(uDiy, 'diy', 399, 'evt-udiy');
    ult = await getUltimate(uDiy);
    assert.equal(ult.amountCents, 900);
    assert.equal(ult.creditCents, 399);

    // 3. Buy Food ($6.99) -> Ultimate becomes $6.00
    const uFood = new Client(srv.baseUrl);
    assert.equal((await uFood.req('/api/register', { method: 'POST', body: { username: 'u_food', password: 'password123' } })).status, 200);
    await buyAndPay(uFood, 'food', 699, 'evt-ufood');
    ult = await getUltimate(uFood);
    assert.equal(ult.amountCents, 600);
    assert.equal(ult.creditCents, 699);

    // 4. Buy Fruit ($3.99) -> $9.00; then Food ($6.99) -> $2.01; then DIY ($3.99) -> $0.00 instant upgrade!
    const uCombo = new Client(srv.baseUrl);
    assert.equal((await uCombo.req('/api/register', { method: 'POST', body: { username: 'u_combo', password: 'password123' } })).status, 200);
    const fruitOrdId = await buyAndPay(uCombo, 'fruit', 399, 'evt-uc-fruit');
    ult = await getUltimate(uCombo);
    assert.equal(ult.amountCents, 900);
    assert.equal(ult.creditCents, 399);

    await buyAndPay(uCombo, 'food', 699, 'evt-uc-food');
    ult = await getUltimate(uCombo);
    assert.equal(ult.amountCents, 201);
    assert.equal(ult.creditCents, 1098);

    // Refunding fruit restores price to $6.00 (no ghost credit)
    assert.equal((await admin.req('/api/admin/refund', { method: 'POST', body: { orderId: fruitOrdId } })).status, 200);
    ult = await getUltimate(uCombo);
    assert.equal(ult.amountCents, 600);
    assert.equal(ult.creditCents, 699);

    // Re-buy fruit + DIY -> total paid = 699 + 399 + 399 = 1497 >= 1299 -> clamped to $0
    await buyAndPay(uCombo, 'fruit', 399, 'evt-uc-fruit2');
    await buyAndPay(uCombo, 'diy', 399, 'evt-uc-diy');
    ult = await getUltimate(uCombo);
    assert.equal(ult.amountCents, 0);
    assert.equal(ult.creditCents, 1299);

    // $0 checkout immediately unlocks Ultimate without external payment
    const freeReqId = crypto.randomUUID();
    const freeUp = await uCombo.req('/api/shop/checkout', {
      method: 'POST',
      body: { sku: 'ultimate', requestId: freeReqId },
    });
    assert.equal(freeUp.status, 200);
    assert.equal(freeUp.json.status, 'paid');
    assert.equal(freeUp.json.upgraded, true);
    assert.equal(freeUp.json.amountCents, 0);
    assert.ok(freeUp.json.me);
    assert.ok(freeUp.json.shop);
    assert.equal(freeUp.json.shop.products.find(p => p.sku === 'ultimate').owned, true);

    // Idempotent retry on same requestId returns same $0 upgraded order
    const freeRetry = await uCombo.req('/api/shop/checkout', {
      method: 'POST',
      body: { sku: 'ultimate', requestId: freeReqId },
    });
    assert.equal(freeRetry.status, 200);
    assert.equal(freeRetry.json.orderId, freeUp.json.orderId);
    assert.equal(freeRetry.json.upgraded, true);

    // 5. Overlap deduplication: buying single:peach ($0.99) then fruit pack ($3.99, 6 toys including peach)
    // does NOT credit peach twice: 99 + round(399 * 5/6) = 99 + 333 = 432 cents (instead of 498)
    const uOverlap = new Client(srv.baseUrl);
    assert.equal((await uOverlap.req('/api/register', { method: 'POST', body: { username: 'u_overlap', password: 'password123' } })).status, 200);
    await buyAndPay(uOverlap, 'single:peach', 99, 'evt-uo-peach');
    await buyAndPay(uOverlap, 'fruit', 399, 'evt-uo-fruit');
    ult = await getUltimate(uOverlap);
    assert.equal(ult.creditCents, 99 + Math.round((399 * 5) / 6));
    assert.equal(ult.amountCents, 1299 - ult.creditCents);
  } finally {
    await srv.cleanup();
  }
});
