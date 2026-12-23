import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { test } from 'node:test';
import { TaxCategory } from '@waffo/pancake-ts';
import {
  centsToDisplayAmount,
  createMockWebhookHeaders,
  createPancake,
  DEFAULT_WAFFO_STORE_ID,
  displayAmountToCents,
} from '../pancake.mjs';

const TEST_MERCHANT_ID = 'MER_0123456789abcdefghijkl';
const TEST_PRODUCT_ID = 'PROD_0123456789abcdefghijkl';

test('pancake defaults to disabled with configured store ID and supports live mode', () => {
  const disabled = createPancake({});
  assert.equal(disabled.mode, 'disabled');
  assert.equal(disabled.enabled, false);
  assert.equal(disabled.sandbox, true);
  assert.equal(disabled.storeId, DEFAULT_WAFFO_STORE_ID);

  const liveNoCreds = createPancake({ PANCAKE_MODE: 'live' });
  assert.equal(liveNoCreds.mode, 'live');
  assert.equal(liveNoCreds.enabled, false);
  assert.equal(liveNoCreds.sandbox, false);

  const prodAlias = createPancake({ PANCAKE_MODE: 'production' });
  assert.equal(prodAlias.mode, 'live');
  assert.equal(prodAlias.sandbox, false);
});

test('amount conversion helpers preserve display string semantics', () => {
  assert.equal(centsToDisplayAmount(999), '9.99');
  assert.equal(centsToDisplayAmount(199), '1.99');
  assert.equal(displayAmountToCents('9.99'), 999);
  assert.equal(displayAmountToCents('10'), 1000);
  assert.throws(() => displayAmountToCents('9.999'));
});

test('mock mode creates deterministic test checkout and verifies signed test webhooks', async () => {
  const now = 1766000000000;
  const secret = 'test-mock-secret-32-chars-minimum';
  const adapter = createPancake(
    {
      PANCAKE_MODE: 'mock',
      PANCAKE_MOCK_SECRET: secret,
    },
    { now: () => now }
  );

  assert.equal(adapter.mode, 'mock');
  assert.equal(adapter.enabled, true);

  const checkout = await adapter.createCheckout({
    orderId: 'ord-1',
    sku: 'ultimate',
    name: 'Ultimate Collection',
    amountCents: 999,
    currency: 'USD',
    buyerIdentity: 'alice',
  });
  assert.match(checkout.checkoutId, /^cs_mock_/);
  assert.match(checkout.checkoutUrl, /^https:\/\/sandbox\.pancake\.local\/checkout\//);

  const payload = JSON.stringify({
    eventId: 'evt-001',
    eventType: 'order.completed',
    mode: 'test',
    storeId: DEFAULT_WAFFO_STORE_ID,
    data: {
      orderMerchantExternalId: 'ord-1',
      orderId: 'po_test_001',
      chargedAmount: '9.99',
      currency: 'USD',
    },
  });
  const rawBody = Buffer.from(payload, 'utf8');
  const headers = createMockWebhookHeaders(rawBody, secret, now, 'order.completed');
  const verified = await adapter.verifyWebhook({ rawBody, headers });
  assert.equal(verified.status, 'paid');
  assert.equal(verified.orderId, 'ord-1');
  assert.equal(verified.amountCents, 999);

  // Tampered body must fail
  await assert.rejects(
    () => adapter.verifyWebhook({ rawBody: Buffer.from(payload.replace('9.99', '0.01')), headers }),
    /invalid_signature/
  );

  // Non-test mode payload must fail
  const liveBody = Buffer.from(payload.replace('"test"', '"prod"'), 'utf8');
  const liveHeaders = createMockWebhookHeaders(liveBody, secret, now, 'order.completed');
  await assert.rejects(
    () => adapter.verifyWebhook({ rawBody: liveBody, headers: liveHeaders }),
    /non_test_mode_webhook_rejected/
  );
});

test('sandbox mode uses @waffo/pancake-ts authenticated checkout and verifies RSA-SHA256 webhooks', async () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  const now = 1766000000000;
  const requests = [];
  const fakeFetch = async (url, init) => {
    requests.push({ url, init, body: JSON.parse(init.body) });
    if (url.endsWith('/v1/actions/auth/issue-session-token')) {
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            data: {
              token: 'tok_test_signed_jwt',
              expiresAt: '2026-12-23T15:00:00.000Z',
            },
          };
        },
      };
    }
    if (url.endsWith('/v1/actions/checkout/create-session')) {
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            data: {
              sessionId: 'cs_550e8400-e29b-41d4-a716-446655440000',
              checkoutUrl: 'https://checkout.waffo.ai/s/cs_550e8400',
              expiresAt: '2026-12-24T14:00:00.000Z',
            },
          };
        },
      };
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  const adapter = createPancake(
    {
      PANCAKE_MODE: 'sandbox',
      WAFFO_MERCHANT_ID: TEST_MERCHANT_ID,
      WAFFO_PRIVATE_KEY: privateKey,
      WAFFO_WEBHOOK_TEST_PUBLIC_KEY: publicKey,
      WAFFO_STORE_ID: DEFAULT_WAFFO_STORE_ID,
      WAFFO_PRODUCT_MAP: JSON.stringify({ fruit: TEST_PRODUCT_ID }),
      WAFFO_SUCCESS_URL: 'https://nienie.appbobo.cn/#shop-success',
    },
    { fetch: fakeFetch, now: () => now }
  );

  const checkout = await adapter.createCheckout({
    orderId: 'ORD_sb_test_1',
    sku: 'fruit',
    name: 'Fruit Collection',
    amountCents: 399,
    currency: 'USD',
    buyerIdentity: 'user:42',
    idempotencyKey: '550e8400-e29b-41d4-a716-446655440001',
  });
  assert.equal(checkout.checkoutId, 'cs_550e8400-e29b-41d4-a716-446655440000');
  assert.equal(checkout.checkoutUrl, 'https://checkout.waffo.ai/s/cs_550e8400#token=tok_test_signed_jwt');
  assert.equal(requests.length, 2);

  const tokenReq = requests.find(r => r.url === 'https://api.waffo.ai/v1/actions/auth/issue-session-token');
  const sessionReq = requests.find(r => r.url === 'https://api.waffo.ai/v1/actions/checkout/create-session');
  assert.ok(tokenReq, 'should issue customer session token');
  assert.ok(sessionReq, 'should create checkout session');
  assert.equal(tokenReq.body.buyerIdentity, 'user:42');
  assert.equal(tokenReq.body.productId, TEST_PRODUCT_ID);
  assert.equal(sessionReq.init.headers['X-Merchant-Id'], TEST_MERCHANT_ID);
  assert.equal(sessionReq.init.headers['X-Idempotency-Key'], '550e8400-e29b-41d4-a716-446655440001');
  assert.deepEqual(sessionReq.body.priceSnapshot, {
    amount: '3.99',
    taxCategory: TaxCategory.DigitalGoods,
  });
  assert.equal(sessionReq.body.orderMerchantExternalId, 'ORD_sb_test_1');

  // Verify outgoing SDK RSA-SHA256 signature against our public key
  const sessionPath = '/v1/actions/checkout/create-session';
  const bodyHash = crypto.createHash('sha256').update(sessionReq.init.body).digest('base64');
  const canonical = `POST\n${sessionPath}\n${sessionReq.init.headers['X-Timestamp']}\n${bodyHash}`;
  assert.equal(
    crypto.verify('sha256', Buffer.from(canonical), publicKey, Buffer.from(sessionReq.init.headers['X-Signature'], 'base64')),
    true
  );

  // Incoming RSA-SHA256 webhook verification (t=<ms>,v1=<base64>) via SDK
  const webhookPayload = JSON.stringify({
    id: 'evt_entity_1',
    timestamp: new Date(now).toISOString(),
    eventId: 'evt_sb_1',
    eventType: 'refund.succeeded',
    mode: 'test',
    storeId: DEFAULT_WAFFO_STORE_ID,
    data: {
      orderMerchantExternalId: 'ORD_sb_test_1',
      orderId: 'ORD_provider_1',
      refundedAmount: '3.99',
      currency: 'USD',
    },
  });
  const rawBody = Buffer.from(webhookPayload, 'utf8');
  const sig = crypto.sign('RSA-SHA256', Buffer.from(`${now}.${webhookPayload}`, 'utf8'), privateKey).toString('base64');

  const parsed = await adapter.verifyWebhook({
    rawBody,
    headers: {
      'x-waffo-signature': `t=${now},v1=${sig}`,
      'x-waffo-event': 'refund.succeeded',
    },
  });
  assert.equal(parsed.status, 'refunded');
  assert.equal(parsed.orderId, 'ORD_sb_test_1');
  assert.equal(parsed.amountCents, 399);

  // Wrong storeId must be rejected
  const wrongStorePayload = webhookPayload.replace(DEFAULT_WAFFO_STORE_ID, 'STO_otherStoreId0000000000');
  const wrongStoreSig = crypto
    .sign('RSA-SHA256', Buffer.from(`${now}.${wrongStorePayload}`, 'utf8'), privateKey)
    .toString('base64');
  await assert.rejects(
    () =>
      adapter.verifyWebhook({
        rawBody: Buffer.from(wrongStorePayload, 'utf8'),
        headers: { 'x-waffo-signature': `t=${now},v1=${wrongStoreSig}` },
      }),
    /store_id_mismatch/
  );

  // Expired timestamp must fail (> 45 min tolerance)
  const staleTs = now - 60 * 60 * 1000;
  const staleSig = crypto
    .sign('RSA-SHA256', Buffer.from(`${staleTs}.${webhookPayload}`, 'utf8'), privateKey)
    .toString('base64');
  await assert.rejects(
    () =>
      adapter.verifyWebhook({
        rawBody,
        headers: {
          'x-waffo-signature': `t=${staleTs},v1=${staleSig}`,
          'x-waffo-event': 'refund.succeeded',
        },
      }),
    /webhook_timestamp_expired/
  );
});

test('live mode enforces HTTPS successUrl, prod webhooks, and rejects test webhooks', async () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  const now = 1766000000000;
  const fakeFetch = async url => {
    if (url.endsWith('/v1/actions/auth/issue-session-token')) {
      return { ok: true, status: 200, async json() { return { data: { token: 'tok_live_jwt', expiresAt: '2026-12-23T18:00:00.000Z' } }; } };
    }
    if (url.endsWith('/v1/actions/checkout/create-session')) {
      return { ok: true, status: 200, async json() { return { data: { sessionId: 'cs_live_1', checkoutUrl: 'https://checkout.waffo.ai/s/cs_live_1' } }; } };
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  const live = createPancake(
    {
      PANCAKE_MODE: 'live',
      WAFFO_MERCHANT_ID: TEST_MERCHANT_ID,
      WAFFO_PRIVATE_KEY: privateKey,
      WAFFO_WEBHOOK_PROD_PUBLIC_KEY: publicKey,
      WAFFO_STORE_ID: DEFAULT_WAFFO_STORE_ID,
      WAFFO_PRODUCT_MAP: JSON.stringify({ fruit: TEST_PRODUCT_ID }),
      WAFFO_SUCCESS_URL: 'https://nienie.appbobo.cn/#shop-success',
    },
    { fetch: fakeFetch, now: () => now }
  );

  assert.equal(live.mode, 'live');
  assert.equal(live.sandbox, false);
  assert.equal(live.enabled, true);

  // Local HTTP successUrl must be rejected in live mode
  await assert.rejects(
    () => live.createCheckout({ orderId: 'ORD_live_bad', sku: 'fruit', name: 'Fruit', amountCents: 399, successUrl: 'http://127.0.0.1:8787/#shop-success' }),
    /invalid_success_url/
  );

  const checkout = await live.createCheckout({
    orderId: 'ORD_live_1',
    sku: 'fruit',
    name: 'Fruit Collection',
    amountCents: 399,
    buyerIdentity: 'user:7',
  });
  assert.equal(checkout.provider, 'pancake_live');
  assert.equal(checkout.sandbox, false);

  // Live mode accepts mode: "prod" webhook (including MoR sales tax on top of subtotal)
  const prodPayload = JSON.stringify({
    id: 'evt_live_1',
    eventId: 'evt_live_1',
    eventType: 'order.completed',
    mode: 'prod',
    storeId: DEFAULT_WAFFO_STORE_ID,
    data: {
      orderMerchantExternalId: 'ORD_live_1',
      orderId: 'ORD_waffo_live_1',
      chargedAmount: '4.35',
      listPrice: { subtotal: '3.99', total: '4.35', taxAmount: '0.36' },
      currency: 'USD',
    },
  });
  const prodSig = crypto.sign('RSA-SHA256', Buffer.from(`${now}.${prodPayload}`, 'utf8'), privateKey).toString('base64');
  const parsed = await live.verifyWebhook({
    rawBody: Buffer.from(prodPayload, 'utf8'),
    headers: { 'x-waffo-signature': `t=${now},v1=${prodSig}`, 'x-waffo-event': 'order.completed' },
  });
  assert.equal(parsed.provider, 'pancake_live');
  assert.equal(parsed.sandbox, false);
  assert.equal(parsed.status, 'paid');
  assert.equal(parsed.subtotalCents, 399);
  assert.equal(parsed.amountCents, 435);

  // Live mode must reject test-mode webhooks
  const testPayload = prodPayload.replace('"prod"', '"test"');
  const testSig = crypto.sign('RSA-SHA256', Buffer.from(`${now}.${testPayload}`, 'utf8'), privateKey).toString('base64');
  await assert.rejects(
    () => live.verifyWebhook({ rawBody: Buffer.from(testPayload, 'utf8'), headers: { 'x-waffo-signature': `t=${now},v1=${testSig}` } }),
    /non_prod_mode_webhook_rejected/
  );
});
