// Basic consent mode: do not contact Google before opt-in, even for cookieless pings.
(() => {
  if (location.origin !== 'https://squishy.appbobo.com' || window.sqGA) return;
  const id = 'G-DBH08EMN3B';
  const key = 'sq.measurement.v1';
  const revokeKey = `${key}.revoke.`;
  const lifetime = 180 * 86400000;
  const denied = {analytics_storage:'denied', ad_storage:'denied', ad_user_data:'denied', ad_personalization:'denied'};
  const read = () => {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  };
  let choice = read();
  const active = () => choice?.until > Date.now() && !!choice.token;
  const zh = navigator.language?.startsWith('zh');
  const text = (en, cn) => zh ? cn : en;
  const tag = function () { window.dataLayer.push(arguments); };
  let loaded = false;
  let gameReady = false;
  function enable() {
    if (!active() || loaded) return;
    loaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = tag;
    tag('consent', 'default', denied);
    tag('consent', 'update', {...denied, analytics_storage:'granted',
      ...(choice.ads && {ad_storage:'granted', ad_user_data:'granted'})});
    // Do not forward arbitrary query strings, checkout return URLs or fragments.
    const url = new URL(location.origin + '/');
    const query = new URLSearchParams(location.search);
    const keys = ['utm_source','utm_medium','utm_campaign','utm_content','utm_term'];
    if (choice.ads) keys.push('gclid','gbraid','wbraid');
    for (const k of keys) {
      const value = query.get(k);
      if (value && /^[\w.~ -]{1,512}$/.test(value)) url.searchParams.set(k,value);
    }
    let referrer = '';
    try { referrer = new URL(document.referrer).origin; } catch {}
    tag('js', new Date());
    tag('config',id,{page_location:url.href, page_referrer:referrer, cookie_domain:location.hostname,
      cookie_expires:lifetime/1000, cookie_update:false, allow_google_signals:false,
      allow_ad_personalization_signals:false, allow_ad_features:choice.ads});
    const script = document.createElement('script');
    script.async = true;
    script.referrerPolicy = 'origin';
    script.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
    document.head.append(script);
    if (gameReady) event('game_loaded');
  }
  function event(name, params = {}) {
    if (name === 'game_loaded') gameReady = true;
    if (!active() || !loaded || ['purchase','refund'].includes(name)) return;
    try { tag('event',name,{...params,send_to:id}); } catch { /* Never interrupt gameplay or payment. */ }
  }
  // A blocked tag must never prevent or indefinitely delay checkout.
  async function checkout() {
    if (!active() || !loaded) return;
    const token = choice.token;
    const get = field => new Promise(resolve => tag('get',id,field,resolve));
    try {
      const ids = await Promise.race([Promise.all([get('client_id'),get('session_id')]),
        new Promise(resolve => setTimeout(resolve,250))]);
      if (!ids || !ids[0] || !ids[1] || !active() || token !== choice.token) return;
      return {client_id:String(ids[0]), session_id:Number(ids[1]), consent_id:token, ad_user_data:choice.ads};
    } catch { return undefined; }
  }
  async function revoke(token) {
    try { localStorage.setItem(revokeKey+token,'1'); } catch {}
    try {
      const res = await fetch('/api/ga4/revoke',{method:'POST',keepalive:true,
        headers:{'Content-Type':'application/json'},body:JSON.stringify({consent_id:token})});
      if (res.ok) localStorage.removeItem(revokeKey+token);
    } catch { /* Retry on next visit. */ }
  }
  function stop() {
    if (!loaded) return;
    window['ga-disable-'+id] = true;
    tag('consent','update',denied);
    for (const part of document.cookie.split(';')) {
      const name = part.trim().split('=')[0];
      if (/^(_ga($|_)|_gcl_)/.test(name)) {
        document.cookie = `${name}=; Max-Age=0; Path=/; Domain=${location.hostname}; Secure`;
      }
    }
  }
  const panel = document.createElement('aside');
  panel.id = 'sq-measurement';
  panel.setAttribute('aria-label',text('Cookie settings','Cookie 设置'));
  const style = document.createElement('style');
  style.textContent = `#sq-measurement {position:fixed;inset:auto 0 max(12px,env(safe-area-inset-bottom)) 0;z-index:2147483646;margin:auto;box-sizing:border-box;width:min(440px,94vw);max-height:85dvh;overflow:auto;background:#fffdfa;color:#392f49;box-shadow:0 6px 38px #301e522e;border:1px solid #e9dff0;border-radius:20px;padding:16px 18px;font:15px/1.45 system-ui,sans-serif;text-align:left;touch-action:pan-y;pointer-events:auto}
  #sq-measurement[hidden]{display:none} #sq-measurement a{color:#64408a;text-decoration:underline}
  #sq-measurement label{display:flex;align-items:center;gap:8px;min-height:44px;margin:4px 0}
  #sq-measurement input{width:18px;height:18px;accent-color:#68409d}
  #sq-measurement div{display:flex;gap:10px} #sq-measurement button{flex:1;min-height:44px;border-radius:14px;border:1px solid #674590;background:#f6efff;color:#4d286b;font:600 14px system-ui;cursor:pointer}
  #sq-measurement :focus-visible{outline:3px solid #226dc9;outline-offset:2px}`;
  document.head.append(style);
  panel.innerHTML = `<strong>${text('Cookie settings','Cookie 设置')}</strong><br>${text('Allow Google Analytics cookies to measure gameplay and purchases? You can play either way and change this under','允许 Google Analytics 使用 Cookie 统计游玩和购买行为吗？拒绝不影响游戏。你可以随时修改设置：')} <a href="#privacy">${text('Privacy Policy','隐私政策')}</a>.
    <label><input type="checkbox">${text('Also allow Google Ads conversion measurement','同时允许 Google Ads 衡量广告转化')}</label>
    <div><button type="button">${text('Reject all','全部拒绝')}</button><button type="button">${text('Allow analytics','允许统计')}</button></div>`;
  const ads = panel.querySelector('input');
  const [reject,allow] = panel.querySelectorAll('button');
  function settings() {
    ads.checked = !!(active() && choice.ads);
    panel.hidden = false;
    reject.focus({preventScroll:true});
  }
  function save(yes) {
    const old = choice;
    const enabled = yes && !!crypto.randomUUID;
    choice = {until:Date.now()+lifetime, token:enabled ? crypto.randomUUID() : null, ads:enabled && ads.checked};
    if (old?.token && enabled && old.ads === choice.ads) choice.token = old.token;
    panel.hidden = true;
    try { localStorage.setItem(key,JSON.stringify(choice)); } catch { /* session only */ }
    if (old?.token && old.token !== choice.token) {
      stop();
      revoke(old.token);
      if (loaded && enabled) location.reload();
      return;
    }
    if (loaded && enabled && window['ga-disable-'+id]) location.reload();
    else enable();
  }
  reject.onclick = () => save(false);
  allow.onclick = () => save(true);
  panel.hidden = choice?.until > Date.now();
  document.body.append(panel);
  window.sqGA = {event,checkout,settings};
  window.addEventListener('storage',e => {
    if (e.key !== key && e.key !== null) return;
    if (read()?.token !== choice?.token) { stop(); location.reload(); }
    else panel.hidden = read()?.until > Date.now();
  });
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(revokeKey)) revoke(k.slice(revokeKey.length));
  } catch {}
  if (choice?.token && !active()) { revoke(choice.token); choice = null; }
  enable();
})();
