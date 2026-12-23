// Waffo Pancake payment adapter powered by the official @waffo/pancake-ts SDK.
// Supports disabled (default), mock (local tests), sandbox (Test Mode), and live (Production).
// Official skill / reference: https://pancake.waffo.ai/skill & https://docs.waffo.ai/

import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { TaxCategory, WaffoPancake, WaffoPancakeError, WebhookEventType } from '@waffo/pancake-ts';

export const DEFAULT_WAFFO_STORE_ID = 'STO_4e6MwE28yOBcI011uVS2bt';
const WEBHOOK_TOLERANCE_MS = 45 * 60 * 1000; // Official Waffo Pancake retry window is 45 minutes.

export function centsToDisplayAmount(amountCents) {
  if (!Number.isInteger(amountCents) || amountCents <= 0) {
    throw new Error('invalid_amount_cents');
  }
  return (amountCents / 100).toFixed(2);
}

export function displayAmountToCents(amountStr) {
  const s = String(amountStr ?? '').trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(s)) throw new Error('invalid_display_amount');
  const [whole, frac = ''] = s.split('.');
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}

export function resolvePrivateKey(env = process.env) {
  const raw = String(env.WAFFO_PRIVATE_KEY || '').trim();
  if (raw) return raw;
  const b64 = String(env.WAFFO_PRIVATE_KEY_BASE64 || '').trim();
  if (b64) return Buffer.from(b64, 'base64').toString('utf8').trim();
  const keyFile = String(env.WAFFO_PRIVATE_KEY_FILE || '').trim();
  if (keyFile) return readFileSync(keyFile, 'utf8').trim();
  return '';
}

export function resolveWebhookPublicKey(env = process.env, mode = 'sandbox') {
  const envSpecific =
    mode === 'live'
      ? env.WAFFO_WEBHOOK_PROD_PUBLIC_KEY
      : env.WAFFO_WEBHOOK_TEST_PUBLIC_KEY;
  const raw = String(envSpecific || env.WAFFO_WEBHOOK_PUBLIC_KEY || '').trim();
  if (raw) return raw;
  const b64 = String(env.WAFFO_WEBHOOK_PUBLIC_KEY_BASE64 || '').trim();
  if (b64) return Buffer.from(b64, 'base64').toString('utf8').trim();
  return '';
}

function getHeader(headers, name) {
  if (!headers || typeof headers !== 'object') return '';
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) return Array.isArray(v) ? v[0] || '' : String(v || '');
  }
  return '';
}

function parseSignatureHeader(headerValue) {
  if (typeof headerValue !== 'string' || !headerValue.trim()) {
    throw new Error('missing_signature');
  }
  const parts = Object.create(null);
  for (const seg of headerValue.split(',')) {
    const idx = seg.indexOf('=');
    if (idx <= 0) continue;
    const key = seg.slice(0, idx).trim();
    const val = seg.slice(idx + 1).trim();
    if (key && val) parts[key] = val;
  }
  if (!parts.t || !parts.v1 || !/^\d+$/.test(parts.t)) {
    throw new Error('malformed_signature');
  }
  return { timestampMs: Number(parts.t), signature: parts.v1 };
}

function parseProductMap(raw) {
  if (!raw || typeof raw !== 'string') return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function createMockWebhookHeaders(rawBody, secret, nowMs = Date.now(), eventType = WebhookEventType.OrderCompleted) {
  const bodyText = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody);
  const t = String(nowMs);
  const sig = createHmac('sha256', secret).update(`${t}.${bodyText}`, 'utf8').digest('base64');
  return {
    'x-waffo-signature': `t=${t},v1=${sig}`,
    'x-waffo-event': eventType,
  };
}

function mapVerifyError(err) {
  const msg = String(err?.message || '');
  if (/Missing X-Waffo-Signature/i.test(msg)) return new Error('missing_signature');
  if (/Malformed X-Waffo-Signature|Invalid timestamp/i.test(msg)) return new Error('malformed_signature');
  if (/timestamp outside tolerance/i.test(msg)) return new Error('webhook_timestamp_expired');
  if (/Invalid webhook signature/i.test(msg)) return new Error('invalid_signature');
  return err instanceof Error ? err : new Error(msg || 'invalid_webhook');
}

function formatSdkError(err) {
  if (err instanceof WaffoPancakeError) {
    const detail = err.errors?.[0]?.message || `http_${err.status}`;
    return new Error(`pancake_checkout_failed:${detail}`);
  }
  return err instanceof Error ? err : new Error(String(err || 'pancake_checkout_failed'));
}

export function createPancake(env = process.env, opts = {}) {
  const rawMode = String(env.PANCAKE_MODE || 'disabled').trim().toLowerCase();
  const mode =
    rawMode === 'live' || rawMode === 'prod' || rawMode === 'production'
      ? 'live'
      : rawMode === 'sandbox' || rawMode === 'mock'
        ? rawMode
        : 'disabled';
  const isLive = mode === 'live';
  const isRemote = mode === 'sandbox' || mode === 'live';
  const waffoEnv = isLive ? 'prod' : 'test';
  const providerName = mode === 'mock' ? 'pancake_mock' : isLive ? 'pancake_live' : 'pancake_sandbox';
  const now = opts.now || (() => Date.now());

  const merchantId = String(env.WAFFO_MERCHANT_ID || '').trim();
  const privateKey = isRemote ? resolvePrivateKey(env) : '';
  const webhookPublicKey = resolveWebhookPublicKey(env, mode);
  const storeId = String(env.WAFFO_STORE_ID || DEFAULT_WAFFO_STORE_ID).trim();
  const baseUrl = String(env.WAFFO_BASE_URL || '').trim();
  const successUrlDefault = String(env.WAFFO_SUCCESS_URL || '').trim();
  const productMap = parseProductMap(env.WAFFO_PRODUCT_MAP);
  const mockSecret = String(env.PANCAKE_MOCK_SECRET || '').trim();
  const mockBaseUrl = String(env.PANCAKE_MOCK_CHECKOUT_BASE || 'https://sandbox.pancake.local/checkout').replace(
    /\/+$/,
    ''
  );

  let client = null;
  if (isRemote && merchantId && privateKey) {
    client = new WaffoPancake({
      merchantId,
      privateKey,
      environment: waffoEnv,
      ...(baseUrl ? { baseUrl } : {}),
      ...(webhookPublicKey ? { webhookPublicKey: { [waffoEnv]: webhookPublicKey } } : {}),
      ...(opts.fetch ? { fetch: opts.fetch } : {}),
    });
  }

  const enabled = (isRemote && Boolean(client)) || (mode === 'mock' && Boolean(mockSecret));

  const isLocalHttpUrl = url => /^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?(?:\/|$)/i.test(url);

  async function createCheckout({
    orderId,
    sku,
    name,
    amountCents,
    currency = 'USD',
    buyerIdentity,
    buyerEmail,
    pancakeProductId,
    successUrl,
    idempotencyKey,
  }) {
    if (!orderId || typeof orderId !== 'string') throw new Error('invalid_order_id');
    if (!Number.isInteger(amountCents) || amountCents <= 0) throw new Error('invalid_amount');
    if (currency !== 'USD') throw new Error('unsupported_currency');

    if (mode === 'disabled') {
      throw new Error('pancake_disabled');
    }

    if (mode === 'mock') {
      if (!mockSecret) throw new Error('mock_secret_missing');
      const checkoutId = `cs_mock_${randomUUID()}`;
      const params = new URLSearchParams({
        orderId,
        sku: String(sku || ''),
        amount: centsToDisplayAmount(amountCents),
        currency,
        sandbox: '1',
      });
      return {
        checkoutId,
        checkoutUrl: `${mockBaseUrl}/${checkoutId}?${params.toString()}`,
        sandbox: true,
        provider: 'pancake_mock',
      };
    }

    if (!client) {
      throw new Error('pancake_credentials_missing');
    }
    const resolvedProductId = String(pancakeProductId || productMap[sku] || '').trim();
    if (!resolvedProductId) {
      throw new Error('pancake_product_id_missing');
    }
    const resolvedSuccessUrl = String(successUrl || successUrlDefault || '').trim();
    if (
      resolvedSuccessUrl &&
      !/^https:\/\//i.test(resolvedSuccessUrl) &&
      (isLive || !isLocalHttpUrl(resolvedSuccessUrl))
    ) {
      throw new Error('invalid_success_url');
    }

    const sessionParams = {
      productId: resolvedProductId,
      currency,
      priceSnapshot: {
        amount: centsToDisplayAmount(amountCents),
        taxCategory: TaxCategory.DigitalGoods,
      },
      orderMerchantExternalId: orderId,
      metadata: {
        orderId,
        sku: String(sku || ''),
        productName: String(name || ''),
        ...(buyerIdentity ? { buyerIdentity: String(buyerIdentity) } : {}),
      },
      ...(buyerEmail ? { buyerEmail: String(buyerEmail) } : {}),
      ...(resolvedSuccessUrl ? { successUrl: resolvedSuccessUrl } : {}),
    };
    const reqOpts = idempotencyKey ? { idempotencyKey: String(idempotencyKey) } : undefined;

    let result;
    try {
      if (buyerIdentity) {
        result = await client.checkout.authenticated.create(
          {
            ...sessionParams,
            buyerIdentity: String(buyerIdentity),
          },
          reqOpts
        );
      } else {
        result = await client.checkout.anonymous.create(sessionParams, reqOpts);
      }
    } catch (err) {
      throw formatSdkError(err);
    }

    if (!result?.checkoutUrl || typeof result.checkoutUrl !== 'string') {
      throw new Error('pancake_missing_checkout_url');
    }
    return {
      checkoutId: String(result.sessionId || ''),
      checkoutUrl: result.checkoutUrl,
      sandbox: !isLive,
      provider: providerName,
    };
  }

  async function verifyWebhook({ headers, rawBody }) {
    if (mode === 'disabled') throw new Error('pancake_disabled');
    const bodyBuf = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody ?? ''), 'utf8');
    const bodyText = bodyBuf.toString('utf8');
    const sigHeader = getHeader(headers, 'x-waffo-signature');

    let payload;
    if (mode === 'mock') {
      if (!mockSecret) throw new Error('mock_secret_missing');
      const { timestampMs, signature } = parseSignatureHeader(sigHeader);
      if (Math.abs(now() - timestampMs) > WEBHOOK_TOLERANCE_MS) {
        throw new Error('webhook_timestamp_expired');
      }
      const expected = createHmac('sha256', mockSecret).update(`${timestampMs}.${bodyText}`, 'utf8').digest();
      let actual;
      try {
        actual = Buffer.from(signature, 'base64');
      } catch {
        throw new Error('invalid_signature');
      }
      if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
        throw new Error('invalid_signature');
      }
      try {
        payload = JSON.parse(bodyText);
      } catch {
        throw new Error('invalid_webhook_json');
      }
    } else {
      if (!client) throw new Error('pancake_credentials_missing');
      const { timestampMs } = parseSignatureHeader(sigHeader);
      if (Math.abs(now() - timestampMs) > WEBHOOK_TOLERANCE_MS) {
        throw new Error('webhook_timestamp_expired');
      }
      try {
        payload = client.webhooks.verify(bodyText, sigHeader, {
          environment: waffoEnv,
          toleranceMs: 0, // Clock-checked above with injectable `now` for deterministic tests & 45m window.
          ...(webhookPublicKey ? { publicKey: webhookPublicKey } : {}),
        });
      } catch (err) {
        if (err instanceof SyntaxError) throw new Error('invalid_webhook_json');
        throw mapVerifyError(err);
      }
    }

    if (!payload || typeof payload !== 'object') throw new Error('invalid_webhook_json');

    // Enforce strict environment isolation: live mode accepts only prod webhooks; sandbox/mock accept only test webhooks.
    if (isLive && payload.mode !== 'prod') {
      throw new Error('non_prod_mode_webhook_rejected');
    }
    if (!isLive && payload.mode !== 'test') {
      throw new Error('non_test_mode_webhook_rejected');
    }
    if (storeId && payload.storeId && payload.storeId !== storeId) {
      throw new Error('store_id_mismatch');
    }

    const eventType = String(payload.eventType || getHeader(headers, 'x-waffo-event') || '').trim();
    const eventId = String(payload.eventId || payload.id || '').trim();
    if (!eventType || !eventId) throw new Error('missing_event_identity');

    const data = payload.data && typeof payload.data === 'object' ? payload.data : {};
    const orderId = String(
      data.orderMerchantExternalId || data.orderMetadata?.orderId || data.metadata?.orderId || ''
    ).trim();
    if (!orderId) throw new Error('missing_order_id');

    const currency = String(data.currency || '').trim().toUpperCase();
    if (!currency) throw new Error('missing_currency');

    let status;
    let rawAmount;
    let rawSubtotal = data.listPrice?.subtotal ?? data.subtotal ?? null;
    if (eventType === WebhookEventType.OrderCompleted) {
      status = 'paid';
      rawAmount = data.chargedAmount ?? data.listPrice?.total ?? data.total ?? data.amount;
    } else if (eventType === WebhookEventType.RefundSucceeded) {
      status = 'refunded';
      rawAmount = data.refundedAmount ?? data.originalPayment?.total ?? data.amount ?? data.total;
      rawSubtotal = data.originalPayment?.subtotal ?? rawSubtotal;
    } else {
      throw new Error(`unsupported_event_type:${eventType}`);
    }

    const amountCents =
      typeof data.amountCents === 'number' && Number.isInteger(data.amountCents)
        ? data.amountCents
        : displayAmountToCents(rawAmount);
    const subtotalCents =
      rawSubtotal != null && String(rawSubtotal).trim() !== ''
        ? displayAmountToCents(rawSubtotal)
        : null;

    return {
      provider: providerName,
      eventType,
      eventId,
      orderId,
      providerOrderId: String(data.orderId || data.paymentId || ''),
      status,
      amountCents,
      subtotalCents,
      currency,
      sandbox: !isLive,
    };
  }

  async function fetchOrder(externalOrderId) {
    if (!isRemote || !client || !externalOrderId) return null;
    const res = await client.graphql.query({
      query: `query ($storeId: String!, $limit: Int) {
        onetimeOrders(storeId: $storeId, limit: $limit) {
          id
          status
          currency
          total { amount display currency }
          subtotal { amount display currency }
          testMode
          orderMerchantExternalId
          updatedAt
        }
      }`,
      variables: { storeId, limit: 50 },
    });
    if (res.errors?.length) {
      throw new Error(`pancake_graphql_failed:${res.errors[0].message}`);
    }
    const list = res.data?.onetimeOrders ?? [];
    const expectedTestMode = !isLive;
    const match = list.find(o => o && o.testMode === expectedTestMode && o.orderMerchantExternalId === externalOrderId);
    if (!match) return null;
    const parseMoneyCents = money => {
      if (!money || typeof money !== 'object') return null;
      if (typeof money.amount === 'string' && /^\d+$/.test(money.amount)) return Number(money.amount);
      if (typeof money.display === 'string') return displayAmountToCents(money.display);
      return null;
    };
    const statusLower = String(match.status || '').toLowerCase();
    return {
      provider: providerName,
      providerOrderId: String(match.id || ''),
      orderId: externalOrderId,
      currency: String(match.currency || '').trim().toUpperCase(),
      status: statusLower === 'completed' ? 'paid' : statusLower === 'refunded' ? 'refunded' : statusLower,
      subtotalCents: parseMoneyCents(match.subtotal),
      totalCents: parseMoneyCents(match.total),
    };
  }

  return {
    mode,
    enabled,
    sandbox: !isLive,
    storeId,
    client,
    createCheckout,
    verifyWebhook,
    fetchOrder,
    fetchSandboxOrder: fetchOrder,
  };
}
