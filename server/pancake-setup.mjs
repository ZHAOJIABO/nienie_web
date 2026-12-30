#!/usr/bin/env node
// Waffo Pancake store setup CLI for store STO_4e6MwE28yOBcI011uVS2bt.
// Uses @waffo/pancake-ts to inspect the store, provision test-mode one-time products,
// sync product IDs into local SQLite, and optionally register a test-mode HTTP webhook.
// Never publishes products to production and never activates products in the public storefront.

import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TaxCategory, WaffoPancake, WaffoPancakeError, WebhookEventType } from '@waffo/pancake-ts';
import { createCatalog } from './catalog.mjs';
import { centsToDisplayAmount, DEFAULT_WAFFO_STORE_ID, resolvePrivateKey } from './pancake.mjs';
import { initShop } from './shop.mjs';
import { Store } from './db.mjs';

const ROOT = resolve(join(dirname(fileURLToPath(import.meta.url)), '..'));
const DEFAULT_DB = process.env.SQUISHY_DB || join(ROOT, 'server', 'data', 'app.db');
const DEFAULT_BUNDLE_SKUS = ['ultimate', 'diy', 'food', 'fruit'];

function parseArgs(argv) {
  const args = argv.slice(2);
  const cmd = args[0] && !args[0].startsWith('--') ? args[0] : 'check';
  const flags = Object.create(null);
  for (let i = cmd === args[0] ? 1 : 0; i < args.length; i++) {
    const token = args[i];
    if (!token.startsWith('--')) continue;
    const eq = token.indexOf('=');
    if (eq > 0) {
      flags[token.slice(2, eq)] = token.slice(eq + 1);
    } else if (i + 1 < args.length && !args[i + 1].startsWith('--')) {
      flags[token.slice(2)] = args[++i];
    } else {
      flags[token.slice(2)] = true;
    }
  }
  return { cmd, flags };
}

function buildClient(env = process.env) {
  const merchantId = String(env.WAFFO_MERCHANT_ID || '').trim();
  const privateKey = resolvePrivateKey(env);
  const baseUrl = String(env.WAFFO_BASE_URL || '').trim();
  if (!merchantId || !privateKey) {
    throw new Error(
      'Missing WAFFO_MERCHANT_ID or WAFFO_PRIVATE_KEY (or WAFFO_PRIVATE_KEY_BASE64 / WAFFO_PRIVATE_KEY_FILE).\n' +
        'Find both in Waffo Pancake Dashboard -> API & Development -> Create an API Key (Test Mode).'
    );
  }
  return new WaffoPancake({
    merchantId,
    privateKey,
    ...(baseUrl ? { baseUrl } : {}),
  });
}

async function queryStores(client) {
  const res = await client.graphql.query({
    query: `query { stores { id name status } }`,
  });
  if (res.errors?.length) {
    throw new Error(`GraphQL stores query failed: ${res.errors.map(e => e.message).join('; ')}`);
  }
  return res.data?.stores ?? [];
}

async function queryStoreWebhooks(client, storeId) {
  const res = await client.graphql.query({
    query: `query ($id: String!) {
      store(id: $id) {
        id
        name
        storeWebhooks {
          id
          channel
          url
          events
          testMode
        }
      }
    }`,
    variables: { id: storeId },
  });
  if (res.errors?.length) {
    return null;
  }
  return res.data?.store ?? null;
}

async function cmdCheck(client, storeId) {
  const stores = await queryStores(client);
  const target = stores.find(s => s.id === storeId);
  console.log(`Connected to Waffo Pancake (${stores.length} store(s) accessible):`);
  for (const s of stores) {
    const marker = s.id === storeId ? ' <-- target' : '';
    console.log(`  - ${s.id}  ${s.name}  [${s.status}]${marker}`);
  }
  if (!target) {
    throw new Error(`Target store ${storeId} was not found under this merchant API key.`);
  }
  const detail = await queryStoreWebhooks(client, storeId);
  if (detail?.storeWebhooks) {
    console.log(`Configured webhooks (${detail.storeWebhooks.length}):`);
    for (const wh of detail.storeWebhooks) {
      console.log(`  - ${wh.id}  ${wh.channel}  testMode=${wh.testMode}  ${wh.url}`);
    }
  }
}

async function cmdSyncProducts(client, storeId, flags) {
  const dbPath = resolve(String(flags.db || DEFAULT_DB));
  const includeSingles = Boolean(flags.all);
  const updateExisting = Boolean(flags.update);
  const successUrl = String(flags['success-url'] || process.env.WAFFO_SUCCESS_URL || '').trim();
  if (successUrl && !/^https:\/\//i.test(successUrl)) {
    throw new Error('success-url must start with https://');
  }

  const stores = await queryStores(client);
  if (!stores.some(s => s.id === storeId)) {
    throw new Error(`Target store ${storeId} was not found under this merchant API key.`);
  }

  const store = new Store(dbPath);
  try {
    const catalog = createCatalog(ROOT);
    initShop(store, catalog(), Date.now(), catalog.packs);
    const rows = store.db.prepare('SELECT * FROM products ORDER BY sort_order ASC, sku ASC').all();
    const targets = includeSingles ? rows : rows.filter(r => DEFAULT_BUNDLE_SKUS.includes(r.sku));

    const mapping = {};
    let createdCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;

    for (const row of targets) {
      const amount = centsToDisplayAmount(Number(row.amount_cents));
      if (row.pancake_product_id) {
        mapping[row.sku] = row.pancake_product_id;
        if (updateExisting) {
          await client.onetimeProducts.update({
            id: row.pancake_product_id,
            name: `Crunchy Squishy — ${row.name}`,
            description: row.description || `Permanent unlock for ${row.name}.`,
            prices: {
              [row.currency || 'USD']: {
                amount,
                taxCategory: TaxCategory.DigitalGoods,
              },
            },
            ...(successUrl ? { successUrl } : {}),
            metadata: {
              app: 'crispy-squishy-pro',
              sku: row.sku,
              kind: row.kind,
            },
          });
          updatedCount++;
          console.log(`  [updated] ${row.sku} ($${amount}) -> ${row.pancake_product_id}`);
        } else {
          skippedCount++;
          console.log(`  [skip] ${row.sku} already mapped -> ${row.pancake_product_id}`);
        }
        continue;
      }

      const safeSku = String(row.sku).replace(/[^A-Za-z0-9_-]/g, '-');
      const { product } = await client.onetimeProducts.create(
        {
          storeId,
          name: `Crunchy Squishy — ${row.name}`,
          description: row.description || `Permanent unlock for ${row.name}.`,
          prices: {
            [row.currency || 'USD']: {
              amount,
              taxCategory: TaxCategory.DigitalGoods,
            },
          },
          ...(successUrl ? { successUrl } : {}),
          metadata: {
            app: 'crispy-squishy-pro',
            sku: row.sku,
            kind: row.kind,
          },
        },
        { idempotencyKey: `cs-${storeId.slice(-8)}-${safeSku}`.slice(0, 64) }
      );

      store.db
        .prepare('UPDATE products SET pancake_product_id = ?, updated_at = ? WHERE sku = ?')
        .run(product.id, Date.now(), row.sku);
      mapping[row.sku] = product.id;
      createdCount++;
      console.log(`  [created] ${row.sku} ($${amount}) -> ${product.id}`);
    }

    console.log('');
    console.log(`Done: ${createdCount} created, ${updatedCount} updated, ${skippedCount} skipped (DB: ${dbPath}).`);
    console.log('Products stay INACTIVE in local shop until you toggle them in /admin/.');
    console.log('Optional WAFFO_PRODUCT_MAP env value:');
    console.log(`WAFFO_PRODUCT_MAP='${JSON.stringify(mapping)}'`);
  } finally {
    store.close();
  }
}

async function cmdPublishProducts(client, storeId, flags) {
  const dbPath = resolve(String(flags.db || DEFAULT_DB));
  const includeAll = Boolean(flags.all);
  const envMap = (() => {
    try {
      const parsed = JSON.parse(String(process.env.WAFFO_PRODUCT_MAP || '{}'));
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  })();

  const store = new Store(dbPath);
  try {
    const catalog = createCatalog(ROOT);
    initShop(store, catalog(), Date.now(), catalog.packs);
    const rows = store.db.prepare('SELECT * FROM products ORDER BY sort_order ASC, sku ASC').all();
    const targets = includeAll ? rows : rows.filter(r => DEFAULT_BUNDLE_SKUS.includes(r.sku) || r.pancake_product_id || envMap[r.sku]);

    let published = 0;
    let skipped = 0;

    for (const row of targets) {
      const productId = String(row.pancake_product_id || envMap[row.sku] || '').trim();
      if (!productId) {
        console.log(`  [skip] ${row.sku} has no pancake_product_id`);
        skipped++;
        continue;
      }
      if (!row.pancake_product_id && productId) {
        store.db.prepare('UPDATE products SET pancake_product_id = ?, updated_at = ? WHERE sku = ?').run(productId, Date.now(), row.sku);
      }
      try {
        const { product } = await client.onetimeProducts.publish({ id: productId });
        console.log(`  [published] ${row.sku} -> ${product.id} (${product.status})`);
        published++;
      } catch (err) {
        const msg = err instanceof WaffoPancakeError ? err.errors?.[0]?.message || err.message : err?.message || String(err);
        if (/Already published/i.test(msg)) {
          console.log(`  [already-live] ${row.sku} -> ${productId}`);
          skipped++;
        } else {
          throw err;
        }
      }
    }
    console.log('');
    console.log(`Done: ${published} published to Production, ${skipped} skipped (store: ${storeId}).`);
  } finally {
    store.close();
  }
}

async function cmdRegisterWebhook(client, storeId, flags) {
  const url = String(flags.url || '').trim();
  if (!/^https:\/\//i.test(url)) {
    throw new Error('Provide --url https://<your-domain>/api/shop/webhook');
  }
  const isLive = Boolean(flags.live);
  const { webhook } = await client.webhooks.add({
    storeId,
    channel: 'http',
    url,
    events: [WebhookEventType.OrderCompleted, WebhookEventType.RefundSucceeded],
    testMode: !isLive,
  });
  console.log(`Registered ${isLive ? 'PRODUCTION' : 'TEST'} HTTP webhook: ${webhook.id}`);
  console.log(`  storeId:  ${storeId}`);
  console.log(`  url:      ${url}`);
  console.log(`  testMode: ${!isLive}`);
  console.log(`  events:   order.completed, refund.succeeded`);
}

function printHelp() {
  console.log(`Waffo Pancake Store Setup CLI (default store: ${DEFAULT_WAFFO_STORE_ID})

Usage:
  node server/pancake-setup.mjs check [--store ${DEFAULT_WAFFO_STORE_ID}]
  node server/pancake-setup.mjs sync-products [--store ${DEFAULT_WAFFO_STORE_ID}] [--all] [--db path/to/app.db] [--success-url https://...]
  node server/pancake-setup.mjs publish-products [--store ${DEFAULT_WAFFO_STORE_ID}] [--all] [--db path/to/app.db]
  node server/pancake-setup.mjs register-webhook --url https://<domain>/api/shop/webhook [--live] [--store ${DEFAULT_WAFFO_STORE_ID}]

Required environment variables:
  WAFFO_MERCHANT_ID         Merchant ID (MER_...) from Dashboard -> API & Development
  WAFFO_PRIVATE_KEY         RSA Private Key PEM (or WAFFO_PRIVATE_KEY_BASE64 / WAFFO_PRIVATE_KEY_FILE)
`);
}

async function main() {
  const { cmd, flags } = parseArgs(process.argv);
  if (cmd === 'help' || flags.help) {
    printHelp();
    return;
  }
  const storeId = String(flags.store || process.env.WAFFO_STORE_ID || DEFAULT_WAFFO_STORE_ID).trim();
  const client = buildClient(process.env);

  if (cmd === 'check') {
    await cmdCheck(client, storeId);
  } else if (cmd === 'sync-products') {
    await cmdSyncProducts(client, storeId, flags);
  } else if (cmd === 'publish-products') {
    await cmdPublishProducts(client, storeId, flags);
  } else if (cmd === 'register-webhook') {
    await cmdRegisterWebhook(client, storeId, flags);
  } else {
    throw new Error(`Unknown command: ${cmd}. Run with --help for usage.`);
  }
}

main().catch(err => {
  if (err instanceof WaffoPancakeError) {
    console.error(`Waffo Pancake API error (${err.status}):`, JSON.stringify(err.errors, null, 2));
  } else {
    console.error(err?.message || String(err));
  }
  process.exit(1);
});
