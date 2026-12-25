// Shop, orders, entitlements & sandbox revenue module.
// All toys remain free by default: seeded products start inactive (active = 0) and global toy rules default to allowed.

import { randomUUID } from 'node:crypto';
import { isValidUuid } from './auth.mjs';

const iso = ms => (ms == null ? null : new Date(Number(ms)).toISOString());

export const BUNDLE_TOYS = {
  fruit: ['peach', 'mango', 'melon', 'berry', 'apple', 'citrus'],
  food: [
    'sweetpotato',
    'pineapple',
    'burger',
    'fries',
    'donut',
    'carrot',
    'hotdog',
    'bread',
    'ice',
    'egg',
    'choco',
    'cake',
  ],
  diy: ['diy'],
};

const TOY_LABELS = {
  diy: 'DIY Wax-Dip Studio',
  sweetpotato: 'Molten Sweet Potato',
  pineapple: 'Crispy Pineapple Bun',
  peach: 'Bursting White Peach',
  crisp: 'Crunchy Squishy',
  layer: 'Layered Crunchy Squishy',
  burger: 'Squishy Burger',
  fries: 'Squishy Fries',
  donut: 'Squishy Donut',
  carrot: 'Squishy Carrot',
  hotdog: 'Squishy Hot Dog',
  bread: 'Squishy Bread',
  ice: 'Crispy Ice Cream',
  egg: 'Salted Duck Egg',
  mango: 'Bursting Mango Squishy',
  choco: 'Chocolate Crispy Ball',
  melon: 'Squishy Watermelon',
  berry: 'Squishy Strawberry',
  apple: 'Apple Slice Squishy',
  citrus: 'Citrus Slice Squishy',
  malt: 'Maltose Squishy',
  bead: 'Pink Bead Squishy',
  pearl: 'Blue Pearl Squishy',
  brick: 'Building Block Squishy',
  butter: 'Butter Stick Squishy',
  fizz: 'Fizzy Pouch Squishy',
  fizzO: 'Orange Soda Squishy',
  fizzC: 'Cola Soda Squishy',
  fizzL: 'Lychee Soda Squishy',
  soap: 'Soap Ball Squishy',
  cake: 'Strawberry Cake',
  cat: 'Cream Kitty',
  slime: 'Slime',
};

const SHOP_SCHEMA = `
CREATE TABLE IF NOT EXISTS products (
  sku TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('single', 'bundle')),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  toy_ids TEXT NOT NULL,
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  currency TEXT NOT NULL DEFAULT 'USD',
  active INTEGER NOT NULL DEFAULT 0 CHECK (active IN (0, 1)),
  pancake_product_id TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 100,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL UNIQUE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sku TEXT NOT NULL REFERENCES products(sku),
  amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0),
  currency TEXT NOT NULL DEFAULT 'USD',
  status TEXT NOT NULL CHECK (status IN ('pending', 'paid', 'refunded', 'failed')),
  provider TEXT NOT NULL,
  checkout_id TEXT NOT NULL DEFAULT '',
  checkout_url TEXT NOT NULL DEFAULT '',
  provider_order_id TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  paid_at INTEGER,
  refunded_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status, created_at DESC);

CREATE TABLE IF NOT EXISTS entitlements (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  toy_id TEXT NOT NULL,
  source_order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  granted_at INTEGER NOT NULL,
  revoked_at INTEGER,
  PRIMARY KEY (user_id, toy_id, source_order_id)
);
CREATE INDEX IF NOT EXISTS idx_entitlements_active ON entitlements(user_id, toy_id) WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS webhook_events (
  provider TEXT NOT NULL,
  event_type TEXT NOT NULL,
  event_id TEXT NOT NULL,
  order_id TEXT NOT NULL,
  processed_at INTEGER NOT NULL,
  PRIMARY KEY (provider, event_type, event_id)
);
`;

export function initShop(store, catalog, now = Date.now()) {
  const db = store.db;
  db.exec(SHOP_SCHEMA);

  // Migrate legacy orders table whose CHECK restricted amount_cents > 0 so $0 credit upgrades can be recorded.
  const ordersSql = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'orders'")
    .get()?.sql || '';
  if (ordersSql.includes('amount_cents > 0')) {
    db.exec('PRAGMA foreign_keys = OFF');
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(`
        CREATE TABLE orders_new (
          id TEXT PRIMARY KEY,
          request_id TEXT NOT NULL UNIQUE,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          sku TEXT NOT NULL REFERENCES products(sku),
          amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0),
          currency TEXT NOT NULL DEFAULT 'USD',
          status TEXT NOT NULL CHECK (status IN ('pending', 'paid', 'refunded', 'failed')),
          provider TEXT NOT NULL,
          checkout_id TEXT NOT NULL DEFAULT '',
          checkout_url TEXT NOT NULL DEFAULT '',
          provider_order_id TEXT NOT NULL DEFAULT '',
          created_at INTEGER NOT NULL,
          paid_at INTEGER,
          refunded_at INTEGER
        );
        INSERT INTO orders_new SELECT * FROM orders;
        DROP TABLE orders;
        ALTER TABLE orders_new RENAME TO orders;
        CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status, created_at DESC);
      `);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    } finally {
      db.exec('PRAGMA foreign_keys = ON');
    }
  }

  const allToys = [...catalog];
  const insert = db.prepare(`
    INSERT OR IGNORE INTO products
      (sku, kind, name, description, toy_ids, amount_cents, currency, active, pancake_product_id, sort_order, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 'USD', 0, '', ?, ?)
  `);

  const bundles = [
    {
      sku: 'ultimate',
      name: 'Ultimate Collection',
      description: 'Permanent unlock for every current squishy toy and DIY Wax-Dip Studio.',
      toyIds: allToys,
      amountCents: 1299,
      sortOrder: 1,
    },
    {
      sku: 'diy',
      name: 'DIY Wax-Dip Studio',
      description: 'Permanent access to custom shapes, molten cores, wax layers and toppings.',
      toyIds: ['diy'],
      amountCents: 399,
      sortOrder: 2,
    },
    {
      sku: 'food',
      name: 'Food Collection',
      description: '12 crispy food & bakery squishies.',
      toyIds: BUNDLE_TOYS.food.filter(id => allToys.includes(id)),
      amountCents: 699,
      sortOrder: 3,
    },
    {
      sku: 'fruit',
      name: 'Fruit Collection',
      description: '6 bursting fruit squishies.',
      toyIds: BUNDLE_TOYS.fruit.filter(id => allToys.includes(id)),
      amountCents: 399,
      sortOrder: 4,
    },
  ];

  db.exec('BEGIN IMMEDIATE');
  try {
    for (const b of bundles) {
      insert.run(b.sku, 'bundle', b.name, b.description, JSON.stringify(b.toyIds), b.amountCents, b.sortOrder, now);
    }
    let idx = 20;
    for (const toyId of allToys) {
      if (toyId === 'diy') continue;
      const label = TOY_LABELS[toyId] || toyId;
      insert.run(
        `single:${toyId}`,
        'single',
        label,
        `Permanent single unlock for ${label}.`,
        JSON.stringify([toyId]),
        99,
        idx++,
        now
      );
    }
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

export function userEntitlements(store, userId) {
  if (!userId) return new Set();
  const rows = store.db
    .prepare('SELECT DISTINCT toy_id FROM entitlements WHERE user_id = ? AND revoked_at IS NULL')
    .all(userId);
  return new Set(rows.map(r => r.toy_id));
}

export function hasEntitlement(store, userId, toyId) {
  if (!userId) return false;
  return !!store.db
    .prepare('SELECT 1 FROM entitlements WHERE user_id = ? AND toy_id = ? AND revoked_at IS NULL LIMIT 1')
    .get(userId, toyId);
}

function parseToyIds(raw) {
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function computeSeparateValueCents(toyIds, priceByToyId) {
  if (!Array.isArray(toyIds) || toyIds.length <= 1) return null;
  let total = 0;
  for (const id of toyIds) {
    const unit = priceByToyId.get(id);
    if (!Number.isFinite(unit) || unit <= 0) return null;
    total += unit;
  }
  return total;
}

function isUltimateRow(row) {
  return Boolean(row && row.sku === 'ultimate');
}

export function computeUltimateUpgradeCreditCents(store, userId, ultimateRow) {
  if (!userId || !ultimateRow) return 0;
  const ultimateToys = new Set(parseToyIds(ultimateRow.toy_ids));
  if (!ultimateToys.size) return 0;

  const paidOrders = store.db
    .prepare(
      `SELECT o.id, o.sku, o.amount_cents, o.currency, p.toy_ids
         FROM orders o JOIN products p ON p.sku = o.sku
        WHERE o.user_id = ?
          AND o.status = 'paid'
          AND o.sku != ?
          AND o.currency = ?
          AND o.amount_cents > 0
        ORDER BY o.paid_at ASC, o.created_at ASC, o.id ASC`
    )
    .all(userId, ultimateRow.sku, ultimateRow.currency || 'USD');

  if (!paidOrders.length) return 0;

  const activeEntitlementRows = store.db
    .prepare(
      `SELECT source_order_id, toy_id
         FROM entitlements
        WHERE user_id = ? AND revoked_at IS NULL`
    )
    .all(userId);
  const activeByOrder = new Map();
  for (const r of activeEntitlementRows) {
    let set = activeByOrder.get(r.source_order_id);
    if (!set) {
      set = new Set();
      activeByOrder.set(r.source_order_id, set);
    }
    set.add(r.toy_id);
  }

  // Deduplicate overlapping toys across paid orders so the same toy is never credited twice.
  // Earlier orders credit their full paid amount for the eligible toys they grant; later overlapping
  // orders only credit the pro-rata share of newly covered eligible toys.
  const creditedToys = new Set();
  let totalCredit = 0;
  for (const o of paidOrders) {
    const activeToys = activeByOrder.get(o.id);
    if (!activeToys || activeToys.size === 0) continue;
    const orderToys = parseToyIds(o.toy_ids).filter(id => activeToys.has(id) && ultimateToys.has(id));
    if (!orderToys.length) continue;
    const uniqueOrderToys = [...new Set(orderToys)];
    const newlyCovered = uniqueOrderToys.filter(id => !creditedToys.has(id));
    if (!newlyCovered.length) continue;
    const paidCents = Number(o.amount_cents);
    const creditCents =
      newlyCovered.length === uniqueOrderToys.length
        ? paidCents
        : Math.round((paidCents * newlyCovered.length) / uniqueOrderToys.length);
    totalCredit += creditCents;
    for (const id of newlyCovered) creditedToys.add(id);
  }

  return Math.min(Number(ultimateRow.amount_cents), Math.max(0, totalCredit));
}

function formatProduct(row, ownedSet, priceByToyId = null, upgradeCreditCents = 0) {
  const toyIds = parseToyIds(row.toy_ids);
  const owned = ownedSet ? toyIds.length > 0 && toyIds.every(id => ownedSet.has(id)) : false;
  const baseAmountCents = Number(row.amount_cents);
  const appliedCreditCents =
    !owned && isUltimateRow(row) && upgradeCreditCents > 0
      ? Math.min(baseAmountCents, Math.max(0, Math.round(upgradeCreditCents)))
      : 0;
  const amountCents = Math.max(0, baseAmountCents - appliedCreditCents);
  const separateTotalCents =
    row.kind === 'bundle' && priceByToyId ? computeSeparateValueCents(toyIds, priceByToyId) : null;
  const hasRealSavings = separateTotalCents != null && separateTotalCents > amountCents;
  const savePct = hasRealSavings ? Math.round(((separateTotalCents - amountCents) / separateTotalCents) * 100) : 0;
  return {
    sku: row.sku,
    kind: row.kind,
    name: row.name,
    description: row.description,
    toyIds,
    amountCents,
    baseAmountCents,
    ...(appliedCreditCents > 0 ? { creditCents: appliedCreditCents } : {}),
    currency: row.currency,
    active: Boolean(row.active),
    owned,
    ...(hasRealSavings ? { separateTotalCents, savePct } : {}),
  };
}

function formatOrder(row) {
  return {
    orderId: row.id,
    sku: row.sku,
    name: row.product_name,
    toyIds: parseToyIds(row.toy_ids),
    amountCents: Number(row.amount_cents),
    currency: row.currency,
    status: row.status,
    provider: row.provider,
    createdAt: iso(row.created_at),
    paidAt: iso(row.paid_at),
    refundedAt: iso(row.refunded_at),
    ...(row.username ? { username: row.username } : {}),
  };
}

export function getShopPayload(store, session, pancake) {
  const userId = session?.kind === 'user' ? session.userId : null;
  const ownedSet = userEntitlements(store, userId);
  const allRows = store.db
    .prepare('SELECT * FROM products ORDER BY sort_order ASC, sku ASC')
    .all();
  const priceByToyId = new Map();
  for (const row of allRows) {
    const ids = parseToyIds(row.toy_ids);
    if (ids.length === 1 && (row.kind === 'single' || row.sku === 'diy')) {
      priceByToyId.set(ids[0], Number(row.amount_cents));
    }
  }
  const productRows = allRows.filter(r => Boolean(r.active));
  const ultimateRow = allRows.find(isUltimateRow) || null;
  const ultimateCreditCents =
    userId && ultimateRow ? computeUltimateUpgradeCreditCents(store, userId, ultimateRow) : 0;
  const orderRows = userId
    ? store.db
        .prepare(
          `SELECT o.*, p.name AS product_name, p.toy_ids
             FROM orders o JOIN products p ON p.sku = o.sku
            WHERE o.user_id = ?
            ORDER BY o.created_at DESC
            LIMIT 50`
        )
        .all(userId)
    : [];
  return {
    sandbox: Boolean(pancake.sandbox),
    mode: pancake.mode,
    checkoutEnabled: pancake.enabled,
    products: productRows.map(r =>
      formatProduct(r, ownedSet, priceByToyId, isUltimateRow(r) ? ultimateCreditCents : 0)
    ),
    orders: orderRows.map(formatOrder),
  };
}

export async function createCheckoutOrder(store, session, body, pancake, now) {
  if (!session || session.kind !== 'user' || !session.userId) {
    return { status: 401, error: 'login_required' };
  }
  const { sku, requestId } = body || {};
  if (typeof sku !== 'string' || !sku.trim()) return { status: 400, error: 'invalid_sku' };
  if (!isValidUuid(requestId)) return { status: 400, error: 'invalid_request_id' };

  const normReqId = requestId.toLowerCase();
  const existing = store.db
    .prepare('SELECT * FROM orders WHERE request_id = ?')
    .get(normReqId);
  if (existing) {
    if (Number(existing.user_id) !== session.userId || existing.sku !== sku) {
      return { status: 409, error: 'request_id_conflict' };
    }
    return {
      status: 200,
      payload: {
        orderId: existing.id,
        checkoutUrl: existing.checkout_url,
        status: existing.status,
        amountCents: Number(existing.amount_cents),
        ...(existing.status === 'paid' && existing.provider === 'upgrade_credit' ? { upgraded: true } : {}),
        sandbox: existing.provider !== 'pancake_live',
      },
    };
  }

  const product = store.db.prepare('SELECT * FROM products WHERE sku = ?').get(sku);
  if (!product) return { status: 404, error: 'unknown_sku' };
  if (!product.active) return { status: 400, error: 'product_inactive' };
  if (!pancake.enabled) return { status: 503, error: 'checkout_disabled' };

  const owned = userEntitlements(store, session.userId);
  const toyIds = parseToyIds(product.toy_ids);
  if (toyIds.length > 0 && toyIds.every(id => owned.has(id))) {
    return { status: 409, error: 'already_owned' };
  }

  const baseAmountCents = Number(product.amount_cents);
  const creditCents = isUltimateRow(product)
    ? computeUltimateUpgradeCreditCents(store, session.userId, product)
    : 0;
  const finalAmountCents = Math.max(0, baseAmountCents - creditCents);
  const orderId = `ORD_${randomUUID().replace(/-/g, '').slice(0, 20)}`;

  // If eligible previous purchases fully cover the Ultimate Collection price ($0 due), grant immediately without external checkout.
  if (finalAmountCents === 0) {
    const db = store.db;
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        `INSERT INTO orders
          (id, request_id, user_id, sku, amount_cents, currency, status, provider, checkout_id, checkout_url, created_at, paid_at)
         VALUES (?, ?, ?, ?, 0, ?, 'paid', 'upgrade_credit', '', '', ?, ?)`
      ).run(orderId, normReqId, session.userId, product.sku, product.currency, now, now);
      const grant = db.prepare(
        `INSERT INTO entitlements (user_id, toy_id, source_order_id, granted_at, revoked_at)
         VALUES (?, ?, ?, ?, NULL)
         ON CONFLICT(user_id, toy_id, source_order_id) DO UPDATE SET revoked_at = NULL`
      );
      for (const toyId of toyIds) {
        grant.run(session.userId, toyId, orderId, now);
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
    return {
      status: 200,
      payload: {
        orderId,
        checkoutUrl: '',
        status: 'paid',
        upgraded: true,
        amountCents: 0,
        creditCents,
        sandbox: Boolean(pancake.sandbox),
      },
    };
  }

  let checkout;
  try {
    checkout = await pancake.createCheckout({
      orderId,
      sku: product.sku,
      name: creditCents > 0 ? `${product.name} (Upgrade)` : product.name,
      amountCents: finalAmountCents,
      currency: product.currency,
      buyerIdentity: `user:${session.userId}`,
      pancakeProductId: product.pancake_product_id || undefined,
      idempotencyKey: normReqId,
    });
  } catch (err) {
    return { status: 502, error: err?.message || 'checkout_provider_error' };
  }

  store.db
    .prepare(
      `INSERT INTO orders
        (id, request_id, user_id, sku, amount_cents, currency, status, provider, checkout_id, checkout_url, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`
    )
    .run(
      orderId,
      normReqId,
      session.userId,
      product.sku,
      finalAmountCents,
      product.currency,
      checkout.provider || pancake.mode,
      checkout.checkoutId || '',
      checkout.checkoutUrl,
      now
    );

  try { store.ga4?.remember(orderId, body.ga4); }
  catch { console.warn('GA4 attribution unavailable'); }
  return {
    status: 200,
    payload: {
      orderId,
      checkoutUrl: checkout.checkoutUrl,
      status: 'pending',
      amountCents: finalAmountCents,
      ...(creditCents > 0 ? { creditCents } : {}),
      sandbox: Boolean(pancake.sandbox),
    },
  };
}

export async function handleShopWebhook(store, headers, rawBody, pancake, now) {
  let event;
  try {
    event = await pancake.verifyWebhook({ headers, rawBody });
  } catch (err) {
    const msg = err?.message || 'invalid_webhook';
    if (msg === 'pancake_disabled') return { status: 503, error: msg };
    if (msg.startsWith('unsupported_event_type:')) return { status: 200, payload: { ok: true, ignored: true } };
    return { status: 400, error: msg };
  }

  const db = store.db;
  db.exec('BEGIN IMMEDIATE');
  try {
    const dup = db
      .prepare('SELECT 1 FROM webhook_events WHERE provider = ? AND event_type = ? AND event_id = ?')
      .get(event.provider, event.eventType, event.eventId);
    if (dup) {
      db.exec('COMMIT');
      return { status: 200, payload: { ok: true, duplicate: true } };
    }

    const order = db
      .prepare(
        `SELECT o.*, p.toy_ids
           FROM orders o JOIN products p ON p.sku = o.sku
          WHERE o.id = ?`
      )
      .get(event.orderId);
    if (!order) {
      db.exec('ROLLBACK');
      return { status: 404, error: 'order_not_found' };
    }

    if (event.provider !== order.provider) {
      db.exec('ROLLBACK');
      return { status: 400, error: 'provider_mismatch' };
    }
    if (event.currency !== order.currency) {
      db.exec('ROLLBACK');
      return { status: 400, error: 'currency_mismatch' };
    }
    const expectedCents = Number(order.amount_cents);
    // MoR checkout may add sales tax/VAT on top of list price: accept exact subtotal match, or charged >= list when subtotal absent.
    const amountMatches =
      event.subtotalCents != null
        ? event.subtotalCents === expectedCents
        : event.amountCents === expectedCents || (event.provider === 'pancake_live' && event.amountCents >= expectedCents);
    if (event.status === 'paid' && !amountMatches) {
      db.exec('ROLLBACK');
      return { status: 400, error: 'amount_mismatch' };
    }

    if (event.status === 'paid') {
      if (order.status === 'pending') {
        db.prepare(
          `UPDATE orders SET status = 'paid', paid_at = ?, provider_order_id = ? WHERE id = ?`
        ).run(now, event.providerOrderId || order.provider_order_id, order.id);
        const grant = db.prepare(
          `INSERT INTO entitlements (user_id, toy_id, source_order_id, granted_at, revoked_at)
           VALUES (?, ?, ?, ?, NULL)
           ON CONFLICT(user_id, toy_id, source_order_id) DO UPDATE SET revoked_at = NULL`
        );
        for (const toyId of parseToyIds(order.toy_ids)) {
          grant.run(Number(order.user_id), toyId, order.id, now);
        }
      }
    } else if (event.status === 'refunded') {
      if (order.status === 'paid') {
        if (store.ga4 && Number.isSafeInteger(event.amountCents) && event.amountCents > 0) {
          try {
            db.prepare('UPDATE ga4_queue SET refund_cents=? WHERE order_id=?')
              .run(Math.min(expectedCents, event.amountCents), order.id);
          } catch { console.warn('GA4 refund amount unavailable'); }
        }
        db.prepare(`UPDATE orders SET status = 'refunded', refunded_at = ? WHERE id = ?`).run(now, order.id);
        db.prepare(
          `UPDATE entitlements SET revoked_at = ? WHERE source_order_id = ? AND revoked_at IS NULL`
        ).run(now, order.id);
      }
    }

    db.prepare(
      `INSERT INTO webhook_events (provider, event_type, event_id, order_id, processed_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(event.provider, event.eventType, event.eventId, order.id, now);

    db.exec('COMMIT');
    return { status: 200, payload: { ok: true, orderId: order.id, status: event.status } };
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

export async function syncPendingOrdersFromSandbox(store, session, pancake, now) {
  if (!session || session.kind !== 'user' || !session.userId) return { synced: 0 };
  const fetcher = pancake?.fetchOrder || pancake?.fetchSandboxOrder;
  if (!pancake || (pancake.mode !== 'sandbox' && pancake.mode !== 'live') || typeof fetcher !== 'function') {
    return { synced: 0 };
  }
  const targetProvider = pancake.mode === 'live' ? 'pancake_live' : 'pancake_sandbox';
  const db = store.db;
  const pending = db
    .prepare(
      `SELECT o.*, p.toy_ids
         FROM orders o JOIN products p ON p.sku = o.sku
        WHERE o.user_id = ? AND o.status = 'pending' AND o.provider = ?
        ORDER BY o.created_at DESC
        LIMIT 10`
    )
    .all(session.userId, targetProvider);

  let synced = 0;
  for (const order of pending) {
    let remote;
    try {
      remote = await fetcher(order.id);
    } catch {
      continue;
    }
    if (!remote || remote.currency !== order.currency) continue;
    const expectedCents = Number(order.amount_cents);
    const amountOk =
      (remote.subtotalCents != null && remote.subtotalCents === expectedCents) ||
      (remote.totalCents != null && remote.totalCents >= expectedCents);
    if (remote.status === 'paid' && amountOk) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const cur = db.prepare('SELECT status FROM orders WHERE id = ?').get(order.id);
        if (cur && cur.status === 'pending') {
          db.prepare(
            `UPDATE orders SET status = 'paid', paid_at = ?, provider_order_id = ? WHERE id = ?`
          ).run(now, remote.providerOrderId || order.provider_order_id, order.id);
          const grant = db.prepare(
            `INSERT INTO entitlements (user_id, toy_id, source_order_id, granted_at, revoked_at)
             VALUES (?, ?, ?, ?, NULL)
             ON CONFLICT(user_id, toy_id, source_order_id) DO UPDATE SET revoked_at = NULL`
          );
          for (const toyId of parseToyIds(order.toy_ids)) {
            grant.run(Number(order.user_id), toyId, order.id, now);
          }
          synced++;
        }
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    }
  }
  return { synced };
}

export function adminShopOverview(store, page, pancake) {
  const db = store.db;
  const products = db
    .prepare('SELECT * FROM products ORDER BY sort_order ASC, sku ASC')
    .all()
    .map(r => ({
      ...formatProduct(r, null),
      pancakeProductId: r.pancake_product_id || '',
      updatedAt: iso(r.updated_at),
    }));

  const rows = db
    .prepare(
      `SELECT o.*, p.name AS product_name, p.toy_ids, u.username
         FROM orders o
         JOIN products p ON p.sku = o.sku
         JOIN users u ON u.id = o.user_id
        ORDER BY o.created_at DESC
        LIMIT 21 OFFSET ?`
    )
    .all((page - 1) * 20);

  const paid = db
    .prepare("SELECT COUNT(*) AS cnt, COALESCE(SUM(amount_cents), 0) AS total FROM orders WHERE status IN ('paid', 'refunded')")
    .get();
  const refunded = db
    .prepare("SELECT COUNT(*) AS cnt, COALESCE(SUM(amount_cents), 0) AS total FROM orders WHERE status = 'refunded'")
    .get();
  const grossCents = Number(paid.total);
  const refundCents = Number(refunded.total);

  return {
    sandbox: Boolean(pancake.sandbox),
    mode: pancake.mode,
    checkoutEnabled: pancake.enabled,
    products,
    orders: rows.slice(0, 20).map(formatOrder),
    more: rows.length > 20,
    revenue: {
      grossCents,
      refundCents,
      netCents: grossCents - refundCents,
      paidCount: Number(paid.cnt),
      refundCount: Number(refunded.cnt),
      currency: 'USD',
    },
  };
}

const CUSTOM_SKU_RE = /^[a-z0-9][a-z0-9_-]{1,39}$/;

function normalizeToyIds(rawToyIds, catalog) {
  if (!Array.isArray(rawToyIds) || rawToyIds.length === 0) return null;
  const valid = new Set(catalog);
  const out = [];
  const seen = new Set();
  for (const id of rawToyIds) {
    if (typeof id !== 'string' || !valid.has(id)) return null;
    if (!seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out.length > 0 ? out : null;
}

export function adminCreateProduct(store, catalog, body, now) {
  const { sku, name, description = '', toyIds, amountCents, active = false, pancakeProductId = '' } = body || {};
  if (typeof sku !== 'string') return { error: 'invalid_sku', status: 400 };
  const cleanSku = sku.trim().toLowerCase();
  if (!CUSTOM_SKU_RE.test(cleanSku) || cleanSku.startsWith('single:')) {
    return { error: 'invalid_sku', status: 400 };
  }
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 80) {
    return { error: 'invalid_name', status: 400 };
  }
  if (typeof description !== 'string' || description.trim().length > 300) {
    return { error: 'invalid_description', status: 400 };
  }
  const cleanToys = normalizeToyIds(toyIds, catalog);
  if (!cleanToys) return { error: 'invalid_toys', status: 400 };
  if (!Number.isInteger(amountCents) || amountCents < 50 || amountCents > 1000000) {
    return { error: 'invalid_amount', status: 400 };
  }
  if (typeof active !== 'boolean') return { error: 'invalid_request', status: 400 };
  const cleanPancakeId = String(pancakeProductId || '').trim();
  if (cleanPancakeId.length > 128) return { error: 'invalid_request', status: 400 };

  const exists = store.db.prepare('SELECT 1 FROM products WHERE sku = ?').get(cleanSku);
  if (exists) return { error: 'sku_exists', status: 409 };

  const kind = cleanToys.length === 1 ? 'single' : 'bundle';
  store.db
    .prepare(
      `INSERT INTO products
        (sku, kind, name, description, toy_ids, amount_cents, currency, active, pancake_product_id, sort_order, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'USD', ?, ?, 50, ?)`
    )
    .run(cleanSku, kind, name.trim(), description.trim(), JSON.stringify(cleanToys), amountCents, active ? 1 : 0, cleanPancakeId, now);

  const row = store.db.prepare('SELECT * FROM products WHERE sku = ?').get(cleanSku);
  return {
    product: {
      ...formatProduct(row, null),
      pancakeProductId: row.pancake_product_id || '',
      updatedAt: iso(row.updated_at),
    },
  };
}

export function adminUpdateProduct(store, catalog, body, now) {
  const { sku, name, description, toyIds, amountCents, active, pancakeProductId } = body || {};
  if (typeof sku !== 'string' || !sku.trim()) return 'invalid_request';
  const existing = store.db.prepare('SELECT * FROM products WHERE sku = ?').get(sku);
  if (!existing) return 'unknown_sku';

  const nextName = name === undefined ? existing.name : typeof name === 'string' ? name.trim() : '';
  const nextDesc = description === undefined ? existing.description : typeof description === 'string' ? description.trim() : null;
  const nextToys = toyIds === undefined ? parseToyIds(existing.toy_ids) : normalizeToyIds(toyIds, catalog);
  const nextAmount = amountCents === undefined ? Number(existing.amount_cents) : amountCents;
  const nextActive = active === undefined ? Boolean(existing.active) : active;
  const nextPancakeId =
    pancakeProductId === undefined ? existing.pancake_product_id : String(pancakeProductId).trim();

  if (!nextName || nextName.length > 80) return 'invalid_name';
  if (nextDesc === null || nextDesc.length > 300) return 'invalid_description';
  if (!nextToys || nextToys.length === 0) return 'invalid_toys';
  if (!Number.isInteger(nextAmount) || nextAmount < 50 || nextAmount > 1000000) return 'invalid_amount';
  if (typeof nextActive !== 'boolean') return 'invalid_request';
  if (nextPancakeId.length > 128) return 'invalid_request';

  const nextKind = sku.startsWith('single:') ? 'single' : nextToys.length === 1 ? 'single' : 'bundle';
  store.db
    .prepare(
      'UPDATE products SET kind = ?, name = ?, description = ?, toy_ids = ?, amount_cents = ?, active = ?, pancake_product_id = ?, updated_at = ? WHERE sku = ?'
    )
    .run(nextKind, nextName, nextDesc, JSON.stringify(nextToys), nextAmount, nextActive ? 1 : 0, nextPancakeId, now, sku);
  return null;
}

export function adminSandboxRefund(store, body, now) {
  const { orderId } = body || {};
  if (typeof orderId !== 'string' || !orderId.trim()) return 'invalid_request';
  const db = store.db;
  db.exec('BEGIN IMMEDIATE');
  try {
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    if (!order) {
      db.exec('ROLLBACK');
      return 'order_not_found';
    }
    if (order.status !== 'paid') {
      db.exec('ROLLBACK');
      return 'order_not_refundable';
    }
    if (order.provider === 'pancake_live') {
      db.exec('ROLLBACK');
      return 'live_order_refund_in_waffo';
    }
    db.prepare("UPDATE orders SET status = 'refunded', refunded_at = ? WHERE id = ?").run(now, orderId);
    db.prepare(
      'UPDATE entitlements SET revoked_at = ? WHERE source_order_id = ? AND revoked_at IS NULL'
    ).run(now, orderId);
    db.exec('COMMIT');
    return null;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
