'use strict';
/* 2M1V — تطبيق صفحة واحدة (عربي RTL) بدون خطوة بناء.
   وضعان: Live على Supabase، أو Demo محلي ببيانات تجريبية لو config.js فاضي. */

const CFG = window.TWOM1V_CONFIG || {};
const DEMO = !(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY);
const sb = DEMO ? null : (window.supabase ? window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY) : null);

const CATS = {
  clothes: { label: 'ملابس', subs: { women: 'حريمي', kids: 'أطفالي', men: 'رجالي' } },
  shoes:   { label: 'جزم',   subs: { women: 'حريمي', kids: 'أطفالي', men: 'رجالي' } },
  bags:    { label: 'شنط',   subs: {} },
};
const STATUS = {
  new: ['جديد', 'info'], confirmed: ['مؤكد', 'warn'], shipped: ['اتشحن', 'info'],
  delivered: ['اتسلم', 'ok'], rejected: ['مرفوض', 'bad'], returned: ['مرتجع', 'bad'],
};
const GOVS = ['القاهرة','الجيزة','الإسكندرية','الدقهلية','البحر الأحمر','البحيرة','الفيوم','الغربية',
  'الإسماعيلية','المنوفية','المنيا','القليوبية','الوادي الجديد','السويس','الشرقية','أسوان','أسيوط',
  'بني سويف','بورسعيد','دمياط','كفر الشيخ','الأقصر','قنا','شمال سيناء','سوهاج'];
/* مناطق الشحن وأسعارها الافتراضية (قائمة سوبر إكسبريس من الإسكندرية) —
   الأدمن يقدر يعدلها لكل محل. جنوب سيناء ومطروح مش في القائمة فمش متاحين للشحن (أمر حمودي) */
const SHIP_ZONES = [
  ['alexandria', 'الإسكندرية', 50],
  ['delta_canal', 'الدلتا وقناة السويس', 80],
  ['cairo_giza', 'القاهرة والجيزة', 80],
  ['upper_egypt', 'وجه قبلي والصعيد', 100],
  ['red_sea', 'البحر الأحمر', 120],
  ['far', 'الوادي الجديد وشمال سيناء', 150],
];
const GOV_ZONE = {
  'الإسكندرية': 'alexandria',
  'البحيرة': 'delta_canal', 'كفر الشيخ': 'delta_canal', 'الغربية': 'delta_canal',
  'المنوفية': 'delta_canal', 'القليوبية': 'delta_canal', 'الشرقية': 'delta_canal',
  'الدقهلية': 'delta_canal', 'دمياط': 'delta_canal', 'بورسعيد': 'delta_canal',
  'الإسماعيلية': 'delta_canal', 'السويس': 'delta_canal',
  'القاهرة': 'cairo_giza', 'الجيزة': 'cairo_giza',
  'الفيوم': 'upper_egypt', 'بني سويف': 'upper_egypt', 'المنيا': 'upper_egypt',
  'أسيوط': 'upper_egypt', 'سوهاج': 'upper_egypt', 'قنا': 'upper_egypt',
  'الأقصر': 'upper_egypt', 'أسوان': 'upper_egypt',
  'البحر الأحمر': 'red_sea',
  'الوادي الجديد': 'far', 'شمال سيناء': 'far',
};
const defaultShipRates = () => Object.fromEntries(SHIP_ZONES.map(([k, , v]) => [k, v]));
const shipRatesOf = (rates) => ({ ...defaultShipRates(), ...(rates || {}) });
const shippingFee = (rates, gov) => {
  const zone = GOV_ZONE[gov];
  return zone ? Number(shipRatesOf(rates)[zone] ?? 0) : null;
};
const orderGrand = (o) => Number(o.total || 0) + Number(o.shipping_fee || 0);
const shipLine = (o) => Number(o.shipping_fee || 0) > 0
  ? `<br><span class="muted small">شحن ${esc(o.governorate || '')}: ${money(o.shipping_fee)} — الإجمالي بالشحن: <b>${money(orderGrand(o))}</b></span>` : '';

const $ = (s, el) => (el || document).querySelector(s);
const westernDigits = (v) => String(v ?? '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const esc = (v) => westernDigits(v).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (v) => `${Number(v || 0).toLocaleString('ar-EG-u-nu-latn')} جنيه`;
const fmtDate = (v) => new Date(v).toLocaleString('ar-EG-u-nu-latn',
  { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const isToday = (v) => new Date(v).toDateString() === new Date().toDateString();
const statusBadge = (s) => `<span class="badge ${(STATUS[s] || [])[1] || 'muted'}">${esc((STATUS[s] || [s])[0])}</span>`;
const catLabel = (c, s) => CATS[c] ? CATS[c].label + (s && CATS[c].subs[s] ? ' — ' + CATS[c].subs[s] : '') : c;
const lowStockThreshold = () => Math.max(0, Number(localStorage.getItem('2m1v-low-stock') ?? 5) || 0);
const isLowStock = (p) => p.active !== false && Number(p.stock) <= lowStockThreshold();
const staleDays = () => Math.max(1, Number(localStorage.getItem('2m1v-stale-days') ?? 2) || 2);
const orderAgeDays = (o) => Math.floor((Date.now() - new Date(o.created_at).getTime()) / 86400000);
const isStaleOrder = (o) => !['delivered', 'rejected', 'returned'].includes(o.status) && orderAgeDays(o) >= staleDays();
const monthKey = (v) => { const d = new Date(v); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
function monthlyProfitHtml(d) {
  const now = new Date();
  const cur = monthKey(now), prevD = new Date(now.getFullYear(), now.getMonth() - 1, 1), prev = monthKey(prevD);
  const stat = (k) => { const rows = d.orders.filter((o) => monthKey(o.created_at) === k);
    const del = rows.filter((o) => o.status === 'delivered');
    return { n: rows.length, del: del.length,
      profit: del.reduce((x, o) => x + o.unit_profit * o.quantity, 0),
      expected: rows.filter((o) => !['rejected', 'returned'].includes(o.status)).reduce((x, o) => x + o.unit_profit * o.quantity, 0),
      sales: del.reduce((x, o) => x + Number(o.total), 0) }; };
  const a = stat(cur), b = stat(prev);
  const diff = (x, y) => y === 0 ? (x > 0 ? 'جديد 📈' : '—') : ((x - y >= 0 ? '▲ +' : '▼ ') + Math.round((x - y) / y * 100) + '%');
  const row = (label, x, y, fmt) => `<tr><td><b>${label}</b></td><td>${fmt(x)}</td><td>${fmt(y)}</td><td>${diff(x, y)}</td></tr>`;
  return `<div class="panel"><h3>📊 تقرير الربح الشهري — ${cur} مقابل ${prev}</h3>
    <div class="table-wrap"><table><thead><tr><th></th><th>الشهر الحالي</th><th>الشهر اللي فات</th><th>الفرق</th></tr></thead><tbody>
    ${row('ربح محقق (اتسلم)', a.profit, b.profit, money)}
    ${row('ربح متوقع', a.expected, b.expected, money)}
    ${row('مبيعات متسلمة', a.sales, b.sales, money)}
    ${row('أوردرات', a.n, b.n, (v) => v)}
    ${row('اتسلم', a.del, b.del, (v) => v)}
    </tbody></table></div></div>`;
}
function hotLowStockHtml(d) {
  const sold = {};
  d.orders.filter((o) => o.status === 'delivered').forEach((o) => { sold[o.product_id] = (sold[o.product_id] || 0) + o.quantity; });
  const hot = d.products.filter((p) => p.active !== false && Number(p.stock) <= lowStockThreshold() && (sold[p.id] || 0) >= 2)
    .sort((x, y) => (sold[y.id] || 0) - (sold[x.id] || 0));
  return `<div class="panel"><h3>🔥 منتجات بتتباع كويس وقربت تخلص — اطلب منها تاني (${hot.length})</h3>
    ${hot.map((p) => `<p><b>${esc(p.name)}</b> — ${esc(p.shop_name || '')} — اتباع منه <b>${sold[p.id]}</b> وباقي <b>${p.stock}</b> بس</p>`).join('')
      || '<p>مفيش منتج بيتباع كويس وقرب يخلص دلوقتي ✅</p>'}</div>`;
}
function performanceHtml(d) {
  const perf = (rows, key) => rows.map((r) => {
    const mine = d.orders.filter((o) => o[key] === r.id);
    const del = mine.filter((o) => o.status === 'delivered');
    const closed = mine.filter((o) => ['delivered', 'rejected', 'returned'].includes(o.status));
    return { ...r, n: mine.length, del: del.length,
      rate: closed.length ? Math.round(del.length / closed.length * 100) : 0,
      profit: del.reduce((x, o) => x + o.unit_profit * o.quantity, 0) };
  }).sort((a, b) => b.profit - a.profit || b.del - a.del);
  const table = (title, rows) => `<div class="panel"><h3>${title}</h3>
    <div class="table-wrap"><table><thead><tr><th>#</th><th>الاسم</th><th>الكود</th><th>أوردرات</th><th>اتسلم</th><th>نسبة التسليم</th><th>ربح محقق</th></tr></thead>
    <tbody>${rows.map((r, i) => `<tr><td>${i === 0 && r.profit > 0 ? '🏆' : i + 1}</td><td><b>${esc(r.name)}</b></td><td>${esc(r.code)}</td>
      <td>${r.n}</td><td>${r.del}</td><td>${r.rate}%</td><td>${money(r.profit)}</td></tr>`).join('')
      || '<tr><td colspan="7" class="empty">مفيش بيانات لسه</td></tr>'}</tbody></table></div></div>`;
  const shopRows = d.shops.map((sh) => { const mine = d.orders.filter((o) => o.shop_id === sh.id);
    const bad = mine.filter((o) => ['rejected', 'returned'].includes(o.status)).length;
    const closed = mine.filter((o) => ['delivered', 'rejected', 'returned'].includes(o.status)).length;
    return { ...sh, n: mine.length, bad, rate: closed ? Math.round(bad / closed * 100) : 0 }; })
    .sort((a, b) => b.rate - a.rate);
  return table('🏆 أداء المسوقات — ترتيب الأفضل', perf(d.marketers, 'marketer_id'))
    + table('🏆 أداء التيم ليدرز — ترتيب الأفضل', perf(d.teamLeaders, 'team_leader_id'))
    + `<div class="panel"><h3>⚠️ نسبة الرفض والمرتجع لكل محل</h3>
      <div class="table-wrap"><table><thead><tr><th>المحل</th><th>الكود</th><th>أوردرات</th><th>مرفوض + مرتجع</th><th>النسبة من المقفولة</th></tr></thead>
      <tbody>${shopRows.map((r) => `<tr><td><b>${esc(r.name)}</b></td><td>${esc(r.code)}</td><td>${r.n}</td><td>${r.bad}</td>
        <td>${r.rate >= 30 && r.bad ? `<span class="badge bad">${r.rate}%</span>` : r.rate + '%'}</td></tr>`).join('')
        || '<tr><td colspan="5" class="empty">مفيش محلات</td></tr>'}</tbody></table></div></div>`;
}
const lowBadge = (p) => isLowStock(p) ? `<span class="badge warn">${Number(p.stock) <= 0 ? '⚠️ خلصان' : `⚠️ قرب يخلص — باقي ${esc(p.stock)}`}</span>` : '';
const localDateKey = (v) => { const d = new Date(v); return d.getFullYear() + '-' +
  String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
/* سلة الشراء */
const getCart = () => { try { const raw = JSON.parse(localStorage.getItem('2m1v-cart') || '[]');
  if (!Array.isArray(raw)) return []; const m = new Map();
  raw.forEach((i) => { const q = Math.trunc(Number(i?.qty)); if (i?.id && q >= 1) m.set(String(i.id), { id: i.id, qty: (m.get(String(i.id))?.qty || 0) + q }); });
  return [...m.values()]; } catch (e) { return []; } };
const setCart = (c) => { try { localStorage.setItem('2m1v-cart', JSON.stringify(c)); } catch (e) {} renderTopActions(); };
const cartCount = () => getCart().reduce((n, i) => n + Number(i.qty || 0), 0);
function addToCart(id, qty) {
  const c = getCart(); const it = c.find((i) => String(i.id) === String(id));
  if (it) it.qty += qty || 1; else c.push({ id, qty: qty || 1 });
  setCart(c); toast('اتضاف للسلة 🛒');
}

/* منتجات مرافقة (طقم): نفس كود المنتج في آخر الاسم (— Et005) ونفس المحل */
const productCode = (p) => { const m = String(p?.name || '').match(/[—-]\s*([A-Za-z]+\d+)\s*$/); return m ? m[1].toUpperCase() : ''; };
function companionsOf(all, p) {
  const code = productCode(p); if (!code) return [];
  return all.filter((x) => String(x.id) !== String(p.id) && productCode(x) === code &&
    p.shop_id && x.shop_id === p.shop_id && x.available);
}
function addBundleToCart(ids, goCart) {
  const c = getCart();
  ids.forEach((id) => { const it = c.find((i) => String(i.id) === String(id));
    if (it) it.qty += 1; else c.push({ id, qty: 1 }); });
  setCart(c); toast('اتضاف الطقم كامل للسلة 🛒');
  if (goCart) location.hash = '#/cart';
}
function companionBox(p, comps) {
  if (!comps.length) return '';
  const total = Number(p.sale_price) + comps.reduce((n, x) => n + Number(x.sale_price), 0);
  return `<div class="trust-card" style="margin-top:.8rem">
    <b>🧩 ده جزء من طقم — ضيفي الباقي معاه في نفس القائمة:</b>
    ${comps.map((x) => `<div style="display:flex;gap:.5rem;align-items:center;justify-content:space-between;margin-top:.5rem">
      <span>${esc(x.name)} — <b>${money(x.sale_price)}</b></span>
      <button class="btn small ghost" data-add-companion="${x.id}" data-base="${p.id}" type="button">ضيف معاه (+${Number(x.sale_price).toLocaleString('ar-EG-u-nu-latn')})</button></div>`).join('')}
    <button class="btn" data-add-bundle="${[p.id, ...comps.map((x) => x.id)].join(',')}" type="button" style="width:100%;margin-top:.7rem">🛒 ضيف الطقم كامل للسلة (${money(total)})</button>
    <small class="muted">الطقم بيتحسب في أوردر واحد والشحن مرة واحدة للمحل.</small></div>`;
}
function bindCompanionButtons() {
  app().querySelectorAll('[data-add-companion]').forEach((b) =>
    b.onclick = () => addBundleToCart([b.dataset.base, b.dataset.addCompanion], false));
  app().querySelectorAll('[data-add-bundle]').forEach((b) =>
    b.onclick = () => addBundleToCart(b.dataset.addBundle.split(','), true));
}

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(t._h); t._h = setTimeout(() => { t.hidden = true; }, 3500);
}
function prodImages(p){ const arr=Array.isArray(p.images)?p.images.filter(Boolean):[]; return arr.length?arr:(p.image_url?[p.image_url]:[]); }
function thumb(p, cls) {
  const img=prodImages(p)[0];
  return img
    ? `<div class="${cls || 'thumb'}"><img src="${esc(img)}" alt="${esc(p.name)}" loading="lazy"></div>`
    : `<div class="${cls || 'thumb'}">${esc((p.name || '؟').trim().charAt(0))}</div>`;
}
/* زخرفة 2M1V الخاصة: لمعة/نجمة ذهبية صغيرة */
const spark = (cls) => `<svg class="spark ${cls}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 0c.9 6.8 5.2 11.1 12 12-6.8.9-11.1 5.2-12 12-.9-6.8-5.2-11.1-12-12C6.8 11.1 11.1 6.8 12 0z"/></svg>`;
function marquee() {
  const items = ['جودة مضمونة', 'توصيل لمحافظات كتير', 'منتجات مختارة بعناية',
    'ملابس وجزم وشنط', 'تأكيد الأوردر قبل الشحن'];
  const group = `<div class="marquee-group">${items.map((t) =>
    `<span>${t}</span><span class="star">✦</span>`).join('')}</div>`;
  return `<div class="marquee" aria-hidden="true"><div class="marquee-track">${group}${group}</div></div>`;
}
/* ظهور هادي للأقسام عند التمرير */
function initReveal() {
  const els = app().querySelectorAll(
    '.hero,.section-head,.cats,.grid .card,.product-hero,.panel,.stat');
  if (!('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
    });
  }, { threshold: 0.08 });
  els.forEach((el, i) => {
    el.classList.add('reveal');
    if (el.classList.contains('card')) el.style.transitionDelay = `${(i % 8) * 60}ms`;
    io.observe(el);
  });
}
// كود محل مقترح من حروف الاسم (محمد محمود = MM) — قابل للتعديل دايمًا
function suggestShopCode(name) {
  const latin = name.trim().split(/\s+/).map((w) => (w.match(/[A-Za-z]/) || [''])[0]).join('').toUpperCase();
  return latin || 'SHOP' + Math.floor(Math.random() * 90 + 10);
}

/* ================= طبقة البيانات ================= */
const DB = { profile: null };

/* ---------- وضع Demo (بيانات تجريبية في الذاكرة) ---------- */
const demoNow = Date.now();
const demo = {
  shops: [
    { id: 's1', name: 'محمد محمود', code: 'MM', phone: '01000000001', active: true, shipping_rates: defaultShipRates() },
    { id: 's2', name: 'نَسْج', code: 'NSG', phone: '01000000002', active: true, shipping_rates: defaultShipRates() },
  ],
  teamLeaders: [
    { id: 't1', name: 'سارة أحمد', code: 'TL01', active: true },
    { id: 't2', name: 'هبة علي', code: 'TL02', active: true },
  ],
  marketers: [
    { id: 'm1', name: 'مريم', code: 'M001', team_leader_id: 't1', active: true },
    { id: 'm2', name: 'نورهان', code: 'M002', team_leader_id: 't1', active: true },
    { id: 'm3', name: 'أسماء', code: 'M003', team_leader_id: 't2', active: true },
  ],
  products: [
    { id: 'p1', shop_id: 's2', name: 'فستان صيفي تجريبي', description: 'منتج تجريبي للمعاينة — خامة خفيفة ومريحة.', category: 'clothes', subcategory: 'women', image_url: '', wholesale_price: 200, sale_price: 300, profit: 100, stock: 50, active: true },
    { id: 'p2', shop_id: 's1', name: 'تيشيرت رجالي تجريبي', description: 'منتج تجريبي للمعاينة.', category: 'clothes', subcategory: 'men', image_url: '', wholesale_price: 120, sale_price: 190, profit: 70, stock: 30, active: true },
    { id: 'p3', shop_id: 's1', name: 'كوتشي أطفالي تجريبي', description: 'منتج تجريبي للمعاينة.', category: 'shoes', subcategory: 'kids', image_url: '', wholesale_price: 180, sale_price: 260, profit: 80, stock: 0, active: true },
    { id: 'p4', shop_id: 's2', name: 'شنطة يد تجريبية', description: 'منتج تجريبي للمعاينة.', category: 'bags', subcategory: '', image_url: '', wholesale_price: 250, sale_price: 380, profit: 130, stock: 3, active: true },
    { id: 'p6', shop_id: 's2', name: 'كاب تجريبي — Et005', description: 'جزء من طقم تجريبي.', category: 'clothes', subcategory: 'women', image_url: '', wholesale_price: 350, sale_price: 450, profit: 100, stock: 50, active: true },
    { id: 'p7', shop_id: 's2', name: 'جيبة تجريبية — Et005', description: 'جزء من طقم تجريبي.', category: 'clothes', subcategory: 'women', image_url: '', wholesale_price: 300, sale_price: 400, profit: 100, stock: 50, active: true },
    { id: 'p5', shop_id: 's1', name: 'حذاء رياضي تجريبي', description: 'منتج تجريبي للمعاينة.', category: 'shoes', subcategory: 'men', image_url: '', wholesale_price: 300, sale_price: 450, profit: 150, stock: 20, active: true },
  ],
  orders: [],
  audit: [],
  users: [
    { code: 'ADMIN', password: 'admin12345', role: 'admin', display_name: 'حمودي (تجريبي)' },
    { code: 'TL01', password: 'tl12345678', role: 'team_leader', display_name: 'سارة أحمد', team_leader_id: 't1' },
    { code: 'MM', password: 'mm12345678', role: 'shop', display_name: 'محمد محمود', shop_id: 's1' },
  ],
  seq: 1001,
};
(function seedDemoOrders() {
  const mk = (pid, mid, qty, status, hoursAgo, cust) => {
    const p = demo.products.find((x) => x.id === pid);
    const m = demo.marketers.find((x) => x.id === mid);
    demo.orders.push({
      id: 'o' + demo.seq, order_number: '2M-' + (demo.seq++),
      product_id: pid, shop_id: p.shop_id, marketer_id: mid, team_leader_id: m.team_leader_id,
      quantity: qty, unit_sale_price: p.sale_price, unit_wholesale_price: p.wholesale_price,
      unit_profit: p.profit, total: p.sale_price * qty, status,
      customer_name: cust, customer_phone: '01012345678', governorate: 'سوهاج',
      shipping_fee: shippingFee((demo.shops.find((s) => s.id === p.shop_id) || {}).shipping_rates, 'سوهاج'),
      address: 'عنوان تجريبي — شارع الجمهورية', notes: '',
      created_at: new Date(demoNow - hoursAgo * 3600e3).toISOString(),
    });
  };
  mk('p1', 'm1', 2, 'delivered', 5, 'عميلة تجريبية ١');
  mk('p1', 'm1', 1, 'shipped', 3, 'عميلة تجريبية ٢');
  mk('p4', 'm2', 1, 'new', 1, 'عميلة تجريبية ٣');
  mk('p2', 'm3', 3, 'confirmed', 26, 'عميل تجريبي ٤');
})();

const demoShopName = (id) => (demo.shops.find((s) => s.id === id) || {}).name || '';
function demoOrderView(o) {
  const p = demo.products.find((x) => x.id === o.product_id) || {};
  const m = demo.marketers.find((x) => x.id === o.marketer_id) || {};
  const t = demo.teamLeaders.find((x) => x.id === o.team_leader_id) || {};
  const s = demo.shops.find((x) => x.id === o.shop_id) || {};
  return { ...o, product_name: p.name, product_image: p.image_url,
    marketer_name: m.name || (o.marketer_is_team_leader ? t.name : undefined),
    marketer_code: m.code || (o.marketer_is_team_leader ? t.code : undefined),
    team_leader_name: t.name, team_leader_code: t.code, shop_name: s.name, shop_code: s.code };
}
let demoUid = 100;
const demoId = (p) => p + (++demoUid);

/* ---------- عمليات موحدة (Demo / Live) ---------- */
/* سرية البراندات: أسماء المحلات للأدمن بس — تنقية أي اسم براند تسرب لاسم/وصف منتج عام */
const BRAND_NAMES = ['Eckoo footwear','اطلاله','اطلال','جوجو ستايل','يمني فاشون','جوري ستور'];
const scrubBrand = (v) => BRAND_NAMES.reduce((t, b) => t.split(b).join(''), String(v || ''))
  .replace(/براند\s*—/g, '').replace(/من\s*،/g, '،').replace(/[ \t]{2,}/g, ' ').trim();
const publicProduct = (p) => { const { shop_name, ...rest } = p;
  return { ...rest, name: scrubBrand(p.name), description: scrubBrand(p.description) }; };
async function dbPublicProducts() {
  if (DEMO) return demo.products.filter((p) => p.active &&
    (demo.shops.find((s) => s.id === p.shop_id) || {}).active)
    .map((p) => publicProduct({ ...p, available: p.stock > 0,
      shipping_rates: (demo.shops.find((s) => s.id === p.shop_id) || {}).shipping_rates }));
  const { data, error } = await sb.from('public_products').select('*').order('name');
  if (error) throw new Error(error.message);
  return data.map(publicProduct);
}

const depositExt = (f) => { const e = (f.name.split('.').pop() || '').toLowerCase();
  return ['jpg','jpeg','png','webp','gif'].includes(e) ? e : 'jpg'; };
function checkDepositFile(f) { if (!f) return;
  if (!/^image\//.test(f.type || '')) throw new Error('صورة الديبوزت لازم تكون صورة');
  if (f.size > 10 * 1024 * 1024) throw new Error('صورة الديبوزت أكبر من 10 ميجا — صغّرها وحاول تاني'); }
async function dbPlaceOrder(o) {
  if (DEMO) {
    const p = demo.products.find((x) => x.id === o.product_id && x.active);
    const matches = demo.marketers.filter((m) => m.active &&
      (m.code.toUpperCase() === o.marketer.trim().toUpperCase() || m.name === o.marketer.trim()));
    const tlMatches = demo.teamLeaders.filter((t) => t.active &&
      (t.code.toUpperCase() === o.marketer.trim().toUpperCase() || t.name === o.marketer.trim()));
    if (!matches.length && !tlMatches.length)
      throw new Error('كود أو اسم المسوقة/التيم ليدر مش موجود — اتأكد منه وحاول تاني');
    if (matches.length > 1 || tlMatches.length > 1)
      throw new Error('الاسم ده متكرر — استخدم الكود بتاعك بدل الاسم');
    if (matches.length === 1 && tlMatches.length === 1)
      throw new Error('الكود ده مستخدم لمسوقة وتيم ليدر في نفس الوقت — كلم الأدمن يغير واحد منهم');
    if (!p || p.stock < o.quantity) throw new Error('المنتج مش متاح أو الكمية أكبر من المخزون');
    p.stock -= o.quantity;
    const m = matches[0];
    const tl = tlMatches[0];
    const order = { id: demoId('o'), order_number: '2M-' + (demo.seq++),
      product_id: p.id, shop_id: p.shop_id,
      marketer_id: m ? m.id : null,
      team_leader_id: m ? m.team_leader_id : tl.id,
      marketer_is_team_leader: !m,
      quantity: o.quantity, unit_sale_price: p.sale_price, unit_wholesale_price: p.wholesale_price,
      unit_profit: p.profit, total: p.sale_price * o.quantity, status: 'new',
      customer_name: o.customer_name, customer_phone: o.customer_phone,
      governorate: o.governorate, address: o.address, notes: o.notes,
      shipping_fee: o.shipping_fee ?? shippingFee((demo.shops.find((s) => s.id === p.shop_id) || {}).shipping_rates, o.governorate) ?? 0,
      deposit_image: o.deposit_file ? URL.createObjectURL(o.deposit_file) : null,
      order_group: o.order_group || null,
      created_at: new Date().toISOString() };
    demo.orders.unshift(order);
    return order.order_number;
  }
  let depositPath = null;
  if (o.deposit_file) {
    checkDepositFile(o.deposit_file); const ext = depositExt(o.deposit_file);
    depositPath = `deposits/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
    const up = await sb.storage.from('deposit-screenshots')
      .upload(depositPath, o.deposit_file, { contentType: o.deposit_file.type });
    if (up.error) throw new Error('فشل رفع صورة الديبوزت: ' + up.error.message);
  }
  const { data, error } = await sb.rpc('place_order', {
    p_product_id: o.product_id, p_quantity: o.quantity,
    p_customer_name: o.customer_name, p_customer_phone: o.customer_phone,
    p_governorate: o.governorate, p_address: o.address, p_notes: o.notes,
    p_marketer_code_or_name: o.marketer, p_deposit_image: depositPath,
  });
  if (error) throw new Error(error.message);
  return data;
}

async function dbPlaceCartOrder(items, o) {
  /* items: [{product_id, quantity}] — أوردر واحد لكل منتج مربوطين برقم مجموعة */
  if (DEMO) {
    const group = 'grp-' + Date.now();
    const nums = []; const seenShops = new Set();
    for (const it of items) {
      const prod = demo.products.find((x) => x.id === it.product_id);
      const firstOfShop = prod && !seenShops.has(prod.shop_id);
      if (prod) seenShops.add(prod.shop_id);
      nums.push(await dbPlaceOrder({ ...o, product_id: it.product_id,
        quantity: it.quantity, order_group: group,
        shipping_fee: firstOfShop ? undefined : 0 }));
    }
    return nums.join(' + ');
  }
  let depositPath = null;
  if (o.deposit_file) {
    checkDepositFile(o.deposit_file); const ext = depositExt(o.deposit_file);
    depositPath = `deposits/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
    const up = await sb.storage.from('deposit-screenshots')
      .upload(depositPath, o.deposit_file, { contentType: o.deposit_file.type });
    if (up.error) throw new Error('فشل رفع صورة الديبوزت: ' + up.error.message);
  }
  const { data, error } = await sb.rpc('place_cart_order', {
    p_items: items, p_customer_name: o.customer_name, p_customer_phone: o.customer_phone,
    p_governorate: o.governorate, p_address: o.address, p_notes: o.notes,
    p_marketer_code_or_name: o.marketer, p_deposit_image: depositPath,
  });
  if (error) throw new Error(error.message);
  return data;
}

async function dbAuditLog(orderId) {
  if (DEMO) return demo.audit.filter((a) => !orderId || a.order_id === orderId);
  let q = sb.from('order_audit_log').select('*').order('created_at', { ascending: false }).limit(300);
  if (orderId) q = q.eq('order_id', orderId);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data;
}

async function dbAdminExists() {
  if (DEMO) return true;
  const { data, error } = await sb.rpc('admin_exists');
  if (error) throw new Error(error.message);
  return !!data;
}

async function callEdge(payload) {
  const { data, error } = await sb.functions.invoke('admin-users', { body: payload });
  if (error) {
    let msg = error.message;
    try { const j = await error.context.json(); if (j.error) msg = j.error; } catch (e) { /* ignore */ }
    throw new Error(msg);
  }
  if (data && data.error) throw new Error(data.error);
  return data;
}

async function dbSetupAdmin(code, name, password) {
  if (DEMO) throw new Error('وضع تجريبي — الإعداد الحقيقي بعد ربط Supabase');
  return callEdge({ action: 'setup_admin', code, name, password });
}

async function dbLogin(code, password) {
  if (DEMO) {
    const u = demo.users.find((x) => x.code.toUpperCase() === code.trim().toUpperCase()
      && x.password === password);
    if (!u) throw new Error('الكود أو كلمة المرور غلط');
    DB.profile = { role: u.role, code: u.code, display_name: u.display_name,
      shop_id: u.shop_id || null, team_leader_id: u.team_leader_id || null };
    return DB.profile;
  }
  const email = code.trim().toLowerCase() + '@2m1v.local';
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw new Error('الكود أو كلمة المرور غلط');
  const { data: profile, error: pErr } = await sb.from('profiles')
    .select('*').eq('id', data.user.id).maybeSingle();
  if (pErr || !profile) { await sb.auth.signOut(); throw new Error('الحساب ده مش مربوط بصلاحية — كلم الأدمن'); }
  DB.profile = profile;
  trackActivity('login');
  return profile;
}

async function dbRestoreSession() {
  if (DEMO || DB.profile) return DB.profile;
  const { data } = await sb.auth.getSession();
  if (!data.session) return null;
  const { data: profile } = await sb.from('profiles')
    .select('*').eq('id', data.session.user.id).maybeSingle();
  DB.profile = profile || null;
  return DB.profile;
}

async function dbLogout() {
  await trackActivity('logout');
  DB.profile = null;
  if (!DEMO) await sb.auth.signOut();
}

function visitorId() {
  let v = localStorage.getItem('2m1v_visitor');
  if (!v) { v = 'v' + Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('2m1v_visitor', v); }
  return v;
}
async function trackActivity(event) {
  if (DEMO) return;
  try { await sb.rpc('track_activity', { p_event: event, p_visitor: visitorId(), p_page: location.hash || '#/', p_ua: navigator.userAgent }); } catch (e) { /* ignore */ }
}
setInterval(() => trackActivity('heartbeat'), 60000);

/* ---------- بيانات الأدمن ---------- */
async function dbAdminData() {
  if (DEMO) return {
    shops: demo.shops, teamLeaders: demo.teamLeaders, marketers: demo.marketers,
    products: demo.products.map((p) => ({ ...p, shop_name: demoShopName(p.shop_id) })),
    orders: demo.orders.map(demoOrderView),
  };
  const [shops, tls, mks, prods, ords] = await Promise.all([
    sb.from('shops').select('*').order('created_at'),
    sb.from('team_leaders').select('*').order('created_at'),
    sb.from('marketers').select('*').order('created_at'),
    sb.from('products').select('*, shops(name)').order('created_at', { ascending: false }),
    sb.from('orders').select('*, products(name), shops(name,code), marketers(name,code), team_leaders(name,code)')
      .order('created_at', { ascending: false }).limit(1000),
  ]);
  for (const r of [shops, tls, mks, prods, ords]) if (r.error) throw new Error(r.error.message);
  return {
    shops: shops.data, teamLeaders: tls.data, marketers: mks.data,
    products: prods.data.map((p) => ({ ...p, shop_name: p.shops?.name })),
    orders: ords.data.map((o) => ({ ...o, product_name: o.products?.name,
      shop_name: o.shops?.name, shop_code: o.shops?.code,
      marketer_name: o.marketers?.name || (o.marketer_is_team_leader ? o.team_leaders?.name : undefined),
      marketer_code: o.marketers?.code || (o.marketer_is_team_leader ? o.team_leaders?.code : undefined),
      team_leader_name: o.team_leaders?.name, team_leader_code: o.team_leaders?.code })),
  };
}

const TABLE = { shop: 'shops', teamLeader: 'team_leaders', marketer: 'marketers', product: 'products' };
async function dbSave(kind, row) {
  if (DEMO) {
    const arr = { shop: demo.shops, teamLeader: demo.teamLeaders,
      marketer: demo.marketers, product: demo.products }[kind];
    if (row.id) Object.assign(arr.find((x) => x.id === row.id), row);
    else { row.id = demoId(kind[0]); arr.push(row); }
    return row;
  }
  const { id, shop_name, ...clean } = row;
  const q = id
    ? sb.from(TABLE[kind]).update(clean).eq('id', id)
    : sb.from(TABLE[kind]).insert(clean);
  const { data, error } = await q.select().single();
  if (error) throw new Error(error.message.includes('duplicate')
    ? 'الكود ده مستخدم قبل كده — اختار كود تاني' : error.message);
  return data;
}


/* حذف نهائي من الأدمن: منتج/محل/تيم ليدر/مسوقة/أوردر.
   الحذف بيمسح اللي مربوط بيه (أوردرات المنتج/المحل) وحساب الدخول للمحل والتيم ليدر. */
async function dbDeleteAccount(code) {
  if (DEMO) { demo.users = demo.users.filter((u) => u.code.toUpperCase() !== code.toUpperCase()); return; }
  return callEdge({ action: 'delete_account', code });
}
async function dbDelete(kind, row) {
  if (DEMO) {
    if (kind === 'order') {
      const o = demo.orders.find((x) => x.id === row.id);
      if (o && !['rejected', 'returned'].includes(o.status)) {
        const pr = demo.products.find((x) => x.id === o.product_id);
        if (pr) pr.stock += o.quantity;
      }
      demo.orders = demo.orders.filter((x) => x.id !== row.id);
    } else if (kind === 'product') {
      demo.orders = demo.orders.filter((x) => x.product_id !== row.id);
      demo.products = demo.products.filter((x) => x.id !== row.id);
    } else if (kind === 'shop') {
      demo.orders = demo.orders.filter((x) => x.shop_id !== row.id);
      demo.products = demo.products.filter((x) => x.shop_id !== row.id);
      demo.shops = demo.shops.filter((x) => x.id !== row.id);
      await dbDeleteAccount(row.code);
    } else if (kind === 'teamLeader') {
      demo.marketers.forEach((m) => { if (m.team_leader_id === row.id) m.team_leader_id = null; });
      demo.orders.forEach((o) => { if (o.team_leader_id === row.id) o.team_leader_id = null; });
      demo.teamLeaders = demo.teamLeaders.filter((x) => x.id !== row.id);
      await dbDeleteAccount(row.code);
    } else if (kind === 'marketer') {
      demo.orders.forEach((o) => { if (o.marketer_id === row.id) o.marketer_id = null; });
      demo.marketers = demo.marketers.filter((x) => x.id !== row.id);
    }
    return;
  }
  const del = async (table, col, val) => {
    const { error } = await sb.from(table).delete().eq(col, val);
    if (error) throw new Error(error.message);
  };
  if (kind === 'order') {
    // استرجاع المخزون بيحصل بتريجر order_stock_on_delete في الداتابيز (audit-fix-2026-12-16)
    await del('orders', 'id', row.id);
  } else if (kind === 'product') {
    await del('orders', 'product_id', row.id);
    await del('products', 'id', row.id);
  } else if (kind === 'shop') {
    await del('orders', 'shop_id', row.id);
    await del('products', 'shop_id', row.id);
    await dbDeleteAccount(row.code).catch(() => {});
    await del('shops', 'id', row.id);
  } else if (kind === 'teamLeader') {
    await dbDeleteAccount(row.code).catch(() => {});
    await del('team_leaders', 'id', row.id);
  } else if (kind === 'marketer') {
    await del('marketers', 'id', row.id);
  }
}

async function dbSetOrderStatus(orderId, status) {
  if (DEMO) {
    const o = demo.orders.find((x) => x.id === orderId);
    const was = ['rejected', 'returned'].includes(o.status);
    const nowBad = ['rejected', 'returned'].includes(status);
    const p = demo.products.find((x) => x.id === o.product_id);
    if (!was && nowBad) p.stock += o.quantity;
    if (was && !nowBad) p.stock = Math.max(p.stock - o.quantity, 0);
    demo.audit.unshift({ id: demoId('a'), order_id: o.id, order_number: o.order_number,
      actor_role: DB.profile?.role || 'demo', actor_code: DB.profile?.code || '',
      actor_name: DB.profile?.display_name || '', action: 'status',
      old_status: o.status, new_status: status, created_at: new Date().toISOString() });
    o.status = status;
    return;
  }
  const { error } = await sb.from('orders').update({ status }).eq('id', orderId);
  if (error) throw new Error(error.message);
}

async function dbCreateAccount(role, code, password, name, linkId) {
  if (DEMO) {
    if (demo.users.some((u) => u.code.toUpperCase() === code.toUpperCase()))
      throw new Error('الكود ده مستخدم في حساب دخول تاني');
    demo.users.push({ code, password, role, display_name: name,
      shop_id: role === 'shop' ? linkId : null,
      team_leader_id: role === 'team_leader' ? linkId : null });
    return;
  }
  return callEdge({ action: 'create_account', role, code, password, name,
    shop_id: role === 'shop' ? linkId : null,
    team_leader_id: role === 'team_leader' ? linkId : null });
}
async function dbCreateOrResetPassword(code, password, role, name, linkId) {
  if (DEMO) {
    const u = demo.users.find((x) => x.code.toUpperCase() === code.toUpperCase());
    if (u) { u.password = password; return { ok: true, created: false }; }
    demo.users.push({ code, password, role, display_name: name,
      shop_id: role === 'shop' ? linkId : null,
      team_leader_id: role === 'team_leader' ? linkId : null });
    return { ok: true, created: true };
  }
  return callEdge({ action: 'create_or_reset_password', code, password, role, name,
    shop_id: role === 'shop' ? linkId : null,
    team_leader_id: role === 'team_leader' ? linkId : null });
}
async function dbUpdateLoginCode(oldCode, newCode) {
  if (DEMO) {
    const u = demo.users.find((x) => x.code.toUpperCase() === oldCode.toUpperCase());
    if (u) u.code = newCode;
    return;
  }
  return callEdge({ action: 'update_code', old_code: oldCode, new_code: newCode });
}

/* ---------- بيانات التيم ليدر (بيانات العميل كاملة لأوردرات فريقها) ---------- */
async function dbTeamData() {
  if (DEMO) {
    const tlId = DB.profile.team_leader_id;
    return {
      me: demo.teamLeaders.find((t) => t.id === tlId),
      marketers: demo.marketers.filter((m) => m.team_leader_id === tlId),
      orders: demo.orders.filter((o) => o.team_leader_id === tlId).map((o) => {
        const v = demoOrderView(o);
        return { id: v.id, order_number: v.order_number, quantity: v.quantity, total: v.total,
          status: v.status, created_at: v.created_at, marketer_name: v.marketer_name,
          marketer_code: v.marketer_code,
          product_name: v.product_name, customer_name: v.customer_name,
          customer_phone: v.customer_phone, governorate: v.governorate, address: v.address,
          notes: v.notes, unit_sale_price: v.unit_sale_price,
          marketer_is_team_leader: !!v.marketer_is_team_leader };
      }),
    };
  }
  const [me, mks, ords] = await Promise.all([
    sb.from('team_leaders').select('*').eq('id', DB.profile.team_leader_id).maybeSingle(),
    sb.from('marketers').select('*').order('created_at'),
    sb.from('team_leader_orders').select('*').order('created_at', { ascending: false }).limit(1000),
  ]);
  for (const r of [me, mks, ords]) if (r.error) throw new Error(r.error.message);
  return { me: me.data, marketers: mks.data, orders: ords.data };
}

/* ---------- بيانات المحل ---------- */
async function dbShopData() {
  if (DEMO) {
    const shopId = DB.profile.shop_id;
    return {
      shop: (() => { const sh = demo.shops.find((s) => s.id === shopId) || {}; return { id: sh.id, code: sh.code }; })(),
      products: demo.products.filter((p) => p.shop_id === shopId),
      orders: demo.orders.filter((o) => o.shop_id === shopId).map((o) => {
        const v = demoOrderView(o);
        const { marketer_name, marketer_code, team_leader_name, shop_name, shop_code, ...rest } = v;
        return rest;
      }),
    };
  }
  const [shop, prods, ords] = await Promise.all([
    sb.from('shops').select('id,code,active,shipping_rates').eq('id', DB.profile.shop_id).maybeSingle(),
    sb.from('products').select('*').order('created_at', { ascending: false }),
    sb.from('shop_orders').select('*').order('created_at', { ascending: false }).limit(1000),
  ]);
  for (const r of [shop, prods, ords]) if (r.error) throw new Error(r.error.message);
  return { shop: shop.data, products: prods.data, orders: ords.data };
}
async function dbShopSetStatus(orderId, status) {
  if (DEMO) return dbSetOrderStatus(orderId, status);
  const { error } = await sb.rpc('shop_update_order_status',
    { p_order_id: orderId, p_status: status });
  if (error) throw new Error(error.message);
}
async function dbTeamSetStatus(orderId, status) {
  if (DEMO) return dbSetOrderStatus(orderId, status);
  const { error } = await sb.rpc('team_leader_update_order_status',
    { p_order_id: orderId, p_status: status });
  if (error) throw new Error(error.message);
}
async function dbShopUpdateProduct(id, stock, active) {
  if (DEMO) { Object.assign(demo.products.find((p) => p.id === id), { stock, active }); return; }
  const { error } = await sb.from('products').update({ stock, active }).eq('id', id);
  if (error) throw new Error(error.message);
}

/* ================= الواجهات العامة ================= */
const app = () => $('#app');
function productCard(p) {
  return `<div class="card">${thumb(p)}<div class="body">
    <span class="small muted">${esc(catLabel(p.category, p.subcategory))}</span>
    <h3>${esc(p.name)}</h3>
    <div class="price">${money(p.sale_price)}</div>
    <span class="badge ${p.available ? 'ok' : 'bad'}">${p.available ? 'متاح' : 'نفد من المخزون'}</span>
    ${lowBadge(p)}
    <div class="row-actions" style="width:100%;margin-top:auto">
      <a class="btn quick" style="flex:1" href="#/product/${p.id}">اطلب بسرعة</a>
      ${p.available ? `<button class="btn ghost" data-add-cart="${p.id}" type="button">🛒 للسلة</button>` : ''}
    </div>
  </div></div>`;
}

let shopFilter = { q: '', cat: '', sub: '', sort: 'new' };
function filterToolbar(showCat) {
  return `<div class="panel toolbar">
    <input id="fQ" type="search" placeholder="🔍 ابحثي باسم المنتج…" value="${esc(shopFilter.q)}">
    ${showCat ? `<select id="fCat"><option value="">كل الأقسام</option>
      ${Object.entries(CATS).map(([k, c]) => `<option value="${k}" ${shopFilter.cat === k ? 'selected' : ''}>${c.label}</option>`).join('')}</select>` : ''}
    <select id="fSub"><option value="">الكل</option>
      <option value="women" ${shopFilter.sub === 'women' ? 'selected' : ''}>حريمي</option>
      <option value="kids" ${shopFilter.sub === 'kids' ? 'selected' : ''}>أطفالي</option>
      <option value="men" ${shopFilter.sub === 'men' ? 'selected' : ''}>رجالي</option></select>
    <select id="fSort">
      <option value="new" ${shopFilter.sort === 'new' ? 'selected' : ''}>الأحدث</option>
      <option value="priceAsc" ${shopFilter.sort === 'priceAsc' ? 'selected' : ''}>السعر: من الأقل</option>
      <option value="priceDesc" ${shopFilter.sort === 'priceDesc' ? 'selected' : ''}>السعر: من الأعلى</option>
    </select></div>`;
}
const normSearch = (v) => String(v || '').toLowerCase().replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').trim();
function applyFilter(products) {
  const q = normSearch(shopFilter.q);
  let list = products.filter((p) =>
    (!q || normSearch(p.name).includes(q) || normSearch(p.description).includes(q)) &&
    (!shopFilter.cat || p.category === shopFilter.cat) &&
    (!shopFilter.sub || p.subcategory === shopFilter.sub));
  if (shopFilter.sort === 'priceAsc') list = [...list].sort((a, b) => a.sale_price - b.sale_price);
  else if (shopFilter.sort === 'priceDesc') list = [...list].sort((a, b) => b.sale_price - a.sale_price);
  else list = [...list].sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
  return list;
}
function bindFilter(products, gridId) {
  const render = () => {
    const list = applyFilter(products);
    document.getElementById(gridId).innerHTML = list.length
      ? `<div class="grid">${list.map(productCard).join('')}</div>`
      : '<div class="empty">مفيش منتجات مطابقة للبحث/الفلترة دي</div>';
    bindCartButtons();
  };
  const q = $('#fQ'); if (q) q.oninput = () => { shopFilter.q = q.value; render(); };
  const c = $('#fCat'); if (c) c.onchange = () => { shopFilter.cat = c.value; render(); };
  const sb2 = $('#fSub'); if (sb2) sb2.onchange = () => { shopFilter.sub = sb2.value; render(); };
  const so = $('#fSort'); if (so) so.onchange = () => { shopFilter.sort = so.value; render(); };
  render();
}
function bindCartButtons() {
  app().querySelectorAll('[data-add-cart]').forEach((b) =>
    b.onclick = () => addToCart(b.dataset.addCart, 1));
}

async function viewHome() {
  const products = await dbPublicProducts();
  const catCircle = (k, c) => {
    const imgP = products.find((p) => p.category === k && prodImages(p).length); const img = imgP ? prodImages(imgP)[0] : '';
    const count = products.filter((p) => p.category === k).length;
    return `<a class="cat-card" href="#/category/${k}">
      <span class="cat-circle">${img
        ? `<img src="${esc(img)}" alt="${esc(c.label)}" loading="lazy">`
        : esc(c.label.charAt(0))}</span>
      ${c.label}
      <small>${count ? `${count} منتج` : (Object.values(c.subs).join(' • ') || 'تشكيلة متنوعة')}</small></a>`;
  };
  app().innerHTML = `
    <div class="brand-strip">✦ <span>2M1V</span> — ملابس • جزم • شنط ✦</div>
    ${marquee()}
    <div class="section-head" id="cats">
      <h2>تسوقي حسب القسم</h2>
      <p>اختاري القسم اللي بتدوري عليه</p>
    </div>
    <div class="cats">
      ${Object.entries(CATS).map(([k, c]) => catCircle(k, c)).join('')}
    </div>
    <div class="section-head">
      <h2>وصل حديثًا</h2>
      <p>أحدث القطع المضافة للمتجر</p>
    </div>
    ${filterToolbar(true)}
    <div id="homeGrid"></div>`;
  bindFilter(products, 'homeGrid');
}

async function viewCategory(cat, sub) {
  if (!CATS[cat]) { location.hash = '#/'; return; }
  const all = await dbPublicProducts();
  const list = all.filter((p) => p.category === cat && (!sub || p.subcategory === sub));
  const subs = CATS[cat].subs;
  app().innerHTML = `
    <h2 class="section">${CATS[cat].label}${sub && subs[sub] ? ' — ' + subs[sub] : ''}</h2>
    ${Object.keys(subs).length ? `<div class="chips">
      <a class="chip ${!sub ? 'on' : ''}" href="#/category/${cat}">الكل</a>
      ${Object.entries(subs).map(([k, v]) =>
        `<a class="chip ${sub === k ? 'on' : ''}" href="#/category/${cat}/${k}">${v}</a>`).join('')}
    </div>` : ''}
    ${filterToolbar(false)}
    <div id="catGrid"></div>`;
  shopFilter.cat = ''; shopFilter.q = ''; shopFilter.sub = sub || '';
  bindFilter(list, 'catGrid');
}

async function viewProduct(id) {
  const all = await dbPublicProducts();
  const p = all.find((x) => String(x.id) === String(id));
  if (!p) { app().innerHTML = '<div class="empty">المنتج ده مش موجود أو اتوقف</div>'; return; }
  app().innerHTML = `
    <div class="product-hero">
      <div>${thumb(p)}${prodImages(p).length>1?`<div style="display:flex;gap:.5rem;margin-top:.5rem;flex-wrap:wrap">${prodImages(p).map(u=>`<img src="${esc(u)}" style="width:72px;height:72px;object-fit:cover;border-radius:10px;cursor:pointer" onclick="this.closest('.product-hero').querySelector('.thumb img').src=this.src">`).join('')}</div>`:''}</div>
      <div class="product-info">
        <span class="small muted">${esc(catLabel(p.category, p.subcategory))}</span>
        <h2>${esc(p.name)}</h2>
        <div class="price">${money(p.sale_price)}</div>
        <p style="white-space:pre-line">${esc(p.description || '')}</p>
        <span class="badge ${p.available ? 'ok' : 'bad'}">${p.available ? 'متاح للطلب' : 'نفد من المخزون'}</span>
        <div class="trust-card">
          <b>تأكيد قبل الشحن</b> — هنكلم العميل للتأكيد قبل الشحن،
          ومصاريف الشحن حسب المحافظة وبتتضاف على الإجمالي.
        </div>
        ${lowBadge(p)}
        ${p.available ? companionBox(p, companionsOf(all, p)) : ''}
        ${p.available ? `<a class="btn" href="#/order/${p.id}">اطلب دلوقتي</a>
          <button class="btn ghost" data-add-cart="${p.id}" type="button" style="margin-top:.6rem">🛒 ضيفي للسلة وكملّي تسوق</button>`
          : '<button class="btn" disabled>نفد من المخزون</button>'}
      </div>
    </div>`;
  bindCartButtons(); bindCompanionButtons();
}

async function viewOrder(id) {
  const all = await dbPublicProducts();
  const p = all.find((x) => String(x.id) === String(id));
  if (!p || !p.available) { app().innerHTML = '<div class="empty">المنتج ده مش متاح للطلب حاليًا</div>'; return; }
  const comps = companionsOf(all, p);
  app().innerHTML = `
    <div class="panel" style="max-width:640px;margin:auto">
      <h2 style="margin-top:0">تسجيل أوردر</h2>
      <p><b>${esc(p.name)}</b> — <span class="price">${money(p.sale_price)}</span>
        </p>
      <form id="orderForm">
        <label>اسم العميل *</label><input name="customer_name" required minlength="2">
        <label>رقم الموبايل *</label><input name="customer_phone" required inputmode="tel" pattern="01[0-9]{9}" title="رقم موبايل مصري 11 رقم يبدأ بـ01" placeholder="01xxxxxxxxx">
        <label>المحافظة *</label>
        <select name="governorate" required><option value="">اختار المحافظة</option>
          ${GOVS.map((g) => `<option>${g}</option>`).join('')}</select>
        <label>العنوان بالتفصيل *</label><textarea name="address" required minlength="5" rows="2"></textarea>
        <label>ملاحظات (اختياري)</label><input name="notes">
        ${comps.length ? `<div class="trust-card"><b>🧩 ضيفي باقي الطقم في نفس الأوردر:</b>
          ${comps.map((x) => `<label style="display:flex;gap:.5rem;align-items:center;margin-top:.5rem">
            <input type="checkbox" name="companion" value="${x.id}" style="width:auto">
            <span>ضيف معاه: ${esc(x.name)} (+${money(x.sale_price)})</span></label>`).join('')}
          <small class="muted">لو اخترتيهم هيتسجلوا سوا في أوردر واحد والشحن مرة واحدة.</small></div>` : ''}
        <div id="shipSummary" class="trust-card">اختار المحافظة عشان يظهر الشحن والإجمالي.</div>
        <div class="form-grid">
          <div><label>الكمية *</label><input name="quantity" type="number" value="1" min="1" max="${p.stock}" required></div>
          <div><label>كود أو اسم المسوقة أو التيم ليدر *</label><input name="marketer" required placeholder="مثال: M001 أو كود التيم ليدر"></div>
        </div>
        <label>صورة الديبوزت — اسكرين شوت التحويل 📷 *</label>
        <input name="deposit" type="file" accept="image/*" required>
        <div id="depPrev"></div>
        <small class="muted">ارفعي اسكرين شوت تحويل الديبوزت، الأوردر مش هيتسجل من غيرها.</small>
        <div id="orderMsg"></div>
        <button class="btn" style="width:100%;margin-top:1rem" type="submit">تأكيد الأوردر</button>
      </form>
    </div>`;
  const chosenComps = () => [...$('#orderForm').querySelectorAll('input[name=companion]:checked')]
    .map((c) => comps.find((x) => String(x.id) === c.value)).filter(Boolean);
  const updShip = () => {
    const gov = $('#orderForm').governorate.value;
    const qty = Math.max(1, Number($('#orderForm').quantity.value) || 1);
    const fee = shippingFee(p.shipping_rates, gov);
    const itemsTotal = (Number(p.sale_price) + chosenComps().reduce((n, x) => n + Number(x.sale_price), 0)) * qty;
    $('#shipSummary').innerHTML = fee === null
      ? 'اختار المحافظة عشان يظهر الشحن والإجمالي.'
      : `سعر ${chosenComps().length ? 'الطقم' : 'المنتج'}: <b>${money(itemsTotal)}</b> + شحن ${esc(gov)}: <b>${money(fee)}</b>` +
        `<br>الإجمالي بالشحن: <b class="price">${money(itemsTotal + fee)}</b>`;
  };
  $('#orderForm').querySelectorAll('input[name=companion]').forEach((c) => c.onchange = updShip);
  $('#orderForm').governorate.onchange = updShip;
  $('#orderForm').quantity.oninput = updShip;
  const depInput = $('#orderForm').deposit;
  depInput.onchange = () => {
    const file = depInput.files[0];
    $('#depPrev').innerHTML = file
      ? `<img src="${URL.createObjectURL(file)}" style="width:120px;height:120px;object-fit:cover;border-radius:10px;margin:.5rem 0">` : '';
  };
  $('#orderForm').onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const btn = e.target.querySelector('button[type=submit]');
    btn.disabled = true; btn.textContent = 'جاري التسجيل…';
    try {
      const chosen = chosenComps();
      const qtyWanted = Number(f.get('quantity'));
      const short = [p, ...chosen].find((x) => x.stock < qtyWanted);
      if (short) throw new Error(`المخزون مش كافي: ${short.name} باقي ${short.stock} بس`);
      const common = {
        customer_name: f.get('customer_name'), customer_phone: f.get('customer_phone'),
        governorate: f.get('governorate'), address: f.get('address'),
        notes: f.get('notes'), marketer: f.get('marketer'),
        deposit_file: f.get('deposit') && f.get('deposit').size ? f.get('deposit') : null,
      };
      const num = chosen.length
        ? await dbPlaceCartOrder(
            [{ product_id: p.id, quantity: Number(f.get('quantity')) },
             ...chosen.map((x) => ({ product_id: x.id, quantity: Number(f.get('quantity')) }))], common)
        : await dbPlaceOrder({
        product_id: p.id, quantity: Number(f.get('quantity')),
        customer_name: f.get('customer_name'), customer_phone: f.get('customer_phone'),
        governorate: f.get('governorate'), address: f.get('address'),
        notes: f.get('notes'), marketer: f.get('marketer'),
        deposit_file: f.get('deposit') && f.get('deposit').size ? f.get('deposit') : null,
      });
      app().innerHTML = `<div class="panel" style="max-width:560px;margin:auto;text-align:center">
        <h2>تم تسجيل الأوردر بنجاح ✅</h2>
        <p>رقم الأوردر: <b style="font-size:1.3rem">${esc(num)}</b></p>
        <p class="muted">هنكلم العميل للتأكيد قبل الشحن.</p>
        <a class="btn" href="#/">رجوع للرئيسية</a></div>`;
    } catch (err) {
      $('#orderMsg').innerHTML = `<div class="error">${esc(err.message)}</div>`;
      btn.disabled = false; btn.textContent = 'تأكيد الأوردر';
    }
  };
}

let cartGov = '';
async function viewCart() {
  const all = await dbPublicProducts();
  let cart = getCart().filter((i) => all.some((p) => String(p.id) === String(i.id)));
  setCart(cart);
  const rows = cart.map((i) => ({ ...i, p: all.find((p) => String(p.id) === String(i.id)) }));
  const total = rows.reduce((sum, r) => sum + r.p.sale_price * Math.min(r.qty, r.p.stock), 0);
  app().innerHTML = `
    <h2 class="section">🛒 سلة الشراء</h2>
    ${rows.length ? `<div class="panel">
      ${rows.map((r) => `<div class="cart-row">
        ${thumb(r.p, 'cart-thumb')}
        <div style="flex:1"><b>${esc(r.p.name)}</b><br>
          <span class="price">${money(r.p.sale_price)}</span> ${lowBadge(r.p)}
          ${r.p.stock <= 0 ? '<span class="badge bad">نفد من المخزون</span>' : ''}</div>
        <label>الكمية <input type="number" min="1" max="${r.p.stock}" value="${Math.min(r.qty, Math.max(r.p.stock, 1))}"
          data-cart-qty="${r.p.id}" style="max-width:80px"></label>
        <b>${money(r.p.sale_price * Math.min(r.qty, r.p.stock))}</b>
        <button class="btn small danger" data-cart-del="${r.p.id}" type="button">حذف</button>
      </div>`).join('')}
      <p style="font-size:1.15rem">إجمالي المنتجات: <b class="price">${money(total)}</b></p>
      <div id="cartShipSummary" class="trust-card">اختار المحافظة عشان يظهر الشحن والإجمالي النهائي.</div>
      <form id="cartForm">
        <label>اسم العميل *</label><input name="customer_name" required minlength="2">
        <label>رقم الموبايل *</label><input name="customer_phone" required inputmode="tel" pattern="01[0-9]{9}" title="رقم موبايل مصري 11 رقم يبدأ بـ01" placeholder="01xxxxxxxxx">
        <label>المحافظة *</label>
        <select name="governorate" required><option value="">اختار المحافظة</option>
          ${GOVS.map((g) => `<option ${g === cartGov ? 'selected' : ''}>${g}</option>`).join('')}</select>
        <label>العنوان بالتفصيل *</label><textarea name="address" required minlength="5" rows="2"></textarea>
        <label>ملاحظات (اختياري)</label><input name="notes">
        <label>كود أو اسم المسوقة أو التيم ليدر *</label>
        <input name="marketer" required placeholder="مثال: M001 أو كود التيم ليدر">
        <label>صورة الديبوزت — اسكرين شوت التحويل 📷 *</label>
        <input name="deposit" type="file" accept="image/*" required>
        <div id="depPrev"></div>
        <small class="muted">ارفعي اسكرين شوت تحويل الديبوزت، الأوردر مش هيتسجل من غيرها.</small>
        <div id="cartMsg"></div>
        <button class="btn" style="width:100%;margin-top:1rem" type="submit">تأكيد أوردر السلة</button>
      </form></div>`
    : '<div class="empty">السلة فاضية — <a href="#/">تصفحي المنتجات</a> وضيفي اللي يعجبك 🛒</div>'}`;
  const keepForm = () => { const f = $('#cartForm'); if (!f) return null;
    const v = {}; ['customer_name','customer_phone','governorate','address','notes','marketer'].forEach((n) => v[n] = f[n].value); return v; };
  const rerenderCart = async (saved) => { await viewCart(); const f = $('#cartForm');
    if (f && saved) { Object.entries(saved).forEach(([n, v]) => { if (f[n]) f[n].value = v; });
      if (f.governorate.value) f.governorate.onchange && f.governorate.onchange(); } };
  app().querySelectorAll('[data-cart-qty]').forEach((inp) => inp.onchange = () => {
    const saved = keepForm();
    const c = getCart(); const it = c.find((i) => String(i.id) === inp.dataset.cartQty);
    if (it) it.qty = Math.max(1, Math.trunc(Number(inp.value) || 1));
    setCart(c); rerenderCart(saved);
  });
  app().querySelectorAll('[data-cart-del]').forEach((b) => b.onclick = () => {
    const saved = keepForm();
    setCart(getCart().filter((i) => String(i.id) !== b.dataset.cartDel)); rerenderCart(saved);
  });
  const form = $('#cartForm'); if (!form) return;
  const updCartShip = () => {
    cartGov = form.governorate.value;
    if (!cartGov) { $('#cartShipSummary').textContent =
      'اختار المحافظة عشان يظهر الشحن والإجمالي النهائي.'; return; }
    const byShop = {};
    rows.filter((r) => r.p.stock > 0).forEach((r) => {
      const key = r.p.shop_id || r.p.id;
      if (!(key in byShop)) byShop[key] = { fee: shippingFee(r.p.shipping_rates, cartGov) ?? 0 };
    });
    const shipTotal = Object.values(byShop).reduce((sum, x) => sum + x.fee, 0);
    const fees = Object.values(byShop);
    const lines = fees.map((x, i) =>
      `شحن${fees.length > 1 ? ' شحنة ' + (i + 1) : ''} لـ${esc(cartGov)}: <b>${money(x.fee)}</b>`).join('<br>');
    $('#cartShipSummary').innerHTML =
      `إجمالي المنتجات: <b>${money(total)}</b><br>${lines}` +
      `<br>الإجمالي النهائي بالشحن: <b class="price">${money(total + shipTotal)}</b>`;
  };
  form.governorate.onchange = updCartShip;
  if (cartGov) updCartShip();
  form.deposit.onchange = () => {
    const file = form.deposit.files[0];
    $('#depPrev').innerHTML = file
      ? `<img src="${URL.createObjectURL(file)}" style="width:120px;height:120px;object-fit:cover;border-radius:10px;margin:.5rem 0">` : '';
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const btn = e.target.querySelector('button[type=submit]');
    btn.disabled = true; btn.textContent = 'جاري التسجيل…';
    try {
      const capped = rows.filter((r) => r.qty > r.p.stock);
      if (capped.length) throw new Error('راجع الكميات الأول: ' +
        capped.map((r) => `${r.p.name} باقي ${r.p.stock} بس`).join('، '));
      const items = rows.map((r) => ({ product_id: r.p.id, quantity: r.qty }));
      if (!items.length) throw new Error('كل منتجات السلة نفدت من المخزون');
      const num = await dbPlaceCartOrder(items, {
        customer_name: f.get('customer_name'), customer_phone: f.get('customer_phone'),
        governorate: f.get('governorate'), address: f.get('address'),
        notes: f.get('notes'), marketer: f.get('marketer'),
        deposit_file: f.get('deposit') && f.get('deposit').size ? f.get('deposit') : null,
      });
      setCart([]);
      app().innerHTML = `<div class="panel" style="max-width:560px;margin:auto;text-align:center">
        <h2>تم تسجيل أوردر السلة بنجاح ✅</h2>
        <p>أرقام الأوردرات: <b style="font-size:1.2rem">${esc(num)}</b></p>
        <p class="muted">هنكلم العميل للتأكيد قبل الشحن.</p>
        <a class="btn" href="#/">رجوع للرئيسية</a></div>`;
    } catch (err) {
      $('#cartMsg').innerHTML = `<div class="error">${esc(err.message)}</div>`;
      btn.disabled = false; btn.textContent = 'تأكيد أوردر السلة';
    }
  };
}

/* ================= الدخول والإعداد ================= */
function dashHash(role) {
  return role === 'admin' ? '#/admin' : role === 'team_leader' ? '#/team' : '#/shop';
}
async function viewLogin() {
  if (DB.profile) { location.hash = dashHash(DB.profile.role); return; }
  const needsSetup = !(await dbAdminExists().catch(() => true));
  app().innerHTML = `
    <div class="panel" style="max-width:440px;margin:auto">
      <h2 style="margin-top:0">تسجيل الدخول</h2>
      ${needsSetup ? '<div class="success">لسه مفيش حساب أدمن — <a href="#/setup"><b>اعمل إعداد أول تشغيل من هنا</b></a></div>' : ''}
      ${DEMO ? `<div class="success">حسابات تجريبية للمعاينة:<br>
        أدمن: <b>ADMIN</b> / admin12345<br>
        تيم ليدر: <b>TL01</b> / tl12345678<br>
        محل: <b>MM</b> / mm12345678</div>` : ''}
      <form id="loginForm">
        <label>الكود / ID</label><input name="code" required autocomplete="username" placeholder="مثال: ADMIN أو TL01 أو MM">
        <label>كلمة المرور</label><input name="password" type="password" required autocomplete="current-password">
        <div id="loginMsg"></div>
        <button class="btn" style="width:100%;margin-top:1rem" type="submit">دخول</button>
      </form>
    </div>`;
  $('#loginForm').onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    try {
      const profile = await dbLogin(f.get('code'), f.get('password'));
      renderTopActions();
      location.hash = dashHash(profile.role);
    } catch (err) {
      $('#loginMsg').innerHTML = `<div class="error">${esc(err.message)}</div>`;
    }
  };
}

async function viewSetup() {
  if (await dbAdminExists().catch(() => true)) {
    app().innerHTML = `<div class="panel" style="max-width:520px;margin:auto;text-align:center">
      <h2>الإعداد اتعمل قبل كده واتقفل 🔒</h2>
      <p class="muted">حساب الأدمن موجود، فصفحة الإعداد مقفولة نهائيًا.</p>
      <a class="btn" href="#/login">تسجيل الدخول</a></div>`;
    return;
  }
  app().innerHTML = `
    <div class="panel" style="max-width:480px;margin:auto">
      <h2 style="margin-top:0">إعداد أول تشغيل — حساب الأدمن</h2>
      <p class="muted">اعمل حسابك بكلمة مرور قوية (10 حروف على الأقل، حروف وأرقام).
        الصفحة دي هتتقفل نهائيًا بعد إنشاء الحساب.</p>
      <form id="setupForm">
        <label>الاسم</label><input name="name" required minlength="2" placeholder="حمودي">
        <label>كود الدخول (إنجليزي)</label><input name="code" required pattern="[A-Za-z0-9_-]{1,30}" placeholder="ADMIN">
        <label>كلمة المرور القوية</label><input name="password" type="password" required minlength="10" autocomplete="new-password">
        <label>تأكيد كلمة المرور</label><input name="password2" type="password" required autocomplete="new-password">
        <div id="setupMsg"></div>
        <button class="btn" style="width:100%;margin-top:1rem" type="submit">إنشاء حساب الأدمن</button>
      </form>
    </div>`;
  $('#setupForm').onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    if (f.get('password') !== f.get('password2')) {
      $('#setupMsg').innerHTML = '<div class="error">كلمتين المرور مش زي بعض</div>'; return;
    }
    try {
      await dbSetupAdmin(f.get('code'), f.get('name'), f.get('password'));
      toast('تم إنشاء حساب الأدمن ✅ سجل دخول دلوقتي');
      location.hash = '#/login';
    } catch (err) {
      $('#setupMsg').innerHTML = `<div class="error">${esc(err.message)}</div>`;
    }
  };
}

function renderTopActions() {
  const el = $('#topActions');
  const cartLink = `<a class="btn small ghost" href="#/cart">🛒 السلة${cartCount() ? ` (${cartCount()})` : ''}</a>`;
  if (DB.profile) {
    el.innerHTML = cartLink + `<a class="btn small ghost" href="${dashHash(DB.profile.role)}">داشبوردي</a>
      <button class="btn small" id="logoutBtn">خروج (${esc(DB.profile.code)})</button>`;
    $('#logoutBtn').onclick = async () => {
      await dbLogout(); renderTopActions(); location.hash = '#/'; toast('تم تسجيل الخروج');
    };
  } else {
    el.innerHTML = cartLink + '<a class="btn small" href="#/login">دخول</a>';
  }
}

/* ================= داشبورد الأدمن ================= */
let adminTab = 'overview';
let ordStatusFilter = '', ordShopFilter = '';
let adminData = null;

function modal(html) {
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal">${html}</div>`;
  bg.onclick = (e) => { if (e.target === bg) bg.remove(); };
  document.body.appendChild(bg);
  return bg;
}
function field(label, name, value, attrs) {
  return `<div><label>${label}</label><input name="${name}" value="${esc(value ?? '')}" ${attrs || ''}></div>`;
}
function checkField(label, name, on) {
  return `<div><label>${label}</label><select name="${name}">
    <option value="true" ${on ? 'selected' : ''}>مفعّل</option>
    <option value="false" ${!on ? 'selected' : ''}>موقوف</option></select></div>`;
}
const formObj = (form) => Object.fromEntries(new FormData(form).entries());

async function viewAdmin() {
  if (!DB.profile || DB.profile.role !== 'admin') { location.hash = '#/login'; return; }
  adminData = await dbAdminData();
  const d = adminData;
  const today = d.orders.filter((o) => isToday(o.created_at));
  const delivered = d.orders.filter((o) => o.status === 'delivered');
  const closed = d.orders.filter((o) => ['delivered', 'rejected', 'returned'].includes(o.status));
  const rate = closed.length ? Math.round(delivered.length / closed.length * 100) : 0;
  const profitDone = delivered.reduce((s, o) => s + o.unit_profit * o.quantity, 0);
  const profitExpected = d.orders.filter((o) => !['rejected', 'returned'].includes(o.status))
    .reduce((s, o) => s + o.unit_profit * o.quantity, 0);

  const tabs = [['overview', 'نظرة عامة'], ['orders', 'الأوردرات'], ['report', 'تقرير يومي'],
    ['audit', 'سجل التغييرات'], ['activity', 'النشاط والدخول'], ['performance', 'الأداء والترتيب'], ['products', 'المنتجات'],
    ['shops', 'المحلات'], ['teamLeaders', 'التيم ليدرز'], ['marketers', 'البنات المسوقات']];
  const low = d.products.filter(isLowStock);

  let body = '';
  if (adminTab === 'overview') {
    body = `<div class="stats">
      <div class="stat"><b>${today.length}</b><span>أوردرات النهاردة</span></div>
      <div class="stat"><b>${d.orders.length}</b><span>إجمالي الأوردرات</span></div>
      <div class="stat"><b>${rate}%</b><span>نسبة التسليم (من المقفولة)</span></div>
      <div class="stat"><b>${money(profitDone)}</b><span>ربح محقق (اتسلم)</span></div>
      <div class="stat"><b>${money(profitExpected)}</b><span>ربح متوقع (غير المرفوض/المرتجع)</span></div>
      <div class="stat"><b>${d.products.filter((p) => p.active && p.stock > 0).length}</b><span>منتج متاح</span></div>
    </div>
    ${monthlyProfitHtml(d)}${hotLowStockHtml(d)}
    ${`<div class="panel"><h3>⏰ تنبيه أوردرات واقفة — بقالها ${staleDays()} يوم أو أكتر من غير ما تتقفل (${d.orders.filter(isStaleOrder).length})</h3>
      ${d.orders.filter(isStaleOrder).sort((a, b) => new Date(a.created_at) - new Date(b.created_at)).map((o) =>
        `<p><b>${esc(o.order_number)}</b> — ${esc(o.product_name || '')} — ${esc(o.customer_name)} <span dir="ltr">${esc(o.customer_phone)}</span>
         — الحالة: ${esc((STATUS[o.status] || [o.status])[0])} — بقاله <b>${orderAgeDays(o)} يوم</b> (${fmtDate(o.created_at)})</p>`).join('')
        || '<p>مفيش أوردرات واقفة ✅</p>'}
      <label>التنبيه بعد (يوم) <input id="staleThr" type="number" min="1" value="${staleDays()}" style="max-width:90px"></label>
      <button class="btn small ghost" id="staleThrSave" type="button">حفظ</button></div>`}
    ${`<div class="panel"><h3>⚠️ تنبيه مخزون — منتجات قربت تخلص أو خلصت (${low.length})</h3>
      ${low.map((p) => `<p><b>${esc(p.name)}</b> — ${esc(p.shop_name || '')} — باقي <b>${p.stock}</b> بس</p>`).join('')}
      <label>حد التنبيه (أقل من أو يساوي) <input id="lowThr" type="number" min="0" value="${lowStockThreshold()}" style="max-width:90px"></label>
      <button class="btn small ghost" id="lowThrSave" type="button">حفظ الحد</button></div>`}
    <div class="panel"><h3>أحدث الأوردرات</h3>${ordersTable(d.orders.slice(0, 8), true)}</div>`;
  } else if (adminTab === 'orders') {
    body = `<div class="panel">
      <div class="row-actions" style="margin-bottom:1rem">
        <select id="ordFilter" style="max-width:220px">
          <option value="">كل الحالات</option>
          ${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${ordStatusFilter === k ? 'selected' : ''}>${v[0]}</option>`).join('')}
        </select>
        <select id="ordShop" style="max-width:260px">
          <option value="">كل المحلات</option>
          ${d.shops.map((s) => `<option value="${s.id}" ${ordShopFilter === s.id ? 'selected' : ''}>${esc(s.name)} (${esc(s.code)})</option>`).join('')}
        </select>
        <input id="ordSearch" type="search" placeholder="ابحث برقم الموبايل أو اسم العميل…" style="max-width:280px">
        <label>من <input id="ordFrom" type="date" style="max-width:170px"></label>
        <label>لحد <input id="ordTo" type="date" style="max-width:170px"></label>
        <button class="btn small ghost" id="exportCsv">تصدير كشف CSV للمحل المختار</button>
      </div>
      <div id="ordersWrap">${ordersTable(d.orders.filter((o) => (!ordStatusFilter || o.status === ordStatusFilter) && (!ordShopFilter || o.shop_id === ordShopFilter)), true)}</div></div>`;
  } else if (adminTab === 'report') {
    body = monthlyProfitHtml(d) + dailyReportHtml(d);
  } else if (adminTab === 'audit') {
    body = `<div class="panel"><h3>سجل التغييرات — مين غيّر حالة أوردر وامتى</h3>
      <div id="auditWrap"><div class="loading">جاري التحميل…</div></div></div>`;
  } else if (adminTab === 'activity') {
    body = `<div class="panel"><h3>النشاط والدخول — مين دخل الموقع وامتى</h3>
      <div id="activityWrap"><div class="loading">جاري التحميل…</div></div></div>`;
  } else if (adminTab === 'performance') {
    body = performanceHtml(d);
  } else if (adminTab === 'products') {
    body = `<div class="panel"><button class="btn small" id="addProduct">+ منتج جديد</button>
      <div class="table-wrap"><table><thead><tr><th>المنتج</th><th>المحل</th><th>القسم</th>
      <th>سعر أصلي</th><th>سعر بيع</th><th>ربح</th><th>مخزون</th><th>الحالة</th><th></th></tr></thead>
      <tbody>${d.products.map((p) => `<tr>
        <td><b>${esc(p.name)}</b></td><td>${esc(p.shop_name || '')}</td>
        <td>${esc(catLabel(p.category, p.subcategory))}</td>
        <td>${money(p.wholesale_price)}</td><td>${money(p.sale_price)}</td><td>${money(p.profit)}</td>
        <td>${p.stock} ${lowBadge(p)}</td><td>${p.active ? '<span class="badge ok">مفعّل</span>' : '<span class="badge bad">موقوف</span>'}</td>
        <td><div class="row-actions"><button class="btn small ghost" data-edit-product="${p.id}">تعديل</button>
          <button class="btn small danger" data-delete="product:${p.id}">حذف</button></div></td></tr>`).join('')
        || '<tr><td colspan="9" class="empty">مفيش منتجات لسه</td></tr>'}</tbody></table></div></div>`;
  } else if (adminTab === 'shops') {
    body = `<div class="panel"><button class="btn small" id="addShop">+ محل جديد</button>
      <div class="table-wrap"><table><thead><tr><th>المحل</th><th>الكود</th><th>موبايل</th>
      <th>منتجات</th><th>أوردرات</th><th>الحالة</th><th></th></tr></thead><tbody>
      ${d.shops.map((s) => `<tr><td><b>${esc(s.name)}</b></td><td>${esc(s.code)}</td>
        <td dir="ltr">${esc(s.phone || '')}</td>
        <td>${d.products.filter((p) => p.shop_id === s.id).length}</td>
        <td>${d.orders.filter((o) => o.shop_id === s.id).length}</td>
        <td>${s.active ? '<span class="badge ok">مفعّل</span>' : '<span class="badge bad">موقوف</span>'}</td>
        <td><div class="row-actions">
          <button class="btn small ghost" data-edit-shop="${s.id}">تعديل</button>
          <button class="btn small ghost" data-reset-pw="shop:${s.id}">إنشاء / كلمة سر الدخول</button>
          <button class="btn small ghost" data-export-shop="${s.id}">كشف CSV</button>
          <button class="btn small danger" data-delete="shop:${s.id}">حذف</button>
        </div></td></tr>`).join('') || '<tr><td colspan="7" class="empty">مفيش محلات لسه</td></tr>'}
      </tbody></table></div></div>`;
  } else if (adminTab === 'teamLeaders') {
    body = `<div class="panel"><button class="btn small" id="addTL">+ تيم ليدر جديدة</button>
      <div class="table-wrap"><table><thead><tr><th>الاسم</th><th>ID / الكود</th><th>بنات الفريق</th>
      <th>أوردرات فريقها</th><th>الحالة</th><th></th></tr></thead><tbody>
      ${d.teamLeaders.map((t) => `<tr><td><b>${esc(t.name)}</b></td><td>${esc(t.code)}</td>
        <td>${d.marketers.filter((m) => m.team_leader_id === t.id).length}</td>
        <td>${d.orders.filter((o) => o.team_leader_id === t.id).length}</td>
        <td>${t.active ? '<span class="badge ok">مفعّلة</span>' : '<span class="badge bad">موقوفة</span>'}</td>
        <td><div class="row-actions">
          <button class="btn small ghost" data-edit-tl="${t.id}">تعديل</button>
          <button class="btn small ghost" data-reset-pw="teamLeader:${t.id}">إنشاء / كلمة سر الدخول</button>
          <button class="btn small danger" data-delete="teamLeader:${t.id}">حذف</button>
        </div></td></tr>`).join('') || '<tr><td colspan="6" class="empty">مفيش تيم ليدرز لسه</td></tr>'}
      </tbody></table></div></div>`;
  } else if (adminTab === 'marketers') {
    body = `<div class="panel"><button class="btn small" id="addMarketer">+ بنت مسوقة جديدة</button>
      <div class="table-wrap"><table><thead><tr><th>الاسم</th><th>الكود</th><th>التيم ليدر</th>
      <th>أوردراتها</th><th>اتسلم</th><th>الحالة</th><th></th></tr></thead><tbody>
      ${d.marketers.map((m) => `<tr><td><b>${esc(m.name)}</b></td><td>${esc(m.code)}</td>
        <td>${esc((d.teamLeaders.find((t) => t.id === m.team_leader_id) || {}).name || '—')}</td>
        <td>${d.orders.filter((o) => o.marketer_id === m.id).length}</td>
        <td>${d.orders.filter((o) => o.marketer_id === m.id && o.status === 'delivered').length}</td>
        <td>${m.active ? '<span class="badge ok">مفعّلة</span>' : '<span class="badge bad">موقوفة</span>'}</td>
        <td><div class="row-actions"><button class="btn small ghost" data-edit-marketer="${m.id}">تعديل</button>
          <button class="btn small danger" data-delete="marketer:${m.id}">حذف</button></div></td></tr>`).join('')
        || '<tr><td colspan="7" class="empty">مفيش بنات مسوقات لسه</td></tr>'}
      </tbody></table></div></div>`;
  }

  app().innerHTML = `
    <h2 class="section">داشبورد الأدمن — ${esc(DB.profile.display_name || DB.profile.code)}</h2>
    <div class="tabs">${tabs.map(([k, v]) =>
      `<button data-tab="${k}" class="${adminTab === k ? 'on' : ''}">${v}</button>`).join('')}</div>
    ${body}`;

  app().querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { adminTab = b.dataset.tab; viewAdmin(); });
  bindAdminActions();
  if (adminTab === 'activity') loadActivity();
}

async function loadActivity() {
  const wrap = document.getElementById('activityWrap');
  if (!wrap) return;
  try {
    const { data, error } = await sb.rpc('admin_activity');
    if (error) throw new Error(error.message);
    const st = data.stats || {};
    const evName = { visit: 'زيارة', login: 'تسجيل دخول ✅', logout: 'تسجيل خروج' };
    const roleName = { admin: 'أدمن', team_leader: 'تيم ليدر', shop: 'محل' };
    wrap.innerHTML = `<div class="stats">
      <div class="stat"><b>${st.online_now ?? 0}</b><span>موجود دلوقتي (آخر 3 دقايق)</span></div>
      <div class="stat"><b>${st.visitors_today ?? 0}</b><span>زوار النهاردة</span></div>
      <div class="stat"><b>${st.visits_today ?? 0}</b><span>زيارات النهاردة</span></div>
      <div class="stat"><b>${st.logins_today ?? 0}</b><span>تسجيلات دخول النهاردة</span></div>
      <div class="stat"><b>${st.visits_total ?? 0}</b><span>إجمالي الزيارات</span></div>
    </div>
    <h3>آخر ظهور للحسابات</h3>
    <div class="table-wrap"><table><thead><tr><th>الحساب</th><th>الكود</th><th>النوع</th><th>آخر ظهور</th><th>مرات الدخول</th></tr></thead>
    <tbody>${(data.last_seen || []).map((r) => `<tr><td><b>${esc(r.display_name || '—')}</b></td><td>${esc(r.code || '')}</td>
      <td>${esc(roleName[r.role] || r.role || '')}</td><td class="small">${fmtDate(r.last_at)}</td><td>${r.logins}</td></tr>`).join('')
      || '<tr><td colspan="5" class="empty">لسه مفيش حسابات دخلت بعد تفعيل التتبع</td></tr>'}</tbody></table></div>
    <h3>آخر الأحداث</h3>
    <div class="table-wrap"><table><thead><tr><th>الحدث</th><th>مين</th><th>الصفحة</th><th>امتى</th></tr></thead>
    <tbody>${(data.events || []).map((e) => `<tr><td>${esc(evName[e.event_type] || e.event_type)}</td>
      <td>${e.code ? `<b>${esc(e.display_name || e.code)}</b> (${esc(e.code)} — ${esc(roleName[e.role] || '')})` : 'زائر من غير حساب'}</td>
      <td dir="ltr" class="small">${esc(e.page || '')}</td><td class="small">${fmtDate(e.created_at)}</td></tr>`).join('')
      || '<tr><td colspan="4" class="empty">لسه مفيش أحداث</td></tr>'}</tbody></table></div>`;
  } catch (e) { wrap.innerHTML = `<div class="error">${esc(e.message)}</div>`; }
}

function ordersTable(orders, withStatusSelect) {
  if (!orders.length) return '<div class="empty">مفيش أوردرات</div>';
  return `<div class="table-wrap"><table><thead><tr>
    <th>رقم الأوردر</th><th>المنتج / المحل</th><th>المسوقة / التيم ليدر</th>
    <th>العميل والشحن</th><th>كمية / إجمالي / ربح</th><th>التاريخ</th><th>الحالة</th>${withStatusSelect ? '<th></th>' : ''}</tr></thead>
    <tbody>${orders.map((o) => `<tr>
      <td><b>${esc(o.order_number)}</b>${o.order_group ? '<br><span class="badge info">🛒 سلة</span>' : ''}<br>${o.deposit_image
        ? `<button class="btn small ghost" data-deposit="${esc(o.deposit_image)}">صورة الديبوزت 📷</button>`
        : '<span class="muted small">من غير ديبوزت</span>'}</td>
      <td>${esc(o.product_name || '')}<br><span class="muted small">${esc(o.shop_name || '')} (${esc(o.shop_code || '')})</span></td>
      <td>${esc(o.marketer_name || '—')} <span class="muted small">(${esc(o.marketer_code || '')})</span>
          ${o.marketer_is_team_leader ? '<br><span class="badge warn">تيم ليدر مسوقة</span>' : ''}<br>
          <span class="muted small">${esc(o.team_leader_name || '')}</span></td>
      <td>${esc(o.customer_name)}${(() => { const all = (adminData?.orders || []).filter((x) => x.customer_phone === o.customer_phone);
        return all.length > 1 ? `<br><span class="badge warn">🔁 عميل مكرر — طلب ${all.length} مرات (اتسلم ${all.filter((x) => x.status === 'delivered').length}، مرفوض/مرتجع ${all.filter((x) => ['rejected', 'returned'].includes(x.status)).length})</span>` : ''; })()}<br><span dir="ltr">${esc(o.customer_phone)}</span><br>
          <span class="muted small">${esc(o.governorate)} — ${esc(o.address)}${o.notes ? ' — ' + esc(o.notes) : ''}</span></td>
      <td>${o.quantity} × ${money(o.unit_sale_price)}<br><b>${money(o.total)}</b>${shipLine(o)}<br>
          <span class="muted small">ربح: ${money(o.unit_profit * o.quantity)}</span></td>
      <td class="small">${fmtDate(o.created_at)}</td>
      <td>${withStatusSelect ? `<select data-order-status="${o.id}" style="min-width:120px">
            ${Object.entries(STATUS).map(([k, v]) =>
              `<option value="${k}" ${o.status === k ? 'selected' : ''}>${v[0]}</option>`).join('')}
          </select>` : statusBadge(o.status)}</td>
      ${withStatusSelect ? `<td><button class="btn small ghost" data-audit="${o.id}">السجل</button>
        <button class="btn small danger" data-delete="order:${o.id}">حذف</button></td>` : ''}
    </tr>`).join('')}</tbody></table></div>`;
}

function exportShopCsv(shopId) {
  const d = adminData;
  const shop = d.shops.find((s) => s.id === shopId);
  const rows = d.orders.filter((o) => o.shop_id === shopId);
  const head = ['رقم الأوردر','التاريخ','المنتج','الكمية','سعر البيع','السعر الأصلي','الربح','الإجمالي','الشحن','الإجمالي بالشحن',
    'اسم العميل','الموبايل','المحافظة','العنوان','ملاحظات','الحالة'];
  const csv = '﻿' + [head, ...rows.map((o) => [o.order_number, o.created_at, o.product_name,
    o.quantity, o.unit_sale_price, o.unit_wholesale_price, o.unit_profit * o.quantity, o.total, o.shipping_fee || 0, orderGrand(o),
    o.customer_name, o.customer_phone, o.governorate, o.address, o.notes, (STATUS[o.status] || [o.status])[0]])]
    .map((r) => r.map((c) => '"' + (/^[=+\-@]/.test(String(c ?? '')) ? "'" : '') + String(c ?? '').replace(/"/g, '""') + '"').join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `2m1v-orders-${shop ? shop.code : 'shop'}.csv`;
  a.click(); URL.revokeObjectURL(a.href);
  toast('تم تصدير الكشف ✅');
}

let reportDate = localDateKey(new Date());
function dailyReportHtml(d) {
  const rows = d.orders.filter((o) => localDateKey(o.created_at) === reportDate);
  const moneyRows = rows.filter((o) => !['rejected', 'returned'].includes(o.status));
  const by = (key, label) => {
    const m = {};
    moneyRows.forEach((o) => { const k = o[key] || '—'; m[k] = m[k] || { n: 0, sales: 0, profit: 0, delivered: 0 };
      m[k].n++; m[k].sales += Number(o.total); m[k].profit += o.unit_profit * o.quantity;
      if (o.status === 'delivered') m[k].delivered++; });
    return `<div class="panel"><h3>${label}</h3>${Object.keys(m).length
      ? `<div class="table-wrap"><table><thead><tr><th>${label}</th><th>أوردرات</th><th>اتسلم</th><th>مبيعات</th><th>ربح</th></tr></thead>
        <tbody>${Object.entries(m).map(([k, v]) => `<tr><td><b>${esc(k)}</b></td><td>${v.n}</td>
          <td>${v.delivered}</td><td>${money(v.sales)}</td><td>${money(v.profit)}</td></tr>`).join('')}</tbody></table></div>`
      : '<div class="empty">مفيش أوردرات في اليوم ده</div>'}</div>`;
  };
  const cnt = (st) => rows.filter((o) => o.status === st).length;
  const dayName = new Date(reportDate + 'T12:00:00').toLocaleDateString('ar-EG-u-nu-latn', { weekday: 'long' });
  return `<div class="panel"><h3>تقرير يومي — ${dayName} ${reportDate}</h3>
    <div class="row-actions"><input type="date" id="repDate" value="${reportDate}" style="max-width:200px">
    <button class="btn small ghost" id="repCsv" type="button">تصدير CSV / Excel</button></div></div>
    <div class="stats">
      <div class="stat"><b>${rows.length}</b><span>أوردرات اليوم</span></div>
      <div class="stat"><b>${cnt('delivered')}</b><span>اتسلم</span></div>
      <div class="stat"><b>${cnt('shipped')}</b><span>اتشحن</span></div>
      <div class="stat"><b>${cnt('rejected')}</b><span>مرفوض</span></div>
      <div class="stat"><b>${money(moneyRows.reduce((s, o) => s + Number(o.total), 0))}</b><span>إجمالي المبيعات</span></div>
      <div class="stat"><b>${money(moneyRows.reduce((s, o) => s + Number(o.shipping_fee || 0), 0))}</b><span>إجمالي الشحن</span></div>
      <div class="stat"><b>${money(moneyRows.reduce((s, o) => s + o.unit_profit * o.quantity, 0))}</b><span>إجمالي الربح</span></div>
    </div>
    ${by('shop_name', 'حسب المحل')}${by('team_leader_name', 'حسب التيم ليدر')}${by('marketer_name', 'حسب المسوقة')}
    <div class="panel"><h3>أوردرات اليوم</h3>${ordersTable(rows, true)}</div>`;
}
function exportDailyCsv(d) {
  const rows = d.orders.filter((o) => localDateKey(o.created_at) === reportDate);
  const head = ['رقم الأوردر','التاريخ','المنتج','المحل','المسوقة','التيم ليدر','الكمية','الإجمالي','الشحن','الإجمالي بالشحن','الربح','العميل','الموبايل','المحافظة','الحالة'];
  const csv = '\ufeff' + [head, ...rows.map((o) => [o.order_number, o.created_at, o.product_name, o.shop_name,
    o.marketer_name, o.team_leader_name, o.quantity, o.total, o.shipping_fee || 0, orderGrand(o), o.unit_profit * o.quantity,
    o.customer_name, o.customer_phone, o.governorate, (STATUS[o.status] || [o.status])[0]])]
    .map((r) => r.map((c) => '"' + (/^[=+\-@]/.test(String(c ?? '')) ? "'" : '') + String(c ?? '').replace(/"/g, '""') + '"').join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `2m1v-report-${reportDate}.csv`; a.click(); URL.revokeObjectURL(a.href);
  toast('تم تصدير التقرير ✅');
}
function auditRowsHtml(rows) {
  if (!rows.length) return '<div class="empty">لسه مفيش تغييرات مسجلة</div>';
  return `<div class="table-wrap"><table><thead><tr><th>الوقت</th><th>الأوردر</th>
    <th>مين غيّر</th><th>الدور</th><th>التغيير</th></tr></thead><tbody>
    ${rows.map((a) => `<tr><td class="small">${fmtDate(a.created_at)}</td>
      <td><b>${esc(a.order_number || a.entity_id || '')}</b></td>
      <td>${esc(a.actor_name || '')} <span class="muted small">(${esc(a.actor_code || '')})</span></td>
      <td>${esc({ admin: 'أدمن', team_leader: 'تيم ليدر', shop: 'محل' }[a.actor_role] || a.actor_role || 'النظام')}</td>
      <td>${a.old_status || a.new_status
        ? `${esc((STATUS[a.old_status] || [a.old_status || '—'])[0])} ← <b>${esc((STATUS[a.new_status] || [a.new_status || '—'])[0])}</b>`
        : esc(a.action || '')}</td></tr>`).join('')}</tbody></table></div>`;
}
async function loadAudit(orderId, el) {
  try { el.innerHTML = auditRowsHtml(await dbAuditLog(orderId)); }
  catch (e) { el.innerHTML = `<div class="error">مش قادر أحمّل سجل التغييرات: ${esc(e.message)}</div>`; }
}

function bindAdminActions() {
  const d = adminData;
  const repDate = $('#repDate');
  if (repDate) repDate.onchange = () => { if (repDate.value) { reportDate = repDate.value; viewAdmin(); } };
  const repCsv = $('#repCsv'); if (repCsv) repCsv.onclick = () => exportDailyCsv(d);
  const staleSave = $('#staleThrSave');
  if (staleSave) staleSave.onclick = () => {
    localStorage.setItem('2m1v-stale-days', String(Math.max(1, Number($('#staleThr').value) || 2)));
    toast('اتحفظ ✅'); viewAdmin();
  };
  const lowSave = $('#lowThrSave');
  if (lowSave) lowSave.onclick = () => {
    localStorage.setItem('2m1v-low-stock', String(Math.max(0, Number($('#lowThr').value) || 0)));
    toast('اتحفظ حد تنبيه المخزون ✅'); viewAdmin();
  };
  const auditWrap = $('#auditWrap'); if (auditWrap) loadAudit(null, auditWrap);
  app().querySelectorAll('[data-audit]').forEach((b) => b.onclick = () => {
    const bg = modal('<h3>سجل تغييرات الأوردر</h3><div id="auditOne"><div class="loading">جاري التحميل…</div></div>' +
      '<div class="row-actions" style="margin-top:1rem"><button class="btn ghost" data-close type="button">إغلاق</button></div>');
    bg.querySelector('[data-close]').onclick = () => bg.remove();
    loadAudit(b.dataset.audit, bg.querySelector('#auditOne'));
  });
  app().querySelectorAll('[data-order-status]').forEach((sel) => sel.onchange = async () => {
    try { await dbSetOrderStatus(sel.dataset.orderStatus, sel.value); toast('اتحدثت حالة الأوردر ✅'); viewAdmin(); }
    catch (e) { toast(e.message); viewAdmin(); }
  });
  const filter = $('#ordFilter'), shopSel = $('#ordShop');
  if (filter) {
    const apply = () => {
      let rows = d.orders;
      if (filter.value) rows = rows.filter((o) => o.status === filter.value);
      if (shopSel.value) rows = rows.filter((o) => o.shop_id === shopSel.value);
      const q = ($('#ordSearch')?.value || '').trim();
      if (q) rows = rows.filter((o) => (o.customer_phone || '').includes(q) || (o.customer_name || '').includes(q) || (o.order_number || '').includes(q));
      const from = $('#ordFrom')?.value, to = $('#ordTo')?.value;
      if (from) rows = rows.filter((o) => localDateKey(o.created_at) >= from);
      if (to) rows = rows.filter((o) => localDateKey(o.created_at) <= to);
      $('#ordersWrap').innerHTML = ordersTable(rows, true);
      bindAdminActions();
    };
    filter.onchange = () => { ordStatusFilter = filter.value; apply(); };
    shopSel.onchange = () => { ordShopFilter = shopSel.value; apply(); };
    ['ordSearch', 'ordFrom', 'ordTo'].forEach((id) => { const el = document.getElementById(id); if (el) el.oninput = apply; });
    $('#exportCsv').onclick = () => {
      if (!shopSel.value) { toast('اختار محل الأول عشان تصدّر كشفه'); return; }
      exportShopCsv(shopSel.value);
    };
  }
  app().querySelectorAll('[data-export-shop]').forEach((b) =>
    b.onclick = () => exportShopCsv(b.dataset.exportShop));
  app().querySelectorAll('[data-reset-pw]').forEach((b) =>
    b.onclick = () => {
      const [kind, id] = b.dataset.resetPw.split(/:(.+)/).filter(Boolean);
      const row = (kind === 'shop' ? d.shops : d.teamLeaders).find((x) => x.id === id);
      if (row) resetPasswordModal(kind === 'shop' ? 'shop' : 'team_leader', row);
    });

  const addShop = $('#addShop'); if (addShop) addShop.onclick = () => shopModal(null);
  const addTL = $('#addTL'); if (addTL) addTL.onclick = () => teamLeaderModal(null);
  const addM = $('#addMarketer'); if (addM) addM.onclick = () => marketerModal(null);
  const addP = $('#addProduct'); if (addP) addP.onclick = () => productModal(null);
  app().querySelectorAll('[data-edit-shop]').forEach((b) =>
    b.onclick = () => shopModal(d.shops.find((s) => s.id === b.dataset.editShop)));
  app().querySelectorAll('[data-edit-tl]').forEach((b) =>
    b.onclick = () => teamLeaderModal(d.teamLeaders.find((t) => t.id === b.dataset.editTl)));
  app().querySelectorAll('[data-edit-marketer]').forEach((b) =>
    b.onclick = () => marketerModal(d.marketers.find((m) => m.id === b.dataset.editMarketer)));
  app().querySelectorAll('[data-edit-product]').forEach((b) =>
    b.onclick = () => productModal(d.products.find((p) => p.id === b.dataset.editProduct)));
  app().querySelectorAll('[data-delete]').forEach((b) =>
    b.onclick = () => deleteConfirm(b.dataset.delete));
  app().querySelectorAll('[data-deposit]').forEach((b) => b.onclick = async () => {
    const path = b.dataset.deposit;
    if (DEMO || path.startsWith('blob:')) { window.open(path, '_blank'); return; }
    b.disabled = true;
    const { data, error } = await sb.storage.from('deposit-screenshots')
      .createSignedUrl(path, 3600);
    b.disabled = false;
    if (error || !data) { toast('مش قادر أفتح صورة الديبوزت: ' + (error?.message || '')); return; }
    window.open(data.signedUrl, '_blank');
  });
}

function deleteConfirm(spec) {
  const d = adminData;
  const [kind, id] = spec.split(/:(.+)/).filter(Boolean);
  const rows = { product: d.products, shop: d.shops, teamLeader: d.teamLeaders,
    marketer: d.marketers, order: d.orders }[kind];
  const row = rows.find((x) => x.id === id);
  if (!row) return;
  const names = { product: 'المنتج', shop: 'المحل', teamLeader: 'التيم ليدر',
    marketer: 'البنت المسوقة', order: 'الأوردر' };
  const label = kind === 'order' ? row.order_number : row.name;
  let warn = '';
  if (kind === 'product') {
    const n = d.orders.filter((o) => o.product_id === id).length;
    warn = n ? `وهيتمسح معاه ${n} أوردر مربوط بيه.` : '';
  } else if (kind === 'shop') {
    const np = d.products.filter((p) => p.shop_id === id).length;
    const no = d.orders.filter((o) => o.shop_id === id).length;
    warn = `وهيتمسح معاه ${np} منتج و${no} أوردر وحساب دخول المحل.`;
  } else if (kind === 'teamLeader') {
    const n = d.marketers.filter((m) => m.team_leader_id === id).length;
    warn = `حساب دخولها هيتمسح، و${n} بنت في فريقها هيبقوا من غير تيم ليدر (مش هيتمسحوا).`;
  } else if (kind === 'marketer') {
    warn = 'أوردراتها القديمة هتفضل موجودة من غير اسمها.';
  } else if (kind === 'order') {
    warn = 'الكمية هترجع للمخزون لو الأوردر مش مرفوض/مرتجع.';
  }
  const bg = modal(`<h3>حذف ${names[kind]} نهائيًا؟</h3>
    <p>هتمسح <b>${esc(label)}</b> نهائيًا ومش هينفع يرجع. ${warn}</p>
    <div id="delMsg"></div>
    <div class="row-actions" style="margin-top:1rem">
      <button class="btn danger" id="delYes" type="button">أيوه، احذف نهائي</button>
      <button class="btn ghost" type="button" data-close>إلغاء</button></div>`);
  bg.querySelector('[data-close]').onclick = () => bg.remove();
  bg.querySelector('#delYes').onclick = async () => {
    const btn = bg.querySelector('#delYes');
    btn.disabled = true; btn.textContent = 'جاري الحذف…';
    try { await dbDelete(kind, row); bg.remove(); toast('اتحذف نهائيًا ✅'); viewAdmin(); }
    catch (err) {
      btn.disabled = false; btn.textContent = 'أيوه، احذف نهائي';
      bg.querySelector('#delMsg').innerHTML = `<div class="error">${esc(err.message)}</div>`;
    }
  };
}

function resetPasswordModal(role, row) {
  const kindLabel = role === 'shop' ? 'المحل' : 'التيم ليدر';
  const bg = modal(`<h3>حساب دخول ${kindLabel}: ${esc(row.name)} (${esc(row.code)})</h3>
    <p class="muted">لو مفيش حساب دخول للكود ده هيتعمل حساب جديد بكلمة السر دي، ولو فيه حساب هتتغير كلمة سره.</p>
    <form id="rpForm"><label>كلمة سر الدخول (10+ حروف وأرقام)</label>
    <input name="password" type="password" required minlength="10" autocomplete="new-password">
    <div id="rpMsg"></div>
    <div class="row-actions" style="margin-top:1rem">
      <button class="btn" type="submit">حفظ</button>
      <button class="btn ghost" type="button" data-close>إلغاء</button></div></form>`);
  bg.querySelector('[data-close]').onclick = () => bg.remove();
  bg.querySelector('#rpForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await dbCreateOrResetPassword(row.code, formObj(e.target).password, role, row.name, row.id);
      bg.remove();
      toast(res && res.created ? 'اتعمل حساب الدخول ✅ يقدر يدخل بالكود وكلمة السر دي'
        : 'اتغيرت كلمة السر ✅');
    } catch (err) { bg.querySelector('#rpMsg').innerHTML = `<div class="error">${esc(err.message)}</div>`; }
  };
}

/* نموذج محل/تيم ليدر: عند الإنشاء بيتعمل حساب دخول بكلمة سر، وعند التعديل
   تغيير الكود بيحدّث حساب الدخول كمان. */
function accountModal(kind, row) {
  const isShop = kind === 'shop';
  const title = row ? `تعديل ${isShop ? 'المحل' : 'التيم ليدر'}` : `إضافة ${isShop ? 'محل جديد' : 'تيم ليدر جديدة'}`;
  const bg = modal(`<h3>${title}</h3><form id="accForm"><div class="form-grid">
    ${field('الاسم *', 'name', row?.name, 'required')}
    ${field(isShop ? 'كود المحل (اكتبه براحتك) *' : 'ID / الكود *', 'code', row?.code,
      'required pattern="[A-Za-z0-9_-]{1,30}" title="حروف إنجليزي وأرقام و - و _ بس، لحد 30 حرف" placeholder="اكتب أي كود يعجبك"')}
    ${isShop ? '<small class="muted">الكود ده هو كود دخول المحل — اكتبه زي ما تحب (حروف إنجليزي وأرقام و - و _ لحد 30 حرف)، ولو سبته فاضي هنقترح عليك كود من حروف الاسم.</small>' : ''}
    ${isShop ? field('موبايل المحل', 'phone', row?.phone) : ''}
    ${isShop ? `<div style="grid-column:1/-1"><b>أسعار شحن المحل حسب المنطقة (جنيه)</b>
      <div class="form-grid" style="margin-top:.4rem">${SHIP_ZONES.map(([k, label]) =>
        field(label, 'ship_' + k, shipRatesOf(row?.shipping_rates)[k],
          'type="number" min="0" step="1" required')).join('')}</div>
      <small class="muted">دي الأسعار اللي هتظهر للمسوقة لما تختار محافظة العميلة، وتتسجل على الأوردر.</small></div>` : ''}
    ${row ? checkField('الحالة', 'active', row.active)
          : field('كلمة سر الدخول (10+ حروف وأرقام) *', 'password', '', 'type="password" required minlength="10" autocomplete="new-password"')}
    </div><div id="accMsg"></div>
    <div class="row-actions" style="margin-top:1rem">
      <button class="btn" type="submit">حفظ</button>
      <button class="btn ghost" type="button" data-close>إلغاء</button></div></form>`);
  const form = bg.querySelector('#accForm');
  if (!row && isShop) {
    form.code.oninput = () => { form.code.dataset.touched = '1'; };
    form.name.onblur = () => {
      if (!form.code.dataset.touched && !form.code.value.trim() && form.name.value.trim())
        form.code.value = suggestShopCode(form.name.value);
    };
  }
  bg.querySelector('[data-close]').onclick = () => bg.remove();
  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = formObj(form);
    f.code = (f.code || '').trim();
    try {
      const taken = [...adminData.shops, ...adminData.teamLeaders, ...adminData.marketers]
        .some((x) => x.id !== row?.id && x.code.toUpperCase() === f.code.toUpperCase());
      if (taken) throw new Error('الكود ده مستخدم قبل كده لمحل أو تيم ليدر — اختار كود تاني');
      const shipRates = isShop ? Object.fromEntries(SHIP_ZONES.map(([k]) =>
        [k, Math.max(0, Number(f['ship_' + k]) || 0)])) : null;
      if (row) {
        await dbSave(kind, { id: row.id, name: f.name, code: f.code,
          ...(isShop ? { phone: f.phone, shipping_rates: shipRates } : {}), active: f.active === 'true' });
        if (f.code !== row.code) await dbUpdateLoginCode(row.code, f.code);
      } else {
        const saved = form.dataset.savedId
          ? { id: form.dataset.savedId }
          : await dbSave(kind, { name: f.name, code: f.code,
              ...(isShop ? { phone: f.phone, shipping_rates: shipRates } : {}), active: true });
        form.dataset.savedId = saved.id;
        try {
          await dbCreateAccount(isShop ? 'shop' : 'team_leader', f.code, f.password, f.name, saved.id);
        } catch (accErr) {
          throw new Error('اتحفظ ' + (isShop ? 'المحل' : 'التيم ليدر') +
            ' لكن حساب الدخول ما اتعملش: ' + accErr.message +
            ' — اعمله من زرار «إنشاء / كلمة سر الدخول» في القائمة');
        }
      }
      bg.remove(); toast('اتحفظ ✅'); viewAdmin();
    } catch (err) {
      bg.querySelector('#accMsg').innerHTML = `<div class="error">${esc(err.message)}</div>`;
    }
  };
}
const shopModal = (row) => accountModal('shop', row);
const teamLeaderModal = (row) => accountModal('teamLeader', row);

function marketerModal(row) {
  const d = adminData;
  const bg = modal(`<h3>${row ? 'تعديل بنت مسوقة' : 'بنت مسوقة جديدة'}</h3>
    <form id="mkForm"><div class="form-grid">
    ${field('الاسم *', 'name', row?.name, 'required')}
    ${field('الكود *', 'code', row?.code, 'required pattern="[A-Za-z0-9_-]{1,30}" placeholder="M001"')}
    <div><label>التيم ليدر بتاعتها</label><select name="team_leader_id">
      <option value="">— من غير تيم ليدر —</option>
      ${d.teamLeaders.map((t) => `<option value="${t.id}" ${row?.team_leader_id === t.id ? 'selected' : ''}>${esc(t.name)} (${esc(t.code)})</option>`).join('')}
    </select></div>
    ${row ? checkField('الحالة', 'active', row.active) : ''}
    </div><div id="mkMsg"></div>
    <div class="row-actions" style="margin-top:1rem">
      <button class="btn" type="submit">حفظ</button>
      <button class="btn ghost" type="button" data-close>إلغاء</button></div></form>`);
  bg.querySelector('[data-close]').onclick = () => bg.remove();
  bg.querySelector('#mkForm').onsubmit = async (e) => {
    e.preventDefault();
    const f = formObj(e.target);
    try {
      f.code = (f.code || '').trim();
      const taken = [...d.shops, ...d.teamLeaders, ...d.marketers]
        .some((x) => x.id !== row?.id && x.code.toUpperCase() === f.code.toUpperCase());
      if (taken) throw new Error('الكود ده مستخدم قبل كده — اختار كود تاني');
      await dbSave('marketer', { ...(row ? { id: row.id } : {}), name: f.name, code: f.code,
        team_leader_id: f.team_leader_id || null,
        active: row ? f.active === 'true' : true });
      bg.remove(); toast('اتحفظ ✅'); viewAdmin();
    } catch (err) { bg.querySelector('#mkMsg').innerHTML = `<div class="error">${esc(err.message)}</div>`; }
  };
}

function productModal(row) {
  const d = adminData;
  if (!d.shops.length) { toast('ضيف محل الأول من تبويب المحلات، وبعدين ضيف المنتج'); return; }
  const bg = modal(`<h3>${row ? 'تعديل منتج' : 'منتج جديد'}</h3>
    <form id="prForm"><div class="form-grid">
    ${field('اسم المنتج *', 'name', row?.name, 'required')}
    <div><label>المحل *</label><select name="shop_id" required>
      ${d.shops.map((s) => `<option value="${s.id}" ${row?.shop_id === s.id ? 'selected' : ''}>${esc(s.name)} (${esc(s.code)})</option>`).join('')}
    </select></div>
    <div><label>القسم *</label><select name="category" id="prCat">
      ${Object.entries(CATS).map(([k, c]) => `<option value="${k}" ${(row?.category||'clothes') === k ? 'selected' : ''}>${c.label}</option>`).join('')}
    </select></div>
    <div><label>القسم الفرعي</label><select name="subcategory" id="prSub"></select></div>
    <div><label>صورة المنتج 📷</label>
      <input type="file" id="prImgFile" accept="image/*" multiple>
      <div id="prImgPrev">${(Array.isArray(row?.images)&&row.images.length?row.images:(row?.image_url?[row.image_url]:[])).map(u=>`<img src="${esc(u)}" style="width:80px;height:80px;object-fit:cover;border-radius:10px;margin:.5rem .25rem 0">`).join('')}</div>
      <small class="muted">اختار صورة أو أكتر من موبايلك، هيترفعوا ويظهروا في الموقع على طول</small></div>
    ${field('أو رابط صورة جاهز', 'image_url', row?.image_url, 'placeholder="https://…" dir="ltr"')}
    ${field('السعر الأصلي / الجملة (جنيه) *', 'wholesale_price', row?.wholesale_price ?? 200, 'type="number" min="0" step="0.01" required')}
    ${field('سعر البيع (جنيه) *', 'sale_price', row?.sale_price ?? 300, 'type="number" min="0" step="0.01" required')}
    ${field('خانة الربح (جنيه) — قابلة للتعديل', 'profit', row?.profit ?? 100, 'type="number" step="0.01"')}
    ${field('الكمية / المخزون *', 'stock', row?.stock ?? 0, 'type="number" min="0" step="1" required')}
    ${row ? checkField('الحالة', 'active', row.active) : ''}
    </div>
    <label>وصف المنتج</label><textarea name="description" rows="2">${esc(row?.description || '')}</textarea>
    <p class="muted small">الربح بيتحسب تلقائيًا (بيع − أصلي) وانت بتكتب، وتقدر تعدله يدويًا براحتك.</p>
    <div id="prMsg"></div>
    <div class="row-actions" style="margin-top:1rem">
      <button class="btn" type="submit">حفظ</button>
      <button class="btn ghost" type="button" data-close>إلغاء</button></div></form>`);
  const form = bg.querySelector('#prForm');
  const fillSubs = () => {
    const subs = CATS[form.category.value].subs;
    form.subcategory.innerHTML = Object.keys(subs).length
      ? Object.entries(subs).map(([k, v]) =>
          `<option value="${k}" ${row?.subcategory === k ? 'selected' : ''}>${v}</option>`).join('')
      : '<option value="">—</option>';
  };
  fillSubs(); form.category.onchange = fillSubs;
  const autoProfit = () => {
    if (!form.profit.dataset.touched)
      form.profit.value = (Number(form.sale_price.value) - Number(form.wholesale_price.value)) || 0;
  };
  form.sale_price.oninput = autoProfit; form.wholesale_price.oninput = autoProfit;
  form.profit.oninput = () => { form.profit.dataset.touched = '1'; };
  bg.querySelector('[data-close]').onclick = () => bg.remove();
  const imgFile = bg.querySelector('#prImgFile');
  imgFile.onchange = () => {
    bg.querySelector('#prImgPrev').innerHTML = [...imgFile.files].map((file) =>
      `<img src="${URL.createObjectURL(file)}" style="width:80px;height:80px;object-fit:cover;border-radius:10px;margin:.5rem .25rem 0">`).join('');
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = formObj(form);
    try {
      let images = Array.isArray(row?.images) ? row.images : (row?.image_url ? [row.image_url] : []);
      const files = [...imgFile.files];
      if (files.length && !DEMO) {
        for (let i = 0; i < files.length; i++) {
          bg.querySelector('#prMsg').innerHTML = `<div class="muted">جاري رفع الصور… ${i + 1} من ${files.length}</div>`;
          const file = files[i];
          const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
          const path = `products/${Date.now()}-${i}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
          const up = await sb.storage.from('product-images').upload(path, file, { contentType: file.type });
          if (up.error) throw new Error('فشل رفع الصورة: ' + up.error.message);
          images.push(sb.storage.from('product-images').getPublicUrl(path).data.publicUrl);
        }
        f.image_url = images[0] || f.image_url;
      } else if (!images.length && f.image_url) images = [f.image_url];
      f.images = images;
      await dbSave('product', { ...(row ? { id: row.id } : {}),
        name: f.name, shop_id: f.shop_id, category: f.category, subcategory: f.subcategory,
        image_url: f.image_url, images: f.images, description: f.description,
        wholesale_price: Number(f.wholesale_price), sale_price: Number(f.sale_price),
        profit: Number(f.profit), stock: Number(f.stock),
        active: row ? f.active === 'true' : true });
      bg.remove(); toast('اتحفظ ✅'); viewAdmin();
    } catch (err) { bg.querySelector('#prMsg').innerHTML = `<div class="error">${esc(err.message)}</div>`; }
  };
}

/* ================= داشبورد التيم ليدر ================= */
async function viewTeam() {
  if (!DB.profile || DB.profile.role !== 'team_leader') { location.hash = '#/login'; return; }
  const d = await dbTeamData();
  const today = d.orders.filter((o) => isToday(o.created_at));
  app().innerHTML = `
    <h2 class="section">داشبورد التيم ليدر — ${esc(d.me?.name || DB.profile.display_name)}
      <span class="muted small">(${esc(d.me?.code || DB.profile.code)})</span></h2>
    <div class="stats">
      <div class="stat"><b>${d.marketers.length}</b><span>بنات في فريقك</span></div>
      <div class="stat"><b>${today.length}</b><span>أوردرات فريقك النهاردة</span></div>
      <div class="stat"><b>${d.orders.length}</b><span>إجمالي أوردرات فريقك</span></div>
      <div class="stat"><b>${d.orders.filter((o) => o.status === 'delivered').length}</b><span>اتسلم منها</span></div>
      <div class="stat"><b>${d.orders.filter((o) => o.marketer_is_team_leader).length}</b><span>أوردراتك انتي (بكودك)</span></div>
    </div>
    <div class="panel"><h3>فريقك — مين عملت كام أوردر</h3>
      <div class="table-wrap"><table><thead><tr><th>البنت</th><th>الكود</th>
      <th>أوردرات النهاردة</th><th>إجمالي أوردراتها</th><th>اتسلم</th></tr></thead><tbody>
      ${(() => { const own = d.orders.filter((o) => o.marketer_is_team_leader);
        return `<tr><td><b>انتي (تيم ليدر مسوقة)</b></td><td>${esc(d.me?.code || DB.profile.code)}</td>
          <td>${own.filter((o) => isToday(o.created_at)).length}</td>
          <td>${own.length}</td>
          <td>${own.filter((o) => o.status === 'delivered').length}</td></tr>`; })()}
      ${d.marketers.map((m) => {
        const mine = d.orders.filter((o) => o.marketer_code === m.code && !o.marketer_is_team_leader);
        return `<tr><td><b>${esc(m.name)}</b></td><td>${esc(m.code)}</td>
          <td>${mine.filter((o) => isToday(o.created_at)).length}</td>
          <td>${mine.length}</td>
          <td>${mine.filter((o) => o.status === 'delivered').length}</td></tr>`;
      }).join('') || '<tr><td colspan="5" class="empty">لسه مفيش بنات في فريقك — الأدمن بيضيفهم</td></tr>'}
      </tbody></table></div></div>
    <div class="panel"><h3>أوردرات فريقك — بيانات العميل والشحن كاملة</h3>
      ${d.orders.length ? `<div class="table-wrap"><table><thead><tr>
        <th>رقم الأوردر</th><th>المسوقة</th><th>الصنف</th><th>العميل والشحن</th>
        <th>كمية / إجمالي</th><th>التاريخ</th><th>الحالة</th></tr></thead><tbody>
        ${d.orders.map((o) => `<tr><td><b>${esc(o.order_number)}</b></td>
          <td>${o.marketer_is_team_leader ? '<b>انتي</b>' : esc(o.marketer_name || '')}
            <span class="muted small">(${esc(o.marketer_code || '')})</span>
            ${o.marketer_is_team_leader ? '<br><span class="badge warn">تيم ليدر مسوقة</span>' : ''}</td>
          <td>${esc(o.product_name)}</td>
          <td>${esc(o.customer_name || '')}<br><span dir="ltr">${esc(o.customer_phone || '')}</span><br>
              <span class="muted small">${esc(o.governorate || '')} — ${esc(o.address || '')}${o.notes ? ' — ' + esc(o.notes) : ''}</span></td>
          <td>${o.quantity} × ${money(o.unit_sale_price)}<br><b>${money(o.total)}</b>${shipLine(o)}</td>
          <td class="small">${fmtDate(o.created_at)}</td>
          <td>${({new:['shipped','delivered','rejected'],confirmed:['shipped','delivered','rejected'],shipped:['new','delivered','rejected'],delivered:['new','shipped','rejected'],rejected:['new','shipped','delivered'],returned:['new','shipped','delivered']}[o.status])
            ? `<select data-team-status="${o.id}" style="min-width:120px">
                <option value="${o.status}" selected>${STATUS[o.status][0]}</option>
                ${({new:['shipped','delivered','rejected'],confirmed:['shipped','delivered','rejected'],shipped:['new','delivered','rejected'],delivered:['new','shipped','rejected'],rejected:['new','shipped','delivered'],returned:['new','shipped','delivered']}[o.status])
                  .map((st) => `<option value="${st}">${STATUS[st][0]}</option>`).join('')}
              </select>`
            : statusBadge(o.status)}</td></tr>`).join('')}
        </tbody></table></div>` : '<div class="empty">لسه مفيش أوردرات من فريقك</div>'}
    </div>`;
  app().querySelectorAll('[data-team-status]').forEach((sel) => sel.onchange = async () => {
    try { await dbTeamSetStatus(sel.dataset.teamStatus, sel.value); toast('اتحدثت حالة الأوردر ✅'); viewTeam(); }
    catch (e) { toast(e.message); viewTeam(); }
  });
}

/* ================= داشبورد المحل ================= */
async function viewShop() {
  if (!DB.profile || DB.profile.role !== 'shop') { location.hash = '#/login'; return; }
  const d = await dbShopData();
  app().innerHTML = `
    <h2 class="section">داشبورد المحل
      <span class="muted small">(${esc(d.shop?.code || DB.profile.code)})</span></h2>
    <div class="stats">
      <div class="stat"><b>${d.products.length}</b><span>منتجاتك</span></div>
      <div class="stat"><b>${d.orders.filter((o) => isToday(o.created_at)).length}</b><span>أوردرات النهاردة</span></div>
      <div class="stat"><b>${d.orders.length}</b><span>إجمالي أوردراتك</span></div>
      <div class="stat"><b>${money(d.orders.filter((o) => o.status === 'delivered')
        .reduce((s, o) => s + o.unit_profit * o.quantity, 0))}</b><span>ربح محقق (اتسلم)</span></div>
    </div>
    ${d.products.filter(isLowStock).length ? `<div class="panel"><h3>⚠️ تنبيه مخزون — منتجات قربت تخلص</h3>
      ${d.products.filter(isLowStock).map((p) => `<p><b>${esc(p.name)}</b> — باقي <b>${p.stock}</b> بس</p>`).join('')}</div>` : ''}
    <div class="panel"><h3>أوردراتك — بيانات العميل والشحن</h3>
      ${d.orders.length ? `<div class="table-wrap"><table><thead><tr>
        <th>رقم الأوردر</th><th>الصنف</th><th>العميل والشحن</th>
        <th>كمية / إجمالي</th><th>السعر الأصلي / الربح</th><th>التاريخ</th><th>الحالة</th></tr></thead><tbody>
        ${d.orders.map((o) => `<tr><td><b>${esc(o.order_number)}</b></td>
          <td>${esc(o.product_name)}</td>
          <td>${esc(o.customer_name)}${(() => { const all = (adminData?.orders || []).filter((x) => x.customer_phone === o.customer_phone);
        return all.length > 1 ? `<br><span class="badge warn">🔁 عميل مكرر — طلب ${all.length} مرات (اتسلم ${all.filter((x) => x.status === 'delivered').length}، مرفوض/مرتجع ${all.filter((x) => ['rejected', 'returned'].includes(x.status)).length})</span>` : ''; })()}<br><span dir="ltr">${esc(o.customer_phone)}</span><br>
              <span class="muted small">${esc(o.governorate)} — ${esc(o.address)}${o.notes ? ' — ' + esc(o.notes) : ''}</span></td>
          <td>${o.quantity} × ${money(o.unit_sale_price)}<br><b>${money(o.total)}</b>${shipLine(o)}</td>
          <td>${money(o.unit_wholesale_price)}<br><span class="muted small">ربح: ${money(o.unit_profit * o.quantity)}</span></td>
          <td class="small">${fmtDate(o.created_at)}</td>
          <td>${({new:['confirmed','rejected'],confirmed:['shipped','rejected'],shipped:['delivered','returned']}[o.status])
            ? `<select data-shop-status="${o.id}" style="min-width:120px">
                <option value="${o.status}" selected>${STATUS[o.status][0]}</option>
                ${({new:['confirmed','rejected'],confirmed:['shipped','rejected'],shipped:['delivered','returned']}[o.status])
                  .map((s) => `<option value="${s}">${STATUS[s][0]}</option>`).join('')}
              </select>`
            : statusBadge(o.status)}</td></tr>`).join('')}
        </tbody></table></div>` : '<div class="empty">لسه مفيش أوردرات على منتجاتك</div>'}
    </div>
    <div class="panel"><h3>منتجاتك</h3>
      <p class="muted small">تقدر تعدل المخزون والتفعيل، والأسعار والربح من صلاحيات الأدمن.</p>
      ${d.products.length ? `<div class="table-wrap"><table><thead><tr>
        <th>المنتج</th><th>القسم</th><th>السعر الأصلي</th><th>سعر البيع</th><th>الربح</th>
        <th>المخزون</th><th>مفعّل؟</th><th></th></tr></thead><tbody>
        ${d.products.map((p) => `<tr><td><b>${esc(p.name)}</b></td>
          <td>${esc(catLabel(p.category, p.subcategory))}</td>
          <td>${money(p.wholesale_price)}</td><td>${money(p.sale_price)}</td><td>${money(p.profit)}</td>
          <td><input type="number" min="0" value="${p.stock}" data-stock="${p.id}" style="max-width:90px"></td>
          <td><select data-active="${p.id}" style="max-width:110px">
            <option value="true" ${p.active ? 'selected' : ''}>مفعّل</option>
            <option value="false" ${!p.active ? 'selected' : ''}>موقوف</option></select></td>
          <td><button class="btn small ghost" data-save-product="${p.id}">حفظ</button></td></tr>`).join('')}
        </tbody></table></div>` : '<div class="empty">لسه مفيش منتجات لمحلك — الأدمن بيضيفها</div>'}
    </div>`;
  app().querySelectorAll('[data-shop-status]').forEach((sel) => sel.onchange = async () => {
    try { await dbShopSetStatus(sel.dataset.shopStatus, sel.value); toast('اتحدثت حالة الشحن ✅'); viewShop(); }
    catch (e) { toast(e.message); viewShop(); }
  });
  app().querySelectorAll('[data-save-product]').forEach((b) => b.onclick = async () => {
    const id = b.dataset.saveProduct;
    try {
      await dbShopUpdateProduct(id,
        Math.max(0, Math.trunc(Number(app().querySelector(`[data-stock="${id}"]`).value) || 0)),
        app().querySelector(`[data-active="${id}"]`).value === 'true');
      toast('اتحفظ ✅'); viewShop();
    } catch (e) { toast(e.message); }
  });
}

/* ================= التوجيه ================= */
async function route() {
  const hash = location.hash || '#/';
  const parts = hash.replace(/^#\//, '').split('/');
  app().innerHTML = '<div class="loading">جاري التحميل…</div>';
  try {
    await dbRestoreSession();
    renderTopActions();
    trackActivity('visit');
    if (parts[0] === '' ) await viewHome();
    else if (parts[0] === 'category') await viewCategory(parts[1], parts[2]);
    else if (parts[0] === 'product') await viewProduct(parts[1]);
    else if (parts[0] === 'order') await viewOrder(parts[1]);
    else if (parts[0] === 'cart') await viewCart();
    else if (parts[0] === 'login') await viewLogin();
    else if (parts[0] === 'setup') await viewSetup();
    else if (parts[0] === 'admin') await viewAdmin();
    else if (parts[0] === 'team') await viewTeam();
    else if (parts[0] === 'shop') await viewShop();
    else await viewHome();
  } catch (e) {
    app().innerHTML = `<div class="error">حصلت مشكلة: ${esc(e.message)}</div>
      <p class="muted">اتأكد من النت وحاول تاني، ولو المشكلة مكملة كلم الأدمن.</p>`;
  }
  initReveal();
  window.scrollTo(0, 0);
}
if (DEMO) $('#demoBanner').hidden = false;
window.addEventListener('hashchange', route);
route();
