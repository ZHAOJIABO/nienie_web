// English legal, pricing & support policies for payment review and international players.
// Runs independently from Three.js so /#pricing, /#privacy, /#terms, /#refunds, /#contact remain readable even if CDN fails.

const VALID_TABS = ['pricing', 'privacy', 'terms', 'refunds', 'contact'];
const TAB_LABELS = {
  pricing: 'Pricing',
  privacy: 'Privacy Policy',
  terms: 'Terms of Service',
  refunds: 'Refund Policy',
  contact: 'Contact & Support',
};

const PRICING_PLANS = [
  {
    name: 'Free Trial',
    price: '$0',
    cycle: 'Free · No card required',
    desc: 'One full free play each on 3 featured crunchy squishies (Sweet Potato, Pineapple Bun, White Peach) plus 1 full DIY Wax-Dip Studio creation — including unlimited pressing, peeling, chilling, ASMR audio & video recording. Unlock permanently to reset and replay anytime.',
  },
  {
    name: 'Single Squishy Unlock',
    price: '$0.99 USD',
    cycle: 'One-time purchase · Per toy · No auto-renewal',
    desc: 'Permanently unlock any individual squishy toy on your account.',
  },
  {
    name: 'Fruit Collection',
    price: '$3.99 USD',
    cycle: 'One-time purchase · No auto-renewal',
    desc: 'Permanent unlock for 6 fruit squishies (White Peach, Mango, Watermelon, Strawberry, Apple Slice, Citrus Slice).',
  },
  {
    name: 'Food Collection',
    price: '$6.99 USD',
    cycle: 'One-time purchase · No auto-renewal',
    desc: 'Permanent unlock for 12 food & dessert squishies (Sweet Potato, Pineapple Bun, Burger, Fries, Donut, Egg, Cake, and more).',
  },
  {
    name: 'DIY Wax-Dip Studio',
    price: '$3.99 USD',
    cycle: 'One-time purchase · No auto-renewal',
    desc: 'Permanent unlock for custom shapes, marbled/molten cores, 1–3 wax layers, translucency slider, and toppings.',
  },
  {
    name: 'Ultimate Collection',
    price: '$12.99 USD',
    cycle: 'One-time purchase · Best value · No auto-renewal',
    desc: 'Permanent unlock for every current squishy toy (all 32 toys) plus DIY Wax-Dip Studio on your account.',
    featured: true,
  },
];

function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

function clean(v) {
  return typeof v === 'string' ? v.trim() : '';
}

function section(title, paragraphs, listItems) {
  const frag = document.createDocumentFragment();
  frag.append(el('h3', title));
  for (const text of paragraphs || []) frag.append(el('p', text));
  if (listItems?.length) {
    const ul = el('ul');
    for (const item of listItems) ul.append(el('li', item));
    frag.append(ul);
  }
  return frag;
}

function buildTodoBanner(cfg) {
  const missing = [];
  if (!cfg.operator) missing.push('LEGAL_OPERATOR (operator/developer name)');
  if (!cfg.supportEmail) missing.push('SUPPORT_EMAIL (support contact email)');
  if (!cfg.effectiveDate) missing.push('LEGAL_EFFECTIVE_DATE (YYYY-MM-DD)');
  if (!missing.length) return null;
  const box = el('div', null, 'legal-todo');
  box.append(
    el('strong', 'Pre-Review Configuration Needed: '),
    document.createTextNode(
      `Set environment variables on the server before submitting for payment review: ${missing.join(', ')}.`
    )
  );
  return box;
}

function renderTab(tab, cfg) {
  const container = document.createDocumentFragment();
  const operatorLabel = cfg.operator || '[Pending: configure LEGAL_OPERATOR before payment review]';
  const emailLabel = cfg.supportEmail || '[Pending: configure SUPPORT_EMAIL before payment review]';
  const dateLabel = cfg.effectiveDate || '[Pending: configure LEGAL_EFFECTIVE_DATE]';
  const siteUrl = cfg.siteUrl || window.location.origin;

  const banner = buildTodoBanner(cfg);
  if (banner) container.append(banner);
  const isLive = cfg.shopMode === 'live';

  if (tab === 'pricing') {
    const grid = el('div', null, 'pricing-grid');
    for (const plan of PRICING_PLANS) {
      const card = el('div', null, plan.featured ? 'pricing-card featured' : 'pricing-card');
      const head = el('div', null, 'pricing-card-head');
      head.append(el('strong', plan.name), el('span', plan.price, 'pricing-price'));
      card.append(head, el('div', plan.cycle, 'pricing-cycle'), el('p', plan.desc));
      grid.append(card);
    }
    container.append(
      section('Plans & Pricing', [
        'Crunchy Squishy offers free browser play alongside optional one-time digital unlocks. Every paid pack is a single one-time purchase bound permanently to your account — there are no recurring subscriptions, no auto-renewals, and no randomized loot boxes.',
      ]),
      grid,
      section('Billing, Taxes & Delivery', null, [
        'Billing model: 100% one-time digital purchases (USD). Applicable sales tax / VAT is calculated and shown transparently at checkout by our Merchant of Record (Waffo Pancake).',
        'Instant delivery: Purchased packs unlock immediately on your Crunchy Squishy account as soon as payment completes.',
        isLive
          ? 'Checkout status: Live one-time checkout is active via Waffo Pancake (Merchant of Record).'
          : 'Current launch status: All playable squishies are currently open for free preview while live checkout is being configured; no real charges are processed until live billing is enabled.',
        `Questions or refund requests: Contact ${emailLabel} within 14 days of purchase (see Refund Policy for full details).`,
      ])
    );
    return container;
  }

  if (tab === 'privacy') {
    container.append(
      section('Overview', [
        `Crunchy Squishy (${siteUrl}) is an interactive web-based 3D ASMR stress-relief game operated by ${operatorLabel}. Effective date: ${dateLabel}.`,
        'We use essential data to run the game, sync play history and manage access. Optional Google measurement is separate from these services.',
      ]),
      section('Information We Collect', null, [
        'Account credentials (optional): if you create an account, we store your chosen username and a salted scrypt password hash. We do not require your real name or email to play.',
        'Session cookie: a first-party HttpOnly session cookie (sq_session) used to keep guest or signed-in sessions working.',
        'Gameplay activity: toy selection counts, timestamps, and active play duration summaries to maintain your play history and improve the game.',
        'Local browser storage: language preference, onboarding hint state, and optional cached thumbnails stored on your device.',
        'Guest analytics: administrators can see your latest guest IP address and browser User-Agent alongside play history to estimate unique players and measure registration. These two fields are cleared after 30 days without guest play on the next server start, guest play or visitor report. Guest play history may be linked to your account when you sign in or register.',
        'Server logs & rate limiting: standard HTTP request metadata (including IP address for short-lived abuse/rate limiting).',
      ]),
      section('Optional Google measurement', [
        'With your permission, Google Analytics uses first-party cookies and processes browser and session identifiers, campaign sources, gameplay events, and checkout activity. Our server may send confirmed purchases and refunds with order IDs, product IDs, amounts and currency to Google. We do not send card details or account names to Analytics.',
        'If you separately opt into ad measurement, Google Ads may use ad click identifiers and conversion data to measure advertising. Ad personalization is off. Google may process data outside your country.',
        'We remember your choice in this browser for up to six months. You can change it below at any time. Withdrawal stops future measurement on this browser but does not erase reports already sent.',
      ]),
      section('Payments & Third-Party Services', [
        isLive
          ? 'Optional one-time digital purchases are processed directly on hosted checkout by our Merchant of Record (Waffo Pancake). Payment card details, billing addresses, and tax invoices are handled by Waffo Pancake; we never collect or store your full credit card numbers.'
          : 'Currently, all playable squishy toys and DIY Studio features on this site are free to access, and live commercial checkout is not enabled.',
        ...(isLive
          ? []
          : [
              'When optional one-time digital purchases are enabled through our Merchant of Record (Waffo Pancake), payment details, billing addresses, and tax invoices will be processed directly on the Merchant of Record hosted checkout. We will never collect or store your full credit card numbers.',
            ]),
        '3D graphics runtime assets (Three.js) may be loaded via public CDN (jsDelivr).',
      ]),
      section('Data Retention & Deletion', [
        'You can stop playing at any time or clear cookies/local storage in your browser. To request deletion of your account and play history, email our support contact listed on the Contact tab with your username.',
      ])
    );
    return container;
  }

  if (tab === 'terms') {
    container.append(
      section('Service Description', [
        `Crunchy Squishy is a browser-based 3D ASMR relaxation game provided by ${operatorLabel}. Effective date: ${dateLabel}.`,
        'The game lets users squeeze virtual squishy toys, crack simulated wax shells, switch textures and temperatures, and customize virtual toys in the DIY Studio.',
      ]),
      section('Accounts & Acceptable Use', null, [
        'You may play as a guest or register an account with a username and password to keep your play history and unlocked digital items.',
        'You are responsible for keeping your password confidential and must not attempt to bypass rate limits, scrape the service, or interfere with other players.',
        'We reserve the right to suspend or terminate accounts that violate these terms, abuse the service, or engage in fraudulent payment activity.',
        'All virtual toys, collections, and customization features are digital entertainment items with no cash value, cannot be traded, transferred, or redeemed for money, and involve no gambling or randomized loot-box mechanics.',
      ]),
      section('Pricing, Billing & Digital Purchases', [
        'Paid packs are offered as optional one-time digital purchases (single unlocks, themed collections, DIY Studio, or Ultimate Collection) bound permanently to your account, with no automatic recurring subscriptions. Prices and included items are listed on the Pricing tab and shown clearly before checkout.',
        ...(isLive
          ? ['Payments and applicable sales tax / VAT are processed by our Merchant of Record, Waffo Pancake.']
          : ['At present, live commercial checkout is not active and all available toys are free to play while payment onboarding is being configured.']),
      ]),
      section('Refunds, Disclaimers & Changes', [
        'Refund eligibility and cancellation details are governed by our Refund Policy (available on the Refund Policy tab).',
        'We provide the game on an "as is" basis without warranties of uninterrupted availability, and may update toys, visual effects, or these terms as the product evolves. Material changes will be reflected by updating the effective date above.',
      ])
    );
    return container;
  }

  if (tab === 'refunds') {
    container.append(
      ...(isLive
        ? []
        : [
            section('Current Billing Status', [
              `Effective date: ${dateLabel}. Live paid checkout is currently disabled on Crunchy Squishy. No real money charges are processed on this site right now.`,
            ]),
          ]),
      section('Refund Policy for One-Time Digital Purchases', [
        isLive
          ? `Effective date: ${dateLabel}. Optional one-time digital unlocks are processed by our Merchant of Record (Waffo Pancake):`
          : 'Once optional one-time digital unlocks are enabled via our Merchant of Record (Waffo Pancake):',
      ], [
        'All purchases are one-time digital entitlements bound to your Crunchy Squishy account (no automatic recurring subscriptions).',
        'Duplicate charges, accidental purchases, or technical issues where an unlocked item fails to activate on your account are eligible for a full refund.',
        'For general refund requests on digital goods, please contact support within 14 days of purchase with your order ID and username. Approved refunds will revoke the corresponding digital unlock from the account.',
        'Where required by local consumer protection law (such as EU/UK statutory rights) or Merchant of Record buyer protection policies, those rules apply in full.',
      ]),
      section('How to Request a Refund', [
        `Send your order ID, purchase date, and Crunchy Squishy username to ${emailLabel}. You may also use the Merchant of Record receipt/consumer portal link included in your payment confirmation email.`,
      ])
    );
    return container;
  }

  // contact tab
  const dl = el('dl', null, 'legal-kv');
  const rows = [
    ['Product', 'Crunchy Squishy (3D ASMR Web Game)'],
    ['Website', siteUrl],
    ['Operator', operatorLabel],
    ['Support Email', emailLabel],
    ['Effective Date', dateLabel],
    [
      'Commerce Status',
      isLive
        ? 'Live — optional one-time digital unlocks processed via Waffo Pancake (Merchant of Record)'
        : 'Free to play — live paid checkout is not currently active',
    ],
  ];
  for (const [k, v] of rows) {
    dl.append(el('dt', k));
    const dd = el('dd');
    if (k === 'Support Email' && cfg.supportEmail) {
      const a = el('a', cfg.supportEmail);
      a.href = `mailto:${cfg.supportEmail}`;
      dd.append(a);
    } else {
      dd.textContent = v;
    }
    dl.append(dd);
  }
  container.append(
    section('Contact & Customer Support', [
      'For account deletion requests, bug reports, accessibility feedback, or future order/refund inquiries, please reach out using the contact information below.',
    ]),
    dl,
    section('Response Time', [
      'We aim to respond to support and refund inquiries within 2 business days (and within 72 hours for any payment-related complaint once live checkout is enabled).',
    ])
  );
  return container;
}

export function mountLegal(configOrPromise) {
  const home = document.querySelector('#home');
  if (!home || document.querySelector('.legal-footer')) return;

  let cfg = { operator: '', supportEmail: '', effectiveDate: '', siteUrl: '', shopMode: 'disabled' };
  let activeTab = 'privacy';

  // Footer
  const footer = el('footer', null, 'legal-footer');
  footer.setAttribute('aria-label', 'Legal and support');
  const links = el('nav', null, 'legal-links');
  links.setAttribute('aria-label', 'Policies');

  for (const tab of VALID_TABS) {
    const a = el('a', TAB_LABELS[tab]);
    a.href = `/#${tab}`;
    a.dataset.legalTab = tab;
    a.onclick = e => {
      e.preventDefault();
      openTab(tab, true);
    };
    links.append(a);
  }

  const meta = el('p', null, 'legal-meta');
  footer.append(links, meta);
  home.append(footer);

  // Dialog
  const dialog = el('dialog');
  dialog.id = 'legal-dialog';
  dialog.setAttribute('aria-labelledby', 'legal-dialog-title');

  const shell = el('div', null, 'legal-shell');
  const head = el('div', null, 'legal-head');
  const heading = el('h2', TAB_LABELS.privacy);
  heading.id = 'legal-dialog-title';
  const closeBtn = el('button', 'Close', 'legal-close');
  closeBtn.type = 'button';
  closeBtn.onclick = () => dialog.close();
  head.append(heading, closeBtn);

  const tabs = el('div', null, 'legal-tabs');
  tabs.setAttribute('role', 'tablist');
  const tabButtons = new Map();
  for (const tab of VALID_TABS) {
    const btn = el('button', TAB_LABELS[tab]);
    btn.type = 'button';
    btn.setAttribute('role', 'tab');
    btn.onclick = () => openTab(tab, true);
    tabButtons.set(tab, btn);
    tabs.append(btn);
  }

  const body = el('div', null, 'legal-body');
  shell.append(head, tabs, body);
  dialog.append(shell);
  document.body.append(dialog);

  dialog.addEventListener('click', e => {
    if (e.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    if (VALID_TABS.includes(window.location.hash.slice(1))) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  });

  function updateMeta() {
    meta.replaceChildren();
    const op = cfg.operator ? `Operated by ${cfg.operator}` : 'Crunchy Squishy';
    const mail = cfg.supportEmail ? ` · Support: ${cfg.supportEmail}` : '';
    meta.append(document.createTextNode(`${op}${mail}`));
    if (!cfg.operator || !cfg.supportEmail) {
      meta.append(el('span', 'Pre-review info pending', 'legal-notice-pill'));
    }
  }

  function renderCurrent() {
    heading.textContent = TAB_LABELS[activeTab];
    for (const [tab, btn] of tabButtons) {
      btn.setAttribute('aria-selected', tab === activeTab ? 'true' : 'false');
    }
    body.replaceChildren(renderTab(activeTab, cfg));
    if (activeTab === 'privacy' && window.sqGA?.settings) {
      const settings = el('button', 'Cookie settings', 'legal-close');
      settings.type = 'button';
      settings.onclick = () => { dialog.close(); window.sqGA.settings(); };
      body.prepend(settings);
    }
    body.scrollTop = 0;
  }

  function openTab(tab, updateHash) {
    if (!VALID_TABS.includes(tab)) return;
    activeTab = tab;
    renderCurrent();
    if (!dialog.open) dialog.showModal();
    if (updateHash && window.location.hash !== `#${tab}`) {
      history.replaceState(null, '', `#${tab}`);
    }
  }

  function syncHash() {
    const h = window.location.hash.replace(/^#\/?/, '').toLowerCase();
    if (VALID_TABS.includes(h)) openTab(h, false);
  }

  window.addEventListener('hashchange', syncHash);
  updateMeta();
  syncHash();

  Promise.resolve(configOrPromise)
    .then(resolved => {
      if (resolved && typeof resolved === 'object') {
        cfg = {
          operator: clean(resolved.operator),
          supportEmail: clean(resolved.supportEmail),
          effectiveDate: clean(resolved.effectiveDate),
          siteUrl: clean(resolved.siteUrl),
          shopMode: clean(resolved.shopMode) || 'disabled',
        };
      }
    })
    .catch(() => {})
    .finally(() => {
      updateMeta();
      if (dialog.open) renderCurrent();
    });

  return { openTab };
}
