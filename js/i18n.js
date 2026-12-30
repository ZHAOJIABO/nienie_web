// 国际化和语言切换：默认英文，可切中文。
// 用法：import { locale, t, setLocale, toggleLocale } from './js/i18n.js'
//   t('crack.progress', { pct: 42 })  →  'Shell cracked 42%' / '脆壳碎裂 42%'
//   setLocale('zh') / setLocale('en') → 立即刷新整页 data-i18n 文案，并派发 window 事件 'nie:localechange'
// 静态文案用 data-i18n / data-i18n-title / data-i18n-aria / data-i18n-placeholder 标注；
// 玩具卡片 .card[data-toy] 的 data-name 会根据语言自动更新（供游戏逻辑读取）。

const STORAGE_KEY = 'nie-locale';

const DICTS = {
  en: {
    'meta.title': 'Crunchy Squishy ASMR Game – Play Online | BoboSquish',
    'meta.description': 'Play Crunchy Squishy ASMR online. Crack crispy shells, squeeze gooey centers and enjoy satisfying virtual squishies. No download needed.',
    'app.name': 'Crunchy Squishy',
    'app.defaultToyTitle': 'Digital Squishies',
    'nav.back': 'All Squishies',
    'nav.showControls': 'Show controls',
    'err.loadFailed': 'Failed to load:',
    'err.checkNetwork': 'Check your connection (three.js loads from a CDN)',
    'header.cleanTitle': 'Tap for clean view',
    'sound.title': 'Sound',
    'sound.aria': 'Toggle sound',
    'reset': 'Reset',
    'reset.title': 'Restore this squishy to brand new',
    'rec.stopTitle': 'Tap to stop recording',
    'rec.stop': 'Stop',
    'rec.title': 'Record ASMR squish video',
    'rec.saving': 'Wrapping up ASMR video…',
    'rec.cancelled': 'Share cancelled',
    'rec.shared': 'System share opened — save it to Photos',
    'rec.saved': 'Video saved: {filename}',
    'rec.unsupported': "This browser can't record directly. Tap the title for clean view, then use your device's screen recorder.",
    'rec.initFailed': 'Recording failed to start: {message}',
    'rec.shareTitle': 'Crunchy Squishy ASMR',
    'tool.poke': 'Poke',
    'tool.pinch': 'Pinch',
    'tool.palm': 'Press',
    'tool.peel': 'Peel',
    'temp.title': 'Switch chilled / room / warm',
    'temp.btnRoom': 'Chill',
    'temp.btnChilled': 'Chilled',
    'temp.btnWarm': 'Warm',
    'temp.badgeRoom': 'Room {deg}°C',
    'temp.badgeChilled': 'Chilled {deg}°C',
    'temp.badgeWarm': 'Warm {deg}°C',
    'temp.toastChilled': 'Fridge chilled −4°C: crunchier shell, brighter sound, more flying shards',
    'temp.toastWarm': 'Hand-warmed 36°C: tougher shell, stickier clay, deeper sound',
    'temp.toastRoom': 'Back to room temp 22°C — standard crunch',
    'tray.title': 'Switch tray material & impact sound',
    'tray.ceramic': 'Ceramic',
    'tray.wood': 'Walnut',
    'tray.silicone': 'Silicone',
    'toast.traySwitched': 'Tray switched: {name}',
    'asmr.title': 'Binaural ASMR mode (headphones recommended)',
    'asmr.toastOn': 'Binaural ASMR on (headphones recommended)',
    'asmr.toastOff': 'Standard audio',
    'rail.asmr': 'ASMR',
    'rail.diy': 'Wax',
    'rail.record': 'Record',
    'diy.title': 'DIY Wax Studio',
    'diy.close': 'Close studio',
    'diy.shape': 'Shape',
    'diy.coreStyle': 'Core texture',
    'diy.coreColor': 'Core color',
    'diy.waxColor': 'Shell wax color',
    'diy.layersLabel': 'Wax layers',
    'diy.clearLabel': 'Ice translucency',
    'diy.topping': 'Toppings (fly off with the shell)',
    'diy.layer.1': '1 · Thin',
    'diy.layer.2': '2 · Classic',
    'diy.layer.3': '3 · Thick',
    'diy.layerName.1': '1 layer · Thin',
    'diy.layerName.2': '2 layers · Classic',
    'diy.layerName.3': '3 layers · Thick',
    'diy.dip': 'Dip in Hot Wax',
    'diy.freeze': 'Freeze & Squish',
    'diy.dipToast': 'Dipped in hot wax — {n} layer(s) set',
    'diy.shape.crisp': 'Classic Mochi',
    'diy.shape.sweetpotato': 'Sweet Potato',
    'diy.shape.pineapple': 'Pineapple Bun',
    'diy.shape.peach': 'White Peach',
    'diy.shape.donut': 'Donut',
    'diy.shape.egg': 'Lava Egg',
    'diy.core.solid': 'Solid Clay',
    'diy.core.marble': 'Marbled Clay',
    'diy.core.burst': 'Molten Core',
    'diy.color.strawberry': 'Strawberry Pink',
    'diy.color.honey': 'Honey Gold',
    'diy.color.matcha': 'Matcha Mint',
    'diy.color.taro': 'Taro Purple',
    'diy.color.milk': 'Milky White',
    'diy.color.cocoa': 'Cocoa Brown',
    'diy.wax.milk': 'Milky Wax',
    'diy.wax.sakura': 'Sakura Pink Wax',
    'diy.wax.amber': 'Amber Wax',
    'diy.wax.grape': 'Green Grape Ice Wax',
    'diy.wax.seasalt': 'Sea Salt Shell',
    'diy.wax.dark': 'Dark Chocolate Shell',
    'diy.topping.none': 'Plain',
    'diy.topping.sprinkles': 'Rainbow Sprinkles',
    'diy.topping.nuts': 'Caramel Nuts',
    'diy.topping.gold': 'Gold Flakes',
    'feel.bouncy': 'Bouncy Silicone',
    'feel.slow': 'Creamy',
    'feel.water': 'Watery',
    'home.heroTitle': 'DIY Wax-Dip Studio',
    'home.heroDesc': 'Pick a shape, a molten or marbled core, 1–3 wax layers and toppings. Chill it, then smash it.',
    'home.heroCta': 'Start Customizing',
    'home.secCrispy': 'Crunchy Squishies',
    'home.secCrispySub': 'Snap-through resistance · real falling shards · extra crunchy chilled · peel mode',
    'home.secBall': 'Ball-Skin Squishies',
    'home.secFizz': 'Fizzy Squishies',
    'home.secMore': 'More Squishies',
    'crack.label': 'Shell 0%',
    'crack.progress': 'Shell cracked {pct}%',
    'crack.done': 'Fully crushed',
    'crack.toastDone': 'Whole shell shattered! Tap the shards on the tray to grind them into dust',
    'toast.peelHint': 'Drag along the wax shell to peel off a whole crisp piece',
    'toast.reset': 'Restored to brand new',
    'trial.resumed': 'Resumed where you left off',
    'toy.diy': 'DIY Custom Squishy',
    'toy.sweetpotato': 'Molten Sweet Potato',
    'toy.pineapple': 'Crispy Pineapple Bun',
    'toy.peach': 'Bursting White Peach',
    'err.texture': 'Could not load this squishy. Please retry.',
    'toy.shiba': 'Honey Cream Shiba',
    'toy.pudding': 'Caramel Lava Pudding',
    'toy.crisp': 'Crunchy Squishy',
    'toy.layer': 'Layered Crunchy Squishy',
    'toy.burger': 'Squishy Burger',
    'toy.fries': 'Squishy Fries',
    'toy.donut': 'Squishy Donut',
    'toy.carrot': 'Squishy Carrot',
    'toy.hotdog': 'Squishy Hot Dog',
    'toy.bread': 'Squishy Bread',
    'toy.ice': 'Crispy Ice Cream',
    'toy.egg': 'Salted Duck Egg',
    'toy.mango': 'Bursting Mango Squishy',
    'toy.choco': 'Chocolate Crispy Ball',
    'toy.melon': 'Squishy Watermelon',
    'toy.berry': 'Squishy Strawberry',
    'toy.apple': 'Apple Slice Squishy',
    'toy.citrus': 'Citrus Slice Squishy',
    'toy.malt': 'Maltose Squishy',
    'toy.bead': 'Pink Bead Squishy',
    'toy.pearl': 'Blue Pearl Squishy',
    'toy.brick': 'Building Block Squishy',
    'toy.butter': 'Butter Stick Squishy',
    'toy.fizz': 'Fizzy Pouch Squishy',
    'toy.fizzO': 'Orange Soda Squishy',
    'toy.fizzC': 'Cola Soda Squishy',
    'toy.fizzL': 'Lychee Soda Squishy',
    'toy.soap': 'Soap Ball Squishy',
    'toy.cake': 'Strawberry Cake',
    'toy.cat': 'Cream Kitty',
    'toy.slime': 'Slime',
  },

  zh: {
    'meta.title': '脆皮捏捏 · 3D ASMR 解压',
    'meta.description': '3D ASMR 脆皮捏捏：按压、剥壳、捏碎会真正脱落的蜡壳，配上立体声解压音效。',
    'app.name': '脆皮捏捏',
    'app.defaultToyTitle': '电子捏捏',
    'nav.back': '全部捏捏',
    'nav.showControls': '显示按钮',
    'err.loadFailed': '加载失败：',
    'err.checkNetwork': '请检查网络（需要从 CDN 加载 three.js）',
    'header.cleanTitle': '点击进入纯净画面',
    'sound.title': '声音',
    'sound.aria': '切换声音',
    'reset': '重置',
    'reset.title': '把这只捏捏恢复成全新的',
    'rec.stopTitle': '点击停止录制',
    'rec.stop': '停止',
    'rec.title': '录制 ASMR 解压视频',
    'rec.saving': '正在封装 ASMR 视频...',
    'rec.cancelled': '已取消分享',
    'rec.shared': '已呼出系统分享，可直接保存到相册',
    'rec.saved': '视频已保存：{filename}',
    'rec.unsupported': '当前浏览器不支持直接录屏，可点击标题进入纯净画面后用系统录屏',
    'rec.initFailed': '录制初始化失败：{message}',
    'rec.shareTitle': '脆皮捏捏 ASMR',
    'tool.poke': '戳',
    'tool.pinch': '捏',
    'tool.palm': '压',
    'tool.peel': '剥壳',
    'temp.title': '切换冷藏 / 室温 / 捂热',
    'temp.btnRoom': '冷藏',
    'temp.btnChilled': '冷藏中',
    'temp.btnWarm': '已捂热',
    'temp.badgeRoom': '室温 {deg}°C',
    'temp.badgeChilled': '冰脆 {deg}°C',
    'temp.badgeWarm': '微暖 {deg}°C',
    'temp.toastChilled': '冰箱冷藏 -4°C：蜡壳更脆、音效更清亮、碎片更易崩飞',
    'temp.toastWarm': '手温捂热 36°C：蜡壳变韧粘泥，声音偏醇厚',
    'temp.toastRoom': '已恢复室温 22°C 标准脆度',
    'tray.title': '切换托盘材质与碰撞音色',
    'tray.ceramic': '陶瓷盘',
    'tray.wood': '胡桃木',
    'tray.silicone': '硅胶垫',
    'toast.traySwitched': '托盘已切换：{name}',
    'asmr.title': '贴耳立体声 ASMR 模式',
    'asmr.toastOn': '贴耳立体声 ASMR 已开启（戴耳机效果最佳）',
    'asmr.toastOff': '已切换标准音效',
    'rail.asmr': 'ASMR',
    'rail.diy': '淋蜡',
    'rail.record': '录制',
    'diy.title': 'DIY 淋蜡工坊',
    'diy.close': '关闭工坊',
    'diy.shape': '造型模板',
    'diy.coreStyle': '内芯质感',
    'diy.coreColor': '内芯颜色',
    'diy.waxColor': '脆皮蜡色',
    'diy.layersLabel': '淋蜡层数',
    'diy.clearLabel': '透光冰感',
    'diy.topping': '表面撒料（碎壳一起飞溅）',
    'diy.layer.1': '1层薄脆',
    'diy.layer.2': '2层标准',
    'diy.layer.3': '3层厚壳',
    'diy.layerName.1': '1 层薄脆',
    'diy.layerName.2': '2 层标准',
    'diy.layerName.3': '3 层厚壳',
    'diy.dip': '蘸热蜡锅',
    'diy.freeze': '速冻开捏',
    'diy.dipToast': '已蘸热蜡锅：{n} 层脆皮定型完成',
    'diy.shape.crisp': '经典团子',
    'diy.shape.sweetpotato': '烤红薯',
    'diy.shape.pineapple': '菠萝包',
    'diy.shape.peach': '白桃',
    'diy.shape.donut': '甜甜圈',
    'diy.shape.egg': '流心蛋',
    'diy.core.solid': '纯色软泥',
    'diy.core.marble': '大理石混色',
    'diy.core.burst': '爆浆流心',
    'diy.color.strawberry': '草莓粉',
    'diy.color.honey': '蜜薯金',
    'diy.color.matcha': '抹茶薄荷',
    'diy.color.taro': '香芋紫',
    'diy.color.milk': '奶白',
    'diy.color.cocoa': '可可棕',
    'diy.wax.milk': '奶白蜡',
    'diy.wax.sakura': '樱花粉蜡',
    'diy.wax.amber': '琥珀蜜蜡',
    'diy.wax.grape': '青提冰蜡',
    'diy.wax.seasalt': '海盐冰壳',
    'diy.wax.dark': '黑巧脆壳',
    'diy.topping.none': '纯素',
    'diy.topping.sprinkles': '彩虹糖珠',
    'diy.topping.nuts': '焦糖坚果碎',
    'diy.topping.gold': '金箔碎',
    'feel.bouncy': 'Q弹硅胶',
    'feel.slow': '奶油感',
    'feel.water': '水感',
    'home.heroTitle': 'DIY 淋蜡脆皮工坊',
    'home.heroDesc': '自选造型、内芯流心、淋 1~3 层脆蜡、撒料并放进冰箱速冻，再亲手压爆',
    'home.heroCta': '开始定制',
    'home.secCrispy': '脆皮捏捏',
    'home.secCrispySub': '支持击穿阻力 · 碎片真脱落 · 冷藏更脆 · 剥壳玩法',
    'home.secBall': '球皮捏捏',
    'home.secFizz': '气泡捏捏',
    'home.secMore': '其他',
    'crack.label': '脆壳 0%',
    'crack.progress': '脆壳碎裂 {pct}%',
    'crack.done': '全碎达成',
    'crack.toastDone': '整颗脆壳已全碎！点击托盘碎片还能二次捏成渣',
    'toast.peelHint': '沿蜡壳表面滑动，把脆皮整片掀下来',
    'toast.reset': '已复原为全新未碎状态',
    'trial.resumed': '已为你续接上次的捏捏进度',
    'toy.diy': 'DIY 定制脆皮',
    'toy.sweetpotato': '流心烤红薯',
    'toy.pineapple': '酥皮菠萝包',
    'toy.peach': '爆浆白桃',
    'err.texture': '捏捏贴图加载失败，请重试。',
    'toy.shiba': '蜂蜜爆浆小柴犬',
    'toy.pudding': '焦糖爆浆布丁',
    'toy.crisp': '脆皮捏捏',
    'toy.layer': '多层脆皮捏捏',
    'toy.burger': '汉堡捏捏',
    'toy.fries': '薯条捏捏',
    'toy.donut': '甜甜圈捏捏',
    'toy.carrot': '胡萝卜捏捏',
    'toy.hotdog': '热狗捏捏',
    'toy.bread': '面包捏捏',
    'toy.ice': '脆皮冰激凌',
    'toy.egg': '咸鸭蛋捏捏',
    'toy.mango': '芒果爆浆捏捏',
    'toy.choco': '巧克力脆球捏捏',
    'toy.melon': '西瓜捏捏',
    'toy.berry': '草莓捏捏',
    'toy.apple': '苹果片捏捏',
    'toy.citrus': '橙子柠檬片捏捏',
    'toy.malt': '麦芽糖捏捏',
    'toy.bead': '粉珠捏捏',
    'toy.pearl': '蓝珠捏捏',
    'toy.brick': '积木捏捏',
    'toy.butter': '凡士林黄油条捏捏',
    'toy.fizz': '碳酸小袋子捏捏',
    'toy.fizzO': '橘子气泡水捏捏',
    'toy.fizzC': '可乐气泡水捏捏',
    'toy.fizzL': '荔枝气泡水捏捏',
    'toy.soap': '肥皂球捏捏',
    'toy.cake': '草莓蛋糕',
    'toy.cat': '奶油小猫',
    'toy.slime': '史莱姆',
  },
};

function normalizeLocale(value) {
  const v = String(value || '').toLowerCase();
  if (v === 'zh' || v.startsWith('zh-') || v === 'zh_cn') return 'zh';
  if (v === 'en' || v.startsWith('en-')) return 'en';
  return '';
}

function readInitialLocale() {
  try {
    const q = new URLSearchParams(location.search).get('lang');
    const n = normalizeLocale(q);
    if (n) return n;
  } catch {}
  try {
    const saved = normalizeLocale(localStorage.getItem(STORAGE_KEY));
    if (saved) return saved;
  } catch {}
  try {
    const geo = typeof document !== 'undefined' ? normalizeLocale(document.documentElement?.dataset?.geoLocale) : '';
    if (geo) return geo;
  } catch {}
  return 'en';
}

export let locale = readInitialLocale();

export function t(key, vars) {
  const dict = DICTS[locale] || DICTS.en;
  let s = dict[key];
  if (s === undefined) s = DICTS.en[key];
  if (s === undefined) return key;
  if (vars) {
    s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : m));
  }
  return s;
}

export function getLocale() {
  return locale;
}

export function setLocale(next, { persist = true } = {}) {
  const n = normalizeLocale(next);
  if (!n) return locale;
  locale = n;
  if (persist) {
    try { localStorage.setItem(STORAGE_KEY, locale); } catch {}
  }
  if (typeof document !== 'undefined') {
    applyTranslations();
    try { window.dispatchEvent(new CustomEvent('nie:localechange', { detail: { locale } })); } catch {}
  }
  return locale;
}

export function registerToyName(id, name) {
  DICTS.en['toy.' + id] = name.en;
  DICTS.zh['toy.' + id] = name.zh;
}

export function toggleLocale() {
  return setLocale(locale === 'en' ? 'zh' : 'en');
}

export function applyTranslations(root = document) {
  if (typeof document === 'undefined' || !root || typeof root.querySelectorAll !== 'function') return;
  const doc = root.ownerDocument || document;
  const isDoc = root === doc || root === document;
  if (isDoc) {
    const html = doc.documentElement;
    html.lang = locale === 'zh' ? 'zh-CN' : 'en';
    html.dataset.locale = locale;
    doc.title = t('meta.title');
    const desc = doc.querySelector('meta[name="description"]');
    if (desc) desc.setAttribute('content', t('meta.description'));
  }
  const scope = isDoc ? doc : root;
  for (const el of scope.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of scope.querySelectorAll('[data-i18n-title]')) el.title = t(el.dataset.i18nTitle);
  for (const el of scope.querySelectorAll('[data-i18n-aria]')) el.setAttribute('aria-label', t(el.dataset.i18nAria));
  for (const el of scope.querySelectorAll('[data-i18n-placeholder]')) el.placeholder = t(el.dataset.i18nPlaceholder);
  for (const el of scope.querySelectorAll('.card[data-toy]')) {
    const toy = el.dataset.toy;
    const name = t('toy.' + toy);
    el.dataset.name = name !== 'toy.' + toy ? name : (el.dataset.name || '');
  }
  // 根元素自身也带 data-i18n 时同样处理
  if (!isDoc && root.matches) {
    if (root.matches('[data-i18n]')) root.textContent = t(root.dataset.i18n);
    if (root.matches('[data-i18n-title]')) root.title = t(root.dataset.i18nTitle);
    if (root.matches('[data-i18n-aria]')) root.setAttribute('aria-label', t(root.dataset.i18nAria));
  }
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => applyTranslations(), { once: true });
  } else {
    applyTranslations();
  }
  window.NIE_I18N = { t, setLocale, toggleLocale, getLocale, get locale() { return locale; }, applyTranslations };
}
