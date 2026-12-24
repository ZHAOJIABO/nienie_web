import { locale, setLocale } from './i18n.js';

const messages = {
  en: {
    account: 'My collection', guest: 'Guest', close: 'Close', login: 'Sign in', register: 'Create account', logout: 'Sign out',
    user: 'Username', pass: 'Password', hint: 'Username: 3–32 English letters, numbers or underscores. Password: 8–128 characters.',
    save: 'Create an account to keep your play history across devices.', history: 'Play history', empty: 'Squish a toy to see it here.',
    available: 'Available', locked: 'Locked', diy: 'DIY Studio', loading: 'Loading…', retry: 'Retry',
    network: 'Can’t connect to the game server. Please retry.', denied: 'This toy is locked for your account.',
    failed: 'Couldn’t save this play.', invalid: 'Check your username and password.', taken: 'That username is already taken.',
    limit: 'Too many attempts. Try again later.', language: 'Language', checking: 'Checking access…',
    shop: 'Collections & Shop (Sandbox)', shopLive: 'Collections & Shop', shopBtn: 'Shop',
    shopEmpty: 'All squishies are currently free to play. Paid packs are not yet enabled.',
    shopLogin: 'Sign in to preview packs or run a sandbox test checkout.',
    shopLoginLive: 'Sign in to buy packs and keep your permanent unlocks.',
    shopBuy: 'Test Checkout', shopBuyLive: 'Buy Now', shopOwned: 'Owned',
    shopUnavailable: 'Checkout is not configured yet.', shopOrders: 'Recent orders',
    shopSandboxNote: 'Sandbox mode only — live billing is disabled.',
    shopLiveNote: 'One-time digital purchase · permanent unlock, no auto-renewal.',
    shopSync: 'Refresh payment status', shopSynced: 'Payment confirmed! Entitlement unlocked.', shopStillPending: 'Order is still waiting for confirmation.',
    unlockTitle: 'Unlock Squishy', unlockSubtitle: 'One-time purchase · permanent access, no recurring subscription.',
    unlockChoosePack: 'Choose an option:', unlockRecommended: 'Best match',
    unlockItemsCount: '{n} squishies', unlockAction: 'Unlock {price}', unlockBuyCta: 'Unlock now',
    unlockSignInPrompt: 'Sign in or create an account to save this unlock permanently.',
    unlockNoPack: 'This squishy is not yet available in any active pack.',
    unlockReadyTitle: 'Unlocked!', unlockReadyDesc: 'This squishy is already unlocked on your account.',
    unlockPlayNow: 'Play now', unlockAllPacks: 'View all packs',
    unlockSingleTitle: 'Unlock {name}',
    unlockCollectionMeta: '{n} Toys',
    unlockUltimateTitle: 'Unlock Everything',
    unlockUltimateMeta: '{n} Toys + DIY',
    unlockTryOtherFree: 'Try other free squishies',
    unlockExhaustedTitle: 'All Free Trials Used',
    unlockExhaustedSubtitle: 'Unlock your favorites or get every squishy & DIY Studio forever.',
    unlockOtherPacks: 'Or choose a smaller pack',
    unlockBestValue: 'BEST VALUE',
    unlockUltimateCardTitle: 'Ultimate Collection',
    unlockUltimateFeatToys: '{n} Squishies',
    unlockUltimateFeatDiy: 'Unlimited DIY',
    unlockUltimateFeatResets: 'Unlimited Resets',
    unlockUltimateFeatOnce: 'One-Time Payment',
    unlockSeparateTotal: 'Total if bought separately',
    unlockSavePct: 'SAVE {pct}%',
    unlockEverythingCta: 'Unlock Everything',
    upgradeBannerTitle: 'Start with one. Upgrade anytime.',
    upgradeBannerDesc: 'Your previous purchases count toward the Ultimate Collection.',
    upgradeCreditBadge: 'Includes -{credit} credit from your previous purchases',
    upgradeFreeCta: 'Upgrade for Free ($0.00)',
    upgradeSuccessToast: 'Upgraded to Ultimate Collection! Everything is now unlocked.',
    upgradeMeta: 'Upgrade · -{credit} credited',
    historyMore: 'Show {n} more plays',
    thumbsMore: '+{n} more',
    thumbsCollapse: 'Hide',
    trialResetTitle: 'Want to squish again?',
    trialResetSubtitle: 'Keep your {name} forever.',
    trialResetDiySubtitle: 'Keep DIY Studio forever for unlimited creations & resets.',
    trialResetChoosePack: 'Unlock unlimited resets with a one-time purchase:',
    trialResetPlayNow: 'Reset & play again',
    trialBadgeFree: '1 Free Play',
    trialBadgeUsed: 'Tried · Unlock to Reset',
  },
  zh: {
    account: '我的收藏馆', guest: '游客', close: '关闭', login: '登录', register: '创建账号', logout: '退出登录',
    user: '用户名', pass: '密码', hint: '用户名为 3–32 位英文字母、数字或下划线，密码 8–128 位。',
    save: '创建账号，跨设备保存捏捏记录。', history: '捏捏记录', empty: '捏过的玩具会出现在这里。',
    available: '可玩', locked: '未解锁', diy: 'DIY 工坊', loading: '加载中…', retry: '重试',
    network: '无法连接游戏服务器，请重试。', denied: '当前账号尚未解锁这只玩具。', failed: '本次记录保存失败。',
    invalid: '请检查用户名和密码。', taken: '该用户名已被使用。', limit: '尝试次数过多，请稍后再试。', language: '语言', checking: '正在检查权限…',
    shop: '收藏礼包（沙盒预览）', shopLive: '收藏礼包', shopBtn: '商店',
    shopEmpty: '当前所有捏捏均免费开放，付费礼包尚未上架。',
    shopLogin: '登录后可查看已购权益或体验沙盒结账。',
    shopLoginLive: '登录后即可购买礼包并永久保存已解锁权益。',
    shopBuy: '沙盒测试购买', shopBuyLive: '立即购买', shopOwned: '已拥有',
    shopUnavailable: '支付暂未配置，请稍后再试。', shopOrders: '订单记录',
    shopSandboxNote: '仅沙盒测试模式，未开启真实收款。',
    shopLiveNote: '一次性买断 · 永久解锁，无自动续费。',
    shopSync: '刷新支付状态', shopSynced: '支付已确认！永久权益已解锁。', shopStillPending: '订单正在等待支付确认，请稍后再试。',
    unlockTitle: '解锁这只捏捏', unlockSubtitle: '一次性买断 · 永久解锁，无自动续费。',
    unlockChoosePack: '选择最适合你的方式：', unlockRecommended: '推荐',
    unlockItemsCount: '含 {n} 款捏捏', unlockAction: '{price} 解锁', unlockBuyCta: '立即解锁',
    unlockSignInPrompt: '登录或创建账号后即可购买，永久保存你的已购权益。',
    unlockNoPack: '这只捏捏暂未上架对应礼包，敬请期待。',
    unlockReadyTitle: '已解锁！', unlockReadyDesc: '当前账号已拥有这只捏捏，可以直接开始玩。',
    unlockPlayNow: '立刻去捏', unlockAllPacks: '查看全部礼包',
    unlockSingleTitle: '解锁 {name}',
    unlockCollectionMeta: '{n} 款玩具',
    unlockUltimateTitle: '解锁全部',
    unlockUltimateMeta: '{n} 款玩具 + DIY',
    unlockTryOtherFree: '试试其他免费捏捏',
    unlockExhaustedTitle: '免费体验机会已用完',
    unlockExhaustedSubtitle: '现在买断终极合集最划算，也可按需选购合集或单品。',
    unlockOtherPacks: '或选择其他礼包',
    unlockBestValue: '超值推荐',
    unlockUltimateCardTitle: '终极全套合集',
    unlockUltimateFeatToys: '{n} 款捏捏全解锁',
    unlockUltimateFeatDiy: '无限 DIY 定制',
    unlockUltimateFeatResets: '无限次数重置',
    unlockUltimateFeatOnce: '一次性买断 · 永久有效',
    unlockSeparateTotal: '分别购买合计',
    unlockSavePct: '立省 {pct}%',
    unlockEverythingCta: '解锁全部',
    upgradeBannerTitle: '先买一只试试，随时补差价升级。',
    upgradeBannerDesc: '你之前已购买的内容金额会自动抵扣「终极全套合集」价格。',
    upgradeCreditBadge: '已自动抵扣历史购买金额 -{credit}',
    upgradeFreeCta: '免费升级至终极全套（$0.00）',
    upgradeSuccessToast: '已免费升级至终极全套合集！全部内容已解锁。',
    upgradeMeta: '补差升级 · 已抵扣 -{credit}',
    historyMore: '展开其余 {n} 条记录',
    thumbsMore: '展开其余 +{n} 款',
    thumbsCollapse: '收起',
    trialResetTitle: '想再捏一次吗？',
    trialResetSubtitle: '永久收藏你的「{name}」，随时无限重置。',
    trialResetDiySubtitle: '永久收藏 DIY 工坊，随时无限创作与重置。',
    trialResetChoosePack: '选择礼包即可立即解锁无限重置：',
    trialResetPlayNow: '立刻重置再捏',
    trialBadgeFree: '免费体验 1 次',
    trialBadgeUsed: '已体验 · 购后可重置',
  },
};

const TOY_EMOJI = {
  sweetpotato: '🍠', pineapple: '🍍', peach: '🍑', crisp: '🍡', layer: '🥐',
  burger: '🍔', fries: '🍟', donut: '🍩', carrot: '🥕', hotdog: '🌭',
  bread: '🍞', ice: '🍦', egg: '🥚', mango: '🥭', choco: '🍫',
  melon: '🍉', berry: '🍓', apple: '🍎', citrus: '🍊', malt: '🍯',
  bead: '🫧', pearl: '🔮', brick: '🧱', butter: '🧈', fizz: '🥤',
  fizzO: '🍊', fizzC: '🥤', fizzL: '🧋', soap: '🧼', cake: '🍰',
  cat: '🐱', slime: '🟢', diy: '🎨',
};
const BUNDLE_EMOJI = {
  ultimate: '👑',
  fruit: '🍓',
  food: '🍔',
  diy: '🎨',
};
const BUNDLE_ZH_NAME = {
  ultimate: '终极全套合集',
  fruit: '水果合集',
  food: '美食合集',
  diy: 'DIY 淋蜡工坊',
};
let copy = messages[locale] || messages.en;

async function api(path, body) {
  const response = await fetch(`/api/${path}`, {
    cache: 'no-store', signal: AbortSignal.timeout(12000),
    ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: path === 'play' || path === 'activity' || path === 'trial' }),
  });
  if (!response.ok) {
    let code = '';
    try { code = (await response.json())?.error || ''; } catch {}
    throw Object.assign(new Error(path), { status: response.status, code });
  }
  return response.json();
}

function element(tag, text, cls) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (cls) el.className = cls;
  return el;
}

export function createAccount(toast) {
  const home = document.querySelector('#home');
  const toys = new Map([...home.querySelectorAll('[data-toy]')].map(card => [card.dataset.toy, card]));
  toys.set('diy', document.querySelector('#openDiyHome'));
  const bar = element('div', '', 'account-bar');
  const language = element('select');
  language.setAttribute('aria-label', copy.language);
  language.add(new Option('English', 'en'));
  language.add(new Option('简体中文', 'zh'));
  language.value = locale;
  language.onchange = () => setLocale(language.value);
  const actionsRight = element('div', '', 'account-bar-right');
  const shopBtn = element('button', `👑 ${copy.shopBtn}`, 'shop-btn');
  shopBtn.type = 'button';
  shopBtn.setAttribute('aria-haspopup', 'dialog');
  const open = element('button', copy.account);
  open.type = 'button';
  open.setAttribute('aria-haspopup', 'dialog');
  actionsRight.append(shopBtn, open);
  bar.append(language, actionsRight);
  home.prepend(bar);

  const dialog = element('dialog');
  dialog.id = 'collection';
  dialog.setAttribute('aria-labelledby', 'collection-title');
  const title = element('h2', copy.account);
  title.id = 'collection-title';
  const close = element('button', '×', 'dialog-close');
  close.type = 'button';
  close.setAttribute('aria-label', copy.close);
  close.title = copy.close;
  close.onclick = () => dialog.close();
  const head = element('div', '', 'account-row');
  head.append(title, close);
  const content = element('div');
  const status = element('p', '', 'account-status');
  status.setAttribute('role', 'status');
  dialog.append(head, status, content);
  document.body.append(dialog);
  let unlockContext = null;
  dialog.onclose = () => {
    unlockContext = null;
    title.textContent = copy.account;
    content.replaceChildren();
  };

  let profile, shopState, refreshing, busy = false, saving = Promise.resolve();
  function toyLabel(id) {
    if (id === 'diy') return copy.diy;
    const card = toys.get(id);
    return card?.querySelector('b')?.textContent?.trim() || card?.dataset.name || id;
  }
  function toyThumbEl(id, currentId = null, cls = 'pack-thumb') {
    const label = toyLabel(id);
    const isCurrent = currentId && id === currentId;
    if (id === 'diy') {
      const diyCls = cls === 'unlock-thumb'
        ? 'unlock-icon'
        : cls === 'mini-thumb'
          ? 'mini-thumb-diy'
          : cls === 'history-thumb'
            ? 'history-thumb-diy'
            : 'pack-thumb-diy';
      const badge = element('span', 'DIY', `${diyCls}${isCurrent ? ' current' : ''}`);
      badge.title = label;
      return badge;
    }
    const img = document.createElement('img');
    img.src = `/assets/thumbs/${id}.webp`;
    img.alt = label;
    img.title = label;
    img.loading = 'lazy';
    img.className = `${cls}${isCurrent ? ' current' : ''}`;
    return img;
  }
  function renderThumbGrid(toyIds, currentId = null, maxVisible = 6) {
    const ordered = currentId && toyIds.includes(currentId)
      ? [currentId, ...toyIds.filter(id => id !== currentId)]
      : [...toyIds];
    const wrap = element('div', '', 'pack-thumbs');
    if (ordered.length <= maxVisible) {
      for (const id of ordered) wrap.append(toyThumbEl(id, currentId));
      return wrap;
    }
    const visible = ordered.slice(0, maxVisible);
    const hidden = ordered.slice(maxVisible);
    const hiddenNodes = [];
    for (const id of visible) wrap.append(toyThumbEl(id, currentId));
    for (const id of hidden) {
      const node = toyThumbEl(id, currentId);
      node.hidden = true;
      hiddenNodes.push(node);
      wrap.append(node);
    }
    let expanded = false;
    const toggle = element('button', copy.thumbsMore.replace('{n}', String(hidden.length)), 'thumb-more-btn');
    toggle.type = 'button';
    toggle.onclick = e => {
      e.stopPropagation();
      expanded = !expanded;
      for (const n of hiddenNodes) n.hidden = !expanded;
      toggle.textContent = expanded
        ? copy.thumbsCollapse
        : copy.thumbsMore.replace('{n}', String(hidden.length));
    };
    wrap.append(toggle);
    return wrap;
  }
  function lockSvg() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2.1');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('x', '5');
    rect.setAttribute('y', '11');
    rect.setAttribute('width', '14');
    rect.setAttribute('height', '10');
    rect.setAttribute('rx', '2.5');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M8 11V8a4 4 0 0 1 8 0v3');
    svg.append(rect, path);
    return svg;
  }
  function update(me) {
    profile = me;
    const trials = me.trials || {};
    for (const [id, card] of toys) {
      if (!card) continue;
      const locked = !me.allowed.includes(id);
      const trialInfo = !locked ? trials[id] : null;
      card.classList.toggle('locked-toy', locked);
      card.classList.toggle('trial-toy', !!trialInfo);
      card.classList.toggle('trial-used', Boolean(trialInfo?.consumed));
      let badge = card.querySelector('.trial-pill');
      if (trialInfo) {
        if (!badge) {
          badge = element('span', '', 'trial-pill');
          card.append(badge);
        }
        badge.textContent = trialInfo.consumed ? copy.trialBadgeUsed : copy.trialBadgeFree;
      } else if (badge) {
        badge.remove();
      }
      if (locked) {
        card.setAttribute('aria-label', `${toyLabel(id)} (${copy.locked})`);
      } else {
        card.removeAttribute('aria-label');
      }
      delete card.dataset.locked;
    }
    open.textContent = me.username || copy.account;
  }
  function refresh() {
    if (!refreshing) refreshing = saving.then(() => api('me')).then(update).finally(() => { refreshing = null; });
    return refreshing;
  }
  async function refreshShop() {
    try { shopState = await api('shop'); } catch { shopState = null; }
    return shopState;
  }
  function formatUsd(cents) {
    return `$${(Number(cents || 0) / 100).toFixed(2)}`;
  }
  async function syncSandboxOrders(silent = false) {
    if (!profile?.username) return;
    try {
      const res = await api('shop/sync', {});
      if (res.me) update(res.me);
      if (res.shop) shopState = res.shop;
      if (dialog.open) {
        if (unlockContext) renderUnlock();
        else overview();
      }
      if (!silent) {
        status.textContent = res.synced > 0 ? copy.shopSynced : copy.shopStillPending;
      } else if (res.synced > 0) {
        toast(copy.shopSynced);
      }
    } catch {
      if (!silent) status.textContent = copy.network;
    }
  }
  function gaItem(p, cents = p.amountCents) {
    return { item_id: p.sku, item_name: p.name, item_category: p.kind, price: cents / 100, quantity: 1 };
  }
  async function startSandboxCheckout(sku) {
    if (busy) return;
    const product = shopState?.products?.find(p => p.sku === sku);
    if (product) window.sqGA?.event('select_item', { items: [gaItem(product)] });
    if (!profile?.username) {
      authForm('login');
      return;
    }
    busy = true;
    status.textContent = copy.loading;
    try {
      let ga4;
      try { ga4 = await window.sqGA?.checkout(); } catch { /* Analytics is optional. */ }
      const res = await api('shop/checkout', { sku, requestId: playUUID(), ga4 });
      status.textContent = '';
      if (res.upgraded) {
        if (res.me) update(res.me);
        else await refresh();
        if (res.shop) shopState = res.shop;
        else await refreshShop();
        toast(copy.upgradeSuccessToast);
        if (dialog.open) {
          if (unlockContext) renderUnlock();
          else overview();
        }
        return;
      }
      if (res.checkoutUrl && /^https?:\/\//i.test(res.checkoutUrl)) {
        if (res.sandbox === false && res.amountCents > 0) {
          window.sqGA?.event('begin_checkout', {
            currency: product?.currency || 'USD', value: res.amountCents / 100,
            items: [gaItem(product || { sku }, res.amountCents)],
          });
        }
        window.location.href = res.checkoutUrl;
        return;
      }
      toast(copy.shopSandboxNote);
      await refreshShop();
      if (dialog.open) {
        if (unlockContext) renderUnlock();
        else overview();
      }
    } catch (e) {
      status.textContent = e.status === 503 ? copy.shopUnavailable : e.status === 401 ? copy.shopLogin : copy.network;
    } finally {
      busy = false;
    }
  }
  function action(label, handler, cls) {
    const b = element('button', label, cls);
    b.type = 'button';
    b.onclick = handler;
    return b;
  }
  async function authenticate(path, data) {
    if (busy) return;
    busy = true;
    content.inert = true;
    status.textContent = copy.loading;
    try {
      update(await api(path, data));
      if (path === 'register' || path === 'login') {
        window.sqGA?.event(path === 'register' ? 'sign_up' : 'login', { method: 'password' });
      }
      await refreshShop();
      status.textContent = '';
      if (dialog.open) {
        if (unlockContext) renderUnlock();
        else overview();
      }
    } catch (e) {
      status.textContent = e.status === 429 ? copy.limit : e.status === 409 ? copy.taken :
        [400, 401, 422].includes(e.status) ? copy.invalid : copy.network;
    } finally {
      content.inert = false;
      busy = false;
    }
  }
  function toyEmoji(id) {
    return TOY_EMOJI[id] || '✨';
  }
  function productDisplayName(p) {
    if (locale === 'zh' && BUNDLE_ZH_NAME[p.sku]) return BUNDLE_ZH_NAME[p.sku];
    return p.name;
  }
  function nonDiyCount(toyIds) {
    return (Array.isArray(toyIds) ? toyIds : []).filter(id => id !== 'diy').length;
  }
  function isUltimateProduct(p) {
    return p && (p.sku === 'ultimate' || (p.kind === 'bundle' && Array.isArray(p.toyIds) && p.toyIds.length >= 20));
  }
  function hasOtherFreeOptions(currentToyId = null) {
    const allowed = Array.isArray(profile?.allowed) ? profile.allowed : [];
    const trials = profile?.trials || {};
    for (const id of allowed) {
      if (currentToyId && id === currentToyId) continue;
      const t = trials[id];
      if (!t || !t.consumed) return true;
    }
    return false;
  }
  function selectContextualOffers(activeProducts, toyId) {
    const matching = activeProducts.filter(p => Array.isArray(p.toyIds) && p.toyIds.includes(toyId));
    const single = matching.find(p => p.kind === 'single' || (p.sku === 'diy' && toyId === 'diy')) || null;
    const ultimate = activeProducts.find(isUltimateProduct) || null;
    const midBundles = matching
      .filter(p => p !== single && p !== ultimate && p.kind === 'bundle')
      .sort((a, b) => a.toyIds.length - b.toyIds.length || a.amountCents - b.amountCents);
    const chosen = [];
    if (single) chosen.push({ product: single, tier: 'single' });
    if (midBundles[0]) chosen.push({ product: midBundles[0], tier: 'collection' });
    if (ultimate && !chosen.some(c => c.product.sku === ultimate.sku)) {
      chosen.push({ product: ultimate, tier: 'ultimate' });
    }
    // Fill up to 3 if e.g. single or collection isn't active
    if (chosen.length < 3) {
      const extras = matching
        .filter(p => !chosen.some(c => c.product.sku === p.sku))
        .sort((a, b) => a.amountCents - b.amountCents || a.toyIds.length - b.toyIds.length);
      for (const p of extras) {
        if (chosen.length >= 3) break;
        chosen.push({ product: p, tier: 'collection' });
      }
    }
    return chosen.slice(0, 3);
  }
  function renderUpgradeBanner() {
    const box = element('div', '', 'upgrade-guarantee');
    box.append(
      element('strong', copy.upgradeBannerTitle, 'upgrade-guarantee-title'),
      element('small', copy.upgradeBannerDesc, 'upgrade-guarantee-desc'),
    );
    return box;
  }
  function renderOptionRow(p, tier, currentToyId) {
    const card = element('div', '', `paywall-option-card${tier === 'ultimate' ? ' ultimate' : ''}`);
    const row = element('button', '', `paywall-option${tier === 'ultimate' ? ' ultimate' : ''}`);
    row.type = 'button';
    const left = element('div', '', 'paywall-option-main');
    const titleEl = element('span', '', 'paywall-option-title');
    if (tier === 'single') {
      const name = currentToyId === 'diy' ? copy.diy : toyLabel(currentToyId);
      titleEl.textContent = `${toyEmoji(currentToyId)} ${copy.unlockSingleTitle.replace('{name}', name)}`;
    } else if (tier === 'ultimate') {
      const n = nonDiyCount(p.toyIds) || p.toyIds.length;
      const hasDiy = Array.isArray(p.toyIds) && p.toyIds.includes('diy');
      const meta = hasDiy
        ? copy.unlockUltimateMeta.replace('{n}', String(n))
        : copy.unlockCollectionMeta.replace('{n}', String(p.toyIds.length));
      titleEl.textContent = `${BUNDLE_EMOJI.ultimate} ${copy.unlockUltimateTitle} · ${meta}`;
    } else {
      const emoji = BUNDLE_EMOJI[p.sku] || '🎁';
      const meta = copy.unlockCollectionMeta.replace('{n}', String(p.toyIds.length));
      titleEl.textContent = `${emoji} ${productDisplayName(p)} · ${meta}`;
    }
    left.append(titleEl);
    if (!p.owned && p.creditCents > 0) {
      left.append(
        element(
          'span',
          copy.upgradeMeta.replace('{credit}', formatUsd(p.creditCents)),
          'paywall-option-credit',
        ),
      );
    }
    const priceWrap = element('span', '', 'paywall-option-price-wrap');
    if (!p.owned && p.creditCents > 0 && p.baseAmountCents > p.amountCents) {
      priceWrap.append(element('s', formatUsd(p.baseAmountCents), 'paywall-option-strike'));
    }
    priceWrap.append(element('span', p.owned ? copy.shopOwned : formatUsd(p.amountCents), 'paywall-option-price'));
    row.append(left, priceWrap);
    if (p.owned || (!shopState?.checkoutEnabled && p.amountCents > 0)) {
      row.disabled = true;
    } else {
      row.onclick = () => startSandboxCheckout(p.sku);
    }
    card.append(row);
    if (Array.isArray(p.toyIds) && p.toyIds.length) {
      card.append(renderThumbGrid(p.toyIds, currentToyId, 6));
    }
    return card;
  }
  function renderUltimateHeroCard(p, currentToyId = null) {
    const card = element('div', '', 'ultimate-hero-card');
    card.append(element('div', `👑 ${copy.unlockBestValue}`, 'ultimate-badge'));
    card.append(element('h3', copy.unlockUltimateCardTitle, 'ultimate-title'));

    const toyCount = nonDiyCount(p.toyIds) || p.toyIds.length;
    const feats = element('ul', '', 'ultimate-features');
    const items = [copy.unlockUltimateFeatToys.replace('{n}', String(toyCount))];
    if (Array.isArray(p.toyIds) && p.toyIds.includes('diy')) items.push(copy.unlockUltimateFeatDiy);
    items.push(copy.unlockUltimateFeatResets, copy.unlockUltimateFeatOnce);
    for (const text of items) feats.append(element('li', text));
    card.append(feats);

    if (Array.isArray(p.toyIds) && p.toyIds.length) {
      const thumbs = renderThumbGrid(p.toyIds, currentToyId, 6);
      thumbs.classList.add('ultimate-thumbs');
      card.append(thumbs);
    }

    const priceWrap = element('div', '', 'ultimate-pricing');
    const hasCredit = !p.owned && p.creditCents > 0 && p.baseAmountCents > p.amountCents;
    if (hasCredit) {
      const line = element('div', '', 'ultimate-price-line');
      line.append(
        element('s', formatUsd(p.baseAmountCents), 'ultimate-separate'),
        element('span', '→', 'ultimate-arrow'),
        element('strong', formatUsd(p.amountCents), 'ultimate-now'),
      );
      priceWrap.append(line);
      priceWrap.append(
        element(
          'div',
          copy.upgradeCreditBadge.replace('{credit}', formatUsd(p.creditCents)),
          'ultimate-credit-note',
        ),
      );
      if (p.separateTotalCents && p.separateTotalCents > p.amountCents) {
        priceWrap.append(
          element(
            'div',
            `${copy.unlockSeparateTotal}: ${formatUsd(p.separateTotalCents)}`,
            'ultimate-separate-note',
          ),
        );
      }
    } else if (p.separateTotalCents && p.separateTotalCents > p.amountCents) {
      const line = element('div', '', 'ultimate-price-line');
      line.append(
        element('s', formatUsd(p.separateTotalCents), 'ultimate-separate'),
        element('span', '→', 'ultimate-arrow'),
        element('strong', formatUsd(p.amountCents), 'ultimate-now'),
      );
      priceWrap.append(line);
      priceWrap.append(
        element(
          'div',
          `${copy.unlockSeparateTotal}: ${formatUsd(p.separateTotalCents)}`,
          'ultimate-separate-note',
        ),
      );
      if (p.savePct > 0) {
        priceWrap.append(element('div', copy.unlockSavePct.replace('{pct}', String(p.savePct)), 'ultimate-save'));
      }
    } else {
      priceWrap.append(element('strong', formatUsd(p.amountCents), 'ultimate-now'));
    }
    card.append(priceWrap);

    if (p.owned) {
      card.append(element('div', copy.shopOwned, 'ultimate-owned'));
    } else {
      const ctaText = p.amountCents === 0 ? copy.upgradeFreeCta : copy.unlockEverythingCta;
      const cta = action(ctaText, () => startSandboxCheckout(p.sku), 'primary ultimate-cta');
      if (!shopState?.checkoutEnabled && p.amountCents > 0) cta.disabled = true;
      card.append(cta);
    }
    return card;
  }
  function renderPackCard(p, currentToyId = null, isLive = false) {
    const card = element('div', '', 'pack-card');
    const top = element('div', '', 'pack-top');
    const info = element('div', '', 'pack-info');
    const headRow = element('div', '', 'pack-title');
    const emoji = p.kind === 'single' ? toyEmoji(p.toyIds?.[0]) : (BUNDLE_EMOJI[p.sku] || '🎁');
    headRow.append(element('span', `${emoji} ${productDisplayName(p)}`));
    const countText = copy.unlockItemsCount.replace('{n}', String(p.toyIds.length));
    const priceDetail = p.separateTotalCents && p.separateTotalCents > p.amountCents
      ? `${formatUsd(p.amountCents)} · ${countText} (${copy.unlockSeparateTotal}: ${formatUsd(p.separateTotalCents)})`
      : `${formatUsd(p.amountCents)} · ${countText}`;
    info.append(headRow, element('small', priceDetail));
    if (p.owned) {
      top.append(info, element('strong', copy.shopOwned));
    } else {
      const label = currentToyId
        ? copy.unlockAction.replace('{price}', formatUsd(p.amountCents))
        : (isLive ? copy.shopBuyLive : copy.shopBuy);
      const btn = action(label, () => startSandboxCheckout(p.sku), 'primary');
      if (!shopState?.checkoutEnabled) btn.disabled = true;
      top.append(info, btn);
    }
    card.append(top);
    if (Array.isArray(p.toyIds) && p.toyIds.length) {
      card.append(renderThumbGrid(p.toyIds, currentToyId, 6));
    }
    return card;
  }
  function renderUnlock() {
    if (!unlockContext) return overview();
    const { toyId, enter, reason = 'locked', forceFullStore = false } = unlockContext;
    const isResetGate = reason === 'trial_reset';
    const toyName = toyLabel(toyId);
    const trialInfo = profile?.trials?.[toyId];
    const unlocked = isResetGate
      ? (!!profile?.allowed?.includes(toyId) && (!trialInfo || trialInfo.canReset))
      : !!profile?.allowed?.includes(toyId);

    const activeProducts = (shopState?.products || []).filter(p => p.active);
    const showFullStore = Boolean(forceFullStore);
    const effectiveUnlocked = !showFullStore && unlocked;

    if (effectiveUnlocked) {
      title.textContent = copy.unlockReadyTitle;
    } else if (showFullStore) {
      title.textContent = shopState?.mode === 'live' ? copy.shopLive : copy.shop;
    } else if (isResetGate) {
      title.textContent = `${toyEmoji(toyId)} ${copy.trialResetTitle}`;
    } else {
      title.textContent = `${toyEmoji(toyId)} ${copy.unlockSingleTitle.replace('{name}', toyName)}`;
    }
    content.replaceChildren();

    if (effectiveUnlocked) {
      const hero = element('div', '', 'unlock-hero');
      if (toyId === 'diy') {
        const icon = element('div', '', 'unlock-icon');
        icon.append(lockSvg());
        hero.append(icon);
      } else {
        hero.append(toyThumbEl(toyId, null, 'unlock-thumb'));
      }
      const heroText = element('div');
      heroText.append(element('strong', toyName), element('small', copy.unlockReadyDesc));
      hero.append(heroText);
      content.append(hero);
      const actions = element('div', '', 'unlock-actions');
      actions.append(action(isResetGate ? copy.trialResetPlayNow : copy.unlockPlayNow, () => {
        const nextEnter = enter;
        dialog.close();
        if (nextEnter) {
          reset(toyId);
          nextEnter();
        }
      }, 'primary'));
      content.append(actions);
      return;
    }

    if (!activeProducts.length) {
      content.append(element('p', copy.unlockNoPack));
      return;
    }

    if (!unlockContext.tracked) {
      unlockContext.tracked = true;
      const products = showFullStore ? activeProducts : selectContextualOffers(activeProducts, toyId).map(o => o.product);
      const params = { toy_id: toyId || 'store', reason, item_list_name: showFullStore ? 'store' : 'offers' };
      window.sqGA?.event('paywall_view', params);
      const single = !showFullStore && products.find(p => p.kind === 'single');
      if (single) window.sqGA?.event('view_item', { currency: single.currency || 'USD', value: single.amountCents / 100, items: [gaItem(single)] });
      window.sqGA?.event('view_item_list', { ...params, items: products.map(p => gaItem(p)) });
      if (isResetGate) window.sqGA?.event('trial_reset_blocked', params);
      if (toyId === 'diy' && isResetGate) window.sqGA?.event('diy_limit_reached', params);
    }

    // Scenario 3: All free trials exhausted (or full store requested) — show ONLY the Full Store featuring Ultimate hero card
    if (showFullStore) {
      const ultimate = activeProducts.find(isUltimateProduct) || null;
      if (ultimate) {
        content.append(renderUltimateHeroCard(ultimate, null));
        if (!ultimate.owned) content.append(renderUpgradeBanner());
      }
      const others = activeProducts.filter(p => !ultimate || p.sku !== ultimate.sku);
      const bundles = others.filter(p => p.kind === 'bundle');
      const singles = others.filter(p => p.kind === 'single');
      if (bundles.length) {
        content.append(element('h3', copy.unlockOtherPacks, 'paywall-section-title'));
        for (const b of bundles) content.append(renderPackCard(b, null, shopState?.mode === 'live'));
      }
      if (singles.length) {
        const det = element('details', '', 'paywall-more-singles');
        det.append(element('summary', `${copy.unlockAllPacks} (${singles.length})`));
        for (const s of singles) det.append(renderPackCard(s, null, shopState?.mode === 'live'));
        content.append(det);
      }
      if (shopState?.mode === 'sandbox') {
        content.append(element('p', copy.shopSandboxNote, 'unlock-foot'));
      }
      return;
    }

    // Scenario 1 (post-trial Reset) & Scenario 2 (clicking locked toy): focused 3-option paywall
    const hero = element('div', '', 'unlock-hero');
    if (toyId === 'diy') {
      const icon = element('div', '', 'unlock-icon');
      icon.append(lockSvg());
      hero.append(icon);
    } else {
      hero.append(toyThumbEl(toyId, null, 'unlock-thumb'));
    }
    const heroText = element('div');
    const subText = isResetGate
      ? (toyId === 'diy' ? copy.trialResetDiySubtitle : copy.trialResetSubtitle.replace('{name}', toyName))
      : copy.unlockSubtitle;
    heroText.append(element('strong', toyName), element('small', subText));
    hero.append(heroText);
    content.append(hero);

    if (!profile?.username) {
      content.append(element('p', copy.unlockSignInPrompt));
      const authBtns = element('div', '', 'unlock-actions');
      authBtns.append(
        action(copy.login, () => authForm('login'), 'primary'),
        action(copy.register, () => authForm('register')),
      );
      content.append(authBtns);
    }

    const offers = selectContextualOffers(activeProducts, toyId);
    if (!offers.length) {
      content.append(element('p', copy.unlockNoPack));
      return;
    }

    const list = element('div', '', 'paywall-options');
    for (const { product, tier } of offers) {
      list.append(renderOptionRow(product, tier, toyId));
    }
    content.append(list);

    const ultimateActive = activeProducts.find(isUltimateProduct);
    if (ultimateActive && !ultimateActive.owned) {
      content.append(renderUpgradeBanner());
    }

    if (hasOtherFreeOptions(toyId)) {
      const foot = element('div', '', 'paywall-footer');
      const tryOtherBtn = action(copy.unlockTryOtherFree, () => {
        dialog.close();
        if (document.body.classList.contains('playing')) {
          document.getElementById('back')?.click();
        }
      }, 'paywall-link');
      foot.append(tryOtherBtn);
      content.append(foot);
    }

    if (shopState?.mode === 'sandbox') {
      content.append(element('p', copy.shopSandboxNote, 'unlock-foot'));
    }
  }
  async function openUnlockDialog(toyId, enter, reason = 'locked') {
    if (busy || dialog.open) return;
    unlockContext = { toyId, enter, reason };
    title.textContent = reason === 'trial_reset' ? copy.trialResetTitle : copy.unlockTitle;
    dialog.showModal();
    status.textContent = copy.loading;
    content.replaceChildren();
    try {
      await Promise.all([refresh(), refreshShop()]);
      if (dialog.open) renderUnlock();
      status.textContent = '';
    } catch {
      status.textContent = copy.network;
      content.replaceChildren(action(copy.retry, () => openUnlockDialog(toyId, enter, reason)));
    }
  }
  function authForm(path) {
    const signup = path === 'register';
    status.textContent = '';
    const form = element('form');
    function field(name, type, autocomplete) {
      const label = element('label', copy[name]);
      const input = element('input');
      Object.assign(input, { type, name, required: true, autocomplete, autocapitalize: 'none', spellcheck: false });
      label.append(input);
      form.append(label);
      return input;
    }
    const user = field('user', 'text', 'username');
    const pass = field('pass', 'password', signup ? 'new-password' : 'current-password');
    if (signup) {
      user.pattern = '[A-Za-z0-9_]{3,32}';
      user.title = copy.hint;
      pass.minLength = 8;
      pass.maxLength = 128;
      form.append(element('p', copy.hint));
    }
    const other = signup ? 'login' : 'register';
    form.append(element('button', copy[path], 'primary'), action(copy[other], () => authForm(other)));
    form.onsubmit = e => {
      e.preventDefault();
      authenticate(path, { username: user.value.trim(), password: pass.value });
    };
    content.replaceChildren(form);
    user.focus();
  }
  function overview() {
    unlockContext = null;
    title.textContent = copy.account;
    const { username, history, allowed } = profile;
    const row = element('div', '', 'account-row');
    const library = element('details');
    library.append(element('summary', `${copy.available} · ${allowed.length}/${toys.size}`));
    const names = element('ul', '', 'available-list');
    for (const [id] of toys) {
      if (!allowed.includes(id)) continue;
      const li = element('li', '', 'available-chip');
      li.append(toyThumbEl(id, null, 'mini-thumb'), element('span', toyLabel(id)));
      names.append(li);
    }
    library.append(names);
    row.append(element('strong', username || copy.guest));
    content.replaceChildren(row, library);
    if (username) content.append(action(copy.logout, () => authenticate('logout', {})));
    else content.append(element('p', copy.save), action(copy.register, () => authForm('register'), 'primary'), action(copy.login, () => authForm('login')));
    content.append(element('h3', copy.history));
    if (!history.length) content.append(element('p', copy.empty));
    const format = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
    const renderHistoryItem = ({ toyId, count, lastPlayedAt }) => {
      const item = element('div', '', 'account-row play-entry');
      const left = element('div', '', 'history-left');
      const detail = element('div', toyLabel(toyId), 'history-detail');
      detail.append(element('small', format.format(new Date(lastPlayedAt))));
      left.append(toyThumbEl(toyId, null, 'history-thumb'), detail);
      item.append(left, element('strong', `×${count}`));
      return item;
    };
    for (const entry of history.slice(0, 2)) {
      content.append(renderHistoryItem(entry));
    }
    if (history.length > 2) {
      const rest = history.slice(2);
      const moreHist = element('details', '', 'history-more');
      moreHist.append(element('summary', copy.historyMore.replace('{n}', String(rest.length))));
      for (const entry of rest) moreHist.append(renderHistoryItem(entry));
      content.append(moreHist);
    }

    if (shopState) {
      const isLive = shopState.mode === 'live';
      const activeProducts = (shopState.products || []).filter(p => p.active);
      const orders = shopState.orders || [];
      if (activeProducts.length || orders.length) {
        content.append(element('h3', isLive ? copy.shopLive : copy.shop));
        content.append(element('p', isLive ? copy.shopLiveNote : copy.shopSandboxNote));
        if (!username && activeProducts.length) content.append(element('p', isLive ? copy.shopLoginLive : copy.shopLogin));
        const ultimate = activeProducts.find(isUltimateProduct) || null;
        if (ultimate) {
          content.append(renderUltimateHeroCard(ultimate));
          if (!ultimate.owned) content.append(renderUpgradeBanner());
        }
        const otherProducts = activeProducts.filter(p => !ultimate || p.sku !== ultimate.sku);
        const bundles = otherProducts.filter(p => p.kind === 'bundle');
        const singles = otherProducts.filter(p => p.kind === 'single');
        for (const p of bundles) {
          content.append(renderPackCard(p, null, isLive));
        }
        if (singles.length) {
          const det = element('details', '', 'paywall-more-singles');
          det.append(element('summary', `${copy.unlockAllPacks} (${singles.length})`));
          for (const s of singles) det.append(renderPackCard(s, null, isLive));
          content.append(det);
        }
        if (orders.length) {
          content.append(element('h3', copy.shopOrders));
          if ((shopState.mode === 'sandbox' || shopState.mode === 'live') && orders.some(o => o.status === 'pending')) {
            content.append(element('div', '', 'account-row'));
            content.lastChild.append(action(copy.shopSync, () => syncSandboxOrders(false)));
          }
          for (const o of orders.slice(0, 8)) {
            const item = element('div', '', 'account-row play-entry');
            const detail = element('div', `${o.name} (${o.status})`);
            detail.append(element('small', format.format(new Date(o.createdAt))));
            item.append(detail, element('strong', formatUsd(o.amountCents)));
            content.append(item);
          }
        }
      }
    }
  }
  async function openFullStoreDialog({ auto = false } = {}) {
    if (busy || dialog.open) return;
    if (auto) {
      await refreshShop();
      const activeProducts = (shopState?.products || []).filter(p => p.active);
      if (!activeProducts.length) return;
      const ultimate = activeProducts.find(isUltimateProduct);
      if (ultimate?.owned) return;
      if (dialog.open || document.body.classList.contains('playing')) return;
      unlockContext = { toyId: null, enter: null, reason: 'store', forceFullStore: true };
      title.textContent = shopState?.mode === 'live' ? copy.shopLive : copy.shop;
      status.textContent = '';
      dialog.showModal();
      renderUnlock();
      return;
    }
    unlockContext = { toyId: null, enter: null, reason: 'store', forceFullStore: true };
    title.textContent = shopState?.mode === 'live' ? copy.shopLive : copy.shop;
    dialog.showModal();
    status.textContent = copy.loading;
    content.replaceChildren();
    try {
      await Promise.all([refresh(), refreshShop()]);
      if (dialog.open) renderUnlock();
      status.textContent = '';
    } catch {
      status.textContent = copy.network;
      content.replaceChildren(action(copy.retry, () => openFullStoreDialog()));
    }
  }
  shopBtn.onclick = () => openFullStoreDialog();
  open.onclick = async () => {
    if (busy) return;
    unlockContext = null;
    title.textContent = copy.account;
    dialog.showModal();
    status.textContent = copy.loading;
    content.replaceChildren();
    try {
      await Promise.all([refresh(), refreshShop()]);
      if (dialog.open) overview();
      status.textContent = '';
    } catch {
      status.textContent = copy.network;
      content.replaceChildren(action(copy.retry, open.onclick));
    }
  };
  window.addEventListener('nie:localechange', () => {
    copy = messages[locale] || messages.en;
    language.value = locale;
    language.setAttribute('aria-label', copy.language);
    title.textContent = unlockContext
      ? (unlockContext.forceFullStore ? (shopState?.mode === 'live' ? copy.shopLive : copy.shop) : copy.unlockTitle)
      : copy.account;
    shopBtn.textContent = `👑 ${copy.shopBtn}`;
    open.textContent = profile?.username || copy.account;
    close.setAttribute('aria-label', copy.close);
    close.title = copy.close;
    if (profile) update(profile);
    if (dialog.open && profile && !busy) {
      if (unlockContext) renderUnlock();
      else overview();
    }
  });
  const refreshHome = () => refresh().catch(() => toast(copy.network));
  refreshHome().then(async () => {
    if (location.hash === '#shop-success' && profile?.username) {
      history.replaceState(null, '', location.pathname + location.search);
      await syncSandboxOrders(true);
      open.click();
      return;
    }
    await openFullStoreDialog({ auto: true });
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !busy && !dialog.open && !document.body.classList.contains('playing')) refreshHome();
  });

  // A play starts at the first actual hit, never during thumbnail generation or orbiting.
  let current, pending = false, generation = 0;
  function getTrialInfo(toyId) {
    return profile?.trials?.[toyId] || null;
  }
  function isTrialOnly(toyId) {
    return Boolean(getTrialInfo(toyId));
  }
  function canResetToy(toyId) {
    const info = getTrialInfo(toyId);
    return !info || info.canReset;
  }
  function trialThreshold() {
    return Number(profile?.trialThreshold) || 60;
  }
  function applyLocalTrialState(toyId, maxPct, consumed) {
    if (!profile?.trials?.[toyId]) return;
    const prev = profile.trials[toyId];
    const nextMax = Math.max(prev.maxPct || 0, Math.round(maxPct || 0));
    const nextConsumed = Boolean(prev.consumed || consumed || nextMax >= trialThreshold());
    profile.trials[toyId] = {
      maxPct: nextMax,
      consumed: nextConsumed,
      canReset: !nextConsumed,
    };
    update(profile);
  }
  function flushActivity(play = current) {
    if (!play || !play.recorded || !play.playId || !play.startedAt) return;
    if (play.visibleSince) {
      play.activeMs += Math.max(0, Date.now() - play.visibleSince);
      play.visibleSince = document.hidden ? 0 : Date.now();
    }
    const durationMs = Math.min(4 * 3600 * 1000, Math.round(play.activeMs));
    if (durationMs < 1000 || durationMs <= (play.reportedMs || 0)) return;
    for (const seconds of [60, 180]) {
      if (durationMs >= seconds * 1000 && play.reportedMs < seconds * 1000) {
        window.sqGA?.event(`play_${seconds}s`, { toy_id: play.toyId });
      }
    }
    play.reportedMs = durationMs;
    const body = { toyId: play.toyId, playId: play.playId, durationMs };
    api('activity', body).catch(() => {});
  }
  function reset(toyId) {
    flushActivity(current);
    current = {
      toyId,
      recorded: false,
      activeMs: 0,
      visibleSince: 0,
      startedAt: 0,
      reportedMs: 0,
      reportedTrialPct: 0,
      trialConsumedSent: false,
    };
  }
  let lastToy;
  async function start(toyId, enter, opts = {}) {
    if (pending || busy || dialog.open) return;
    const isReset = opts?.action === 'reset';
    if (!isReset) window.sqGA?.event('select_squishy', { toy_id: toyId });
    if (profile && !profile.allowed.includes(toyId)) {
      openUnlockDialog(toyId, enter, 'locked');
      return;
    }
    if (isReset && profile && !canResetToy(toyId)) {
      openUnlockDialog(toyId, enter, 'trial_reset');
      return;
    }
    pending = true;
    const request = generation;
    const timer = setTimeout(() => toast(copy.checking), 500);
    let forbidden = false;
    let denyReason = 'locked';
    try {
      if (!profile || refreshing) await refresh();
      await api('access', isReset ? { toyId, action: 'reset' } : { toyId });
      if (!profile.allowed.includes(toyId)) refreshHome();
    } catch (e) {
      if (e.status === 403) {
        forbidden = true;
        denyReason = e.code === 'trial_consumed' ? 'trial_reset' : 'locked';
      } else {
        toast(copy.network);
        return;
      }
    } finally {
      clearTimeout(timer);
      pending = false;
    }
    if (forbidden) {
      if (denyReason === 'trial_reset') applyLocalTrialState(toyId, trialThreshold(), true);
      openUnlockDialog(toyId, enter, denyReason);
      return;
    }
    if (dialog.open || request !== generation) return;
    reset(toyId);
    enter();
    const params = { toy_id: toyId };
    if (isReset) window.sqGA?.event('reset_squishy', params);
    else if (lastToy && lastToy !== toyId) window.sqGA?.event('switch_squishy', params);
    lastToy = toyId;
    if (isTrialOnly(toyId) && canResetToy(toyId)) window.sqGA?.event('trial_start', params);
  }
  function requestReset(toyId, onReset) {
    return start(toyId, onReset, { action: 'reset' });
  }
  function reportProgress(toyId, pct, wax = false) {
    if (!current || current.toyId !== toyId) return;
    const clamped = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
    if (clamped <= 0) return;
    if (current.startedAt && wax && !current.cracked) {
      current.cracked = true;
      window.sqGA?.event('first_crack', { toy_id: toyId });
    }
    if (current.startedAt && clamped >= 96 && !current.completed) {
      current.completed = true;
      window.sqGA?.event('squishy_completed', { toy_id: toyId });
      if (isTrialOnly(toyId)) window.sqGA?.event('trial_completed', { toy_id: toyId });
    }
    const info = getTrialInfo(toyId);
    if (!info) return;
    const threshold = trialThreshold();
    const hitThreshold = clamped >= threshold;
    if (hitThreshold && !info.consumed) {
      applyLocalTrialState(toyId, clamped, true);
      window.sqGA?.event('trial_consumed', { toy_id: toyId });
      if (Object.values(profile.trials).every(t => t.consumed)) window.sqGA?.event('trial_exhausted', { toy_id: toyId });
    } else if (clamped > (info.maxPct || 0)) {
      applyLocalTrialState(toyId, clamped, false);
    }
    const shouldSync =
      (hitThreshold && !current.trialConsumedSent) ||
      (clamped - (current.reportedTrialPct || 0) >= 15);
    if (!shouldSync) return;
    current.reportedTrialPct = Math.max(current.reportedTrialPct || 0, clamped);
    if (hitThreshold) current.trialConsumedSent = true;
    const write = api('trial', { toyId, pct: clamped })
      .then(res => {
        if (res && res.trial) applyLocalTrialState(toyId, res.maxPct, res.consumed);
      })
      .catch(() => {
        if (hitThreshold) current.trialConsumedSent = false;
      });
    saving = Promise.all([saving, write]).then(() => {});
  }
  function hit(toyId) {
    if (!current || current.toyId !== toyId) return;
    const play = current;
    if (!play.startedAt) {
      play.startedAt = Date.now();
      window.sqGA?.event('first_squeeze', { toy_id: toyId });
      if (toyId === 'diy') window.sqGA?.event('diy_play', { toy_id: toyId });
      play.visibleSince = document.hidden ? 0 : Date.now();
    }
    if (play.recorded) return;
    play.recorded = true;
    play.playId ||= playUUID();
    const write = api('play', { toyId, playId: play.playId }).catch(e => {
      play.recorded = false;
      toast(e.status === 403 ? copy.denied : copy.failed);
    });
    saving = Promise.all([saving, write]).then(() => {});
  }
  document.addEventListener('visibilitychange', () => {
    if (!current || !current.startedAt) return;
    if (document.hidden) {
      if (current.visibleSince) {
        current.activeMs += Math.max(0, Date.now() - current.visibleSince);
        current.visibleSince = 0;
      }
      flushActivity(current);
    } else if (!current.visibleSince) {
      current.visibleSince = Date.now();
    }
  });
  window.addEventListener('pagehide', () => flushActivity(current));
  setInterval(() => {
    if (current && current.recorded && !document.hidden) flushActivity(current);
  }, 15000);
  function openTrialPaywall(toyId, onReset) {
    openUnlockDialog(toyId, onReset, 'trial_reset');
  }
  return {
    start,
    requestReset,
    openTrialPaywall,
    hit,
    reset,
    reportProgress,
    isTrialOnly,
    canResetToy,
    getTrialInfo,
    end() { flushActivity(current); generation++; current = null; },
  };
}

// crypto.randomUUID is absent on LAN HTTP during mobile testing.
function playUUID() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0,8), hex.slice(8,12), hex.slice(12,16), hex.slice(16,20), hex.slice(20)].join('-');
}
