import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createApp } from '../server.mjs';
import { createCheckoutOrder, handleShopWebhook, syncPendingOrdersFromSandbox } from '../shop.mjs';

function fixture(t) {
  let time = Date.now();
  const now = () => time;
  const sent = [];
  const pancake = {
    mode:'live', enabled:true,
    createCheckout:async () => ({provider:'pancake_live',checkoutUrl:'https://example.test'}),
    verifyWebhook:async ({rawBody}) => rawBody,
    fetchOrder:async () => ({currency:'USD',status:'paid',subtotalCents:99}),
  };
  const app = createApp({root:process.cwd(), dbPath:':memory:', now, pancake,
    env:{GA4_API_SECRET:'fake'}, ga4Transport:async (_, options) => {
      sent.push(JSON.parse(options.body));
      return {ok:sent.length !== 1};
    }});
  t.after(()=>app.close());
  const {store}=app;
  const user = {kind:'user',userId:store.createUser('private-name','test',now()).id};
  const {sku}=store.db.prepare('SELECT sku FROM products LIMIT 1').get();
  store.db.prepare('UPDATE products SET active=1, amount_cents=99 WHERE sku=?').run(sku);
  const g = {client_id:'123.456',session_id:'1234567890',consent_id:randomUUID(),ad_user_data:false};
  const checkout = async (ga4) => (await createCheckoutOrder(store,user,{sku,requestId:randomUUID(),ga4},pancake,now())).payload.orderId;
  const webhook = (orderId,status) => handleShopWebhook(store,{}, {provider:'pancake_live',eventType:status,eventId:randomUUID(),orderId,status,currency:'USD',amountCents:99},pancake,now());
  return {app,store,g,sent,checkout,webhook,pancake,user,now,advance:n=>time+=n};
}

test('GA4: sync + duplicate webhooks, retry and ordered refund use one transaction', async t => {
  const {store,g,sent,checkout,webhook,user,pancake,now,advance}=fixture(t);
  const id=await checkout(g);
  assert.equal((await syncPendingOrdersFromSandbox(store,user,pancake,now())).synced,1);
  await webhook(id,'paid');
  await store.ga4.flush();
  await webhook(id,'refunded');
  await webhook(id,'refunded');
  await store.ga4.flush();
  assert.equal(sent.length,1);
  advance(31000);
  await Promise.all([store.ga4.flush(),store.ga4.flush()]);
  await store.ga4.flush();
  assert.deepEqual(sent.map(p=>p.events[0].name),['purchase','purchase','refund']);
  for (const p of sent) {
    assert.equal(p.events[0].params.transaction_id,id);
    assert.equal(p.events[0].params.value,0.99);
    assert.equal(p.consent.ad_user_data,'DENIED');
    assert.ok(!JSON.stringify(p).includes('private-name'));
  }
});

test('GA4: anonymous revocation blocks queued and late orders; invalid and sandbox attribution excluded', async t=>{
  const {app,store,g,sent,checkout,webhook,pancake,advance}=fixture(t);
  await checkout(undefined);
  await checkout({...g,client_id:'invalid'});
  const count=()=>store.db.prepare('SELECT count(*) AS n FROM ga4_queue').get().n;
  assert.equal(count(),0);
  const id=await checkout(g);
  await webhook(id,'paid');
  assert.equal(count(),1);
  await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${app.server.address().port}`;
  try {
    const res=await fetch(origin+'/api/ga4/revoke',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({consent_id:g.consent_id})});
    assert.equal(res.status,200);
  } finally { await new Promise(resolve=>app.server.close(resolve)); }
  store.ga4.remember(id,g);
  assert.equal(count(),0);
  store.ga4.remember(id,{...g,consent_id:randomUUID()});
  assert.equal(count(),1);
  advance(73*3600000);
  await store.ga4.flush();
  assert.equal(count(),0);
  pancake.createCheckout=async()=>({provider:'pancake_sandbox',checkoutUrl:'https://example.test'});
  await webhook(id,'refunded');
  await checkout({...g,consent_id:randomUUID()});
  assert.equal(count(),0);
  assert.equal(sent.length,0);
});
