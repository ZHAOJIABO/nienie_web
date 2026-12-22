const $ = id => document.getElementById(id);
const names = {
  diy:'DIY 定制脆皮', sweetpotato:'流心烤红薯', pineapple:'酥皮菠萝包', peach:'爆浆白桃', crisp:'脆皮捏捏', layer:'多层脆皮捏捏', burger:'汉堡捏捏', fries:'薯条捏捏', donut:'甜甜圈捏捏', carrot:'胡萝卜捏捏', hotdog:'热狗捏捏', bread:'面包捏捏', ice:'脆皮冰激凌', egg:'咸鸭蛋捏捏', mango:'芒果爆浆捏捏', choco:'巧克力脆球捏', melon:'西瓜捏捏', berry:'草莓捏捏', apple:'苹果片捏捏', citrus:'橙子柠檬片捏捏', malt:'麦芽糖捏捏', bead:'粉珠捏捏', pearl:'蓝珠捏捏', brick:'积木捏捏', butter:'凡士林黄油条捏捏', fizz:'碳酸小袋子捏捏', fizzO:'橘子气泡水捏捏', fizzC:'可乐气泡水捏捏', fizzL:'荔枝气泡水捏捏', soap:'肥皂球捏捏', cake:'草莓蛋糕', cat:'奶油小猫', slime:'史莱姆',
};
const pages = {
  overview:['数据概览','今日数据和每日趋势按 UTC 统计，活跃身份包含游客。'],
  toys:['玩具默认权限','全局规则适用于游客和未单独配置的用户。恢复默认将移除全局规则。'],
  users:['用户管理','按用户名开头搜索，查看游玩记录和个人权限。'],
  audit:['审计日志','最近的权限变更记录，时间均为 UTC。'],
};
const number = n => n.toLocaleString('zh-CN');
const time = value => value ? new Date(value).toISOString().slice(0,16).replace('T',' ') : '暂无';
const toy = id => names[id] || id;
let page = 'overview', selected = null, query = '', index = 1, busy = false;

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
  if (!res.ok) throw Object.assign(new Error(path), {status:res.status});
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
  selected = null; query = ''; index = 1; page = 'overview';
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
    else notify(e.status === 404 ? '找不到该用户或玩具，请刷新。' : '请求未完成，请刷新核对后再操作。', true);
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
  return el('span',value === null ? '恢复默认' : value ? '允许' : '禁用', 'badge' + (value === null ? ' neutral' : value ? '' : ' off'));
}
function change(username,toyId,allowed) {
  const modal = $('confirm');
  const action = allowed === null ? '恢复默认' : allowed ? '允许' : '禁用';
  $('impact').textContent = `${username ? '用户 '+username : '全局默认权限'} · ${toy(toyId)}（${toyId}）将设为「${action}」。` +
    (username ? allowed === null ? '此用户将跟随全局规则。' : '此规则优先于全局设置。' : '影响游客及所有没有个人规则的用户。');
  modal.returnValue = '';
  modal.onclose = () => {
    if (modal.returnValue !== 'ok') return;
    run(async () => {
      await api('admin/rule',{username,toyId,allowed});
      await load('已更新权限：'+toy(toyId)+' · '+action);
    });
  };
  modal.showModal();
}
function permissions(toys, username = null) {
  const rows = toys.map(t => {
    const actions = group('actions');
    for (const [label,value] of [['授权',true],['禁用',false],['恢复默认',null]]) {
      const b = button(label,()=>change(username,t.toyId,value),value === false ? 'danger' : '');
      b.disabled = username !== null && t.override === value;
      actions.append(b);
    }
    const row = [group('name',el('strong',toy(t.toyId)),el('small',t.toyId)),number(t.count)];
    if (username) row.push(time(t.lastPlayedAt),t.override === null ? '跟随全局' : '个人规则');
    return [...row,badge(t.allowed),actions];
  });
  return group('card',table(['玩具','游玩次数',...(username ? ['最近游玩 (UTC)','规则来源'] : []),'生效权限','权限操作'],rows));
}
function users(data) {
  const form = el('form',null,'search');
  const input = el('input');
  input.type = 'search'; input.placeholder = '输入用户名开头'; input.value = query;
  input.setAttribute('aria-label','搜索用户名');
  const search = (q, n) => run(async()=>{query=q;index=n;await load();});
  form.onsubmit = e=>{e.preventDefault();search(input.value.trim(),1);};
  form.append(input,el('button','搜索','primary'),button('清空',()=>search('',1)));
  const list = table(['用户名','注册时间 (UTC)','游玩次数','最近游玩 (UTC)','操作'],data.users.map(u=>[
    el('strong',u.username),time(u.createdAt),number(u.count),time(u.lastPlayedAt),
    button('管理权限',()=>run(async()=>{selected=u.username;await load();})),
  ]));
  const prev = button('上一页',()=>search(query,index-1)); prev.disabled = index<=1;
  const next = button('下一页',()=>search(query,index+1)); next.disabled = !data.more;
  return group('card',form,list,group('pager',prev,`第 ${index} 页`,next));
}
async function load(message = '') {
  let nodes;
  if (page === 'users' && selected) {
    const detail = await api('admin/user?'+new URLSearchParams({username:selected}));
    nodes = [button('返回用户列表',()=>navigate('users'),'back'),permissions(detail.toys,detail.username)];
  } else if (page === 'users') {
    nodes = [users(await api('admin/users?'+new URLSearchParams({q:query,page:index})))];
  } else {
    const data = await api('admin/overview');
    $('actor').textContent = data.username;
    if (page === 'overview') nodes = overview(data);
    if (page === 'toys') nodes = [permissions(data.toys)];
    if (page === 'audit') nodes = [group('card',table(['变更时间 (UTC)','操作人','权限对象','玩具','操作'],data.audit.map(a=>[
      time(a.at),a.actor,a.username ?? '全局默认',toy(a.toyId),badge(a.allowed),
    ])))];
  }
  $('gate').hidden = true;
  $('session').hidden = $('app').hidden = false;
  document.querySelectorAll('[data-page]').forEach(b=>{
    if (b.dataset.page === page) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current');
  });
  $('title').textContent = selected ? `用户 · ${selected}` : pages[page][0];
  $('sub').textContent = selected ? '个人规则优先于全局设置。恢复默认后将跟随全局规则。' : pages[page][1];
  $('content').replaceChildren(...nodes);
  notify(message);
}
function navigate(next) {
  run(async()=>{page=next;selected=null;await load();window.scrollTo(0,0);});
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
