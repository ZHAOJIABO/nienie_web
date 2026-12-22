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
  },
  zh: {
    account: '我的收藏馆', guest: '游客', close: '关闭', login: '登录', register: '创建账号', logout: '退出登录',
    user: '用户名', pass: '密码', hint: '用户名为 3–32 位英文字母、数字或下划线，密码 8–128 位。',
    save: '创建账号，跨设备保存捏捏记录。', history: '捏捏记录', empty: '捏过的玩具会出现在这里。',
    available: '可玩', locked: '未解锁', diy: 'DIY 工坊', loading: '加载中…', retry: '重试',
    network: '无法连接游戏服务器，请重试。', denied: '当前账号尚未解锁这只玩具。', failed: '本次记录保存失败。',
    invalid: '请检查用户名和密码。', taken: '该用户名已被使用。', limit: '尝试次数过多，请稍后再试。', language: '语言', checking: '正在检查权限…',
  },
};
let copy = messages[locale] || messages.en;

async function api(path, body) {
  const response = await fetch(`/api/${path}`, {
    cache: 'no-store', signal: AbortSignal.timeout(12000),
    ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: path === 'play' }),
  });
  if (!response.ok) throw Object.assign(new Error(path), { status: response.status });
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
  dialog.onclose = () => content.replaceChildren();

  let profile, refreshing, busy = false, saving = Promise.resolve();
  function update(me) {
    profile = me;
    for (const [id, card] of toys) {
      card.classList.toggle('locked-toy', !me.allowed.includes(id));
      if (card.classList.contains('locked-toy')) card.dataset.locked = copy.locked;
      else delete card.dataset.locked;
    }
    open.textContent = me.username || copy.account;
  }
  function refresh() {
    if (!refreshing) refreshing = saving.then(() => api('me')).then(update).finally(() => { refreshing = null; });
    return refreshing;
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
      status.textContent = '';
      if (dialog.open) overview();
    } catch (e) {
      status.textContent = e.status === 429 ? copy.limit : e.status === 409 ? copy.taken :
        [400, 401, 422].includes(e.status) ? copy.invalid : copy.network;
    } finally {
      content.inert = false;
      busy = false;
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
  }
  open.onclick = async () => {
    if (busy) return;
    dialog.showModal();
    status.textContent = copy.loading;
    content.replaceChildren();
    try {
      await refresh();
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
    title.textContent = open.textContent = copy.account;
    close.textContent = copy.close;
    if (profile) update(profile);
    if (dialog.open && profile && !busy) overview();
  });
  const refreshHome = () => refresh().catch(() => toast(copy.network));
  refreshHome();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !busy && !dialog.open && !document.body.classList.contains('playing')) refreshHome();
  });

  // A play starts at the first actual hit, never during thumbnail generation or orbiting.
  let current, pending = false, generation = 0;
  function reset(toyId) { current = { toyId, recorded: false }; }
  async function start(toyId, enter) {
    if (pending || busy || dialog.open) return;
    pending = true;
    const request = generation;
    const timer = setTimeout(() => toast(copy.checking), 500);
    try {
      if (!profile || refreshing) await refresh();
      await api('access', { toyId });
      if (!profile.allowed.includes(toyId)) refreshHome();
    } catch (e) {
      toast(e.status === 403 ? copy.denied : copy.network);
      if (e.status === 403) refresh().catch(() => {});
      return;
    } finally {
      clearTimeout(timer);
      pending = false;
    }
    if (dialog.open || request !== generation) return;
    reset(toyId);
    enter();
  }
  function hit(toyId) {
    if (!current || current.toyId !== toyId || current.recorded) return;
    const play = current;
    play.recorded = true;
    play.playId ||= playUUID();
    const write = api('play', { toyId, playId: play.playId }).catch(e => {
      play.recorded = false;
      toast(e.status === 403 ? copy.denied : copy.failed);
    });
    saving = Promise.all([saving, write]).then(() => {});
  }
  return { start, hit, reset, end() { generation++; current = null; } };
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
