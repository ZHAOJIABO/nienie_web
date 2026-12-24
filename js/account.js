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
    shop: 'Collections & Shop (Sandbox)', shopLive: 'Collections & Shop',
    shopEmpty: 'All squishies are currently free to play. Paid packs are not yet enabled.',
    shopLogin: 'Sign in to preview packs or run a sandbox test checkout.',
    shopLoginLive: 'Sign in to buy packs and keep your permanent unlocks.',
    shopBuy: 'Test Checkout', shopBuyLive: 'Buy Now', shopOwned: 'Owned',
    shopUnavailable: 'Checkout is not configured yet.', shopOrders: 'Recent orders',
    shopSandboxNote: 'Sandbox mode only — live billing is disabled.',
    shopLiveNote: 'One-time digital purchase · permanent unlock, no auto-renewal.',
    shopSync: 'Refresh payment status', shopSynced: 'Payment confirmed! Entitlement unlocked.', shopStillPending: 'Order is still waiting for confirmation.',
    unlockTitle: 'Unlock Squishy', unlockSubtitle: 'One-time purchase · permanent access, no recurring subscription.',
    unlockChoosePack: 'Choose a pack that includes this squishy:', unlockRecommended: 'Best match',
    unlockItemsCount: '{n} squishies', unlockAction: 'Unlock {price}', unlockBuyCta: 'Unlock now',
    unlockSignInPrompt: 'Sign in or create an account to save this unlock permanently.',
    unlockNoPack: 'This squishy is not yet available in any active pack.',
    unlockReadyTitle: 'Unlocked!', unlockReadyDesc: 'This squishy is already unlocked on your account.',
    unlockPlayNow: 'Play now', unlockAllPacks: 'View all packs',
    trialResetTitle: 'Play Again Unlimited',
    trialResetSubtitle: 'You’ve completed your 1 free full experience. Unlock permanently for unlimited resets.',
    trialResetDiySubtitle: 'You’ve completed your 1 free DIY creation & squish. Unlock DIY Studio permanently for unlimited creations & resets.',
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
    shop: '收藏礼包（沙盒预览）', shopLive: '收藏礼包',
    shopEmpty: '当前所有捏捏均免费开放，付费礼包尚未上架。',
    shopLogin: '登录后可查看已购权益或体验沙盒结账。',
    shopLoginLive: '登录后即可购买礼包并永久保存已解锁权益。',
    shopBuy: '沙盒测试购买', shopBuyLive: '立即购买', shopOwned: '已拥有',
    shopUnavailable: '支付暂未配置，请稍后再试。', shopOrders: '订单记录',
    shopSandboxNote: '仅沙盒测试模式，未开启真实收款。',
    shopLiveNote: '一次性买断 · 永久解锁，无自动续费。',
    shopSync: '刷新支付状态', shopSynced: '支付已确认！永久权益已解锁。', shopStillPending: '订单正在等待支付确认，请稍后再试。',
    unlockTitle: '解锁这只捏捏', unlockSubtitle: '一次性买断 · 永久解锁，无自动续费。',
    unlockChoosePack: '选择包含此捏捏的礼包即可立即解锁：', unlockRecommended: '推荐',
    unlockItemsCount: '含 {n} 款捏捏', unlockAction: '{price} 解锁', unlockBuyCta: '立即解锁',
    unlockSignInPrompt: '登录或创建账号后即可购买，永久保存你的已购权益。',
    unlockNoPack: '这只捏捏暂未上架对应礼包，敬请期待。',
    unlockReadyTitle: '已解锁！', unlockReadyDesc: '当前账号已拥有这只捏捏，可以直接开始玩。',
    unlockPlayNow: '立刻去捏', unlockAllPacks: '查看全部礼包',
    trialResetTitle: '想再捏一次？',
    trialResetSubtitle: '你已完成这只捏捏的免费完整体验！一次性买断即可永久无限重置。',
    trialResetDiySubtitle: '你已完成免费 DIY 制作与捏碎体验！一次性买断 DIY 工坊即可永久无限创作与重置。',
    trialResetChoosePack: '选择礼包即可立即解锁无限重置：',
    trialResetPlayNow: '立刻重置再捏',
    trialBadgeFree: '免费体验 1 次',
    trialBadgeUsed: '已体验 · 购后可重置',
  },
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
  const open = element('button', copy.account);
  open.setAttribute('aria-haspopup', 'dialog');
  bar.append(language, open);
  home.prepend(bar);

  const dialog = element('dialog');
  dialog.id = 'collection';
  dialog.setAttribute('aria-labelledby', 'collection-title');
  const title = element('h2', copy.account);
  title.id = 'collection-title';
  const close = element('button', copy.close);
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
      const badge = element('span', 'DIY', `${cls === 'unlock-thumb' ? 'unlock-icon' : 'pack-thumb-diy'}${isCurrent ? ' current' : ''}`);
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
  function renderThumbGrid(toyIds, currentId = null) {
    const wrap = element('div', '', 'pack-thumbs');
    const ordered = currentId && toyIds.includes(currentId)
      ? [currentId, ...toyIds.filter(id => id !== currentId)]
      : toyIds;
    for (const id of ordered) {
      wrap.append(toyThumbEl(id, currentId));
    }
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
  async function startSandboxCheckout(sku) {
    if (busy) return;
    if (!profile?.username) {
      authForm('login');
      return;
    }
    busy = true;
    status.textContent = copy.loading;
    try {
      const res = await api('shop/checkout', { sku, requestId: playUUID() });
      status.textContent = '';
      if (res.checkoutUrl && /^https?:\/\//i.test(res.checkoutUrl)) {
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
  function renderUnlock() {
    if (!unlockContext) return overview();
    const { toyId, enter, reason = 'locked' } = unlockContext;
    const isResetGate = reason === 'trial_reset';
    const toyName = toyLabel(toyId);
    const trialInfo = profile?.trials?.[toyId];
    const unlocked = isResetGate
      ? (!!profile?.allowed?.includes(toyId) && (!trialInfo || trialInfo.canReset))
      : !!profile?.allowed?.includes(toyId);
    title.textContent = unlocked
      ? copy.unlockReadyTitle
      : (isResetGate ? copy.trialResetTitle : copy.unlockTitle);
    content.replaceChildren();

    const hero = element('div', '', 'unlock-hero');
    if (toyId === 'diy') {
      const icon = element('div', '', 'unlock-icon');
      icon.append(lockSvg());
      hero.append(icon);
    } else {
      hero.append(toyThumbEl(toyId, null, 'unlock-thumb'));
    }
    const heroText = element('div');
    const lockedSubtitle = isResetGate
      ? (toyId === 'diy' ? copy.trialResetDiySubtitle : copy.trialResetSubtitle)
      : copy.unlockSubtitle;
    heroText.append(
      element('strong', toyName),
      element('small', unlocked ? copy.unlockReadyDesc : lockedSubtitle),
    );
    hero.append(heroText);
    content.append(hero);

    if (unlocked) {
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

    const activeProducts = (shopState?.products || []).filter(p => p.active);
    const matching = activeProducts
      .filter(p => Array.isArray(p.toyIds) && p.toyIds.includes(toyId))
      .sort((a, b) => a.amountCents - b.amountCents || a.toyIds.length - b.toyIds.length);

    if (!profile?.username) {
      content.append(element('p', copy.unlockSignInPrompt));
      const authBtns = element('div', '', 'unlock-actions');
      authBtns.append(
        action(copy.login, () => authForm('login'), 'primary'),
        action(copy.register, () => authForm('register')),
      );
      content.append(authBtns);
    }

    if (!matching.length) {
      content.append(element('p', copy.unlockNoPack));
      return;
    }

    content.append(element('p', isResetGate ? copy.trialResetChoosePack : copy.unlockChoosePack));
    matching.forEach((p, idx) => {
      const card = element('div', '', idx === 0 ? 'pack-card featured' : 'pack-card');
      const top = element('div', '', 'pack-top');
      const info = element('div', '', 'pack-info');
      const headRow = element('div', '', 'pack-title');
      headRow.append(element('span', p.name));
      if (idx === 0) headRow.append(element('span', copy.unlockRecommended, 'pack-tag'));
      const countText = copy.unlockItemsCount.replace('{n}', String(p.toyIds.length));
      info.append(headRow, element('small', `${formatUsd(p.amountCents)} · ${countText}`));
      if (p.owned) {
        top.append(info, element('strong', copy.shopOwned));
      } else {
        const label = copy.unlockAction.replace('{price}', formatUsd(p.amountCents));
        const btn = action(label, () => startSandboxCheckout(p.sku), 'primary');
        if (!shopState?.checkoutEnabled) btn.disabled = true;
        top.append(info, btn);
      }
      card.append(top);
      if (Array.isArray(p.toyIds) && p.toyIds.length) {
        card.append(renderThumbGrid(p.toyIds, toyId));
      }
      content.append(card);
    });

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
    const names = element('ul');
    for (const [id, card] of toys) {
      if (allowed.includes(id)) names.append(element('li', id === 'diy' ? copy.diy : card.dataset.name));
    }
    library.append(names);
    row.append(element('strong', username || copy.guest));
    content.replaceChildren(row, library);
    if (username) content.append(action(copy.logout, () => authenticate('logout', {})));
    else content.append(element('p', copy.save), action(copy.register, () => authForm('register'), 'primary'), action(copy.login, () => authForm('login')));
    content.append(element('h3', copy.history));
    if (!history.length) content.append(element('p', copy.empty));
    const format = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
    for (const { toyId, count, lastPlayedAt } of history) {
      const item = element('div', '', 'account-row play-entry');
      const name = toyId === 'diy' ? copy.diy : toys.get(toyId)?.dataset.name || toyId;
      const detail = element('div', name);
      detail.append(element('small', format.format(new Date(lastPlayedAt))));
      item.append(detail, element('strong', `×${count}`));
      content.append(item);
    }

    if (shopState) {
      const isLive = shopState.mode === 'live';
      const activeProducts = (shopState.products || []).filter(p => p.active);
      const orders = shopState.orders || [];
      if (activeProducts.length || orders.length) {
        content.append(element('h3', isLive ? copy.shopLive : copy.shop));
        content.append(element('p', isLive ? copy.shopLiveNote : copy.shopSandboxNote));
        if (!username && activeProducts.length) content.append(element('p', isLive ? copy.shopLoginLive : copy.shopLogin));
        for (const p of activeProducts) {
          const card = element('div', '', 'pack-card');
          const top = element('div', '', 'pack-top');
          const info = element('div', '', 'pack-info');
          const headRow = element('div', '', 'pack-title');
          headRow.append(element('span', p.name));
          const countText = copy.unlockItemsCount.replace('{n}', String(p.toyIds.length));
          info.append(headRow, element('small', `${formatUsd(p.amountCents)} · ${countText}`));
          if (p.owned) {
            top.append(info, element('strong', copy.shopOwned));
          } else {
            const btn = action(isLive ? copy.shopBuyLive : copy.shopBuy, () => startSandboxCheckout(p.sku), 'primary');
            if (!shopState.checkoutEnabled) btn.disabled = true;
            top.append(info, btn);
          }
          card.append(top);
          if (Array.isArray(p.toyIds) && p.toyIds.length) {
            card.append(renderThumbGrid(p.toyIds));
          }
          content.append(card);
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
    title.textContent = unlockContext ? copy.unlockTitle : copy.account;
    open.textContent = profile?.username || copy.account;
    close.textContent = copy.close;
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
    }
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
  async function start(toyId, enter, opts = {}) {
    if (pending || busy || dialog.open) return;
    const isReset = opts?.action === 'reset';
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
  }
  function requestReset(toyId, onReset) {
    return start(toyId, onReset, { action: 'reset' });
  }
  function reportProgress(toyId, pct) {
    if (!current || current.toyId !== toyId) return;
    const clamped = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
    if (clamped <= 0) return;
    const info = getTrialInfo(toyId);
    if (!info) return;
    const threshold = trialThreshold();
    const hitThreshold = clamped >= threshold;
    if (hitThreshold && !info.consumed) {
      applyLocalTrialState(toyId, clamped, true);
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
