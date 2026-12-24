import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';

const code = readFileSync(new URL('../js/ga4.js',import.meta.url),'utf8');
function browser(origin='https://squishy.appbobo.com') {
  const scripts=[], requests=[], buttons=[{},{}], ads={};
  const panel={setAttribute(){},querySelector:()=>ads,querySelectorAll:()=>buttons};
  const document={cookie:'',referrer:'https://example.com/?private=1',body:{append(){}},
    head:{append(el){ if(el.src) scripts.push(el.src); }},createElement:name=>name==='aside'?panel:{}};
  const localStorage={getItem(k){return this[k]},setItem(k,v){this[k]=v},removeItem(k){delete this[k]}};
  const window={addEventListener(){}};
  const location=new URL(origin+'/?utm_source=tiktok&token=secret&gclid=abc#account');
  vm.runInNewContext(code,{window,document,localStorage,location,URL,URLSearchParams,crypto:webcrypto,navigator:{language:'en'},setTimeout,
    fetch:async(url,req)=>{requests.push([url,JSON.parse(req.body)]);return {ok:true}}});
  return {window,ga:window.sqGA,scripts,requests,buttons,ads};
}

test('no Google contact on other hosts, before opt-in or after rejection',async()=>{
  assert.equal(browser('https://localhost').ga,undefined);
  const {ga,scripts,buttons,window}=browser();
  ga.event('play_60s');
  assert.equal(window.dataLayer,undefined);
  buttons[0].onclick();
  assert.equal(await ga.checkout(),undefined);
  assert.deepEqual(scripts,[]);
});
test('analytics without ads strips click IDs and unrelated URL data; blocked script times out',async()=>{
  const {ga,scripts,buttons,window}=browser();
  buttons[1].onclick();
  assert.equal(scripts.length,1);
  assert.equal(window.dataLayer[1][2].ad_storage,'denied');
  const config=window.dataLayer.find(e=>e[0]==='config')[2];
  assert.equal(config.page_location,'https://squishy.appbobo.com/?utm_source=tiktok');
  assert.equal(config.page_referrer,'https://example.com');
  assert.equal(await ga.checkout(),undefined);
});
test('opted-in checkout gets session, never sends browser revenue and revokes by token',async()=>{
  const {ga,buttons,ads,window,requests}=browser();
  ads.checked=true;
  buttons[1].onclick();
  const q=window.dataLayer;
  assert.match(q.find(e=>e[0]==='config')[2].page_location,/gclid=abc/);
  q.push=function(e){if(e[0]==='get') e[3](e[2]==='client_id'?'123.456':123);return Array.prototype.push.call(this,e)};
  const data=await ga.checkout();
  assert.equal(data.client_id,'123.456');
  assert.equal(data.session_id,123);
  assert.equal(data.ad_user_data,true);
  ga.event('begin_checkout');ga.event('purchase');ga.event('refund');
  buttons[0].onclick();ga.event('play_60s');
  assert.equal(await ga.checkout(),undefined);
  assert.equal(requests[0][0],'/api/ga4/revoke');
  assert.equal(requests[0][1].consent_id,data.consent_id);
  assert.equal(q.filter(e=>e[0]==='event').length,1);
});
