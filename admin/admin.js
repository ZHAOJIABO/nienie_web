const $ = id => document.getElementById(id);
const names = {
  diy:'DIY 定制脆皮', sweetpotato:'流心烤红薯', pineapple:'酥皮菠萝包', peach:'爆浆白桃', crisp:'脆皮捏捏', layer:'多层脆皮捏捏', burger:'汉堡捏捏', fries:'薯条捏捏', donut:'甜甜圈捏捏', carrot:'胡萝卜捏捏', hotdog:'热狗捏捏', bread:'面包捏捏', ice:'脆皮冰激凌', egg:'咸鸭蛋捏捏', mango:'芒果爆浆捏捏', choco:'巧克力脆球捏', melon:'西瓜捏捏', berry:'草莓捏捏', apple:'苹果片捏捏', citrus:'橙子柠檬片捏捏', malt:'麦芽糖捏捏', bead:'粉珠捏捏', pearl:'蓝珠捏捏', brick:'积木捏捏', butter:'凡士林黄油条捏捏', fizz:'碳酸小袋子捏捏', fizzO:'橘子气泡水捏捏', fizzC:'可乐气泡水捏捏', fizzL:'荔枝气泡水捏捏', soap:'肥皂球捏捏', cake:'草莓蛋糕', cat:'奶油小猫', slime:'史莱姆',
};
const TOY_GROUPS = [
  { label: 'DIY 工坊', ids: ['diy'] },
  { label: '脆皮捏捏', ids: ['sweetpotato','pineapple','peach','crisp','layer','burger','fries','donut','carrot','hotdog','bread','ice','egg','mango','choco','melon','berry','apple','citrus'] },
  { label: '球皮捏捏', ids: ['malt','bead','pearl','brick','butter'] },
  { label: '气泡水捏捏', ids: ['fizz','fizzO','fizzC','fizzL'] },
  { label: '更多捏捏', ids: ['soap','cake','cat','slime'] },
];
const pages = {
  overview:['数据概览','今日数据和每日趋势按北京时间 (UTC+8) 统计，活跃身份包含游客。'],
  analytics:['行为分析','近 14 天热门款式、有效游玩时长与次日/7日留存（北京时间）。'],
  shop:['商品与订单','管理可售商品礼包、价格与包含捏捏，查看支付订单与收入统计。'],
  toys:['玩具默认权限','全局规则适用于游客和未单独配置的用户：可单独设为「免费体验 1 次」「永久免费」或「收费锁定」。'],
  users:['用户管理','展示全部注册用户，支持搜索、一键开通全套捏捏权限或按单款精细调整。'],
  audit:['审计日志','最近的权限变更记录，时间均为北京时间。'],
};
const number = n => n.toLocaleString('zh-CN');
const usd = cents => `$${(Number(cents || 0) / 100).toFixed(2)}`;
const mins = ms => `${(Number(ms || 0) / 60000).toFixed(1)} 分钟`;
const pct = v => (v == null ? '—' : `${(v * 100).toFixed(1)}%`);
const timeFmt = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});
const time = value => {
  if (!value) return '暂无';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '暂无';
  const parts = Object.fromEntries(timeFmt.formatToParts(d).map(p => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour === '24' ? '00' : parts.hour}:${parts.minute}`;
};
const toy = id => (id === '*' ? '全部捏捏' : names[id] || id);
let page = 'overview', selected = null, editingSku = null, query = '', index = 1, shopPage = 1, busy = false;

function toyThumb(id, sizeClass = 'mini-thumb') {
  if (id === 'diy') {
    const badge = el('span', 'DIY', sizeClass);
    badge.title = toy(id);
    return badge;
  }
  const img = document.createElement('img');
  img.src = `/assets/thumbs/${id}.webp`;
  img.alt = toy(id);
  img.title = toy(id);
  img.loading = 'lazy';
  img.className = sizeClass;
  return img;
}

function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function button(label, fn, cls) {
  const b = el('button', label, cls);
  b.type = 'button';
  b.onclick = fn;
  return b;
}
function group(cls, ...children) {
  const box = el('div', null, cls);
  box.append(...children);
  return box;
}
function table(labels, rows) {
  if (!rows.length) return el('p','暂无记录','empty');
  const grid = el('table');
  const head = grid.createTHead().insertRow();
  for (const label of labels) head.append(el('th', label));
  const body = grid.createTBody();
  for (const values of rows) {
    const row = body.insertRow();
    values.forEach((value, i) => {
      const cell = row.insertCell();
      cell.dataset.label = labels[i];
      cell.append(value);
    });
  }
  return grid;
}
async function api(path, body) {
  const res = await fetch('/api/' + path, {
    cache:'no-store', signal:AbortSignal.timeout(15000),
    ...(body && {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)}),
  });
  if (!res.ok) {
    let code = '';
    try { code = (await res.json())?.error || ''; } catch {}
    throw Object.assign(new Error(path), {status:res.status, code});
  }
  return res.json();
}
function gate(message, form = true) {
  $('app').hidden = true;
  $('session').hidden = true;
  $('gate').hidden = false;
  $('login').hidden = !form;
  $('retry').hidden = form;
  $('message').textContent = message;
  $('message').className = 'error';
  $('content').replaceChildren();
  $('actor').textContent = '';
  selected = null; editingSku = null; query = ''; index = 1; page = 'overview';
}
function notify(text, error = false) {
  $('notice').textContent = text;
  $('notice').className = error ? 'error' : '';
}
async function run(task) {
  if (busy) return;
  busy = true;
  $('app').inert = $('session').inert = $('login').inert = true;
  notify('正在加载…');
  try { await task(); }
  catch (e) {
    if (e.status === 401) gate(e.message === 'login' ? '用户名或密码错误，请重试。' : '请使用管理员账号登录。');
    else if (e.status === 403) {
      gate('当前账号没有管理员权限，请更换账号登录。');
      $('session').hidden = false;
    }
    else if ($('app').hidden) gate('无法连接后台，请重试。', !$('login').hidden);
    else if (e.code === 'sku_exists') notify('该 SKU 已存在，请换一个唯一标识。', true);
    else if (e.code === 'invalid_sku') notify('SKU 仅支持 2–40 位小写字母、数字、下划线或短横线。', true);
    else if (e.code === 'invalid_toys') notify('请至少勾选 1 款有效捏捏。', true);
    else if (e.code === 'invalid_amount') notify('价格需为 50–1000000 美分之间的整数。', true);
    else notify(e.status === 404 ? '找不到该对象，请刷新。' : '请求未完成，请刷新核对后再操作。', true);
  } finally {
    busy = false;
    $('app').inert = $('session').inert = $('login').inert = false;
  }
}
function overview(data) {
  const metrics = group('metrics');
  for (const [label, value] of [['今日游玩',data.today],['累计游玩',data.plays],['注册用户',data.users],['近 7 天活跃身份',data.active]]) {
    metrics.append(group('card', el('small',label), el('strong',number(value))));
  }
  const chart = group('chart');
  const max = Math.max(1,...data.days.map(d=>d.count));
  for (const {date,count} of [...data.days].sort((a,b)=>a.date.localeCompare(b.date))) {
    const bar = el('i');
    bar.style.height = `${count / max * 72}%`;
    const col = group('bar',el('b',number(count)),bar,date.slice(5).replace('-','/'));
    col.title = `${date} · ${count} 次`;
    chart.append(col);
  }
  const ranks = group('card',el('h2','热门玩具'));
  const top = data.toys.filter(t=>t.count).sort((a,b)=>b.count-a.count).slice(0,5);
  top.forEach((t,i)=>ranks.append(group('rank',el('span',i+1),toy(t.toyId),el('b',number(t.count)))));
  if (!top.length) ranks.append(el('p','暂无游玩记录','empty'));
  return [metrics,group('panels',group('card',el('h2','每日游玩次数'),data.days.length ? chart : el('p','暂无数据','empty')),ranks)];
}
function badge(value) {
  if (value === 'trial') return el('span', '免费体验 1 次', 'badge trial');
  return el('span',value === null ? '恢复默认' : value ? '允许' : '禁用', 'badge' + (value === null ? ' neutral' : value ? '' : ' off'));
}
function toyModeBadge(t) {
  if (t.mode === 'trial') return el('span', '免费体验 1 次', 'badge trial');
  if (t.mode === 'disabled') return el('span', '收费锁定', 'badge off');
  return el('span', '永久免费', 'badge');
}
function change(username,toyId,allowed,trial = undefined) {
  const modal = $('confirm');
  const isTrial = trial === true;
  const action = isTrial
    ? '免费体验 1 次'
    : allowed === null
      ? '恢复默认'
      : allowed
        ? (username ? '允许' : '永久免费')
        : (username ? '禁用' : '收费锁定');
  $('question').textContent = '确认修改权限？';
  $('impact').textContent = `${username ? '用户 '+username : '全局默认权限'} · ${toy(toyId)}（${toyId}）将设为「${action}」。` +
    (username
      ? (allowed === null ? '此用户将跟随全局规则。' : '此规则优先于全局设置。')
      : isTrial
        ? '未购用户可免费完整体验 1 次（碎裂达到 60% 或深度按压后消耗），点击 Reset 重置或重新制作时引导购买。'
        : '影响游客及所有没有个人规则/未购买该款的用户。');
  modal.returnValue = '';
  modal.onclose = () => {
    if (modal.returnValue !== 'ok') return;
    run(async () => {
      const payload = isTrial
        ? { username: null, toyId, trial: true }
        : { username, toyId, allowed };
      await api('admin/rule', payload);
      await load('已更新权限：'+toy(toyId)+' · '+action);
    });
  };
  modal.showModal();
}
function changeAll(username, allowed) {
  const modal = $('confirm');
  const action = allowed === null ? '恢复默认' : allowed ? '全部开通' : '全部禁用';
  $('question').textContent = `确认对用户 ${username} 执行「${action}」？`;
  $('impact').textContent =
    allowed === true
      ? `将为用户 ${username} 开通全部捏捏（含 DIY 工坊）的永久可用个人权限，优先于全局收费锁定。`
      : allowed === false
        ? `将禁止用户 ${username} 访问全部捏捏（个人禁用规则优先于全局与已购权益）。`
        : `将清除用户 ${username} 的全部个人规则，恢复为跟随全局权限与自身已购权益。`;
  modal.returnValue = '';
  modal.onclose = () => {
    if (modal.returnValue !== 'ok') return;
    run(async () => {
      await api('admin/user/rules', { username, allowed });
      await load(`已更新用户 ${username} 权限：全部捏捏 · ${action}`);
    });
  };
  modal.showModal();
}
function permissions(toys, username = null) {
  if (!username) {
    const trialCount = toys.filter(t => t.mode === 'trial').length;
    const freeCount = toys.filter(t => t.mode === 'unlimited').length;
    const lockCount = toys.filter(t => t.mode === 'disabled').length;
    const summary = group(
      'section-head',
      el('h2', `全部捏捏（${toys.length} 款）`),
      el('p', `当前：免费体验 1 次 ${trialCount} 款 · 永久免费 ${freeCount} 款 · 收费锁定 ${lockCount} 款`),
    );
    const rows = toys.map(t => {
      const actions = group('actions');
      const bTrial = button('免费体验1次', () => change(null, t.toyId, true, true), t.mode === 'trial' ? 'primary' : '');
      bTrial.disabled = t.mode === 'trial';
      const bFree = button('永久免费', () => change(null, t.toyId, true), '');
      bFree.disabled = t.mode === 'unlimited';
      const bLock = button('收费锁定', () => change(null, t.toyId, false), 'danger');
      bLock.disabled = t.mode === 'disabled';
      actions.append(bTrial, bFree, bLock);
      const nameCell = group('inline', toyThumb(t.toyId), group('name', el('strong', toy(t.toyId)), el('small', t.toyId)));
      return [nameCell, number(t.count), toyModeBadge(t), actions];
    });
    return group('card', summary, table(['玩具', '游玩次数', '当前模式', '切换模式'], rows));
  }
  const rows = toys.map(t => {
    const actions = group('actions');
    for (const [label,value] of [['授权',true],['禁用',false],['恢复默认',null]]) {
      const b = button(label,()=>change(username,t.toyId,value),value === false ? 'danger' : '');
      b.disabled = t.override === value;
      actions.append(b);
    }
    const row = [group('name',el('strong',toy(t.toyId)),el('small',t.toyId)),number(t.count)];
    const src = t.override !== null ? '个人规则' : t.owned ? '已购权益' : '跟随全局';
    row.push(time(t.lastPlayedAt), src);
    return [...row,badge(t.allowed),actions];
  });
  return group('card',table(['玩具','游玩次数','最近游玩','规则来源','生效权限','权限操作'],rows));
}
function users(data) {
  const form = el('form',null,'search');
  const input = el('input');
  input.type = 'search'; input.placeholder = '输入用户名开头（留空显示全部用户）'; input.value = query;
  input.setAttribute('aria-label','搜索用户名');
  const search = (q, n) => run(async()=>{query=q;index=n;await load();});
  form.onsubmit = e=>{e.preventDefault();search(input.value.trim(),1);};
  form.append(input,el('button','搜索','primary'),button('清空',()=>search('',1)));
  const summary = el(
    'p',
    query
      ? `匹配「${query}」共 ${number(data.total ?? data.users.length)} 位用户（按注册时间倒序）`
      : `当前共有 ${number(data.total ?? data.users.length)} 位注册用户（按注册时间倒序）`,
  );
  const list = table(['用户名','注册时间','可用捏捏','游玩次数','最近游玩','操作'],data.users.map(u=>{
    const accessBadge = u.allAccess
      ? el('span', `全部可用 (${u.allowedCount}/${u.totalToys})`, 'badge')
      : el('span', `${u.allowedCount}/${u.totalToys}`, 'badge' + (u.allowedCount === 0 ? ' off' : ' neutral'));
    const ops = group('actions');
    const grantAll = button(u.allGrantedOverride ? '已开全套' : '全套可用', () => changeAll(u.username, true), 'primary');
    grantAll.disabled = Boolean(u.allGrantedOverride);
    const resetAll = button('恢复默认', () => changeAll(u.username, null));
    const detailBtn = button('单款管理', () => run(async()=>{selected=u.username;await load();}));
    ops.append(grantAll, resetAll, detailBtn);
    return [el('strong',u.username),time(u.createdAt),accessBadge,number(u.count),time(u.lastPlayedAt),ops];
  }));
  const prev = button('上一页',()=>search(query,index-1)); prev.disabled = index<=1;
  const next = button('下一页',()=>search(query,index+1)); next.disabled = !data.more;
  return group('card',form,summary,list,group('pager',prev,`第 ${index} 页`,next));
}
let visitorPage = 1;
function visitorView(v) {
  const duration = ms => ms == null ? '未上报' : `${Math.floor(ms/60000)}分${Math.floor(ms/1000)%60}秒`;
  const metrics = group('metrics');
  for (const [label,value] of [
    ['累计玩家（估算）',number(v.estimated)], ['累计游客组',number(v.groups)],
    ['累计注册账号',number(v.users)], ['游客注册率',v.tracked ? pct(v.registered/v.tracked) : '—'],
    ['玩过的账号',number(v.accounts)], ['游客会话',number(v.sessions)],
    ['游客游玩次数',number(v.plays)], ['游客有效时长',duration(v.ms)],
  ]) metrics.append(group('card',el('small',label),el('strong',value)));
  const rows = v.rows.map(g => {
    const ua = g.ua || '';
    const browser = ua.match(/(?:EdgA?|EdgiOS|MicroMessenger|OPR|Firefox|FxiOS|CriOS)\/[\d.]+/)?.[0]
      || ua.match(/Chrome\/[\d.]+/)?.[0] || (ua.includes('Safari/') ? 'Safari' : '其他浏览器');
    const device = ua.match(/Android|iPhone|iPad|Windows|Macintosh|Linux/)?.[0];
    const details = el('details');
    details.append(el('summary',ua ? [device,browser].filter(Boolean).join(' · ') : '无浏览器信息'),el('small',ua));
    const count = g.toys.reduce((n,t)=>n+t.plays,0);
    const ms = g.toys.some(t=>t.ms!=null) ? g.toys.reduce((n,t)=>n+t.ms,0) : null;
    return [group('name',el('strong',g.ip || '无 IP 记录'),details),
      group('name',time(g.last),el('small',`首次 ${time(g.first)}`)),
      group('name',`${g.sessions} 个会话`,el('small',`注册 ${g.registrations} · 登录 ${g.logins}`)),
      group('name',`${count} 次`,el('small',duration(ms))),
      group('name',...g.toys.map(t=>el('div',`${toy(t.toy)} × ${t.plays} · ${duration(t.ms)}`)))];
  });
  const go = n => run(async()=>{ visitorPage=n; await load(); });
  const prev = button('上一页',()=>go(v.page-1)); prev.disabled = v.page===1;
  const next = button('下一页',()=>go(v.page+1)); next.disabled = !v.more;
  const daily = el('details');
  daily.append(el('summary','近 14 天每日新增游客会话（北京时间）'),table(['首次游玩日期','新增游客会话'],v.daily.reverse().map(d=>[d.date,number(d.count)])));
  return [metrics,group('card visitors',el('h2','游客游玩明细'),
    el('p','相同的最近 IP 和浏览器 UA 合为一组，缺失时按会话单列。估算玩家 = 玩过的账号 + 未关联账号的游客组。共享网络可能少算，换设备或 IP 可能多算。'),
    el('p',`注册率：新采集的 ${v.tracked} 个游客会话中有 ${v.registered} 个直接注册，登录已有账号不算注册。仅统计游客阶段的游玩，时长只计已上报部分。`),
    daily,table(['IP / 浏览器','最近游玩','会话与转化','次数 / 时长','款式明细'],rows),
    group('pager',prev,`第 ${v.page} 页`,next))];
}
function analyticsView(data) {
  const s = data.summary || {};
  const ret = data.retention || {};
  const fmtRate = r => (r == null ? '—' : `${Number(r).toFixed(1)}%`);
  const metrics = group('metrics');
  for (const [label, value] of [
    [`近 ${data.windowDays || 14} 天总时长`, mins(s.windowDurationMs)],
    ['平均单次时长', mins(s.avgSessionDurationMs)],
    ['次日留存 (D1)', fmtRate(ret.d1?.rate)],
    ['7日留存 (D7)', fmtRate(ret.d7?.rate)],
  ]) {
    metrics.append(group('card', el('small', label), el('strong', value)));
  }

  const popularRows = (data.popularToys || [])
    .filter(p => p.recentPlays > 0 || p.allTimePlays > 0)
    .map((p, i) => [
      String(i + 1),
      group('name', el('strong', toy(p.toyId)), el('small', p.toyId)),
      number(p.recentPlays),
      number(p.uniquePlayers),
      mins(p.totalDurationMs),
      mins(p.avgDurationMs),
    ]);
  const popularCard = group(
    'card',
    el('h2', `热门款式排行（近 ${data.windowDays || 14} 天）`),
    table(['排名', '玩具', '游玩次数', '独立访客', '累计时长', '平均时长'], popularRows),
  );

  const cohortRows = (ret.cohorts || []).map(c => [
    c.date,
    number(c.size),
    c.d1Rate == null ? '未满 1 天' : fmtRate(c.d1Rate),
    c.d7Rate == null ? '未满 7 天' : fmtRate(c.d7Rate),
  ]);
  const cohortCard = group(
    'card',
    el('h2', '留存队列（按首次游玩北京时间日期）'),
    table(['首访日期', '新增身份', '次日回访 (D1)', '7日回访 (D7)'], cohortRows),
  );
  return [metrics, popularCard, cohortCard];
}

function productEditorView(product, allToyIds) {
  const isNew = !product;
  const chosen = new Set(isNew ? [] : product.toyIds || []);
  const backBtn = button('返回商品列表', () => run(async () => { editingSku = null; await load(); }), 'back');

  const form = el('form', null, 'product-form');

  const skuInput = el('input');
  skuInput.name = 'sku';
  skuInput.required = true;
  skuInput.maxLength = 40;
  skuInput.value = isNew ? '' : product.sku;
  skuInput.placeholder = '如 starter_pack、summer-bundle';
  if (!isNew) skuInput.readOnly = true;

  const nameInput = el('input');
  nameInput.name = 'name';
  nameInput.required = true;
  nameInput.maxLength = 80;
  nameInput.value = isNew ? '' : product.name;
  nameInput.placeholder = '如 爆款体验 3 件套';

  const priceInput = el('input');
  priceInput.name = 'amountCents';
  priceInput.type = 'number';
  priceInput.min = '50';
  priceInput.max = '1000000';
  priceInput.step = '1';
  priceInput.required = true;
  priceInput.value = String(isNew ? 299 : product.amountCents);

  const pancakeInput = el('input');
  pancakeInput.name = 'pancakeProductId';
  pancakeInput.maxLength = 128;
  pancakeInput.value = isNew ? '' : (product.pancakeProductId || '');
  pancakeInput.placeholder = '可选：Waffo Pancake Product ID（如 PROD_xxx）';

  const descInput = document.createElement('textarea');
  descInput.name = 'description';
  descInput.maxLength = 300;
  descInput.value = isNew ? '' : (product.description || '');
  descInput.placeholder = '简短介绍这个礼包包含哪些捏捏或卖点';

  const activeCheck = el('input');
  activeCheck.type = 'checkbox';
  activeCheck.checked = isNew ? false : Boolean(product.active);
  const activeLabel = el('label', null, 'form-check');
  activeLabel.append(activeCheck, el('span', '立即在前台上架销售'));

  const field = (labelText, control, full = false) => {
    const wrap = el('label', labelText, full ? 'full' : '');
    wrap.append(control);
    return wrap;
  };

  const fields = group(
    'form-grid',
    field(isNew ? '商品 SKU（唯一标识，创建后不可改）' : '商品 SKU（只读）', skuInput),
    field('商品展示名称', nameInput),
    field('售价（单位：美分，如 399 = $3.99）', priceInput),
    field('Waffo Pancake 商品 ID（可选）', pancakeInput),
    field('商品简介（可选）', descInput, true),
  );
  const priceHint = el('small', `当前展示价：${usd(Number(priceInput.value) || 0)}`);
  priceInput.oninput = () => { priceHint.textContent = `当前展示价：${usd(Number(priceInput.value) || 0)}`; };

  const countLabel = el('strong', '');
  const checkboxes = new Map();
  const refreshCount = () => {
    const n = [...checkboxes.values()].filter(c => c.checked).length;
    countLabel.textContent = `已勾选 ${n} / ${allToyIds.length} 款捏捏`;
  };

  const selectAllBtn = button('全选全部', () => {
    for (const c of checkboxes.values()) c.checked = true;
    refreshCount();
  });
  const clearAllBtn = button('全部清空', () => {
    for (const c of checkboxes.values()) c.checked = false;
    refreshCount();
  });

  const pickerCard = group(
    'card',
    group('toy-picker-head', group('inline', el('h2', '包含的捏捏'), countLabel), group('actions', selectAllBtn, clearAllBtn)),
    el('small', '提示：修改商品包含的捏捏仅影响前台展示匹配与后续新订单，不会收回老用户已购买的永久权益。'),
  );

  const knownSet = new Set(allToyIds);
  const groupedIds = new Set();
  const groups = TOY_GROUPS.map(g => {
    const ids = g.ids.filter(id => knownSet.has(id));
    ids.forEach(id => groupedIds.add(id));
    return { label: g.label, ids };
  }).filter(g => g.ids.length);
  const rest = allToyIds.filter(id => !groupedIds.has(id));
  if (rest.length) groups.push({ label: '其他', ids: rest });

  for (const grp of groups) {
    const sec = group('toy-picker-group');
    const toggleGrp = button('勾选本组', () => {
      const allChecked = grp.ids.every(id => checkboxes.get(id)?.checked);
      for (const id of grp.ids) {
        const box = checkboxes.get(id);
        if (box) box.checked = !allChecked;
      }
      refreshCount();
    });
    sec.append(group('toy-picker-group-head', el('h3', `${grp.label}（${grp.ids.length}）`), toggleGrp));
    const grid = group('toy-picker-grid');
    for (const id of grp.ids) {
      const opt = el('label', null, 'toy-opt');
      const box = el('input');
      box.type = 'checkbox';
      box.value = id;
      box.checked = chosen.has(id);
      box.onchange = refreshCount;
      checkboxes.set(id, box);
      opt.append(box, toyThumb(id), el('span', toy(id)));
      opt.title = `${toy(id)} (${id})`;
      grid.append(opt);
    }
    sec.append(grid);
    pickerCard.append(sec);
  }
  refreshCount();

  const submitBtn = el('button', isNew ? '创建商品' : '保存商品修改', 'primary');
  submitBtn.type = 'submit';
  const cancelBtn = button('取消', () => run(async () => { editingSku = null; await load(); }));

  form.onsubmit = e => {
    e.preventDefault();
    const selectedToys = [...checkboxes.entries()].filter(([, box]) => box.checked).map(([id]) => id);
    const amountCents = Number(priceInput.value);
    if (!selectedToys.length) {
      notify('请至少勾选 1 款捏捏。', true);
      return;
    }
    if (!Number.isInteger(amountCents) || amountCents < 50 || amountCents > 1000000) {
      notify('请输入有效价格（50–1000000 美分）。', true);
      return;
    }
    const payload = {
      sku: isNew ? skuInput.value.trim().toLowerCase() : product.sku,
      name: nameInput.value.trim(),
      description: descInput.value.trim(),
      toyIds: selectedToys,
      amountCents,
      active: activeCheck.checked,
      pancakeProductId: pancakeInput.value.trim(),
    };
    run(async () => {
      await api(isNew ? 'admin/product/create' : 'admin/product', payload);
      editingSku = null;
      await load(isNew ? `已创建自定义商品 ${payload.name}（${payload.sku}）` : `已保存商品 ${payload.name}（含 ${selectedToys.length} 款捏捏）`);
    });
  };

  const baseCard = group('card', el('h2', isNew ? '新建自定义商品' : `编辑商品 · ${product.name}`), fields, priceHint, activeLabel);
  form.append(baseCard, pickerCard, group('actions', submitBtn, cancelBtn));
  return [backBtn, form];
}

function shopView(data) {
  const isLive = data.mode === 'live';
  const modeLabel = isLive ? '正式收款 (live)' : data.mode === 'sandbox' ? '沙盒测试 (sandbox)' : data.mode === 'mock' ? '本地模拟 (mock)' : '已禁用 (disabled)';
  const rev = data.revenue || { grossCents: 0, refundCents: 0, netCents: 0, paidCount: 0, refundCount: 0 };
  const metrics = group('metrics');
  for (const [label, value] of [
    [isLive ? '总收入 (Gross)' : '沙盒总收入 (Gross)', usd(rev.grossCents)],
    [isLive ? '净收入 (Net)' : '沙盒净收入 (Net)', usd(rev.netCents)],
    ['已支付订单', number(rev.paidCount)],
    ['已退款订单', `${number(rev.refundCount)} (${usd(rev.refundCents)})`],
  ]) {
    metrics.append(group('card', el('small', label), el('strong', value)));
  }

  const modeNotice = group(
    'card',
    el('h2', '支付适配器状态'),
    el(
      'p',
      isLive
        ? `当前模式：${modeLabel}（已接入 Waffo Pancake 正式环境，用户可真实下单付款；真实订单退款请在 Waffo Dashboard 操作，Webhook 会自动回收权益）。`
        : `当前模式：${modeLabel}（未开启真实收款）。在「玩具权限」全局锁定对应捏捏并上架包含它的商品后，前台会自动弹出购买解锁窗口。`
    ),
  );

  const productRows = (data.products || []).map(p => {
    const editBtn = button('编辑商品', () => run(async () => {
      editingSku = p.sku;
      await load();
      window.scrollTo(0, 0);
    }));

    const toggleBtn = button(p.active ? '下架' : (isLive ? '上架' : '上架(沙盒)'), () => {
      run(async () => {
        await api('admin/product', { sku: p.sku, amountCents: p.amountCents, active: !p.active });
        await load(`已${p.active ? '下架' : '上架'} ${p.sku}`);
      });
    }, p.active ? 'danger' : 'primary');

    const strip = group('thumb-strip');
    const previewIds = (p.toyIds || []).slice(0, 8);
    for (const id of previewIds) strip.append(toyThumb(id));
    if ((p.toyIds || []).length > previewIds.length) {
      strip.append(el('span', `+${p.toyIds.length - previewIds.length}`, 'mini-more'));
    }

    return [
      group('name', el('strong', p.name), el('small', `${p.sku} · 含 ${p.toyIds.length} 款捏捏`), strip),
      usd(p.amountCents),
      el('span', p.active ? '已上架' : '已下架', 'badge' + (p.active ? '' : ' off')),
      group('actions', editBtn, toggleBtn),
    ];
  });
  const createBtn = button('新建自定义商品', () => run(async () => {
    editingSku = '__new__';
    await load();
    window.scrollTo(0, 0);
  }), 'primary');
  const productsCard = group(
    'card',
    group('section-head', el('h2', '商品与礼包目录'), createBtn),
    table(['商品 / 包含捏捏', '展示价格', '状态', '操作'], productRows),
  );

  const orderRows = (data.orders || []).map(o => {
    const isLiveOrder = o.provider === 'pancake_live';
    const canRefund = o.status === 'paid' && !isLiveOrder;
    const act = canRefund
      ? button('沙盒撤销/退款', () => {
          const modal = $('confirm');
          $('question').textContent = '确认执行本地沙盒撤销？';
          $('impact').textContent = `订单 ${o.orderId}（${o.username} · ${o.name} · ${usd(o.amountCents)}）将标记为 refunded，并撤销未由其他有效订单覆盖的权益。不会调用真实支付退款。`;
          modal.returnValue = '';
          modal.onclose = () => {
            if (modal.returnValue !== 'ok') return;
            run(async () => {
              await api('admin/refund', { orderId: o.orderId });
              await load(`已撤销沙盒订单 ${o.orderId}`);
            });
          };
          modal.showModal();
        }, 'danger')
      : el('small', isLiveOrder && o.status === 'paid' ? '在 Waffo 后台退款' : '—');
    return [
      group('name', el('strong', o.orderId.slice(0, 8)), el('small', o.sku)),
      o.username || '—',
      usd(o.amountCents),
      el('span', o.status, 'badge' + (o.status === 'paid' ? '' : o.status === 'refunded' ? ' off' : ' neutral')),
      time(o.paidAt || o.createdAt),
      act,
    ];
  });
  const prev = button('上一页', () => run(async () => { shopPage = Math.max(1, shopPage - 1); await load(); }));
  prev.disabled = shopPage <= 1;
  const next = button('下一页', () => run(async () => { shopPage += 1; await load(); }));
  next.disabled = !data.more;
  const ordersCard = group(
    'card',
    el('h2', isLive ? '订单记录' : '沙盒订单记录'),
    table(['订单 / SKU', '用户', '金额', '状态', '时间', '操作'], orderRows),
    group('pager', prev, `第 ${shopPage} 页`, next),
  );

  return [metrics, modeNotice, productsCard, ordersCard];
}

async function load(message = '') {
  let nodes;
  let customTitle = null;
  let customSub = null;
  if (page === 'users' && selected) {
    const detail = await api('admin/user?'+new URLSearchParams({username:selected}));
    const allGranted = detail.toys.length > 0 && detail.toys.every(t => t.override === true);
    const grantBtn = button(allGranted ? '已开通全部捏捏权限' : '一键开通全部捏捏可用', () => changeAll(detail.username, true), 'primary');
    grantBtn.disabled = allGranted;
    const bulkBar = group(
      'section-head back',
      button('返回用户列表', () => navigate('users')),
      group(
        'actions',
        grantBtn,
        button('全部恢复默认', () => changeAll(detail.username, null)),
        button('全部禁用', () => changeAll(detail.username, false), 'danger'),
      ),
    );
    nodes = [bulkBar, permissions(detail.toys, detail.username)];
    customTitle = `用户 · ${selected}`;
    customSub = '个人规则优先于全局设置。可一键开通全部捏捏可用，或按单款精细授权；恢复默认后将跟随全局规则与已购权益。';
  } else if (page === 'users') {
    nodes = [users(await api('admin/users?'+new URLSearchParams({q:query,page:index})))];
  } else if (page === 'analytics') {
    const [ov, an, guests] = await Promise.all([api('admin/overview'), api('admin/analytics?days=14'), api(`admin/visitors?page=${visitorPage}`)]);
    $('actor').textContent = ov.username;
    nodes = [...visitorView(guests), ...analyticsView(an)];
  } else if (page === 'shop') {
    const [ov, sh] = await Promise.all([api('admin/overview'), api('admin/shop?' + new URLSearchParams({ page: shopPage }))]);
    $('actor').textContent = ov.username;
    if (editingSku) {
      const allToyIds = (ov.toys || []).map(t => t.toyId);
      const found = editingSku === '__new__' ? null : (sh.products || []).find(p => p.sku === editingSku);
      if (editingSku !== '__new__' && !found) {
        editingSku = null;
        nodes = shopView(sh);
      } else {
        nodes = productEditorView(found, allToyIds);
        customTitle = found ? `编辑商品 · ${found.name}` : '新建自定义商品';
        customSub = '勾选商品包含的捏捏并设置价格与上架状态；前台点击锁定的捏捏时会自动展示包含它的所有已上架商品。';
      }
    } else {
      nodes = shopView(sh);
    }
  } else {
    const data = await api('admin/overview');
    $('actor').textContent = data.username;
    if (page === 'overview') nodes = overview(data);
    if (page === 'toys') nodes = [permissions(data.toys)];
    if (page === 'audit') nodes = [group('card',table(['变更时间','操作人','权限对象','玩具','操作'],data.audit.map(a=>[
      time(a.at),a.actor,a.username ?? '全局默认',toy(a.toyId),badge(a.allowed),
    ])))];
  }
  $('gate').hidden = true;
  $('session').hidden = $('app').hidden = false;
  document.querySelectorAll('[data-page]').forEach(b=>{
    if (b.dataset.page === page) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current');
  });
  $('title').textContent = customTitle || pages[page][0];
  $('sub').textContent = customSub || pages[page][1];
  $('content').replaceChildren(...nodes);
  notify(message);
}
function navigate(next) {
  run(async()=>{page=next;selected=null;editingSku=null;await load();window.scrollTo(0,0);});
}
for (const b of document.querySelectorAll('[data-page]')) b.onclick=()=>navigate(b.dataset.page);
$('login').onsubmit = e=>{
  e.preventDefault();
  const fields = new FormData(e.currentTarget);
  $('message').className = '';
  $('message').textContent = '正在登录…';
  $('login').reset();
  run(async()=>{
    await api('login',{username:fields.get('username').trim(),password:fields.get('password')});
    await load();
  });
};
$('logout').onclick = ()=>run(async()=>{await api('logout',{});gate('已退出登录。');});
$('refresh').onclick = $('retry').onclick = ()=>run(()=>load());
run(()=>load());
