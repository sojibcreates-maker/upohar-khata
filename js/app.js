/* উপহার খাতা v2 — offline gift ledger */
(function () {
  'use strict';
  /* v2.5: several khatas (profiles). 'main' keeps the v1–v2.4 storage key, others get their own key. */
  const PROF = 'upohar_profiles';
  function profReg() { try { const r = JSON.parse(localStorage.getItem(PROF)); if (r && Array.isArray(r.list) && r.list.length) return r; } catch (e) {} return { list: [{ id: 'main', name: '' }], active: 'main' }; }
  function keyFor(id) { return id === 'main' ? 'upohar_khata_v1' : 'upohar_khata_v1__' + id; }
  let KEY = keyFor(profReg().active);
  const VERSION = '2.5';
  const H = function (name) { const h = window.__hooks && window.__hooks[name]; if (!h) return ''; try { return h.apply(null, Array.prototype.slice.call(arguments, 1)) || ''; } catch (e) { console.error(e); return ''; } };
  const METHODS = ['cash', 'bkash', 'nagad', 'bank', 'gift'];
  const MONEY_M = ['cash', 'bkash', 'nagad', 'bank'];
  const TYPES = ['wedding', 'aqiqah', 'birthday', 'farewell', 'other'];
  const EXP_CATS = ['venue', 'food', 'decor', 'dress', 'photo', 'transport', 'other'];
  const M_COLOR = { cash: '#C97B84', bkash: '#E2136E', nagad: '#F39A3D', bank: '#6B8CC9', gift: '#B9A3A7' };
  const CURRENCIES = {
    BDT: { bn: '৳', en: '৳', ar: '৳', label: 'টাকা (৳) BDT', indian: true, ranges: [1000, 2000, 5000, 10000] },
    QAR: { bn: 'QR', en: 'QR', ar: 'ر.ق', label: 'Qatari Riyal (ر.ق) QAR', ranges: [100, 200, 500, 1000] },
    SAR: { bn: 'SAR', en: 'SAR', ar: 'ر.س', label: 'Saudi Riyal (ر.س) SAR', ranges: [100, 200, 500, 1000] },
    AED: { bn: 'AED', en: 'AED', ar: 'د.إ', label: 'UAE Dirham (د.إ) AED', ranges: [100, 200, 500, 1000] },
    USD: { bn: '$', en: '$', ar: '$', label: 'US Dollar ($) USD', ranges: [25, 50, 100, 250] }
  };
  const $app = document.getElementById('app');
  const NB = window.Android || null;
  const nat = function (m) { return !!(NB && typeof NB[m] === 'function'); };
  const RM = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ---------- state ---------- */
  function fresh() {
    return { v: 1, schema: 2, settings: { lang: 'bn', currency: 'BDT', arDigits: true, pinHash: null, pinSalt: null, onboarded: false, cardStyle: 'standard', theme: 'system', recentRels: [], pdfStyle: 'print', bio: false, altDates: { bangla: false, hijri: false, hijriAdj: 0 }, accent: 'rose', accentCustom: '', fontScale: 1, dupWarn: true, defMethod: 'cash', voiceLang: 'auto', autoBackup: { freq: 'off', keep: 5, last: 0 } }, events: [], entries: [], given: [], groups: [], reminders: [], expenses: [], guests: [], budget: [], vendors: [], tasks: [], families: [], sel: null };
  }
  function normalize(d) {
    const f = fresh();
    const o = Object.assign(f, d || {});
    o.settings = Object.assign(fresh().settings, (d && d.settings) || {});
    ['events', 'entries', 'given', 'groups', 'reminders', 'expenses', 'guests', 'budget', 'vendors', 'tasks', 'families'].forEach(function (k) { if (!Array.isArray(o[k])) o[k] = []; });
    o.settings.altDates = Object.assign({ bangla: false, hijri: false, hijriAdj: 0 }, o.settings.altDates || {});
    o.settings.autoBackup = Object.assign({ freq: 'off', keep: 5, last: 0 }, o.settings.autoBackup || {});
    o.entries.forEach(function (x) {
      if (!x.addr || typeof x.addr !== 'object') x.addr = { area: '', thana: '', district: '' }; if (!x.created) x.created = Date.now();
      // v2.1: relation gets its own field. A v2 note that is exactly a known relation becomes that relation; anything else stays as the note.
      if (typeof x.rel !== 'string') { const k = x.note && window.REL ? REL.exact(x.note) : null; if (k) { x.rel = k; x.note = ''; } else x.rel = ''; }
    });
    if (!Array.isArray(o.settings.recentRels)) o.settings.recentRels = [];
    o.schema = 3;
    if (o.sel && !o.events.some(function (e) { return e.id === o.sel; })) o.sel = null;
    if (!o.sel && o.events.length) o.sel = o.events[0].id;
    return o;
  }
  function load() {
    try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.v === 1) return normalize(d); } catch (e) {}
    return fresh();
  }
  let S = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Storage error'); } H('afterSave', S); }
  const uid = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); };

  let stack = [];
  let sheetOpen = null;
  let unlocked = false;
  let navDir = 'tab';
  const ui = { draft: null, listQ: '', listM: 'all', listSort: 'date', evTab: 'events', peopleQ: '', gFilter: 'all', onbI: 0, pinBuf: '', pinMode: null, pinFirst: '', lastTotal: {}, remTab: 'upcoming' };

  /* ---------- i18n & formatting ---------- */
  const L = function () { return S.settings.lang; };
  function t(k, vars) {
    let s = (I18N[L()] && I18N[L()][k]); if (s == null) s = I18N.en[k]; if (s == null) s = k;
    if (vars) Object.keys(vars).forEach(function (v) { s = s.split('{' + v + '}').join(vars[v]); });
    return s;
  }
  const BN = '০১২৩৪৫৬৭৮৯', AR = '٠١٢٣٤٥٦٧٨٩';
  function dg(str) {
    str = String(str);
    if (L() === 'bn') return str.replace(/[0-9]/g, function (d) { return BN[d]; });
    if (L() === 'ar' && S.settings.arDigits) return str.replace(/[0-9]/g, function (d) { return AR[d]; }).replace(/,/g, '٬');
    return str;
  }
  function westernDigits(s) { return String(s || '').replace(/[০-৯]/g, function (d) { return BN.indexOf(d); }).replace(/[٠-٩]/g, function (d) { return AR.indexOf(d); }); }
  function toWestern(s) { return westernDigits(s).replace(/[^\d.]/g, ''); }
  function group(n) {
    n = Math.round(Number(n) || 0); const neg = n < 0; let s = String(Math.abs(n));
    if (CURRENCIES[S.settings.currency].indian && s.length > 3) {
      const last = s.slice(-3); let rest = s.slice(0, -3); const parts = [];
      while (rest.length > 2) { parts.unshift(rest.slice(-2)); rest = rest.slice(0, -2); }
      if (rest) parts.unshift(rest);
      s = parts.join(',') + ',' + last;
    } else s = s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + s;
  }
  const num = function (n) { return dg(group(n)); };
  function sym() { return CURRENCIES[S.settings.currency][L()]; }
  function money(n) { const neg = n < 0; const s = num(Math.abs(n)); return (neg ? '−' : '') + (L() === 'ar' ? s + ' ' + sym() : sym() + ' ' + s); }
  function moneyH(n) { return '<span class="num">' + money(n) + '</span>'; }
  function shortMoney(n) { // compact axis labels
    const c = CURRENCIES[S.settings.currency];
    if (c.indian && n >= 100000) return dg((n / 100000).toFixed(n % 100000 ? 1 : 0)) + (L() === 'bn' ? ' লাখ' : 'L');
    if (n >= 1000) return dg((n / 1000).toFixed(n % 1000 ? 1 : 0).replace(/\.0$/, '')) + (L() === 'bn' ? ' হা.' : 'k');
    return dg(n);
  }
  function fmtDate(iso) {
    if (!iso) return '';
    const p = String(iso).slice(0, 10).split('-'); if (p.length < 3) return iso;
    return dg(+p[2]) + ' ' + t('months')[+p[1] - 1] + ' ' + dg(p[0]);
  }
  function fmtDateX(iso) { const a = iso ? H('dateAlt', iso) : ''; return fmtDate(iso) + (a ? ' <small class="alt-d">' + a + '</small>' : ''); }
  function isoOf(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function timeStr(ts) {
    const d = new Date(ts); let h = d.getHours(); const m = String(d.getMinutes()).padStart(2, '0');
    if (L() === 'en') { const ap = h < 12 ? 'AM' : 'PM'; h = h % 12 || 12; return h + ':' + m + ' ' + ap; }
    return dg(String(h).padStart(2, '0') + ':' + m);
  }
  function fmtDT(ts) { if (!ts) return ''; return fmtDate(isoOf(new Date(ts))) + ', ' + timeStr(ts); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  const todayISO = function () { return isoOf(new Date()); };
  const pkey = function (n) { return String(n || '').trim().replace(/\s+/g, ' ').toLowerCase(); };
  const initial = function (n) { const a = Array.from(String(n || '?').trim()); let s = a[0] || '?'; if (a[1] && /[\u0981-\u0983\u09BC-\u09D7\u064B-\u0652]/.test(a[1])) s += a[1]; return s.toUpperCase(); };
  const addrOf = function (x) { return (x && x.addr) || { area: '', thana: '', district: '' }; };
  function addrStr(a, sep) { a = a || {}; return [a.area, a.thana, a.district].map(function (s) { return String(s || '').trim().replace(/\s*\n\s*/g, ', '); }).filter(Boolean).join(sep || ', '); }

  /* ---------- phone numbers ---------- */
  function phoneInfo(p) {
    let s = westernDigits(p).replace(/[\s\-().]/g, ''); if (!s) return null;
    if (s.indexOf('00') === 0) s = '+' + s.slice(2);
    const plus = s[0] === '+'; const d = s.replace(/^\+/, '');
    if (!/^\d+$/.test(d)) return { kind: 'other', intl: null };
    let m;
    if ((m = d.match(/^(?:880)?0?(1[3-9]\d{8})$/))) return { kind: 'BD', intl: '880' + m[1] };
    if ((m = d.match(/^(?:974)?([3567]\d{7})$/))) return { kind: 'QA', intl: '974' + m[1] };
    if ((m = d.match(/^971(5\d{8})$/))) return { kind: 'AE', intl: '971' + m[1] };
    if ((m = d.match(/^966(5\d{8})$/))) return { kind: 'SA', intl: '966' + m[1] };
    if ((m = d.match(/^968([79]\d{7})$/))) return { kind: 'OM', intl: '968' + m[1] };
    if ((m = d.match(/^973([36]\d{7})$/))) return { kind: 'BH', intl: '973' + m[1] };
    if ((m = d.match(/^965([569]\d{7})$/))) return { kind: 'KW', intl: '965' + m[1] };
    if (d.length < 7) return { kind: 'short', intl: null };
    return { kind: 'other', intl: plus && d.length >= 8 ? d : null };
  }
  function phoneHint(p) {
    const i = phoneInfo(p); if (!i) return '';
    if (i.kind === 'short') return '<span class="hint warn">' + t('phShort') + '</span>';
    if (i.kind === 'other') return '<span class="hint">' + t('phOther') + '</span>';
    return '<span class="hint ok">✓ ' + t('ph' + i.kind) + '</span>';
  }
  function telUrl(p) { return 'tel:' + westernDigits(p).replace(/[^\d+]/g, ''); }
  function waUrl(p) { const i = phoneInfo(p); const n = i && i.intl ? i.intl : westernDigits(p).replace(/\D/g, ''); return 'https://wa.me/' + n; }
  function openUrl(u) { if (nat('openUrl')) NB.openUrl(u); else window.open(u, '_blank'); }

  /* ---------- sha256 ---------- */
  function sha256(str) {
    function rr(v, a) { return (v >>> a) | (v << (32 - a)); }
    const K = [], Hh = []; let pc = 0;
    for (let c = 2; pc < 64; c++) { let p = true; for (let d = 2; d * d <= c; d++) if (c % d === 0) { p = false; break; } if (p) { if (pc < 8) Hh[pc] = (Math.pow(c, .5) * 4294967296) | 0; K[pc++] = (Math.pow(c, 1 / 3) * 4294967296) | 0; } }
    const bytes = unescape(encodeURIComponent(str)); const words = []; const bl = bytes.length * 8;
    let m = bytes + '\x80'; while (m.length % 64 - 56) m += '\x00';
    for (let i = 0; i < m.length; i++) words[i >> 2] |= m.charCodeAt(i) << ((3 - i) % 4) * 8;
    words[words.length] = (bl / 4294967296) | 0; words[words.length] = bl;
    let H = Hh.slice(0);
    for (let j = 0; j < words.length;) {
      const w = words.slice(j, j += 16); const old = H.slice(0);
      for (let i = 0; i < 64; i++) {
        const w15 = w[i - 15], w2 = w[i - 2]; const a = H[0], e = H[4];
        const t1 = H[7] + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & H[5]) ^ (~e & H[6])) + K[i] + (w[i] = i < 16 ? w[i] : (w[i - 16] + (rr(w15, 7) ^ rr(w15, 18) ^ (w15 >>> 3)) + w[i - 7] + (rr(w2, 17) ^ rr(w2, 19) ^ (w2 >>> 10))) | 0);
        const t2 = (rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & H[1]) ^ (a & H[2]) ^ (H[1] & H[2]));
        H = [(t1 + t2) | 0].concat(H); H[4] = (H[4] + t1) | 0; H.length = 8;
      }
      for (let i = 0; i < 8; i++) H[i] = (H[i] + old[i]) | 0;
    }
    let r = ''; for (let i = 0; i < 8; i++) for (let j = 3; j + 1; j--) { const b = (H[i] >> (j * 8)) & 255; r += (b < 16 ? '0' : '') + b.toString(16); }
    return r;
  }

  /* ---------- data helpers ---------- */
  const evById = function (id) { return S.events.find(function (e) { return e.id === id; }); };
  const curEvent = function () { return evById(S.sel) || S.events[0] || null; };
  const entriesOf = function (eid) { return S.entries.filter(function (x) { return x.eventId === eid; }); };
  const expensesOf = function (eid) { return S.expenses.filter(function (x) { return x.eventId === eid; }); };
  function stats(eid) {
    const list = entriesOf(eid); const by = {}; METHODS.forEach(function (m) { by[m] = { sum: 0, n: 0 }; });
    let total = 0; const guests = {};
    list.forEach(function (x) {
      const v = x.method === 'gift' ? 0 : (+x.amount || 0);
      total += v; by[x.method] = by[x.method] || { sum: 0, n: 0 }; by[x.method].sum += (x.method === 'gift' ? (+x.amount || 0) : v); by[x.method].n++;
      guests[pkey(x.name)] = 1;
    });
    const cashN = list.filter(function (x) { return x.method !== 'gift'; }).length;
    const exp = expensesOf(eid).reduce(function (a, x) { return a + (+x.amount || 0); }, 0);
    return { total: total, guests: Object.keys(guests).length, by: by, n: list.length, avg: cashN ? total / cashN : 0, cashN: cashN, exp: exp, net: total - exp };
  }
  function relLabel(v) { return window.REL ? REL.label(v, L()) : (v || ''); }
  function relChip(v) { return v ? '<span class="rel-chip">' + esc(relLabel(v)) + '</span>' : ''; }
  function relSearch(v) { return window.REL ? REL.searchText(v) : (v || ''); }
  function people() {
    const map = {};
    function g(name) { const k = pkey(name); if (!k) return null; if (!map[k]) map[k] = { key: k, name: String(name).trim(), rec: 0, give: 0, n: 0, phone: '', addr: '', last: 0 }; return map[k]; }
    S.entries.forEach(function (x) {
      const p = g(x.name); if (!p) return; p.rec += x.method === 'gift' ? 0 : (+x.amount || 0); p.n++;
      if ((x.created || 0) >= p.last) { p.last = x.created || 0; if (x.rel) p.rel = x.rel; if (x.phone) p.phone = x.phone; if (addrStr(x.addr)) p.addr = addrStr(x.addr); }
      else { if (!p.phone && x.phone) p.phone = x.phone; if (!p.addr && addrStr(x.addr)) p.addr = addrStr(x.addr); }
    });
    S.given.forEach(function (x) { const p = g(x.name); if (!p) return; p.give += x.method === 'gift' ? 0 : (+x.amount || 0); p.n++; });
    return Object.values(map).sort(function (a, b) { return a.name.localeCompare(b.name); });
  }
  function matchQ(q, parts) { if (!q) return true; const qd = westernDigits(q).replace(/[\s\-]/g, ''); return parts.some(function (p) { const s = pkey(p); return s.indexOf(q) >= 0 || (qd.length >= 3 && /^\+?\d+$/.test(qd) && westernDigits(s).replace(/[\s\-]/g, '').indexOf(qd) >= 0); }); }
  function dueOf(r) { return new Date((r.date || todayISO()) + 'T' + (r.time || '09:00') + ':00').getTime(); }
  function remState(r) { if (r.done) return 'done'; return dueOf(r) < Date.now() ? 'overdue' : 'upcoming'; }
  function remDueCount() { const end = new Date(); end.setHours(23, 59, 59, 999); return S.reminders.filter(function (r) { return !r.done && dueOf(r) <= end.getTime(); }).length; }
  function syncReminders() {
    if (!nat('syncReminders')) return;
    const list = (H('allReminders') || S.reminders).filter(function (r) { return !r.done && dueOf(r) > Date.now(); }).map(function (r) {
      return { id: r.id, at: dueOf(r), title: r.kind === 'task' ? t('taskNotifTitle') : t('notifTitle'), body: (r.kind === 'task' ? r.name : t('remFor', { name: r.name })) + (r.note ? ' — ' + r.note : '') };
    });
    try { NB.syncReminders(JSON.stringify(list)); } catch (e) {}
  }

  /* ---------- theme ---------- */
  function sysDark() {
    if (nat('isSystemDark')) { try { return !!NB.isSystemDark(); } catch (e) {} }
    return !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  }
  function applyTheme() {
    const m = S.settings.theme || 'system';
    const dark = m === 'dark' || (m === 'system' && sysDark());
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    const meta = document.querySelector('meta[name=theme-color]'); const c = dark ? '#151113' : '#FBF7F7';
    if (meta) meta.setAttribute('content', c);
    if (nat('setBars')) { try { NB.setBars(c, !dark); } catch (e) {} }
    H('applyLook', S.settings, dark);
  }
  window.__sysTheme = function () { applyTheme(); };
  if (window.matchMedia) { try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme); } catch (e) {} }

  /* ---------- UI primitives ---------- */
  function toast(m) {
    const d = document.createElement('div'); d.className = 'toast'; d.textContent = m; document.body.appendChild(d);
    setTimeout(function () { d.style.transition = 'opacity .3s'; d.style.opacity = 0; setTimeout(function () { d.remove(); }, 300); }, 1900);
  }
  let snackT = null;
  function snackbar(msg, undoFn) {
    const old = document.getElementById('snack'); if (old) old.remove(); clearTimeout(snackT);
    const d = document.createElement('div'); d.className = 'snack'; d.id = 'snack';
    d.innerHTML = '<span>' + esc(msg) + '</span>' + (undoFn ? '<button>' + ic('undo') + esc(t('undo')) + '</button>' : '') + '<i class="snack-bar"></i>';
    document.body.appendChild(d);
    if (undoFn) d.querySelector('button').onclick = function () { clearTimeout(snackT); d.remove(); undoFn(); toast(t('restored')); };
    snackT = setTimeout(function () { d.classList.add('out'); setTimeout(function () { d.remove(); }, 260); }, 5000);
  }
  function openSheet(html, bind, onClose) {
    closeSheet(true);
    const s = document.createElement('div'); s.className = 'scrim'; s.id = 'scrim';
    s.innerHTML = '<div class="sheet" role="dialog"><div class="grab"></div>' + html + '</div>';
    s.addEventListener('click', function (e) { if (e.target === s) closeSheet(); });
    document.body.appendChild(s); sheetOpen = { onClose: onClose };
    if (bind) bind(s.querySelector('.sheet'));
  }
  function closeSheet(silent) {
    const s = document.getElementById('scrim'); if (s) s.remove();
    const o = sheetOpen; sheetOpen = null; if (!silent && o && o.onClose) o.onClose();
  }
  function confirmBox(msg, yesLabel, onYes) {
    openSheet('<h2 style="font-size:17px;line-height:1.5">' + esc(msg) + '</h2><div class="btn-row"><button class="btn ghost" data-x="no">' + t('cancel') + '</button><button class="btn" data-x="yes">' + esc(yesLabel || t('done')) + '</button></div>', function (sh) {
      sh.querySelector('[data-x=no]').onclick = function () { closeSheet(); };
      sh.querySelector('[data-x=yes]').onclick = function () { closeSheet(); onYes(); };
    });
  }

  /* ---------- routing ---------- */
  const TABS = ['home', 'events', 'groups', 'settings'];
  function go(name, p, replace) { if (replace) stack.pop(); stack.push({ name: name, p: p || {} }); navDir = 'fwd'; render(); window.scrollTo(0, 0); }
  function tab(name) { stack = [{ name: name, p: {} }]; navDir = 'tab'; render(); window.scrollTo(0, 0); }
  function back() {
    if (sheetOpen) { closeSheet(); return true; }
    if (pv) { closeViewer(); return true; }
    const cur = stack[stack.length - 1];
    if (cur && ((cur.name === 'lock' && cur.p.mode !== 'set') || (cur.name === 'onb' && !S.settings.onboarded) || cur.name === 'lang')) return false;
    if (stack.length > 1) { stack.pop(); navDir = 'back'; render(); return true; }
    if (cur && cur.name !== 'home') { tab('home'); return true; }
    return false;
  }
  window.appBack = back;

  function applyLang() {
    document.documentElement.lang = L();
    document.documentElement.dir = L() === 'ar' ? 'rtl' : 'ltr';
    if (!document.documentElement.classList.contains('pf-web')) document.title = t('appName');   // v2.4: the web app keeps its SEO title
  }

  function navHTML(active) {
    function b(n, icon, lbl) { return '<button class="' + (active === n ? 'on' : '') + '" data-act="tab" data-v="' + n + '">' + ic(active === n && n === 'home' ? 'homeFill' : icon) + '<span>' + t(lbl) + '</span></button>'; }
    return '<nav class="nav">' + b('home', 'home', 'home') + b('events', 'cal', 'events') +
      '<button class="plus" data-act="newEntry" aria-label="add">' + ic('plus') + '</button>' +
      b('groups', 'group', 'groups') + b('settings', 'gear', 'settings') + '</nav>';
  }

  let onbTimer = null;
  function render() {
    applyLang();
    closeSheet(true);
    clearTimeout(onbTimer);
    document.querySelectorAll('.confetti').forEach(function (c) { c.remove(); });
    const r = stack[stack.length - 1] || { name: 'home', p: {} };
    const V = VIEWS[r.name] || VIEWS.home;
    const out = V(r.p);
    $app.className = 'nv-' + navDir;
    $app.innerHTML = out.html + (r.name === 'home' && S.events.length ? '<button class="ai-fab" data-act="ai" aria-label="' + esc(t('aiName')) + '">' + ic('sparkle') + '<span>AI</span></button>' : '') + (TABS.indexOf(r.name) >= 0 ? navHTML(r.name) : '');
    navDir = 'none';
    if (out.after) out.after();
  }

  /* ---------- views ---------- */
  const VIEWS = {};

  VIEWS.onb = function () {
    const slides = [
      { a: onbGift(sym()), t: 's1t', p: 's1p' }, { a: onbNotebook(money(5000)), t: 's2t', p: 's2p' },
      { a: onbCard(t('cardTitle')), t: 's3t', p: 's3p' }, { a: onbGroup(), t: 's4t', p: 's4p' }];
    const n = slides.length; const DUR = 5600;
    const bg = '<div class="onb-bg" aria-hidden="true"><div class="fd fd1">' + floralSVG('#E3A3AA') + '</div><div class="fd fd2">' + floralSVG('#E3A3AA') + '</div><div class="fd fd3">' + floralSVG('#C97B84') + '</div><div class="fd fd4">' + floralSVG('#E3A3AA') + '</div></div>';
    return {
      html: '<div class="onb">' + bg + '<div class="onb-top"><button class="onb-skip" data-act="onbDone">' + t('skip') + '</button></div>' +
        '<div class="slides" id="slides">' + slides.map(function (s, i) { return '<div class="slide" data-i="' + i + '"><div class="art">' + s.a + '</div><h1 class="tx">' + t(s.t) + '</h1><p class="tx">' + t(s.p) + '</p></div>'; }).join('') + '</div>' +
        '<div class="dots" id="dots">' + slides.map(function (_, i) { return '<i data-i="' + i + '"><b></b></i>'; }).join('') + '</div>' +
        '<button class="btn" id="onbNext">' + (ui.onbI === n - 1 ? t('continue') : t('next')) + '</button></div>',
      after: function () {
        const el = document.getElementById('slides'); const rtl = L() === 'ar'; const sgn = rtl ? 1 : -1;
        const slideEls = Array.prototype.slice.call(el.querySelectorAll('.slide'));
        const arts = slideEls.map(function (s) { return s.querySelector('.art'); });
        function paint(pos) {
          el.style.transform = 'translate3d(' + sgn * pos * 100 + '%,0,0)';
          arts.forEach(function (a, k) { const p = k - pos; a.style.transform = 'translate3d(' + ((rtl ? -1 : 1) * p * 42) + '%,0,0) scale(' + (1 - Math.min(1, Math.abs(p)) * 0.12) + ')'; a.style.opacity = String(1 - Math.min(1, Math.abs(p)) * 0.6); });
        }
        function schedule() {
          clearTimeout(onbTimer);
          if (RM || ui.onbI >= n - 1) return;
          onbTimer = setTimeout(function () { if (document.getElementById('slides') === el) setI(ui.onbI + 1); }, DUR);
        }
        function setI(i, anim) {
          ui.onbI = Math.max(0, Math.min(n - 1, i));
          el.classList.toggle('dragging', anim === false);
          paint(ui.onbI);
          slideEls.forEach(function (s, j) { s.classList.toggle('on', j === ui.onbI); });
          document.querySelectorAll('#dots i').forEach(function (d, j) {
            d.classList.remove('on', 'seen'); void d.offsetWidth;
            if (j === ui.onbI) d.classList.add('on'); else if (j < ui.onbI) d.classList.add('seen');
            d.classList.toggle('last', j === n - 1 && j === ui.onbI);
          });
          document.getElementById('onbNext').textContent = ui.onbI === n - 1 ? t('continue') : t('next');
          schedule();
        }
        el.style.setProperty('--dur', DUR + 'ms');
        setI(ui.onbI, false); requestAnimationFrame(function () { el.classList.remove('dragging'); });
        document.getElementById('onbNext').onclick = function () { if (ui.onbI === n - 1) ACT.onbDone(); else setI(ui.onbI + 1); };
        document.querySelectorAll('#dots i').forEach(function (d) { d.onclick = function () { setI(+d.dataset.i); }; });
        let x0 = null, dx = 0, W = el.clientWidth || 360, raf = 0;
        function start(x) { x0 = x; dx = 0; W = el.clientWidth || 360; el.classList.add('dragging'); clearTimeout(onbTimer); }
        function move(x) { if (x0 == null) return; dx = x - x0; cancelAnimationFrame(raf); raf = requestAnimationFrame(function () { paint(ui.onbI + (rtl ? 1 : -1) * dx / W * (ui.onbI === 0 && dx * (rtl ? -1 : 1) > 0 || ui.onbI === n - 1 && dx * (rtl ? -1 : 1) < 0 ? 0.35 : 1)); }); }
        function end() { if (x0 == null) return; cancelAnimationFrame(raf); el.classList.remove('dragging'); const th = 50; let i = ui.onbI; if (dx < -th) i += rtl ? -1 : 1; else if (dx > th) i += rtl ? 1 : -1; x0 = null; setI(i); }
        el.addEventListener('touchstart', function (e) { start(e.touches[0].clientX); }, { passive: true });
        el.addEventListener('touchmove', function (e) { move(e.touches[0].clientX); }, { passive: true });
        el.addEventListener('touchend', end);
        el.addEventListener('mousedown', function (e) { start(e.clientX); });
        el.addEventListener('mousemove', function (e) { if (x0 != null) move(e.clientX); });
        el.addEventListener('mouseup', end); el.addEventListener('mouseleave', end);
      }
    };
  };

  VIEWS.lang = function () {
    const opts = [['bn', 'বাংলা', 'Bangla', 'অ'], ['en', 'English', 'ইংরেজি', 'A'], ['ar', 'العربية', 'Arabic', 'ع']];
    return {
      html: '<div class="view no-nav" style="padding-top:60px"><div class="center" style="margin-bottom:26px"><div style="width:120px;margin:0 auto" class="floaty">' + giftSVG() + '</div><h1 class="big-t" style="margin:8px 0 4px">' + t('chooseLang') + '</h1><div class="muted">' + t('chooseLangSub') + '</div></div>' +
        '<div class="stagger">' + opts.map(function (o) { return '<button class="lang-opt ' + (L() === o[0] ? 'on' : '') + '" data-act="pickLang" data-v="' + o[0] + '"><div class="lg">' + o[3] + '</div><div style="flex:1"><b>' + o[1] + '</b><small>' + o[2] + '</small></div>' + (L() === o[0] ? '<span style="color:var(--rose)">' + ic('check') + '</span>' : '') + '</button>'; }).join('') + '</div>' +
        '<button class="btn mt" data-act="langDone">' + t('continue') + '</button></div>'
    };
  };

  VIEWS.lock = function (p) {
    const title = p.mode === 'set' ? (ui.pinFirst ? t('confirmPin') : t('setPin')) : t('enterPin');
    return {
      html: '<div class="pin"><div class="avatar" style="width:72px;height:72px">' + ic('lock') + '</div><h2>' + title + '</h2><div class="muted">' + t('appName') + '</div>' +
        '<div class="pin-dots" id="pinDots">' + [0, 1, 2, 3].map(function (i) { return '<i class="' + (ui.pinBuf.length > i ? 'on' : '') + '"></i>'; }).join('') + '</div>' +
        keypadHTML('pin') + (p.mode !== 'set' ? H('lockExtra') : '') + (p.mode === 'set' ? '<button class="btn ghost mt" style="max-width:320px" data-act="back">' + t('cancel') + '</button>' : '') + '</div>',
      after: function () { if (p.mode !== 'set') H('lockAfter'); }
    };
  };

  function keypadHTML(kind) {
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', kind === 'pin' ? '' : '00', '0', 'del'];
    return '<div class="keypad">' + keys.map(function (k) {
      if (k === '') return '<span></span>';
      return '<button class="key" data-act="' + (kind === 'pin' ? 'pinKey' : 'key') + '" data-v="' + k + '">' + (k === 'del' ? ic('backspace', 'flip') : dg(k)) + '</button>';
    }).join('') + '</div>';
  }

  function entryRow(x, showEvent) {
    const ev = evById(x.eventId);
    const sub = (x.rel ? relChip(x.rel) : '') + [x.note, t('m_' + x.method), showEvent && ev ? ev.name : fmtDate(x.date)].filter(Boolean).map(esc).join(' • ');
    const right = x.method === 'gift' ? '<span class="r-amt gift">' + ic('gift', '').replace('<svg', '<svg style="width:14px;height:14px;display:inline;vertical-align:-2px;margin-inline-end:4px"') + esc(x.item || t('m_gift')) + '</span>' : '<span class="r-amt">' + moneyH(x.amount) + '</span>';
    return '<button class="row" data-act="entrySheet" data-v="' + x.id + '"><div class="avatar">' + esc(initial(x.name)) + '</div><div class="r-main"><div class="r-t">' + esc(x.name) + '</div><div class="r-s">' + sub + '</div></div>' + right + '</button>';
  }

  function sparkVals(eid) {
    const l = entriesOf(eid).filter(function (x) { return x.method !== 'gift'; }).sort(function (a, b) { return a.created - b.created; });
    let c = 0; const v = l.map(function (x) { c += +x.amount || 0; return c; });
    return v.length > 24 ? v.filter(function (_, i) { return i % Math.ceil(v.length / 24) === 0 || i === v.length - 1; }) : v;
  }

  VIEWS.home = function () {
    const ev = curEvent();
    const chips = '<div class="chips">' + S.events.map(function (e) { return '<button class="chip ' + (ev && e.id === ev.id ? 'on' : '') + '" data-act="selEvent" data-v="' + e.id + '">' + esc(e.name) + '</button>'; }).join('') +
      '<button class="chip add" data-act="newEvent">' + ic('plus') + t('newEvent') + '</button></div>';
    const due = remDueCount();
    const top = '<div class="topbar"><div style="flex:1;min-width:0"><div class="greet">' + t('hello') + '</div><div class="greet-name">' + t('appName') + '</div>' + H('homeProfile') + '</div>' +
      '<button class="icon-btn" data-act="go" data-v="reminders" aria-label="reminders">' + ic('bell') + (due ? '<span class="badge num">' + dg(due) + '</span>' : '') + '</button>' +
      (ev ? '<button class="icon-btn" data-act="go" data-v="list" aria-label="search">' + ic('search') + '</button>' : '') + '</div>';
    if (!ev) {
      return {
        html: '<div class="view">' + top + '<div class="empty stagger"><div class="gift">' + giftSVG() + '</div><h2>' + t('emptyTitle') + '</h2><p>' + t('emptyText') + '</p>' +
          '<button class="btn" data-act="newEvent">' + ic('plus') + t('createEvent') + '</button><div style="height:12px"></div><button class="btn soft" data-act="demo">' + ic('play') + t('demo') + '</button></div></div>'
      };
    }
    const st = stats(ev.id);
    const amtStr = money(st.total); const cls = amtStr.length > 14 ? 'xs' : amtStr.length > 11 ? 'sm' : '';
    const recent = entriesOf(ev.id).slice().sort(function (a, b) { return b.created - a.created; }).slice(0, 5);
    const mt = METHODS.map(function (m) {
      const b = st.by[m];
      const val = m === 'gift' ? t('itemsN', { n: dg(b.n) }) : money(b.sum);
      return '<button class="mtile ' + (m === 'gift' ? 'wide' : '') + '" data-act="listMethod" data-v="' + m + '">' + ic(METHOD_ICON[m]) + '<div class="m-n">' + t('m_' + m) + '</div><div class="m-v"><span class="num">' + val + '</span></div></button>';
    }).join('');
    const sv = sparkVals(ev.id);
    const html = '<div class="view">' + top + chips +
      '<div class="stagger"><div class="hero"><div class="floral2">' + floralSVG('#fff') + '</div><div class="floral">' + floralSVG('#fff') + '</div>' +
      '<div class="hero-label">' + esc(ev.name) + '</div><div class="hero-amt ' + cls + '"><span class="num" id="heroAmt">' + amtStr + '</span></div><div class="hero-label">' + t('totalAmount') + '</div>' +
      (sv.length > 1 ? '<div class="hero-spark">' + Charts.spark(sv, '#fff') + '</div>' : '') +
      '<div class="hero-meta"><span class="hero-pill">' + t('t_' + (ev.type || 'other')) + '</span>' + (ev.date ? '<span class="hero-pill">' + fmtDateX(ev.date) + '</span>' : '') + '</div></div>' +
      H('homeExtra', ev) + '<div class="tiles"><div class="tile center">' + ic('user', 't-ic') + '<div class="t-big num">' + dg(st.guests) + '</div><div class="t-lbl">' + t('guests') + '</div></div>' +
      '<div class="tile center">' + ic('coins', 't-ic') + '<div class="t-big num" style="font-size:' + (money(st.avg).length > 9 ? 22 : 28) + 'px">' + money(st.avg) + '</div><div class="t-lbl">' + t('avgGift') + '</div></div></div>' +
      '<div class="qa"><button data-act="stats" data-v="' + ev.id + '">' + ic('chart') + '<span>' + t('stats') + '</span></button><button data-act="expenses" data-v="' + ev.id + '">' + ic('wallet') + '<span>' + t('expenses') + '</span></button><button data-act="pdf" data-v="' + ev.id + '">' + ic('pdf') + '<span>PDF</span></button></div>' +
      (due ? '<button class="rem-banner" data-act="go" data-v="reminders">' + ic('bell') + '<span>' + t('remindersDue', { n: dg(due) }) + '</span>' + ic('chev', 'flip') + '</button>' : '') +
      '<div class="sec-h"><h3>' + t('byMethod') + '</h3></div><div class="mgrid">' + mt + '</div>' +
      '<div class="sec-h"><h3>' + t('recent') + '</h3>' + (recent.length ? '<button class="link" data-act="go" data-v="list">' + t('seeAll') + '</button>' : '') + '</div>' +
      (recent.length ? '<div class="card rows-anim">' + recent.map(function (x) { return entryRow(x); }).join('') + '</div>'
        : '<div class="card center" style="padding:26px 16px"><div style="width:90px;margin:0 auto">' + giftSVG() + '</div><b>' + t('noEntries') + '</b><div class="muted">' + t('noEntriesSub') + '</div></div>') +
      '</div></div>';
    return {
      html: html,
      after: function () {
        const prev = ui.lastTotal[ev.id]; ui.lastTotal[ev.id] = st.total;
        if (prev === st.total || RM) return;
        const el = document.getElementById('heroAmt'); const from = prev || 0; const t0 = performance.now(); const D = 700;
        (function step(now) { const k = Math.min(1, (now - t0) / D); const e = 1 - Math.pow(1 - k, 3); if (el) el.textContent = money(from + (st.total - from) * e); if (k < 1) requestAnimationFrame(step); })(t0);
      }
    };
  };

  VIEWS.list = function () {
    const ev = curEvent(); if (!ev) return VIEWS.home();
    const mchips = ['all'].concat(METHODS).map(function (m) { return '<button class="chip ' + (ui.listM === m ? 'on' : '') + '" data-act="listM" data-v="' + m + '">' + (m === 'all' ? t('all') : t('m_' + m)) + '</button>'; }).join('');
    const sorts = [['date', 'sortDate'], ['dateOld', 'sortDateOld'], ['amt', 'sortAmt'], ['amtLow', 'sortAmtLow'], ['name', 'sortName']];
    return {
      html: '<div class="view no-nav"><div class="topbar"><button class="icon-btn flip" data-act="back">' + ic('back') + '</button><div style="flex:1;min-width:0"><h1>' + t('allEntries') + '</h1><div class="sub">' + esc(ev.name) + '</div></div></div>' +
        '<div class="search">' + ic('search') + '<input class="input" id="q" placeholder="' + t('search') + '" value="' + esc(ui.listQ) + '"></div>' +
        '<div class="chips">' + mchips + '</div>' +
        '<div class="toolbar"><select id="sort">' + sorts.map(function (s) { return '<option value="' + s[0] + '"' + (ui.listSort === s[0] ? ' selected' : '') + '>' + t(s[1]) + '</option>'; }).join('') + '</select></div>' +
        '<div id="listBox" class="mt"></div></div>',
      after: function () {
        const box = document.getElementById('listBox'); let first = true;
        function draw() {
          const q = pkey(ui.listQ);
          let l = entriesOf(ev.id).filter(function (x) { return (ui.listM === 'all' || x.method === ui.listM) && matchQ(q, [x.name, x.note, x.phone, x.item, addrStr(x.addr), relSearch(x.rel)]); });
          const s = ui.listSort;
          l.sort(function (a, b) {
            if (s === 'amt') return (+b.amount || 0) - (+a.amount || 0);
            if (s === 'amtLow') return (+a.amount || 0) - (+b.amount || 0);
            if (s === 'name') return a.name.localeCompare(b.name);
            if (s === 'dateOld') return a.created - b.created;
            return b.created - a.created;
          });
          const tot = l.reduce(function (a, x) { return a + (x.method === 'gift' ? 0 : (+x.amount || 0)); }, 0);
          box.innerHTML = '<div class="sumbar"><span>' + t('shownN', { n: dg(l.length) }) + '</span><span>' + t('total') + ': <b>' + moneyH(tot) + '</b></span></div>' +
            (l.length ? '<div class="card' + (first ? ' rows-anim' : '') + '">' + l.map(function (x) { return entryRow(x); }).join('') + '</div>' : '<div class="card center muted" style="padding:30px">' + t('noMatch') + '</div>');
          first = false;
        }
        draw();
        document.getElementById('q').addEventListener('input', function (e) { ui.listQ = e.target.value; draw(); });
        document.getElementById('sort').addEventListener('change', function (e) { ui.listSort = e.target.value; draw(); });
      }
    };
  };

  VIEWS.events = function () {
    const seg = '<div class="seg"><button class="' + (ui.evTab === 'events' ? 'on' : '') + '" data-act="evTab" data-v="events">' + t('eventsTab') + '</button><button class="' + (ui.evTab === 'people' ? 'on' : '') + '" data-act="evTab" data-v="people">' + t('peopleTab') + '</button></div>';
    let body;
    if (ui.evTab === 'events') {
      body = S.events.length ? '<div class="stagger">' + S.events.map(function (e) {
        const st = stats(e.id);
        return '<button class="gcard" data-act="eventSheet" data-v="' + e.id + '"><div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start"><div style="min-width:0"><h4>' + esc(e.name) + (e.id === S.sel ? ' <span class="tag">✓</span>' : '') + '</h4><div class="g-s">' + t('t_' + (e.type || 'other')) + (e.date ? ' • ' + fmtDateX(e.date) : '') + (e.place ? ' • ' + esc(e.place) : '') + '</div></div>' +
          '<div style="text-align:end;flex:none"><div class="g-amt">' + moneyH(st.total) + '</div><div class="g-s">' + t('guestsN', { n: dg(st.guests) }) + '</div></div></div></button>';
      }).join('') + '</div>' : '<div class="empty"><div class="gift">' + giftSVG() + '</div><h2>' + t('emptyTitle') + '</h2><p>' + t('emptyText') + '</p><button class="btn soft" data-act="demo">' + t('demo') + '</button></div>';
      body = '<button class="btn mt" style="margin-bottom:14px" data-act="newEvent">' + ic('plus') + t('newEvent') + '</button>' + body;
    } else {
      body = '<div class="search">' + ic('search') + '<input class="input" id="pq" placeholder="' + t('search') + '" value="' + esc(ui.peopleQ) + '"></div><div id="pBox"></div>';
    }
    return {
      html: '<div class="view"><div class="topbar"><h1>' + t('events') + '</h1></div>' + seg + body + '</div>',
      after: function () {
        if (ui.evTab !== 'people') return;
        const box = document.getElementById('pBox'); let first = true;
        function draw() {
          const q = pkey(ui.peopleQ); const ps = people().filter(function (p) { return matchQ(q, [p.name, p.phone, p.addr, relSearch(p.rel)]); });
          box.innerHTML = ps.length ? '<div class="card' + (first ? ' rows-anim' : '') + '">' + ps.map(function (p) {
            return '<button class="row" data-act="person" data-v="' + esc(p.key) + '"><div class="avatar">' + esc(initial(p.name)) + '</div><div class="r-main"><div class="r-t">' + esc(p.name) + '</div><div class="r-s">' + (p.addr ? esc(p.addr) + ' • ' : '') + t('received') + ' ' + money(p.rec) + '</div></div>' + ic('chev', 'flip').replace('<svg', '<svg style="width:18px;height:18px;color:var(--ink3);flex:none"') + '</button>';
          }).join('') + '</div>' : '<div class="card center muted" style="padding:30px">' + t('noPeople') + '</div>';
          first = false;
        }
        draw();
        document.getElementById('pq').addEventListener('input', function (e) { ui.peopleQ = e.target.value; draw(); });
      }
    };
  };

  function remRow(r) {
    const st = remState(r);
    return '<div class="row rem-row ' + st + '"><button class="rem-chk ' + (r.done ? 'on' : '') + '" data-act="remToggle" data-v="' + r.id + '" aria-label="done">' + ic('check') + '</button>' +
      '<button class="r-main" style="text-align:start" data-act="remEdit" data-v="' + r.id + '"><div class="r-t">' + esc(r.kind === 'task' ? r.name : t('remFor', { name: r.name })) + '</div><div class="r-s">' + (r.note ? esc(r.note) + ' • ' : '') + '<span class="rem-when">' + ic('clock').replace('<svg', '<svg style="width:13px;height:13px;display:inline;vertical-align:-2px"') + ' ' + fmtDate(r.date) + ', ' + timeStr(dueOf(r)) + '</span></div></button>' +
      (st === 'overdue' ? '<span class="pill-warn">' + t('overdue') + '</span>' : '') + '</div>';
  }

  VIEWS.person = function (p) {
    const k = p.key; const rec = S.entries.filter(function (x) { return pkey(x.name) === k; }).sort(function (a, b) { return b.created - a.created; });
    const giv = S.given.filter(function (x) { return pkey(x.name) === k; }).sort(function (a, b) { return (b.date || '').localeCompare(a.date || ''); });
    const name = (rec[0] || giv[0] || { name: k }).name; const phone = (rec.find(function (x) { return x.phone; }) || {}).phone;
    const ax = rec.find(function (x) { return addrStr(x.addr); }); const addr = ax ? addrOf(ax) : null;
    const rs = rec.reduce(function (a, x) { return a + (x.method === 'gift' ? 0 : +x.amount || 0); }, 0);
    const gs = giv.reduce(function (a, x) { return a + (x.method === 'gift' ? 0 : +x.amount || 0); }, 0);
    const rems = S.reminders.filter(function (r) { return pkey(r.name) === k; }).sort(function (a, b) { return dueOf(a) - dueOf(b); });
    const pi = phone ? phoneInfo(phone) : null; const prel = (rec.find(function (x) { return x.rel; }) || {}).rel;
    return {
      html: '<div class="view no-nav"><div class="topbar"><button class="icon-btn flip" data-act="back">' + ic('back') + '</button><h1>' + t('personHistory') + '</h1></div>' +
        '<div class="person-hero"><div class="avatar">' + esc(initial(name)) + '</div><h2>' + esc(name) + '</h2>' + (prel ? '<div class="p-rel">' + relChip(prel) + '</div>' : '') +
        (phone ? '<button class="phone-pill" data-act="call" data-v="' + esc(phone) + '">' + ic('phone') + '<span class="num">' + esc(phone) + '</span>' + (pi && pi.kind.length === 2 ? '<small>' + pi.kind + '</small>' : '') + '</button>' +
          '<div class="contact-acts"><button class="c-act" data-act="call" data-v="' + esc(phone) + '">' + ic('phone') + '<span>' + t('call') + '</span></button><button class="c-act wa" data-act="wa" data-v="' + esc(phone) + '">' + ic('wa') + '<span>' + t('whatsapp') + '</span></button></div>' : '') + '</div>' +
        (addr ? '<div class="addr-card">' + ic('pin') + '<div><div class="muted">' + t('address') + '</div>' + (addr.area ? '<div class="a1">' + esc(addr.area).replace(/\n/g, '<br>') + '</div>' : '') + '<div class="a2">' + esc([addr.thana, addr.district].filter(Boolean).join(', ')) + '</div></div></div>' : '') +
        '<div class="two"><div class="tile center"><div class="t-lbl">' + t('received') + '</div><div class="t-big">' + moneyH(rs) + '</div></div><div class="tile white center"><div class="t-lbl">' + t('given') + '</div><div class="t-big">' + moneyH(gs) + '</div></div></div>' +
        H('personExtra', k, name) + '<div class="sec-h"><h3>' + t('reminders') + '</h3><button class="link" data-act="addReminder" data-v="' + esc(name) + '">+ ' + t('add') + '</button></div>' +
        (rems.length ? '<div class="card">' + rems.map(remRow).join('') + '</div>' : '<button class="btn soft" data-act="addReminder" data-v="' + esc(name) + '">' + ic('bell') + t('addReminder') + '</button>') +
        '<div class="sec-h"><h3>' + t('receivedFrom') + '</h3></div>' + (rec.length ? '<div class="card rows-anim">' + rec.map(function (x) { return entryRow(x, true); }).join('') + '</div>' : '<div class="muted center">—</div>') +
        '<div class="sec-h"><h3>' + t('givenTo') + '</h3></div>' +
        (giv.length ? '<div class="card">' + giv.map(function (x) {
          return '<button class="row" data-act="givenSheet" data-v="' + x.id + '"><div class="avatar outline">' + ic(METHOD_ICON[x.method] || 'gift').replace('<svg', '<svg style="width:20px;height:20px"') + '</div><div class="r-main"><div class="r-t">' + esc(x.occasion || t('m_' + x.method)) + '</div><div class="r-s">' + esc(t('m_' + x.method)) + (x.date ? ' • ' + fmtDate(x.date) : '') + '</div></div>' +
            (x.method === 'gift' ? '<span class="r-amt gift">' + esc(x.item || t('m_gift')) + '</span>' : '<span class="r-amt">' + moneyH(x.amount) + '</span>') + '</button>';
        }).join('') + '</div>' : '<div class="card center muted" style="padding:20px">' + t('returnHint') + '</div>') +
        '<button class="btn soft mt" data-act="addGiven" data-v="' + esc(name) + '">' + ic('plus') + t('addGiven') + '</button></div>'
    };
  };

  VIEWS.entry = function () {
    const d = ui.draft; const ev = evById(d.eventId);
    const isGift = d.method === 'gift';
    const amt = d.amount ? money(+d.amount) : money(0);
    const a = d.addr || (d.addr = { area: '', thana: '', district: '' });
    return {
      html: '<div class="view no-nav entry-v" style="padding-top:12px"><div class="entry-head"><button class="icon-btn flip" data-act="back">' + ic('back') + '</button>' +
        '<button class="ev-pill" data-act="pickEntryEvent">' + ic('cal').replace('<svg', '<svg style="width:16px;height:16px;flex:none"') + '<span>' + esc(ev ? ev.name : '—') + '</span>' + ic('down').replace('<svg', '<svg style="width:14px;height:14px;flex:none"') + '</button>' +
        '<button class="icon-btn mic-btn" data-act="voice" aria-label="' + t('voice') + '">' + ic('mic') + '</button></div>' +
        '<div class="amount-wrap"><div class="floral">' + floralSVG() + '</div><div class="amount-lbl">' + (isGift ? t('estValue') : t('amount')) + '</div>' +
        '<div class="amount ' + (amt.length > 11 ? 'sm' : '') + (d.amount ? '' : ' zero') + '" id="amt"><span class="num">' + amt + '</span><span class="caret"></span></div></div>' +
        '<div class="name-box"><input class="input" id="nm" autocomplete="off" placeholder="' + t('namePh') + '" value="' + esc(d.name) + '">' +
        '<button class="nb-btn c" data-act="pickContact" aria-label="' + t('fromContacts') + '" title="' + t('fromContacts') + '">' + ic('contact') + '</button>' +
        '<button class="nb-btn" data-act="toggleMore" aria-label="more">' + ic(d.showMore ? 'down' : 'phone') + '</button><div id="sug"></div></div>' +
        '<div id="dupw"></div>' +
        '<div class="rel-line"><button class="rel-pill' + (d.rel ? ' on' : '') + '" data-act="relPick" id="relPill">' + ic('user') + '<span>' + (d.rel ? esc(relLabel(d.rel)) : t('relation')) + '</span>' + ic('down') + '</button>' +
        (!d.showMore ? '<button class="more-link" data-act="toggleMore">' + ic('plus') + t('details') + '</button>' : '') + '</div>' +
        (d.showMore ? '<div class="details extra">' +
          '<div class="field"><span>' + ic('phone') + t('mobile') + '</span><div class="ph-row"><input class="input num-in" id="ph" type="tel" inputmode="tel" autocomplete="tel" placeholder="' + t('mobilePh') + '" value="' + esc(d.phone) + '">' +
          '<button class="ph-pick" data-act="pickContact" title="' + t('fromContacts') + '">' + ic('contact') + '<span>' + t('pickShort') + '</span></button></div><div id="phHint">' + phoneHint(d.phone) + '</div></div>' +
          '<div class="field"><span>' + ic('pin') + t('address') + '</span><textarea class="input addr" id="aA" rows="2" placeholder="' + t('addrArea') + ' — ' + t('addrAreaPh') + '">' + esc(a.area) + '</textarea>' +
          '<div class="inline2" style="margin-top:8px"><input class="input" id="aT" placeholder="' + t('addrThana') + '" value="' + esc(a.thana) + '"><input class="input" id="aD" placeholder="' + t('addrDistrict') + '" value="' + esc(a.district) + '"></div></div>' +
          '<label class="field"><span>' + ic('user') + t('relationNote') + '</span><input class="input" id="nt" placeholder="' + t('notePh') + '" value="' + esc(d.note) + '"></label></div>' : '') +
        (isGift ? '<div class="extra" style="margin-top:10px"><input class="input" id="it" placeholder="' + t('itemDesc') + ' — ' + t('itemDescPh') + '" value="' + esc(d.item) + '"></div>' : '') +
        H('entryExtra', d) + '<div class="mchips">' + METHODS.map(function (m) { return '<button class="chip ' + (d.method === m ? 'on' : '') + '" data-act="method" data-v="' + m + '">' + t('m_' + m) + '</button>'; }).join('') + '</div>' +
        keypadHTML('amt') + '<button class="btn mt" data-act="saveEntry">' + ic('check') + t('save') + '</button></div>',
      after: function () {
        const nm = document.getElementById('nm'); const sug = document.getElementById('sug');
        const onChip = document.querySelector('.mchips .chip.on'); if (onChip && onChip.scrollIntoView) onChip.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        function dupCheck() {
          const box = document.getElementById('dupw'); if (!box) return;
          const k = S.settings.dupWarn !== false && pkey(nm.value); const dup = k && S.entries.find(function (x) { return x.eventId === d.eventId && pkey(x.name) === k && x.id !== d.id; });
          box.innerHTML = dup ? '<div class="dup-warn">⚠ ' + t('dupInline') + ' — ' + (dup.method === 'gift' ? esc(dup.item) : moneyH(dup.amount)) + '</div>' : '';
        }
        function showSug() {
          const q = pkey(nm.value); if (!q) { sug.innerHTML = ''; return; }
          const ps = people().filter(function (p) { return p.key.indexOf(q) >= 0 && p.key !== q; }).slice(0, 4);
          sug.innerHTML = ps.length ? '<div class="suggest">' + ps.map(function (p) { return '<button data-name="' + esc(p.name) + '">' + '<span class="avatar" style="width:30px;height:30px;font-size:13px">' + esc(initial(p.name)) + '</span><span class="sg-t">' + esc(p.name) + (p.addr ? '<small>' + esc(p.addr) + '</small>' : '') + '</span><small class="num">' + esc(p.phone || '') + '</small></button>'; }).join('') + '</div>' : '';
          sug.querySelectorAll('button').forEach(function (b) {
            b.addEventListener('mousedown', function (e) { e.preventDefault(); });
            b.addEventListener('click', function () {
              const n = b.dataset.name; d.name = n; nm.value = n; sug.innerHTML = '';
              const last = S.entries.filter(function (x) { return pkey(x.name) === pkey(n); }).sort(function (x, y) { return x.created - y.created; }).pop();
              if (last) {
                if (!d.phone && last.phone) d.phone = last.phone; if (!d.note && last.note) d.note = last.note; if (!d.rel && last.rel) d.rel = last.rel;
                if (!addrStr(d.addr) && addrStr(last.addr)) d.addr = Object.assign({}, last.addr);
                if (d.phone || d.note || addrStr(d.addr)) { d.showMore = true; render(); return; }
                if (d.rel) { render(); return; }
              }
              dupCheck();
            });
          });
        }
        nm.addEventListener('input', function () { d.name = nm.value; showSug(); dupCheck(); });
        nm.addEventListener('blur', function () { setTimeout(function () { sug.innerHTML = ''; }, 150); });
        dupCheck();
        const ph = document.getElementById('ph'); if (ph) ph.addEventListener('input', function () { d.phone = ph.value; document.getElementById('phHint').innerHTML = phoneHint(ph.value); });
        const bindA = function (id, f) { const e = document.getElementById(id); if (e) e.addEventListener('input', function () { d.addr[f] = e.value; }); };
        bindA('aA', 'area'); bindA('aT', 'thana'); bindA('aD', 'district');
        const nt = document.getElementById('nt'); if (nt) nt.addEventListener('input', function () { d.note = nt.value; });
        const it = document.getElementById('it'); if (it) it.addEventListener('input', function () { d.item = it.value; });
      }
    };
  };
  function updateAmt() {
    const d = ui.draft; const el = document.getElementById('amt'); if (!el) return;
    const s = money(+d.amount || 0);
    el.className = 'amount ' + (s.length > 11 ? 'sm' : '') + (d.amount ? '' : ' zero');
    el.innerHTML = '<span class="num">' + s + '</span><span class="caret"></span>';
  }

  VIEWS.success = function (p) {
    const x = S.entries.find(function (e) { return e.id === p.id; }) || {};
    return {
      html: '<div class="view no-nav success"><div class="check"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></div>' +
        '<h1>' + t('saved') + '</h1><p>' + esc(t('savedSub', { name: x.name || '' })) + '</p><div class="s-amt">' + (x.method === 'gift' ? esc(x.item || t('m_gift')) : moneyH(x.amount)) + '</div>' +
        '<div class="stagger"><button class="btn" data-act="card" data-v="' + x.id + '">' + ic('card') + t('viewCard') + '</button><div style="height:12px"></div>' +
        '<button class="btn soft" data-act="newEntry">' + ic('plus') + t('addAnother') + '</button><div style="height:12px"></div>' +
        '<button class="btn ghost" data-act="tab" data-v="home">' + t('backHome') + '</button></div></div>',
      after: function () { if (!RM) confetti(); }
    };
  };
  function confetti() {
    const c = document.createElement('div'); c.className = 'confetti';
    const cols = ['#C97B84', '#E3A3AA', '#F7E4E6', '#FFD9A8', '#B0636D', '#F2C5C5'];
    for (let i = 0; i < 70; i++) {
      const s = document.createElement('i');
      s.style.left = Math.random() * 100 + '%'; s.style.background = cols[i % cols.length];
      s.style.animationDuration = (1.6 + Math.random() * 1.8) + 's'; s.style.animationDelay = Math.random() * .5 + 's';
      s.style.transform = 'rotate(' + Math.random() * 360 + 'deg)'; if (i % 3 === 0) { s.style.borderRadius = '50%'; s.style.width = s.style.height = '9px'; }
      c.appendChild(s);
    }
    document.body.appendChild(c); setTimeout(function () { c.remove(); }, 4200);
  }

  function cardOpts(x) {
    const ev = evById(x.eventId) || {};
    return {
      lang: L(), style: S.settings.cardStyle, t: { cardTitle: t('cardTitle') }, dear: t('cardDear', { name: x.name }),
      msg: t('cardMsg', { event: ev.name || '' }), event: ev.name || '', date: fmtDate(ev.date), host: ev.host || '', from: t('cardFrom')
    };
  }
  VIEWS.card = function (p) {
    const x = S.entries.find(function (e) { return e.id === p.id; });
    if (!x) return VIEWS.home();
    const styles = ['standard', 'floral', 'modern'];
    return {
      html: '<div class="view no-nav"><div class="topbar"><button class="icon-btn flip" data-act="back">' + ic('back') + '</button><h1>' + t('thankCard') + '</h1></div>' +
        '<div class="card-prev"><canvas id="cv" width="1080" height="1350"></canvas></div>' +
        '<div class="seg">' + styles.map(function (s) { return '<button class="' + (S.settings.cardStyle === s ? 'on' : '') + '" data-act="cardStyle" data-v="' + s + '">' + t('st_' + s) + '</button>'; }).join('') + '</div>' +
        '<div class="btn-row"><button class="btn" data-act="shareCard" data-v="' + x.id + '">' + ic('share') + t('share') + '</button><button class="btn ghost" data-act="saveCard" data-v="' + x.id + '">' + ic('download') + t('saveImg') + '</button></div></div>',
      after: function () { drawThankCard(document.getElementById('cv'), cardOpts(x)).then(function () { window.__cardReady = true; }); }
    };
  };

  VIEWS.groups = function () {
    const html = '<div class="view"><div class="topbar"><h1>' + t('groupsTitle') + '</h1><button class="icon-btn" data-act="newGroup">' + ic('plus') + '</button></div>' +
      (S.groups.length ? '<div class="stagger">' + S.groups.map(function (g) {
        const c = gStats(g);
        return '<button class="gcard" data-act="group" data-v="' + g.id + '"><h4>' + esc(g.name) + '</h4><div class="g-s">' + t('paidN', { a: dg(c.paidN), b: dg(g.members.length) }) + '</div>' +
          '<div class="prog"><i style="width:' + c.pct + '%"></i></div><div class="g-nums"><span><b>' + moneyH(c.sum) + '</b> ' + t('collected') + '</span><span>' + (g.target ? t('target') + ' ' + moneyH(g.target) : '') + '</span></div></button>';
      }).join('') + '</div>'
        : '<div class="empty"><div class="gift" style="width:190px">' + groupArt() + '</div><h2>' + t('noGroups') + '</h2><p>' + t('noGroupsSub') + '</p><button class="btn" data-act="newGroup">' + ic('plus') + t('newGroup') + '</button></div>') + '</div>';
    return { html: html };
  };
  function gStats(g) {
    const paid = g.members.filter(function (m) { return m.paid; });
    const sum = paid.reduce(function (a, m) { return a + (+m.amount || 0); }, 0);
    const pct = g.target ? Math.min(100, sum / g.target * 100) : (g.members.length ? paid.length / g.members.length * 100 : 0);
    return { paidN: paid.length, sum: sum, pct: Math.round(pct) };
  }
  VIEWS.group = function (p) {
    const g = S.groups.find(function (x) { return x.id === p.id; }); if (!g) return VIEWS.groups();
    const c = gStats(g);
    const fl = ui.gFilter;
    const ms = g.members.filter(function (m) { return fl === 'all' || (fl === 'paid' ? m.paid : !m.paid); });
    const unpaidN = g.members.length - c.paidN;
    return {
      html: '<div class="view no-nav"><div class="topbar"><button class="icon-btn flip" data-act="back">' + ic('back') + '</button><h1 style="font-size:19px">' + esc(g.name) + '</h1><button class="icon-btn" data-act="groupMenu" data-v="' + g.id + '">' + ic('more') + '</button></div>' +
        '<div class="hero" style="text-align:start"><div class="floral">' + floralSVG('#fff') + '</div><div class="hero-label">' + t('collected') + '</div><div class="hero-amt" style="font-size:38px"><span class="num">' + money(c.sum) + '</span></div>' +
        (g.target ? '<div class="hero-label">' + t('target') + ' ' + moneyH(g.target) + ' • ' + t('remaining') + ' ' + moneyH(Math.max(0, g.target - c.sum)) + '</div>' : '') +
        '<div class="prog" style="background:rgba(255,255,255,.3);position:relative"><i style="width:0;background:#fff" id="gp"></i></div><div class="hero-meta" style="justify-content:flex-start;margin-top:0"><span class="hero-pill">' + t('paidN', { a: dg(c.paidN), b: dg(g.members.length) }) + '</span><span class="hero-pill">' + dg(c.pct) + '%</span></div></div>' +
        '<div class="seg"><button class="' + (fl === 'all' ? 'on' : '') + '" data-act="gFilter" data-v="all">' + t('all') + ' ' + dg(g.members.length) + '</button><button class="' + (fl === 'unpaid' ? 'on' : '') + '" data-act="gFilter" data-v="unpaid">' + t('unpaid') + ' ' + dg(unpaidN) + '</button><button class="' + (fl === 'paid' ? 'on' : '') + '" data-act="gFilter" data-v="paid">' + t('paid') + ' ' + dg(c.paidN) + '</button></div>' +
        (ms.length ? '<div class="card">' + ms.map(function (m) {
          return '<div class="row"><button class="avatar" data-act="memberSheet" data-g="' + g.id + '" data-v="' + m.id + '">' + esc(initial(m.name)) + '</button><button class="r-main" style="text-align:start" data-act="memberSheet" data-g="' + g.id + '" data-v="' + m.id + '"><div class="r-t">' + esc(m.name) + '</div><div class="r-s">' + (m.amount ? moneyH(m.amount) : '—') + '</div></button>' +
            '<button class="paid-btn ' + (m.paid ? 'on' : '') + '" data-act="togglePaid" data-g="' + g.id + '" data-v="' + m.id + '">' + (m.paid ? '✓ ' + t('paid') : t('unpaid')) + '</button></div>';
        }).join('') + '</div>' : '<div class="card center muted" style="padding:24px">' + (fl === 'unpaid' && g.members.length ? t('allPaid') : '—') + '</div>') +
        '<div class="btn-row"><button class="btn soft" data-act="addMembers" data-v="' + g.id + '">' + ic('plus') + t('addMembers') + '</button></div>' +
        (unpaidN ? '<div class="btn-row"><button class="btn ghost" data-act="shareUnpaid" data-v="' + g.id + '">' + ic('share') + t('copyUnpaid') + '</button></div>' : '') + '</div>',
      after: function () { setTimeout(function () { const e = document.getElementById('gp'); if (e) e.style.width = c.pct + '%'; }, 60); }
    };
  };

  /* ----- stats / charts ----- */
  function relBreak(list) {
    const m = {}; list.forEach(function (x) { const k = x.rel || ''; if (!m[k]) m[k] = { k: k, sum: 0, n: 0 }; m[k].sum += x.method === 'gift' ? 0 : (+x.amount || 0); m[k].n++; });
    const named = Object.values(m).filter(function (r) { return r.k; }).sort(function (a, b) { return b.sum - a.sum || b.n - a.n; });
    const out = named.slice(0, 6); const rest = named.slice(6);
    if (rest.length) out.push({ k: '#others', sum: rest.reduce(function (a, r) { return a + r.sum; }, 0), n: rest.reduce(function (a, r) { return a + r.n; }, 0) });
    if (m['']) out.push({ k: '#none', sum: m[''].sum, n: m[''].n });
    return out;
  }
  function relCard(list) {
    const rows = relBreak(list); if (!rows.length || (rows.length === 1 && rows[0].k === '#none')) return '';
    const mx = Math.max.apply(null, rows.map(function (r) { return r.sum; }).concat([1]));
    return '<div class="card ch-card"><h3>' + t('byRelation') + '</h3>' + rows.map(function (r) {
      const lb = r.k === '#others' ? t('relOthers') : r.k === '#none' ? t('relNone') : relLabel(r.k);
      return '<div class="ge-row rel-row"><span>' + esc(lb) + ' <small class="num muted">· ' + dg(r.n) + '</small></span><div class="ge-bar"><i style="--w:' + (r.sum / mx * 100).toFixed(1) + '%"></i></div><b>' + moneyH(r.sum) + '</b></div>';
    }).join('') + '</div>';
  }
  VIEWS.stats = function (p) {
    const ev = evById(p.id) || curEvent(); if (!ev) return VIEWS.home();
    const st = stats(ev.id); const list = entriesOf(ev.id);
    const segs = MONEY_M.map(function (m) { return { m: m, v: st.by[m].sum, n: st.by[m].n, color: M_COLOR[m] }; });
    const legend = segs.map(function (s) {
      const pct = st.total ? Math.round(s.v / st.total * 100) : 0;
      return '<div class="lg-row"><i style="background:' + s.color + '"></i><div class="lg-m"><div class="lg-n">' + t('m_' + s.m) + ' <small class="num">· ' + dg(s.n) + '</small></div><div class="lg-s"><span class="lg-v">' + moneyH(s.v) + '</span><span class="lg-p num">' + dg(pct) + '%</span></div></div></div>';
    }).join('') + (st.by.gift.n ? '<div class="lg-row"><i style="background:' + M_COLOR.gift + '"></i><div class="lg-m"><div class="lg-n">' + t('m_gift') + '</div><div class="lg-s"><span class="lg-v">' + t('itemsN', { n: dg(st.by.gift.n) }) + '</span></div></div></div>' : '');
    const R = CURRENCIES[S.settings.currency].ranges; const cash = list.filter(function (x) { return x.method !== 'gift'; });
    const bins = [0, 0, 0, 0, 0]; cash.forEach(function (x) { const a = +x.amount || 0; let i = 0; while (i < 4 && a > R[i]) i++; bins[i]++; });
    const bl = ['≤' + shortMoney(R[0]), shortMoney(R[0] + 1).replace(/\.\d/, '') + '–' + shortMoney(R[1]), '–' + shortMoney(R[2]), '–' + shortMoney(R[3]), '>' + shortMoney(R[3])];
    const bars = Charts.bars(bins.map(function (b, i) { return { label: bl[i], v: b, vl: dg(b) }; }));
    // timeline
    const sorted = cash.slice().sort(function (a, b) { return a.created - b.created; });
    let tl = '';
    if (sorted.length >= 2) {
      const t0 = sorted[0].created, t1 = sorted[sorted.length - 1].created; const span = Math.max(1, t1 - t0); let c = 0;
      const pts = [{ x: 0, y: 0 }].concat(sorted.map(function (x) { c += +x.amount || 0; return { x: (x.created - t0) / span, y: c }; }));
      const sameDay = isoOf(new Date(t0)) === isoOf(new Date(t1));
      tl = Charts.timeline(pts, sameDay ? [timeStr(t0), timeStr(t1)] : [fmtDate(isoOf(new Date(t0))), fmtDate(isoOf(new Date(t1)))], money(c));
    }
    const maxGE = Math.max(st.total, st.exp, 1);
    return {
      html: '<div class="view no-nav stats-v"><div class="topbar"><button class="icon-btn flip" data-act="back">' + ic('back') + '</button><div style="flex:1;min-width:0"><h1>' + t('statsTitle') + '</h1><div class="sub">' + esc(ev.name) + '</div></div>' +
        '<button class="icon-btn" data-act="pdf" data-v="' + ev.id + '" aria-label="PDF">' + ic('pdf') + '</button></div>' +
        '<div class="stagger">' +
        '<div class="tiles four"><div class="tile"><div class="t-lbl">' + t('grandTotal') + '</div><div class="t-mid">' + moneyH(st.total) + '</div></div><div class="tile white"><div class="t-lbl">' + t('guests') + '</div><div class="t-mid num">' + dg(st.guests) + '</div></div>' +
        '<div class="tile white"><div class="t-lbl">' + t('avgGift') + '</div><div class="t-mid">' + moneyH(st.avg) + '</div></div><div class="tile white"><div class="t-lbl">' + t('entriesCount') + '</div><div class="t-mid num">' + dg(st.n) + '</div></div></div>' +
        (list.length ? '<div class="card ch-card"><h3>' + t('byMethod') + '</h3><div class="donut-wrap">' + Charts.donut(segs, esc(shortMoney(st.total)), esc(t('total'))) + '<div class="legend">' + legend + '</div></div></div>' +
          '<div class="card ch-card"><h3>' + t('byAmountRange') + '</h3>' + bars + '</div>' +
          relCard(list) +
          (tl ? '<div class="card ch-card"><h3>' + t('timeline') + ' <small class="muted">· ' + t('cumulative') + '</small></h3>' + tl + '</div>' : '')
          : '<div class="card center muted" style="padding:30px">' + t('noStats') + '</div>') +
        '<div class="card ch-card"><h3>' + t('giftsVsExp') + '</h3>' +
        '<div class="ge-row"><span>' + t('totalGifts') + '</span><div class="ge-bar"><i style="--w:' + (st.total / maxGE * 100).toFixed(1) + '%"></i></div><b>' + moneyH(st.total) + '</b></div>' +
        '<div class="ge-row exp"><span>' + t('totalExpenses') + '</span><div class="ge-bar"><i style="--w:' + (st.exp / maxGE * 100).toFixed(1) + '%"></i></div><b>' + moneyH(st.exp) + '</b></div>' +
        '<div class="net-line ' + (st.net >= 0 ? 'pos' : 'neg') + '"><span>' + t('net') + ' · ' + (st.net >= 0 ? t('surplus') : t('deficit')) + '</span><b>' + moneyH(st.net) + '</b></div>' +
        '<button class="btn soft sm2" data-act="expenses" data-v="' + ev.id + '">' + ic('wallet') + t('expenses') + '</button></div>' +
        '<button class="btn" data-act="pdf" data-v="' + ev.id + '">' + ic('download') + t('pdf') + '</button></div></div>'
    };
  };

  /* ----- expenses ----- */
  VIEWS.expenses = function (p) {
    const ev = evById(p.id) || curEvent(); if (!ev) return VIEWS.home();
    const st = stats(ev.id); const ex = expensesOf(ev.id).slice().sort(function (a, b) { return (b.date || '').localeCompare(a.date || '') || b.created - a.created; });
    const byCat = {}; ex.forEach(function (x) { byCat[x.category] = (byCat[x.category] || 0) + (+x.amount || 0); });
    const cats = Object.keys(byCat).sort(function (a, b) { return byCat[b] - byCat[a]; });
    const mx = Math.max.apply(null, cats.map(function (c) { return byCat[c]; }).concat([1]));
    return {
      html: '<div class="view no-nav"><div class="topbar"><button class="icon-btn flip" data-act="back">' + ic('back') + '</button><div style="flex:1;min-width:0"><h1>' + t('expenses') + '</h1><div class="sub">' + esc(ev.name) + '</div></div>' +
        '<button class="icon-btn" data-act="addExpense" data-v="' + ev.id + '">' + ic('plus') + '</button></div>' +
        '<div class="stagger"><div class="hero net-hero ' + (st.net >= 0 ? '' : 'deficit') + '"><div class="floral">' + floralSVG('#fff') + '</div><div class="hero-label">' + t('net') + ' · ' + (st.net >= 0 ? t('surplus') : t('deficit')) + '</div>' +
        '<div class="hero-amt sm"><span class="num">' + money(st.net) + '</span></div>' +
        '<div class="net-split"><div><small>' + t('totalGifts') + '</small><b>' + moneyH(st.total) + '</b></div><div><small>' + t('totalExpenses') + '</small><b>' + moneyH(st.exp) + '</b></div></div></div>' +
        (cats.length ? '<div class="sec-h"><h3>' + t('byCategory') + '</h3></div><div class="card ch-card">' + cats.map(function (c, i) {
          return '<div class="cat-row"><span>' + t('e_' + c) + '</span><div class="ge-bar"><i style="--w:' + (byCat[c] / mx * 100).toFixed(1) + '%;animation-delay:' + (i * 60) + 'ms"></i></div><b>' + moneyH(byCat[c]) + '</b></div>';
        }).join('') + '</div>' : '') +
        '<div class="sec-h"><h3>' + t('expenses') + '</h3></div>' +
        (ex.length ? '<div class="card rows-anim">' + ex.map(function (x) {
          return '<button class="row" data-act="editExpense" data-v="' + x.id + '"><div class="avatar outline">' + ic('receipt').replace('<svg', '<svg style="width:20px;height:20px"') + '</div><div class="r-main"><div class="r-t">' + t('e_' + x.category) + '</div><div class="r-s">' + [esc(x.note), fmtDate(x.date)].filter(Boolean).join(' • ') + '</div></div><span class="r-amt exp">' + moneyH(x.amount) + '</span></button>';
        }).join('') + '</div>' : '<div class="card center muted" style="padding:26px">' + t('noExpenses') + '</div>') +
        '<button class="btn mt" data-act="addExpense" data-v="' + ev.id + '">' + ic('plus') + t('addExpense') + '</button></div></div>'
    };
  };

  /* ----- reminders ----- */
  VIEWS.reminders = function () {
    const tabs = ['upcoming', 'overdue', 'done'];
    const cnt = {}; tabs.forEach(function (k) { cnt[k] = S.reminders.filter(function (r) { return remState(r) === k; }).length; });
    const l = S.reminders.filter(function (r) { return remState(r) === ui.remTab; }).sort(function (a, b) { return ui.remTab === 'done' ? dueOf(b) - dueOf(a) : dueOf(a) - dueOf(b); });
    return {
      html: '<div class="view no-nav"><div class="topbar"><button class="icon-btn flip" data-act="back">' + ic('back') + '</button><h1>' + t('reminders') + '</h1><button class="icon-btn" data-act="addReminder" data-v="">' + ic('plus') + '</button></div>' +
        '<div class="seg">' + tabs.map(function (k) { return '<button class="' + (ui.remTab === k ? 'on' : '') + (k === 'overdue' && cnt[k] ? ' warn' : '') + '" data-act="remTab" data-v="' + k + '">' + t(k === 'done' ? 'doneTab' : k) + ' <span class="num">' + dg(cnt[k]) + '</span></button>'; }).join('') + '</div>' +
        (l.length ? '<div class="card rows-anim">' + l.map(remRow).join('') + '</div>' : '<div class="empty"><div class="gift" style="width:130px">' + giftSVG() + '</div><p>' + t('noReminders') + '</p></div>') +
        '<button class="btn soft mt" data-act="addReminder" data-v="">' + ic('bell') + t('addReminder') + '</button></div>'
    };
  };

  /* ---------- settings (v2.5: grouped, collapsible sections + search) ---------- */
  function setSections() {
    const langName = { bn: 'বাংলা', en: 'English', ar: 'العربية' }[L()];
    const chev = ic('chev').replace('<svg', '<svg class="flip" style="width:18px;height:18px;color:var(--ink3);flex:none"');
    function row(act, icon, title, val, extra, sub) { return '<button class="set-row" data-act="' + act + '"><div class="s-ic">' + ic(icon) + '</div><div class="s-t">' + title + (sub ? '<div class="muted">' + sub + '</div>' : '') + '</div>' + (val != null ? '<div class="s-v">' + val + '</div>' : '') + (extra || '') + '</button>'; }
    const sw = function (on) { return '<span class="switch ' + (on ? 'on' : '') + '"></span>'; };
    function seg(act, cur, opts, cls) { return '<div class="seg theme-seg ' + (cls || '') + '">' + opts.map(function (o) { return '<button class="' + (String(cur) === String(o[0]) ? 'on' : '') + '" data-act="' + act + '" data-v="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>'; }
    function label(icon, title) { return '<div class="set-row"><div class="s-ic">' + ic(icon) + '</div><div class="s-t">' + title + '</div></div>'; }
    const st = S.settings; const th = st.theme || 'system'; const due = remDueCount();
    const ad = st.altDates || {};
    const extra = (window.__hooks && window.__hooks.settingsRows) ? window.__hooks.settingsRows({ row: row, sw: sw, seg: seg, label: label }) : {};
    const X = function (k) { return extra[k] || []; };
    // each item: [search keywords (all languages), html]
    const secs = [
      { id: 'profile', icon: 'user', title: t('secProfile'), items: X('profile').concat([
        ['currency টাকা কারেন্সি মুদ্রা عملة riyal', row('curSheet', 'coins', t('currency'), esc(sym() + ' ' + st.currency))]
      ]).concat(X('profile2')) },
      { id: 'look', icon: 'palette', title: t('secLook'), items: [
        ['language ভাষা لغة bangla english arabic', row('langSheet', 'globe', t('language'), langName)],
        ['theme dark mode থিম ডার্ক মোড রাত الوضع الداكن', label('moon', t('theme')) + seg('setTheme', th, ['system', 'light', 'dark'].map(function (k) { return [k, ic(k === 'light' ? 'sun' : k === 'dark' ? 'moon' : 'sliders') + t('th_' + k)]; }))],
        ['card style কার্ড স্টাইল ধন্যবাদ বطاقة thank you', label('card', t('cardStyleS')) + seg('cardStyleSet', st.cardStyle || 'standard', ['standard', 'floral', 'modern'].map(function (k) { return [k, t('st_' + k)]; }))]
      ].concat(X('look')).concat(L() === 'ar' ? [['arabic digits أرقام', row('toggleArDigits', 'sliders', t('arDigits'), null, sw(st.arDigits))]] : []) },
      { id: 'input', icon: 'pen', title: t('secInput'), items: [
        ['voice language ভয়েস ভাষা কণ্ঠ صوت mic মাইক', row('voiceLangSheet', 'mic', t('voiceLangS'), st.voiceLang && st.voiceLang !== 'auto' ? { bn: 'বাংলা', en: 'English', ar: 'العربية' }[st.voiceLang] : t('vlAuto'))],
        ['duplicate warning ডুপ্লিকেট সতর্কতা একই নাম تكرار', row('toggleDupWarn', 'info', t('dupWarnS'), null, sw(st.dupWarn !== false), t('dupWarnSub'))],
        ['default method ডিফল্ট মাধ্যম পদ্ধতি bkash cash নগদ طريقة', label('cash', t('defMethodS')) + seg('setDefMethod', st.defMethod || 'cash', METHODS.map(function (m) { return [m, t('m_' + m)]; }), 'wrap-seg')],
        ['recent relations সাম্প্রতিক সম্পর্ক clear القرابة', row('clearRecentRels', 'undo', t('clearRecentRels'))]
      ].concat(X('input')) },
      { id: 'notif', icon: 'bell', title: t('secNotif'), items: [
        ['reminders রিমাইন্ডার ফেরত উপহার تذكير', row('reminders', 'bell', t('reminders'), due ? '<span class="badge-s num">' + dg(due) + '</span>' : null)],
        ['notification permission নোটিফিকেশন অনুমতি إشعار', row('notifPerm', 'check', t('notifPermS'), null, null, t('notifPermSub'))]
      ].concat(X('notif')) },
      { id: 'reports', icon: 'pdf', title: t('secReports'), items: [
        ['pdf report রিপোর্ট হিসাব تقرير', row('pdfAny', 'pdf', t('pdfReport'))],
        ['pdf style print color সাদা কালো রঙিন প্রিন্ট طباعة', label('sliders', t('pdfStyle')) + seg('setPdfStyle', st.pdfStyle || 'print', ['print', 'color'].map(function (k) { return [k, t('ps_' + k)]; }), 'pdf-style-seg')],
        ['csv export এক্সপোর্ট', row('exportCsv', 'file', t('exportCsv'))]
      ].concat(X('reports')) },
      { id: 'security', icon: 'shield', title: t('security'), items: [
        ['pin lock পিন লক তালা قفل رمز', row('togglePin', 'lock', t('pinLock'), null, sw(!!st.pinHash))]
      ].concat(X('security')) },
      { id: 'backup', icon: 'archive', title: t('secBackup'), items: X('backup').concat([
        ['backup json ব্যাকআপ نسخ احتياطي', row('exportJson', 'download', t('exportJson'))],
        ['restore import রিস্টোর ফেরত আনা استعادة', row('importJson', 'upload', t('importJson'), null, null, t('importSub'))]
      ]).concat(X('backup2')).concat([
        ['demo ডেমো تجريبي', row('demo', 'play', t('demo'))],
        ['clear delete all মুছুন সব حذف', '<button class="set-row" data-act="clearData"><div class="s-ic danger-ic">' + ic('trash') + '</div><div class="s-t" style="color:#C0504D">' + t('clearData') + '</div></button>']
      ]) },
      { id: 'update', icon: 'refresh', title: t('updRow'), items: [
        ['update আপডেট নতুন ভার্শন تحديث version', '<button class="set-row" data-act="updates"><div class="s-ic">' + ic('download') + '</div><div class="s-t">' + t('updRow') + '<div class="muted" id="updRowSub">' + (window.UpoharUpdate ? esc(window.UpoharUpdate.rowText()) : '') + '</div></div><div class="s-v num">v' + dg(VERSION) + '</div></button>']
      ] },
      { id: 'ai', icon: 'sparkle', title: t('aiName'), items: [
        ['ai assistant এআই খাতা সহকারী مساعد', '<button class="set-row" data-act="ai"><div class="s-ic ai-ic">' + ic('sparkle') + '</div><div class="s-t">' + t('aiName') + '<div class="muted">' + t('aiSub') + '</div></div>' + chev + '</button>']
      ] },
      { id: 'help', icon: 'help', title: t('secHelp'), items: [
        ['intro tour পরিচিতি শুরু مقدمة', row('showIntro', 'play', t('showIntro'))],
        ['crash report ক্রাশ রিপোর্ট সমস্যা تعطل', row('crashReport', 'file', t('crashRow'))],
        ['developer ডেভেলপার sojib সজিব مطور', '<button class="set-row dev-row" data-act="dev"><img class="dev-mini" src="img/dev.webp" alt=""><div class="s-t">' + t('aboutDev') + '<div class="muted">' + t('devName') + ' · ' + t('devRole') + '</div></div>' + chev + '</button>'],
        ['version about ভার্শন সম্পর্কে إصدار', '<div class="set-row"><div class="s-ic">' + ic('info') + '</div><div class="s-t">' + t('appName') + '<div class="muted">' + t('offlineNote') + '</div></div><div class="s-v num">v' + dg(VERSION) + '</div></div>']
      ] }
    ];
    return secs;
  }
  VIEWS.settings = function () {
    const secs = setSections();
    const open = ui.setOpen || (ui.setOpen = {});
    const q = ui.setQ || '';
    function stripTags(h) { return h.replace(/<[^>]+>/g, ' '); }
    const nq = pkey(westernDigits(q));
    let hits = 0;
    const body = secs.map(function (sec) {
      let items = sec.items;
      if (nq) items = items.filter(function (it) { const hay = pkey(it[0] + ' ' + stripTags(it[1]) + ' ' + sec.title); return nq.split(' ').every(function (w) { return hay.indexOf(w) >= 0; }); });
      if (nq && !items.length) return '';
      hits += items.length;
      const isOpen = !!nq || !!open[sec.id];
      return '<section class="sg' + (isOpen ? ' open' : '') + '" data-sec="' + sec.id + '"><button class="sg-h" data-act="setSec" data-v="' + sec.id + '" aria-expanded="' + isOpen + '"><span class="s-ic">' + ic(sec.icon) + '</span><span class="sg-t">' + sec.title + '<small>' + dg(sec.items.length) + ' ' + t('itemsWord') + '</small></span>' + ic('down', 'sg-chev') + '</button>' +
        '<div class="sg-b set-group">' + items.map(function (it) { return it[1]; }).join('') + '</div></section>';
    }).join('');
    return {
      html: '<div class="view"><div class="topbar"><h1>' + t('settings') + '</h1></div>' +
        '<div class="search set-search">' + ic('search') + '<input class="input" id="setQ" placeholder="' + t('setSearchPh') + '" value="' + esc(q) + '" autocomplete="off">' + (q ? '<button class="icon-btn sq-x" data-act="setQClear" aria-label="clear">' + ic('close') + '</button>' : '') + '</div>' +
        '<div id="setBody">' + (nq && !hits ? '<div class="card center muted" style="padding:26px">' + t('noMatch') + '</div>' : body) + '</div>' +
        '<input type="file" id="importFile" accept=".json,.ukb,.xlsx,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" class="hide"></div>',
      after: function () {
        const qi = document.getElementById('setQ');
        if (ui.setQFocus) { qi.focus(); const n = qi.value.length; try { qi.setSelectionRange(n, n); } catch (e) {} ui.setQFocus = false; }
        qi.addEventListener('input', function () { ui.setQ = qi.value; ui.setQFocus = true; render(); });
        document.getElementById('importFile').addEventListener('change', function (e) {
          const f = e.target.files[0]; if (!f) return; e.target.value = '';
          if (window.__hooks && window.__hooks.importFile && window.__hooks.importFile(f)) return;
          const r = new FileReader();
          r.onload = function () { importJsonText(r.result); };
          r.readAsText(f);
        });
      }
    };
  };
  function importJsonText(txt, after) {
    let d; try { d = typeof txt === 'string' ? JSON.parse(txt) : txt; } catch (err) { d = null; }
    if (!d || d.v !== 1 || !Array.isArray(d.events) || !Array.isArray(d.entries)) { toast(t('badFile')); return; }
    confirmBox(t('confirmImport'), t('importJson'), function () {
      const keepPin = { pinHash: S.settings.pinHash, pinSalt: S.settings.pinSalt, bio: S.settings.bio };
      const photos = d.__photos; delete d.__photos;
      S = normalize(d); Object.assign(S.settings, keepPin, { onboarded: true }); save(); syncReminders(); applyTheme();
      if (photos) H('restorePhotos', photos);
      if (after) after(); toast(t('imported')); render();
    });
  }

  /* ---------- developer page (v2.1) ---------- */
  const DEV = { fb: 'https://www.facebook.com/hossain.sojibs', gh: 'https://github.com/sojibcreates-maker', support: 'https://www.supportkori.com/sojib', mail: 'sojib.hossain.career@gmail.com' };
  const BRAND = {
    fb: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M13.5 21v-7.4h2.5l.4-2.9h-2.9V8.9c0-.8.2-1.4 1.4-1.4h1.6V4.9c-.3 0-1.2-.1-2.3-.1-2.3 0-3.8 1.4-3.8 3.9v2.1H7.9v2.9h2.5V21z"/></svg>',
    gh: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2.5a9.5 9.5 0 0 0-3 18.5c.5.1.7-.2.7-.5v-1.7c-2.6.6-3.2-1.2-3.2-1.2-.4-1.1-1-1.4-1-1.4-.9-.6 0-.6 0-.6 1 .1 1.5 1 1.5 1 .9 1.5 2.3 1.1 2.9.8.1-.6.3-1.1.6-1.3-2.1-.2-4.3-1-4.3-4.7 0-1 .4-1.9 1-2.6-.1-.2-.4-1.2.1-2.5 0 0 .8-.3 2.6 1a9 9 0 0 1 4.8 0c1.8-1.2 2.6-1 2.6-1 .5 1.3.2 2.3.1 2.5.6.7 1 1.6 1 2.6 0 3.7-2.2 4.5-4.3 4.7.3.3.6.9.6 1.8v2.6c0 .3.2.6.7.5A9.5 9.5 0 0 0 12 2.5z"/></svg>'
  };
  VIEWS.dev = function () {
    function link(cls, icon, title, handle, url) {
      return '<button class="dev-link" data-act="openLink" data-v="' + esc(url) + '"><span class="dl-ic ' + cls + '">' + icon + '</span><span class="dl-t"><b>' + title + '</b><small dir="ltr">' + esc(handle) + '</small></span>' + ic('chev').replace('<svg', '<svg class="flip dl-go"') + '</button>';
    }
    return {
      html: '<div class="view no-nav dev-v"><div class="topbar"><button class="icon-btn flip" data-act="back">' + ic('back') + '</button><h1>' + t('devTitle') + '</h1></div>' +
        '<div class="dev-hero"><div class="dev-av"><i class="dev-glow"></i><div class="dev-ring"><img src="img/dev.webp" alt="' + esc(t('devName')) + '"></div></div>' +
        '<h2>' + t('devName') + '</h2><div class="dev-role">' + t('devRole') + '</div>' +
        '<div class="dev-loc"><span>' + ic('pin') + t('devLoc') + '</span><span class="dot">•</span><span>' + t('devFrom') + '</span></div></div>' +
        '<div class="dev-st">' +
        '<div class="card dev-bio"><p>' + t('devBio') + '</p></div>' +
        '<div class="dev-support"><p>' + ic('heart') + t('devSupportLine') + '</p><button class="dev-donate" data-act="openLink" data-v="' + DEV.support + '">' + ic('heart') + '<span>' + t('devSupport') + '</span></button></div>' +
        '<div class="sec-h"><h3>' + t('devLinks') + '</h3></div>' +
        link('fb', BRAND.fb, 'Facebook', 'hossain.sojibs', DEV.fb) +
        link('gh', BRAND.gh, 'GitHub', 'sojibcreates-maker', DEV.gh) +
        link('sp', ic('heart'), t('devSupport'), 'supportkori.com/sojib', DEV.support) +
        link('ml', ic('mail'), t('devContact'), DEV.mail, 'mailto:' + DEV.mail) +
        '<div class="sec-h"><h3>' + t('devAppInfo') + '</h3></div>' +
        '<div class="card dev-app"><div class="da-top"><span class="da-ic">' + ic('gift') + '</span><div><b>' + t('appName') + '</b><div class="muted num">' + t('devVersion', { v: dg(VERSION) }) + '</div></div></div>' +
        '<div class="da-off">' + ic('lock') + '<span>' + t('devOffline') + '</span></div>' +
        '<div class="btn-row"><button class="btn soft" data-act="shareApp">' + ic('share') + t('shareApp') + '</button><button class="btn soft" data-act="feedback">' + ic('mail') + t('sendFeedback') + '</button></div></div>' +
        '<div class="dev-foot" dir="ltr">Made with <span class="hrt">❤</span> in Doha by Sojib</div>' +
        '</div></div>'
    };
  };

  /* ---------- relation picker (v2.1) ---------- */
  function relPicker(cur, cb) {
    const custom = cur && !REL.by[cur] ? cur : '';
    openSheet('<h2>' + t('relPick') + '</h2><div class="search rel-search">' + ic('search') + '<input class="input" id="relQ" autocomplete="off" placeholder="' + t('relSearch') + '"></div><div id="relBox" class="rel-box"></div>', function (sh) {
      const box = sh.querySelector('#relBox'); const qi = sh.querySelector('#relQ');
      function chip(k) { return '<button class="chip rel-c' + (cur === k ? ' on' : '') + '" data-k="' + esc(k) + '">' + esc(relLabel(k)) + '</button>'; }
      function hit(k, q) { if (!q) return true; const o = REL.by[k]; return REL.norm([o.bn, o.en, o.ar, o.alias, k.replace(/_/g, ' ')].join(' ')).indexOf(q) >= 0; }
      function draw() {
        const q = REL.norm(qi.value); let html = ''; let any = false;
        if (custom && !q) html += '<div class="rel-g"><h4>' + t('relCustomTag') + '</h4><div class="rel-chips"><button class="chip rel-c on" data-k="' + esc(custom) + '">' + ic('edit') + esc(custom) + '</button></div></div>';
        let rr = (S.settings.recentRels || []).slice();
        if (!rr.length) S.entries.slice().sort(function (x, y) { return (y.created || 0) - (x.created || 0); }).forEach(function (x) { if (x.rel && REL.by[x.rel] && rr.indexOf(x.rel) < 0) rr.push(x.rel); });
        const rec = rr.slice(0, 8).filter(function (k) { return REL.by[k] && hit(k, q); });
        if (rec.length && !q) { html += '<div class="rel-g"><h4>' + ic('clock') + t('relRecent') + '</h4><div class="rel-chips">' + rec.map(chip).join('') + '</div></div>'; }
        REL.groups.forEach(function (g) {
          const ks = g.items.filter(function (k) { return hit(k, q); }); if (!ks.length) return; any = true;
          html += '<div class="rel-g"><h4>' + esc(g.label[L()]) + '</h4><div class="rel-chips">' + ks.map(chip).join('') + '</div></div>';
        });
        if (q && !any) html += '<div class="muted rel-nm">' + t('relNoMatch') + '</div>';
        html += '<div class="rel-g"><div class="rel-chips"><button class="chip rel-other" data-x="custom">' + ic('edit') + t('relCustom') + '</button>' + (cur ? '<button class="chip rel-clear" data-x="clear">' + ic('trash') + t('relClear') + '</button>' : '') + '</div>' +
          '<div class="rel-cin hide" id="relCin"><input class="input" id="relCv" placeholder="' + t('relCustomPh') + '" value="' + esc(custom || qi.value) + '"><button class="btn" id="relCok">' + ic('check') + t('done') + '</button></div></div>';
        box.innerHTML = html;
        box.querySelectorAll('[data-k]').forEach(function (b) { b.onclick = function () { closeSheet(); cb(b.dataset.k); }; });
        box.querySelector('[data-x=custom]').onclick = function () { const c = box.querySelector('#relCin'); c.classList.remove('hide'); const v = c.querySelector('input'); if (!v.value && qi.value) v.value = qi.value; v.focus(); };
        const cl = box.querySelector('[data-x=clear]'); if (cl) cl.onclick = function () { closeSheet(); cb(''); };
        box.querySelector('#relCok').onclick = function () { const v = box.querySelector('#relCv').value.trim(); if (!v) return; closeSheet(); cb(REL.exact(v) || v); };
      }
      qi.addEventListener('input', draw); draw();
    });
  }

  /* ---------- Khata AI (v2.1, fully on-device) ---------- */
  function inLang(l, fn) { const o = S.settings.lang; S.settings.lang = l || o; try { return fn(); } finally { S.settings.lang = o; } }
  function aiCtx() {
    return {
      S: S, appLang: L(), stats: stats, people: people, entriesOf: entriesOf, expensesOf: expensesOf, evById: evById, curEvent: curEvent, pkey: pkey,
      remState: remState, dueOf: dueOf, version: VERSION,
      money: function (n, l) { return inLang(l, function () { return money(n); }); },
      num: function (n, l) { return inLang(l, function () { return num(n); }); },
      dg: function (n, l) { return inLang(l, function () { return dg(n); }); },
      date: function (iso, l) { return inLang(l, function () { return fmtDate(iso); }); },
      dt: function (ts, l) { return inLang(l, function () { return fmtDT(ts); }); },
      t: function (k, l, v) { return inLang(l, function () { return t(k, v); }); },
      rel: function (k, l) { return window.REL ? REL.label(k, l) : k; },
      parseVoice: window.parseVoice
    };
  }
  window.__aiAsk = function (q) { return window.KhataAI ? KhataAI.ask(q, aiCtx()) : null; };
  function aiFmt(s) { return esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>'); }
  function aiMsgHTML(m, i) {
    if (m.who === 'me') return '<div class="ai-m me"><div class="bub">' + esc(m.text) + '</div></div>';
    return '<div class="ai-m bot"><span class="ai-av">' + ic('sparkle') + '</span><div class="ai-col"><div class="bub" dir="' + (m.lang === 'ar' ? 'rtl' : m.lang ? 'ltr' : 'auto') + '">' + aiFmt(m.text) + '</div>' +
      (m.chips && m.chips.length ? '<div class="ai-chips">' + m.chips.map(function (c, j) { return '<button class="chip ai-chip' + (c.act && c.act.type !== 'ask' ? ' act' : '') + '" data-mi="' + i + '" data-ci="' + j + '">' + (c.act && c.act.type !== 'ask' ? ic(c.icon || 'chev') : '') + esc(c.label) + '</button>'; }).join('') + '</div>' : '') + '</div></div>';
  }
  function aiStarters() {
    const ex = { bn: ['রাকিবের বিয়েতে মোট কত টাকা?', 'মামাদের কাছ থেকে কত পেয়েছি?', 'কিভাবে PDF ডাউনলোড করবো?', 'চাঁদায় কারা টাকা দেয়নি?'],
      en: ['How much did I get in total?', 'Who gave the most?', 'How do I make a backup?', 'Who hasn’t paid in the group?'],
      ar: ['كم المجموع في المناسبة؟', 'من أعطى أكثر؟', 'كيف أحفظ نسخة احتياطية؟', 'كيف أضيف إدخالًا؟'] }[L()];
    return ex.map(function (q) { return { label: q, act: { type: 'ask', q: q } }; });
  }
  VIEWS.ai = function () {
    if (!ui.ai) ui.ai = { msgs: [{ who: 'bot', text: t('aiHello'), chips: aiStarters() }] };
    return {
      html: '<div class="view no-nav ai-v"><div class="topbar ai-top"><button class="icon-btn flip" data-act="back">' + ic('back') + '</button><span class="ai-badge">' + ic('sparkle') + '</span><div style="flex:1;min-width:0"><h1>' + t('aiName') + '</h1><div class="sub">' + t('aiOffline') + '</div></div></div>' +
        '<div class="ai-list" id="aiList">' + ui.ai.msgs.map(aiMsgHTML).join('') + '</div>' +
        '<div class="ai-bar"><button class="ai-mic" id="aiMic" aria-label="' + t('voice') + '">' + ic('mic') + '</button><input class="input" id="aiIn" autocomplete="off" dir="auto" placeholder="' + t('aiPh') + '"><button class="ai-send" id="aiSend" aria-label="send">' + ic('send') + '</button></div></div>',
      after: function () {
        const list = document.getElementById('aiList'); const inp = document.getElementById('aiIn');
        function scroll() { window.scrollTo(0, document.body.scrollHeight); }
        function redraw(typing) { list.innerHTML = ui.ai.msgs.map(aiMsgHTML).join('') + (typing ? '<div class="ai-m bot"><span class="ai-av">' + ic('sparkle') + '</span><div class="bub typing"><i></i><i></i><i></i></div></div>' : ''); bindChips(); scroll(); }
        function send(q) {
          q = String(q || '').trim(); if (!q || ui.ai.busy) return; inp.value = '';
          ui.ai.msgs.push({ who: 'me', text: q }); ui.ai.busy = true; redraw(true);
          let r; try { r = window.__aiAsk(q); } catch (e) { r = null; }
          setTimeout(function () {
            ui.ai.busy = false; if (!document.getElementById('aiList')) return;
            ui.ai.msgs.push({ who: 'bot', text: r ? r.text : '…', chips: r ? r.chips : [], lang: r ? r.lang : null }); redraw(false);
          }, RM ? 60 : 520 + Math.min(500, q.length * 8));
        }
        ui.aiSend = send;
        function bindChips() {
          list.querySelectorAll('.ai-chip').forEach(function (b) {
            b.onclick = function () { const m = ui.ai.msgs[+b.dataset.mi]; const c = m && m.chips && m.chips[+b.dataset.ci]; if (c) aiDo(c.act, send); };
          });
        }
        bindChips(); scroll();
        document.getElementById('aiSend').onclick = function () { send(inp.value); };
        inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); send(inp.value); } });
        document.getElementById('aiMic').onclick = function () {
          const mic = document.getElementById('aiMic');
          if (nat('startVoice')) {
            mic.classList.add('on'); inp.placeholder = t('aiListening');
            window.onNativeVoice = function (arr) { mic.classList.remove('on'); inp.placeholder = t('aiPh'); window.onNativeVoice = null; if (arr && arr[0]) send(arr[0]); };
            NB.startVoice(voiceLangTag()); return;
          }
          const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
          if (SR) {
            try {
              const rc = new SR(); rc.lang = voiceLangTag(); mic.classList.add('on'); inp.placeholder = t('aiListening');
              rc.onresult = function (ev) { const tx = ev.results[0][0].transcript; inp.value = tx; };
              rc.onend = rc.onerror = function () { mic.classList.remove('on'); inp.placeholder = t('aiPh'); if (inp.value) send(inp.value); };
              rc.start(); return;
            } catch (e) { mic.classList.remove('on'); }
          }
          toast(t('voiceNoMic')); inp.focus();
        };
      }
    };
  };
  function aiDo(a, send) {
    if (!a) return;
    if (a.type === 'ask') { send(a.q); return; }
    if (a.type === 'go') { go(a.v, a.p || {}); return; }
    if (a.type === 'tab') { tab(a.v); return; }
    if (a.type === 'link') { openUrl(a.v); return; }
    if (a.type === 'pdf') { exportPdf(a.v); return; }
    if (a.type === 'act' && ACT[a.v]) { ACT[a.v]({ v: a.p }); return; }
    if (a.type === 'entry') {
      const ev = evById(a.d.eventId) || curEvent(); if (!ev) { toast(t('needEvent')); eventForm(); return; }
      ui.draft = Object.assign({ amount: '', name: '', phone: '', note: '', rel: '', method: 'cash', item: '', showMore: false, addr: { area: '', thana: '', district: '' } }, a.d, { eventId: ev.id });
      go('entry');
    }
  }

  /* ---------- sheets ---------- */
  function eventForm(e) {
    e = e || { type: 'wedding', date: todayISO() };
    let type = e.type || 'wedding';
    openSheet('<h2>' + (e.id ? t('editEvent') : t('newEvent')) + '</h2>' +
      '<label class="field"><span>' + t('evName') + '</span><input class="input" id="fN" placeholder="' + t('evNamePh') + '" value="' + esc(e.name || '') + '"></label>' +
      '<div class="field"><span>' + t('evType') + '</span><div class="chips" style="margin:0;padding:0 0 4px;flex-wrap:wrap">' + TYPES.map(function (ty) { return '<button class="chip ' + (ty === type ? 'on' : '') + '" data-ty="' + ty + '">' + t('t_' + ty) + '</button>'; }).join('') + '</div></div>' +
      '<div class="inline2"><label class="field"><span>' + t('evDate') + '</span><input class="input" type="date" id="fD" value="' + esc(e.date || '') + '"></label><label class="field"><span>' + t('evPlace') + '</span><input class="input" id="fP" placeholder="' + t('evPlacePh') + '" value="' + esc(e.place || '') + '"></label></div>' +
      '<label class="field"><span>' + t('evHost') + '</span><input class="input" id="fH" placeholder="' + t('evHostPh') + '" value="' + esc(e.host || '') + '"></label>' +
      '<div class="btn-row">' + (e.id ? '<button class="btn danger" id="fDel">' + ic('trash') + '</button>' : '<button class="btn ghost" id="fC">' + t('cancel') + '</button>') + '<button class="btn" id="fS" style="flex:2">' + t('save') + '</button></div>', function (sh) {
      sh.querySelectorAll('[data-ty]').forEach(function (b) { b.onclick = function () { type = b.dataset.ty; sh.querySelectorAll('[data-ty]').forEach(function (x) { x.classList.toggle('on', x === b); }); }; });
      if (sh.querySelector('#fC')) sh.querySelector('#fC').onclick = function () { closeSheet(); };
      if (sh.querySelector('#fDel')) sh.querySelector('#fDel').onclick = function () {
        confirmBox(t('confirmDelEvent'), t('delete'), function () {
          S.events = S.events.filter(function (x) { return x.id !== e.id; }); S.entries = S.entries.filter(function (x) { return x.eventId !== e.id; }); S.expenses = S.expenses.filter(function (x) { return x.eventId !== e.id; }); ['guests', 'budget', 'vendors', 'tasks'].forEach(function (k) { S[k] = S[k].filter(function (x) { return x.eventId !== e.id; }); });
          if (S.sel === e.id) S.sel = S.events[0] ? S.events[0].id : null; save(); toast(t('deleted')); tab('home');
        });
      };
      sh.querySelector('#fS').onclick = function () {
        const name = sh.querySelector('#fN').value.trim(); if (!name) { sh.querySelector('#fN').focus(); toast(t('needName')); return; }
        const o = { name: name, type: type, date: sh.querySelector('#fD').value, place: sh.querySelector('#fP').value.trim(), host: sh.querySelector('#fH').value.trim() };
        if (e.id) Object.assign(evById(e.id), o); else { o.id = uid(); o.created = Date.now(); S.events.push(o); S.sel = o.id; }
        save(); closeSheet(); toast(e.id ? t('updated') : t('saved')); render();
      };
    });
  }

  function givenForm(name, gv) {
    gv = gv || { method: 'cash', date: todayISO() };
    let method = gv.method;
    openSheet('<h2>' + t('addGiven') + '</h2><div class="muted" style="margin:-8px 0 12px">' + esc(name) + '</div>' +
      '<div class="chips" style="margin:0 0 10px;padding:0;flex-wrap:wrap">' + METHODS.map(function (m) { return '<button class="chip ' + (m === method ? 'on' : '') + '" data-m="' + m + '">' + t('m_' + m) + '</button>'; }).join('') + '</div>' +
      '<label class="field" id="gA"><span>' + t('amount') + ' (' + esc(sym()) + ')</span><input class="input num" inputmode="numeric" id="gAm" value="' + (gv.amount ? dg(gv.amount) : '') + '"></label>' +
      '<label class="field" id="gI"><span>' + t('itemDesc') + '</span><input class="input" id="gIt" placeholder="' + t('itemDescPh') + '" value="' + esc(gv.item || '') + '"></label>' +
      '<div class="inline2"><label class="field"><span>' + t('occasion') + '</span><input class="input" id="gO" placeholder="' + t('occasionPh') + '" value="' + esc(gv.occasion || '') + '"></label><label class="field"><span>' + t('date') + '</span><input class="input" type="date" id="gD" value="' + esc(gv.date || '') + '"></label></div>' +
      '<div class="btn-row">' + (gv.id ? '<button class="btn danger" id="gDel">' + ic('trash') + '</button>' : '') + '<button class="btn" id="gS" style="flex:2">' + t('save') + '</button></div>', function (sh) {
      function upd() { sh.querySelector('#gI').classList.toggle('hide', method !== 'gift'); sh.querySelector('#gA span').textContent = (method === 'gift' ? t('estValue') : t('amount')) + ' (' + sym() + ')'; }
      upd();
      sh.querySelectorAll('[data-m]').forEach(function (b) { b.onclick = function () { method = b.dataset.m; sh.querySelectorAll('[data-m]').forEach(function (x) { x.classList.toggle('on', x === b); }); upd(); }; });
      if (sh.querySelector('#gDel')) sh.querySelector('#gDel').onclick = function () {
        const idx = S.given.findIndex(function (x) { return x.id === gv.id; }); const old = S.given[idx];
        S.given.splice(idx, 1); save(); closeSheet(); render(); snackbar(t('deleted'), function () { S.given.splice(idx, 0, old); save(); render(); });
      };
      sh.querySelector('#gS').onclick = function () {
        const amount = +toWestern(sh.querySelector('#gAm').value) || 0; const item = sh.querySelector('#gIt').value.trim();
        if (method !== 'gift' && !amount) { toast(t('needAmount')); return; }
        if (method === 'gift' && !item) { toast(t('needItem')); return; }
        const o = { name: name, method: method, amount: amount, item: method === 'gift' ? item : '', occasion: sh.querySelector('#gO').value.trim(), date: sh.querySelector('#gD').value };
        if (gv.id) Object.assign(S.given.find(function (x) { return x.id === gv.id; }), o); else { o.id = uid(); o.created = Date.now(); S.given.push(o); }
        save(); closeSheet(); toast(t('saved')); render();
      };
    });
  }

  function groupForm(g) {
    g = g || {};
    openSheet('<h2>' + (g.id ? t('edit') : t('newGroup')) + '</h2>' +
      '<label class="field"><span>' + t('groupName') + '</span><input class="input" id="qN" placeholder="' + t('groupNamePh') + '" value="' + esc(g.name || '') + '"></label>' +
      '<div class="inline2"><label class="field"><span>' + t('target') + ' (' + esc(sym()) + ')</span><input class="input num" inputmode="numeric" id="qT" value="' + (g.target ? dg(g.target) : '') + '"></label><label class="field"><span>' + t('perHead') + '</span><input class="input num" inputmode="numeric" id="qP" value="' + (g.perHead ? dg(g.perHead) : '') + '"></label></div>' +
      (g.id ? '' : '<label class="field"><span>' + t('members') + '</span><textarea class="input" id="qM" placeholder="' + t('membersPh') + '"></textarea></label>') +
      '<div class="btn-row">' + (g.id ? '<button class="btn danger" id="qDel">' + ic('trash') + '</button>' : '') + '<button class="btn" id="qS" style="flex:2">' + t('save') + '</button></div>', function (sh) {
      if (sh.querySelector('#qDel')) sh.querySelector('#qDel').onclick = function () {
        confirmBox(t('confirmDel'), t('delete'), function () { S.groups = S.groups.filter(function (x) { return x.id !== g.id; }); save(); toast(t('deleted')); tab('groups'); });
      };
      sh.querySelector('#qS').onclick = function () {
        const name = sh.querySelector('#qN').value.trim(); if (!name) { toast(t('needName')); return; }
        const o = { name: name, target: +toWestern(sh.querySelector('#qT').value) || 0, perHead: +toWestern(sh.querySelector('#qP').value) || 0 };
        if (g.id) { Object.assign(S.groups.find(function (x) { return x.id === g.id; }), o); save(); closeSheet(); render(); return; }
        o.id = uid(); o.created = Date.now();
        o.members = sh.querySelector('#qM').value.split(/\n|,|،/).map(function (s) { return s.trim(); }).filter(Boolean).map(function (n) { return { id: uid(), name: n, paid: false, amount: o.perHead || 0 }; });
        S.groups.unshift(o); save(); closeSheet(); go('group', { id: o.id });
      };
    });
  }

  function memberSheet(g, m) {
    let paid = m.paid;
    openSheet('<h2>' + esc(m.name) + '</h2>' +
      '<label class="field"><span>' + t('name') + '</span><input class="input" id="mN" value="' + esc(m.name) + '"></label>' +
      '<label class="field"><span>' + t('amount') + ' (' + esc(sym()) + ')</span><input class="input num" inputmode="numeric" id="mA" value="' + (m.amount ? dg(m.amount) : '') + '"></label>' +
      '<button class="set-row" id="mP" style="margin-bottom:8px"><div class="s-ic">' + ic('check') + '</div><div class="s-t">' + t('paid') + '</div><span class="switch ' + (paid ? 'on' : '') + '"></span></button>' +
      '<div class="btn-row"><button class="btn danger" id="mDel">' + ic('trash') + '</button><button class="btn" id="mS" style="flex:2">' + t('save') + '</button></div>', function (sh) {
      sh.querySelector('#mP').onclick = function () { paid = !paid; sh.querySelector('#mP .switch').classList.toggle('on', paid); };
      sh.querySelector('#mDel').onclick = function () {
        const idx = g.members.indexOf(m); g.members.splice(idx, 1); save(); closeSheet(); render();
        snackbar(t('deleted'), function () { g.members.splice(idx, 0, m); save(); render(); });
      };
      sh.querySelector('#mS').onclick = function () {
        m.name = sh.querySelector('#mN').value.trim() || m.name; m.amount = +toWestern(sh.querySelector('#mA').value) || 0; m.paid = paid;
        if (paid && !m.paidAt) m.paidAt = Date.now(); save(); closeSheet(); render();
      };
    });
  }

  function expenseForm(eid, x) {
    x = x || { category: 'venue', date: todayISO() };
    let cat = x.category;
    openSheet('<h2>' + (x.id ? t('editExpense') : t('addExpense')) + '</h2>' +
      '<div class="field"><span>' + t('expCat') + '</span><div class="chips" style="margin:0;padding:0;flex-wrap:wrap">' + EXP_CATS.map(function (c) { return '<button class="chip ' + (c === cat ? 'on' : '') + '" data-c="' + c + '">' + t('e_' + c) + '</button>'; }).join('') + '</div></div>' +
      '<div class="inline2"><label class="field"><span>' + t('amount') + ' (' + esc(sym()) + ')</span><input class="input num" inputmode="numeric" id="xA" value="' + (x.amount ? dg(x.amount) : '') + '"></label>' +
      '<label class="field"><span>' + t('date') + '</span><input class="input" type="date" id="xD" value="' + esc(x.date || '') + '"></label></div>' +
      '<label class="field"><span>' + t('noteG') + '</span><input class="input" id="xN" placeholder="' + t('expNotePh') + '" value="' + esc(x.note || '') + '"></label>' +
      '<div class="btn-row">' + (x.id ? '<button class="btn danger" id="xDel">' + ic('trash') + '</button>' : '') + '<button class="btn" id="xS" style="flex:2">' + t('save') + '</button></div>', function (sh) {
      sh.querySelectorAll('[data-c]').forEach(function (b) { b.onclick = function () { cat = b.dataset.c; sh.querySelectorAll('[data-c]').forEach(function (y) { y.classList.toggle('on', y === b); }); }; });
      if (sh.querySelector('#xDel')) sh.querySelector('#xDel').onclick = function () {
        const idx = S.expenses.findIndex(function (y) { return y.id === x.id; }); const old = S.expenses[idx];
        S.expenses.splice(idx, 1); save(); closeSheet(); render(); snackbar(t('deleted'), function () { S.expenses.splice(idx, 0, old); save(); render(); });
      };
      sh.querySelector('#xS').onclick = function () {
        const amount = +toWestern(sh.querySelector('#xA').value) || 0; if (!amount) { toast(t('needAmount')); sh.querySelector('#xA').focus(); return; }
        const o = { eventId: eid, category: cat, amount: amount, note: sh.querySelector('#xN').value.trim(), date: sh.querySelector('#xD').value };
        if (x.id) Object.assign(S.expenses.find(function (y) { return y.id === x.id; }), o, { updated: Date.now() }); else { o.id = uid(); o.created = Date.now(); S.expenses.push(o); }
        save(); closeSheet(); toast(t('saved')); render();
      };
    });
  }

  function reminderForm(r, preset) {
    preset = preset || {};
    const d30 = new Date(); d30.setDate(d30.getDate() + 30);
    r = r || { name: preset.name || '', entryId: preset.entryId || null, date: isoOf(d30), time: '09:00', note: preset.note || '' };
    openSheet('<h2>' + (r.id ? t('editReminder') : t('addReminder')) + '</h2>' +
      '<label class="field"><span>' + t('remWho') + '</span><input class="input" id="rN" placeholder="' + t('namePh') + '" value="' + esc(r.name) + '"></label>' +
      '<div class="inline2"><label class="field"><span>' + t('remDate') + '</span><input class="input" type="date" id="rD" value="' + esc(r.date) + '"></label><label class="field"><span>' + t('remTime') + '</span><input class="input" type="time" id="rT" value="' + esc(r.time || '09:00') + '"></label></div>' +
      '<label class="field"><span>' + t('remNote') + '</span><textarea class="input" id="rO" rows="2" placeholder="' + t('remNotePh') + '">' + esc(r.note) + '</textarea></label>' +
      '<div class="btn-row">' + (r.id ? '<button class="btn danger" id="rDel">' + ic('trash') + '</button>' : '') + '<button class="btn" id="rS" style="flex:2">' + ic('bell') + t('save') + '</button></div>', function (sh) {
      if (sh.querySelector('#rDel')) sh.querySelector('#rDel').onclick = function () {
        const idx = S.reminders.findIndex(function (y) { return y.id === r.id; }); const old = S.reminders[idx];
        S.reminders.splice(idx, 1); save(); syncReminders(); closeSheet(); render(); snackbar(t('deleted'), function () { S.reminders.splice(idx, 0, old); save(); syncReminders(); render(); });
      };
      sh.querySelector('#rS').onclick = function () {
        const name = sh.querySelector('#rN').value.trim(); if (!name) { toast(t('needName')); sh.querySelector('#rN').focus(); return; }
        const date = sh.querySelector('#rD').value; if (!date) { toast(t('needDate')); return; }
        const o = { name: name, date: date, time: sh.querySelector('#rT').value || '09:00', note: sh.querySelector('#rO').value.trim() };
        if (r.id) Object.assign(S.reminders.find(function (y) { return y.id === r.id; }), o, { updated: Date.now() });
        else { o.id = uid(); o.created = Date.now(); o.done = false; o.entryId = r.entryId || null; S.reminders.push(o); }
        save(); if (nat('requestNotifPermission')) { try { NB.requestNotifPermission(); } catch (e) {} } syncReminders(); closeSheet(); toast(t('remSaved')); render();
      };
    });
  }

  /* ---------- voice entry ---------- */
  function voiceLangTag() { const v = S.settings.voiceLang; return { bn: 'bn-BD', en: 'en-US', ar: 'ar-QA' }[v && v !== 'auto' ? v : L()] || 'bn-BD'; }
  let recog = null;
  function openVoice() {
    const d = ui.draft; if (!d) return;
    let parsed = { name: '', amount: 0, method: null, item: '' };
    openSheet('<h2>' + ic('mic').replace('<svg', '<svg style="width:22px;height:22px;display:inline;vertical-align:-4px;color:var(--rose)"') + ' ' + t('voice') + '</h2>' +
      '<div class="vmic"><button class="mic-big" id="vMic" aria-label="mic">' + ic('mic') + '</button><div class="vwave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div></div>' +
      '<div class="center muted" id="vStatus" style="margin:-4px 0 12px">' + t('voiceTap') + '<br><span style="font-size:12.5px">' + t('voiceHint') + '</span></div>' +
      '<label class="field"><span>' + t('voiceText') + '</span><textarea class="input" id="vTx" rows="2" placeholder="' + esc(t('voiceHint')) + '"></textarea></label>' +
      '<div id="vRes"></div>' +
      '<div class="btn-row"><button class="btn ghost" id="vUse">' + t('voiceUse') + '</button><button class="btn" id="vSave">' + ic('check') + t('voiceSave') + '</button></div>', function (sh) {
      const tx = sh.querySelector('#vTx'); const res = sh.querySelector('#vRes'); const st = sh.querySelector('#vStatus'); const micB = sh.querySelector('#vMic');
      function drawRes() {
        if (!tx.value.trim()) { res.innerHTML = ''; return; }
        res.innerHTML = '<div class="vparsed"><div class="vp-h">' + t('voiceParsed') + (parsed.ok ? ' ✓' : '') + '</div>' +
          '<div class="inline2"><label class="field"><span>' + t('name') + '</span><input class="input" id="vpN" value="' + esc(parsed.name) + '"></label>' +
          '<label class="field"><span>' + (parsed.method === 'gift' ? t('estValue') : t('amount')) + '</span><input class="input num" inputmode="numeric" id="vpA" value="' + (parsed.amount ? dg(parsed.amount) : '') + '"></label></div>' +
          (parsed.method === 'gift' ? '<label class="field"><span>' + t('itemDesc') + '</span><input class="input" id="vpI" value="' + esc(parsed.item) + '"></label>' : '') +
          '<div class="chips" style="margin:0;padding:0;flex-wrap:wrap">' + METHODS.map(function (m) { return '<button class="chip ' + (parsed.method === m ? 'on' : '') + '" data-vm="' + m + '">' + t('m_' + m) + '</button>'; }).join('') + '</div>' +
          (!parsed.ok ? '<div class="hint warn" style="margin-top:8px">' + t('voiceNone') + '</div>' : '') + '</div>';
        res.querySelectorAll('[data-vm]').forEach(function (b) { b.onclick = function () { readRes(); parsed.method = b.dataset.vm; drawRes(); }; });
      }
      function readRes() {
        const n = res.querySelector('#vpN'); if (n) parsed.name = n.value.trim();
        const a = res.querySelector('#vpA'); if (a) parsed.amount = +toWestern(a.value) || 0;
        const i = res.querySelector('#vpI'); if (i) parsed.item = i.value.trim();
      }
      function setText(s) { tx.value = s; parsed = parseVoice(s); drawRes(); }
      tx.addEventListener('input', function () { parsed = parseVoice(tx.value); drawRes(); });
      function listening(on) { sh.classList.toggle('listening', on); st.innerHTML = on ? t('voiceListening') : t('voiceTap') + '<br><span style="font-size:12.5px">' + t('voiceHint') + '</span>'; }
      window.onNativeVoice = function (arr) {
        listening(false);
        if (!arr || !arr.length) return;
        // pick the alternative that parses best
        let best = arr[0]; for (let i = 0; i < arr.length; i++) { if (parseVoice(arr[i]).ok) { best = arr[i]; break; } }
        setText(best);
      };
      function startListen() {
        if (nat('startVoice')) { listening(true); try { NB.startVoice(voiceLangTag()); } catch (e) { listening(false); } return; }
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (SR) {
          try {
            recog = new SR(); recog.lang = voiceLangTag(); recog.interimResults = true; recog.maxAlternatives = 3;
            recog.onresult = function (ev) { const r = ev.results[ev.results.length - 1]; setText(Array.from(ev.results).map(function (x) { return x[0].transcript; }).join(' ')); if (r.isFinal) listening(false); };
            recog.onerror = recog.onend = function () { listening(false); };
            listening(true); recog.start();
          } catch (e) { listening(false); toast(t('voiceNoMic')); tx.focus(); }
          return;
        }
        toast(t('voiceNoMic')); tx.focus();
      }
      micB.onclick = startListen;
      function apply() {
        readRes();
        if (parsed.name) d.name = parsed.name;
        if (parsed.method) d.method = parsed.method;
        if (parsed.amount) d.amount = String(Math.round(parsed.amount));
        if (parsed.method === 'gift' && parsed.item) d.item = parsed.item;
        if (parsed.note) { const rk = window.REL && (REL.exact(parsed.note) || REL.find(parsed.note)); if (rk && !d.rel) d.rel = rk; else if (!d.note) d.note = parsed.note; }
      }
      sh.querySelector('#vUse').onclick = function () { apply(); closeSheet(); render(); };
      sh.querySelector('#vSave').onclick = function () {
        readRes(); if (!(parsed.name && (parsed.amount > 0 || parsed.method === 'gift' && parsed.item))) { toast(t('voiceNone')); return; }
        apply(); closeSheet(); render(); ACT.saveEntry();
      };
      if (nat('startVoice') || window.SpeechRecognition || window.webkitSpeechRecognition) setTimeout(startListen, 250);
    }, function () { if (recog) { try { recog.abort(); } catch (e) {} recog = null; } window.onNativeVoice = null; });
  }

  /* ---------- contacts ---------- */
  function applyContact(c) {
    const d = ui.draft; if (!d || !c) return;
    if (c.name && !String(d.name || '').trim()) d.name = c.name;
    else if (c.name && pkey(c.name) !== pkey(d.name) && !d.phone) d.name = c.name;
    if (c.phone) d.phone = c.phone;
    d.showMore = true; render(); toast(t('contactPicked'));
  }
  window.onNativeContact = function (c) { applyContact(c); };

  /* ---------- PDF report ---------- */
  function reportData(eid, base) {
    const ev = evById(eid); const st = stats(eid);
    const list = entriesOf(eid).slice().sort(function (a, b) { return a.created - b.created; });
    const gifts = list.filter(function (x) { return x.method === 'gift'; });
    const giftEst = gifts.reduce(function (a, x) { return a + (+x.amount || 0); }, 0);
    const methods = MONEY_M.map(function (m) { const p = st.total ? st.by[m].sum / st.total * 100 : 0; return [t('m_' + m), dg(st.by[m].n), money(st.by[m].sum), p.toFixed(1), dg(Math.round(p)) + '%']; });
    if (st.by.gift.n) methods.push([t('m_gift'), dg(st.by.gift.n), giftEst ? '≈ ' + money(giftEst) : '—', 0, '—']);
    const ex = expensesOf(eid).slice().sort(function (a, b) { return (a.date || '').localeCompare(b.date || ''); });
    const now = Date.now();
    const counter = L() === 'bn' ? 'bengali' : (L() === 'ar' && S.settings.arDigits ? 'arabic-indic' : 'decimal');
    return {
      lang: L(), dir: L() === 'ar' ? 'rtl' : 'ltr', base: base || '', title: ev.name + ' — ' + t('appName'), appName: t('appName'), reportTitle: t('reportTitle'),
      logo: giftSVG(), floral: floralSVG('#C97B84'), pageLabel: t('page'), counter: counter,
      style: S.settings.pdfStyle === 'color' ? 'color' : 'print', sign: { date: t('signDate'), by: t('signBy') },
      footerLeft: t('appName') + '  •  ' + t('generatedOn') + ': ' + fmtDT(now),
      event: { name: ev.name, meta: [[t('type'), t('t_' + (ev.type || 'other'))], [t('date'), fmtDate(ev.date)], [t('place'), ev.place], [t('host'), ev.host]] },
      cards: [{ label: t('grandTotal'), value: money(st.total), accent: true, sub: t('entriesN2', { n: dg(st.cashN) }) }, { label: t('guests'), value: dg(st.guests) },
        { label: t('entriesCount'), value: dg(st.n), sub: st.by.gift.n ? t('m_gift') + ': ' + dg(st.by.gift.n) : '' }, { label: t('avgGift'), value: money(st.avg) }],
      net: ex.length ? { title: t('giftsVsExp'), items: [{ label: t('totalGifts'), value: money(st.total) }, { label: t('totalExpenses'), value: money(st.exp) }, { label: t('net'), value: money(st.net), cls: st.net >= 0 ? 'pos' : 'neg', sub: st.net >= 0 ? t('surplus') : t('deficit') }] } : null,
      methodTitle: t('byMethod'), methodHead: [t('method'), t('count'), t('amount'), t('share_')], methods: methods,
      methodTotal: [t('total'), dg(st.n), money(st.total), '১০০%'.replace('১০০', dg(100))],
      giftTitle: t('giftItems'), giftHead: [t('serial'), t('itemDesc'), t('from'), t('value')],
      gifts: gifts.map(function (x, i) { return [dg(i + 1), x.item, x.name, x.amount ? money(x.amount) : '—']; }), giftTotal: giftEst ? t('estTotal') + ': ' + money(giftEst) : '',
      expTitle: t('expenses'), expHead: [t('expCat'), t('noteG'), t('date'), t('amount')], expenses: ex.map(function (x) { return [t('e_' + x.category), x.note || '', fmtDate(x.date), money(x.amount)]; }).concat(ex.length ? [[t('total'), '', '', money(st.exp)]] : []),
      entriesTitle: t('allEntriesTable') + ' (' + dg(list.length) + ')',
      head: [t('serial'), t('name'), t('mobile'), t('address'), t('method'), t('amountOrItem'), t('relAndNote'), t('time')],
      rows: list.map(function (x, i) {
        return [dg(i + 1), x.name, x.phone || '', addrStr(x.addr), t('m_' + x.method), x.method === 'gift' ? (x.item || t('m_gift')) + (x.amount ? ' (≈' + money(x.amount) + ')' : '') : money(x.amount), [relLabel(x.rel), x.note].filter(Boolean).join(' — '), fmtDT(x.created), x.method === 'gift'];
      })
    };
  }
  function reportHTML(eid, base) { return buildReport(reportData(eid, base)); }
  function pdfName(ev) {
    const d = new Date(), p2 = function (n) { return (n < 10 ? '0' : '') + n; };
    const stamp = d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + '_' + p2(d.getHours()) + p2(d.getMinutes());
    const base = String(ev.name || 'report').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 60) || 'report';
    return base + '_হিসাব_' + stamp + '.pdf';
  }
  /* v2.2: native PDF — progress sheet until the native side answers (success, error, or our own 90 s watchdog). */
  let pdfWait = null, pdfEid = null, pdfCustom = null;
  function pdfProgressSheet(sub) {
    openSheet('<div class="center fprog"><div class="spin" aria-hidden="true"></div><h2 style="margin:12px 0 2px">' + t('pdfMaking') + '</h2><div class="muted" id="pdfSt">' + esc(sub || t('pdfPrep')) + '</div><div class="muted" style="font-size:12.5px;margin-top:6px">' + t('pdfKeep') + '</div></div>');
  }
  function pdfDone() { clearTimeout(pdfWait); pdfWait = null; }
  function exportPdf(eid, custom) {   // v2.5: custom = {html, name} for other reports (year summary)
    const ev = custom ? null : evById(eid); if (!ev && !custom) return;
    pdfEid = eid; pdfCustom = custom || null;
    const html = custom ? custom.html : reportHTML(eid, '');
    if (nat('savePdf')) {
      pdfProgressSheet();
      armPdfWait(90000);
      try { NB.savePdf(html, custom ? custom.name : pdfName(ev)); } catch (e) { window.onNativePdf({ ok: false, code: 'start', error: String(e) }); }
      return;
    }
    const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    document.body.appendChild(f);
    f.onload = function () {
      let n = 0; (function wait() {
        const w = f.contentWindow; if (!w) return;
        if (!w.__pages && n++ < 80) { setTimeout(wait, 100); return; }
        try { w.focus(); w.print(); } catch (e) { toast(t('pdfFail')); } setTimeout(function () { f.remove(); }, 60000);
      })();
    };
    f.srcdoc = html;
  }
  function armPdfWait(ms) { pdfDone(); pdfWait = setTimeout(function () { pdfWait = null; window.onNativePdf({ ok: false, code: 'timeout', error: 'no answer from the app in ' + Math.round(ms / 1000) + ' s' }); }, ms); }
  window.onNativePdfProgress = function (p) {
    if (pdfWait) armPdfWait(60000);   // v2.3: the watchdog restarts on every page, so long reports don't time out
    const el = document.getElementById('pdfSt'); if (!el || !p) return;
    el.textContent = p.stage === 'page' ? t('pdfPageOf', { i: dg(p.page), n: dg(p.pages) }) : p.stage === 'save' ? t('pdfSaving') : t('pdfPrep');
  };
  function errText(r) { const c = r && r.code || 'other'; const k = c === 'other' ? 'err_other' : 'e_' + c; const s = t(k); return s === k || EXP_CATS.indexOf(c) >= 0 ? t('err_other') : s; }
  /* one result sheet for PDF / backup / CSV / card image */
  function savedSheet(r) {
    const kind = r.kind || 'pdf';
    const title = kind === 'pdf' ? t('pdfSaved') : kind === 'image' ? t('imgSavedT') : t('fileSaved');
    let body;
    if (r.saved) {
      body = '<div class="muted">' + t('savedPath') + '</div><div class="fpath">' + esc(r.path || '') + '</div>' + (r.pages ? '<div class="muted" style="margin-top:4px">' + t('pdfPages', { n: dg(r.pages) }) + '</div>' : '');
    } else {
      body = '<div class="fwarn">' + esc(kind === 'image' ? t('notPublicImg') : t('notPublic')) + '</div><div class="muted" style="margin-top:6px">' + (r.code === 'perm' ? t('permDenied') + ' ' : '') + t('notPublicHint') + '</div>' +
        '<div class="muted fdet">' + esc(r.name || '') + '</div>';
    }
    const pdf = kind === 'pdf';
    openSheet('<div class="center"><div class="check sm">' + ic(pdf ? 'pdf' : kind === 'image' ? 'heart' : 'file') + '</div><h2 style="margin:6px 0 6px">' + title + '</h2>' + body + '</div>' +
      '<div class="btn-row' + (pdf ? ' three' : '') + '"><button class="btn ghost" id="fS">' + ic('share') + t('share') + '</button>' +
      (pdf ? '<button class="btn ghost" id="fPr">' + ic('print') + t('print') + '</button>' : '') + '<button class="btn" id="fO">' + t('open') + '</button></div>', function (sh) {
      /* v2.3: PDF "খুলুন" opens the in-app viewer (pages already rendered by the app) — never depends on another app */
      sh.querySelector('#fO').onclick = function () { closeSheet(); if (pdf) openPdfViewer(r); else if (nat('openSaved')) NB.openSaved(r.id); };
      sh.querySelector('#fS').onclick = function () { closeSheet(); if (nat('shareSaved')) NB.shareSaved(r.id); };
      const pr = sh.querySelector('#fPr'); if (pr) pr.onclick = function () { closeSheet(); printSaved(r.id); };
    });
  }
  function failSheet(r, isPdf) {
    openSheet('<div class="center"><div class="check sm fail"><b class="fx">!</b></div><h2 style="margin:6px 0 6px">' + (isPdf ? t('pdfFail') : t('saveFail')) + '</h2><div>' + esc(errText(r)) + '</div>' +
      (isPdf ? '<div class="muted" style="margin-top:8px">' + t('printHint') + '</div>' : '') +
      (r && r.error ? '<div class="muted fdet">' + t('errWhy') + ': ' + esc(String(r.error).slice(0, 160)) + '</div>' : '') + '</div>' +
      (isPdf ? '<button class="btn block" id="fP" style="margin-top:16px">' + ic('pdf') + t('printPdf') + '</button><button class="btn ghost block" id="fR" style="margin-top:8px">' + t('retry') + '</button>' : '<div class="btn-row"><button class="btn" id="fC">' + t('close') + '</button></div>'), function (sh) {
      const P = sh.querySelector('#fP'), R = sh.querySelector('#fR'), C = sh.querySelector('#fC');
      if (P) P.onclick = function () { closeSheet(); if (nat('printPdf')) NB.printPdf(); };
      if (R) R.onclick = function () { closeSheet(); if (pdfEid || pdfCustom) exportPdf(pdfEid, pdfCustom); };
      if (C) C.onclick = function () { closeSheet(); };
    });
  }
  window.onNativePdf = function (r) {
    pdfDone();
    if (!r || !r.ok) { failSheet(r || {}, true); return; }
    r.kind = 'pdf'; savedSheet(r);
  };
  window.onNativeSaved = function (r) {
    if (!r || !r.ok) { failSheet(r || {}, false); return; }
    savedSheet(r);
  };
  window.onNativePrint = function (r) { if (!r || !r.ok) toast(t('printFail')); };
  window.onNativeOpenFail = function (r) {
    if (!r || r.reason !== 'noviewer') return;
    openSheet('<div class="center"><h2 style="margin:4px 0 6px">' + (r.kind === 'pdf' ? t('noViewer') : t('noViewerFile')) + '</h2><div class="muted">' + t('noViewerHint') + '</div></div>' +
      '<div class="btn-row"><button class="btn ghost" id="fC">' + t('close') + '</button><button class="btn" id="fS">' + ic('share') + t('share') + '</button></div>', function (sh) {
      sh.querySelector('#fC').onclick = function () { closeSheet(); };
      sh.querySelector('#fS').onclick = function () { closeSheet(); if (nat('shareSaved')) NB.shareSaved(r.id); };
    });
  };

  /* ---------- v2.3: print the saved PDF (native PrintManager + PDF file adapter; falls back to printing the report HTML) ---------- */
  function printSaved(id) {
    if (nat('printSaved')) { try { NB.printSaved(id); return; } catch (e) {} }
    if (nat('printPdf')) { NB.printPdf(); return; }
    if (pdfEid || pdfCustom) exportPdf(pdfEid, pdfCustom);
  }

  /* ---------- v2.3: in-app PDF viewer (the page JPEGs the app just rendered; swipe pages, pinch / double-tap zoom) ---------- */
  let pv = null;
  function closeViewer() {
    if (!pv) return; const el = pv.el; pv.cleanup(); pv = null;
    el.classList.add('out'); setTimeout(function () { el.remove(); }, RM ? 0 : 200);
  }
  window.__closePdfViewer = closeViewer;
  function openPdfViewer(r) {
    let info = null;
    if (nat('pdfPages')) { try { info = JSON.parse(NB.pdfPages(r.id)); } catch (e) { info = null; } }
    else if (window.__mockPdfPages) info = window.__mockPdfPages(r.id);
    if (!info || !info.ok || !info.pages || !info.pages.length) {   // pages gone (old PDF / cache cleared): external viewer
      if (nat('openSaved')) NB.openSaved(r.id); else toast(t('pvMissing'));
      return;
    }
    if (pv) closeViewer();
    const n = info.pages.length, ltr = L() !== 'ar' ? '' : ' dir="ltr"';
    const el = document.createElement('div'); el.className = 'pv'; el.id = 'pdfViewer'; el.setAttribute('role', 'dialog');
    el.innerHTML = '<div class="pv-top"><button class="pv-x" id="pvX" aria-label="' + esc(t('close')) + '">' + ic('close') + '</button>' +
      '<div class="pv-t"><b>' + esc(info.name || r.name || 'PDF') + '</b><span class="num" id="pvN"></span></div></div>' +
      '<div class="pv-stage" id="pvStage"' + ltr + '><div class="pv-track" id="pvTrack">' +
      info.pages.map(function (u, i) { return '<div class="pv-slide"><img class="pv-img" data-i="' + i + '" alt="' + esc(t('page') + ' ' + dg(i + 1)) + '" draggable="false"></div>'; }).join('') +
      '</div><button class="pv-nav prev" id="pvPrev" aria-label="prev">' + ic('chev') + '</button><button class="pv-nav next" id="pvNext" aria-label="next">' + ic('chev') + '</button>' +
      '<div class="pv-hint" id="pvHint">' + esc(t('pvHint')) + '</div></div>' +
      '<div class="pv-bar"><button class="btn ghost" id="pvExt">' + ic('pdf') + t('openExternal') + '</button><button class="btn ghost" id="pvPr">' + ic('print') + t('print') + '</button><button class="btn" id="pvSh">' + ic('share') + t('share') + '</button></div>';
    document.body.appendChild(el);
    const stage = el.querySelector('#pvStage'), track = el.querySelector('#pvTrack'), imgs = Array.prototype.slice.call(el.querySelectorAll('.pv-img'));
    let cur = 0, sc = 1, tx = 0, ty = 0;
    imgs.forEach(function (im, i) {
      let tried = false;
      im.onerror = function () {   // file:// blocked on this WebView? ask the app for the bytes instead
        if (tried) { im.classList.add('bad'); return; } tried = true;
        if (nat('pdfPageData')) { try { const d = NB.pdfPageData(r.id, i); if (d) { im.src = d; return; } } catch (e) {} }
        im.classList.add('bad');
      };
      if (i < 2) im.src = info.pages[i];
    });
    function load(i) { const im = imgs[i]; if (im && !im.getAttribute('src')) im.src = info.pages[i]; }
    function applyImg(anim) { const im = imgs[cur]; im.style.transition = anim && !RM ? 'transform .2s' : 'none'; im.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + sc + ')'; }
    function setTrack(dx, anim) { track.style.transition = anim && !RM ? 'transform .25s ease-out' : 'none'; track.style.transform = 'translateX(calc(' + (-cur * 100) + '% + ' + (dx || 0) + 'px))'; }
    function go2(i) {
      i = Math.max(0, Math.min(n - 1, i));
      if (i !== cur) { sc = 1; tx = ty = 0; applyImg(false); }
      cur = i; load(i); load(i + 1); load(i - 1); setTrack(0, true);
      el.querySelector('#pvN').textContent = t('page') + ' ' + dg(i + 1) + ' / ' + dg(n);
      el.querySelector('#pvPrev').disabled = i === 0; el.querySelector('#pvNext').disabled = i === n - 1;
    }
    function clamp() {
      const im = imgs[cur], w = im.offsetWidth, h = im.offsetHeight, W = stage.clientWidth, H = stage.clientHeight;
      const mx = Math.max(0, (w * sc - W) / 2), my = Math.max(0, (h * sc - H) / 2);
      tx = Math.max(-mx, Math.min(mx, tx)); ty = Math.max(-my, Math.min(my, ty));
    }
    function zoomAt(ns, cx, cy) {   // keep the point under (cx,cy) fixed
      const rc = stage.getBoundingClientRect(), ox = cx - rc.left - rc.width / 2, oy = cy - rc.top - rc.height / 2;
      ns = Math.max(1, Math.min(5, ns));
      tx = ox - (ox - tx) * ns / sc; ty = oy - (oy - ty) * ns / sc; sc = ns;
      if (sc === 1) { tx = ty = 0; } clamp();
    }
    /* gestures */
    const pts = {}; let g = null, lastTap = 0;
    function list() { return Object.keys(pts).map(function (k) { return pts[k]; }); }
    function onDown(e) {
      if (e.target.closest('button')) return;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY }; try { stage.setPointerCapture(e.pointerId); } catch (x) {}
      const p = list();
      if (p.length === 2) { const d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1; g = { mode: 'pinch', d0: d, s0: sc, cx: (p[0].x + p[1].x) / 2, cy: (p[0].y + p[1].y) / 2 }; setTrack(0, false); }
      else if (p.length === 1) g = { mode: sc > 1 ? 'pan' : 'swipe', x0: e.clientX, y0: e.clientY, tx0: tx, ty0: ty, t0: Date.now() };
      el.querySelector('#pvHint').classList.add('gone');
    }
    function onMove(e) {
      if (!pts[e.pointerId] || !g) return; pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      const p = list();
      if (g.mode === 'pinch' && p.length >= 2) {
        const d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1;
        const ns = g.s0 * d / g.d0; const cx = (p[0].x + p[1].x) / 2, cy = (p[0].y + p[1].y) / 2;
        zoomAt(ns, cx, cy); tx += cx - g.cx; ty += cy - g.cy; g.cx = cx; g.cy = cy; clamp(); applyImg(false);
      } else if (g.mode === 'pan') { tx = g.tx0 + e.clientX - g.x0; ty = g.ty0 + e.clientY - g.y0; clamp(); applyImg(false); }
      else if (g.mode === 'swipe') { let dx = e.clientX - g.x0; if ((cur === 0 && dx > 0) || (cur === n - 1 && dx < 0)) dx /= 3; setTrack(dx, false); }
      e.preventDefault();
    }
    function onUp(e) {
      if (!pts[e.pointerId]) return; delete pts[e.pointerId];
      const left = list().length;
      if (g && g.mode === 'swipe' && left === 0) {
        const dx = e.clientX - g.x0, dy = e.clientY - g.y0, dt = Date.now() - g.t0, W = stage.clientWidth;
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10 && dt < 300) {   // tap: double-tap zoom
          const now = Date.now();
          if (now - lastTap < 320) { zoomAt(sc > 1 ? 1 : 2.5, e.clientX, e.clientY); applyImg(true); lastTap = 0; } else lastTap = now;
          setTrack(0, true);
        } else if (dx < -Math.min(80, W / 5) || (dx < -30 && dt < 250)) go2(cur + 1);
        else if (dx > Math.min(80, W / 5) || (dx > 30 && dt < 250)) go2(cur - 1);
        else setTrack(0, true);
      }
      if (left === 1 && g && g.mode === 'pinch') { const p = list()[0]; g = { mode: sc > 1 ? 'pan' : 'swipe', x0: p.x, y0: p.y, tx0: tx, ty0: ty, t0: Date.now() }; return; }
      if (left === 0) { g = null; if (sc < 1.02) { sc = 1; tx = ty = 0; applyImg(true); } }
    }
    stage.addEventListener('pointerdown', onDown); stage.addEventListener('pointermove', onMove, { passive: false });
    ['pointerup', 'pointercancel'].forEach(function (k) { stage.addEventListener(k, onUp); });
    function onKey(e) { if (e.key === 'ArrowRight') go2(cur + 1); else if (e.key === 'ArrowLeft') go2(cur - 1); }
    document.addEventListener('keydown', onKey);
    function onResize() { sc = 1; tx = ty = 0; applyImg(false); setTrack(0, false); }
    window.addEventListener('resize', onResize);
    pv = { el: el, cleanup: function () { document.removeEventListener('keydown', onKey); window.removeEventListener('resize', onResize); } };
    el.querySelector('#pvX').onclick = closeViewer;
    el.querySelector('#pvPrev').onclick = function () { go2(cur - 1); };
    el.querySelector('#pvNext').onclick = function () { go2(cur + 1); };
    el.querySelector('#pvExt').onclick = function () { if (nat('openSaved')) NB.openSaved(r.id); };
    el.querySelector('#pvSh').onclick = function () { if (nat('shareSaved')) NB.shareSaved(r.id); };
    el.querySelector('#pvPr').onclick = function () { printSaved(r.id); };
    window.__pv = { go: go2, zoom: function (z) { const rc = stage.getBoundingClientRect(); zoomAt(z, rc.left + rc.width / 2, rc.top + rc.height / 3); applyImg(false); }, cur: function () { return cur; } };
    go2(0);
  }

  /* ---------- v2.3: crash report (native writes filesDir/crash_log.txt from an uncaught-exception handler) ---------- */
  function crashInfo() { if (!nat('crashLog')) return null; try { return JSON.parse(NB.crashLog()); } catch (e) { return null; } }
  function shareCrash(text) {
    const name = 'upohar_crash_' + new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '') + '.txt';
    if (nat('shareText')) NB.shareText(name, 'text/plain', text); else share(text);
  }
  function crashSheet(c, fromSettings) {
    const text = c && (c.pending ? c.text : c.last) || '';
    const diag = c && c.diag || '';
    if (!text && !diag) { openSheet('<div class="center"><h2 style="margin:4px 0 6px">' + t('crashRow') + '</h2><div class="muted">' + t('crashNone') + '</div></div><div class="btn-row"><button class="btn" id="cOk">' + t('ok') + '</button></div>', function (sh) { sh.querySelector('#cOk').onclick = function () { closeSheet(); }; }); return; }
    const full = text + (diag ? (text ? '\n\n' : '') + '--- ' + t('crashDiag') + ' ---\n' + diag : '');
    openSheet('<div class="center"><div class="check sm fail"><b class="fx">!</b></div><h2 style="margin:6px 0 6px">' + (fromSettings ? t('crashRow') : t('crashTitle')) + '</h2><div class="muted">' + t('crashHint') + '</div></div>' +
      '<pre class="crash-pre" dir="ltr">' + esc(full.slice(0, 2400)) + '</pre>' +
      '<div class="btn-row"><button class="btn ghost" id="cOk">' + (fromSettings ? t('crashDelete') : t('ok')) + '</button><button class="btn" id="cSh">' + ic('share') + t('crashShare') + '</button></div>', function (sh) {
      sh.querySelector('#cSh').onclick = function () { shareCrash(full); };
      sh.querySelector('#cOk').onclick = function () { closeSheet(); if (fromSettings) { if (nat('crashDelete')) NB.crashDelete(); toast(t('crashDeleted')); } };   // launch sheet: onClose marks it seen
    }, fromSettings ? null : function () { if (nat('crashSeen')) NB.crashSeen(); });
  }
  window.__crashSheet = crashSheet;
  window.__openReminders = function () { if (S.settings.onboarded && (!S.settings.pinHash || unlocked)) { stack = [{ name: 'home', p: {} }]; go('reminders'); } else ui.openRemAfterUnlock = true; };

  function share(text) {
    if (nat('shareMessage')) { NB.shareMessage(text); return; }
    if (navigator.share) { navigator.share({ text: text }).catch(function () {}); return; }
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { toast('✓'); });
  }
  function download(name, mime, content) {
    if (nat('saveFile')) { NB.saveFile(name, mime, content); return; }
    const b = new Blob([content], { type: mime }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500); toast(t('exported'));
  }

  /* ---------- demo data ---------- */
  function loadDemo() {
    const w = { id: uid(), name: 'রাকিবের বিয়ে', type: 'wedding', date: '2027-01-12', place: 'গাজীপুর কমিউনিটি সেন্টার', host: 'রাকিব ও পরিবার', created: Date.now() };
    const a = { id: uid(), name: 'আয়েশার আকিকা', type: 'aqiqah', date: '2027-02-20', place: 'বাড্ডা, ঢাকা', host: 'আয়েশার বাবা-মা', created: Date.now() + 1 };
    const base = Date.now() - 1000 * 60 * 60 * 5;
    const A = function (area, thana, district) { return { area: area, thana: thana, district: district }; };
    const we = [
      ['সানিয়া খাতুন', 5000, 'cash', 'খালা', '01711234567', '', 0, A('মধ্যপাড়া', 'টঙ্গী', 'গাজীপুর')], ['মারুফ হোসেন', 10000, 'bkash', 'অফিস কলিগ', '+974 5512 3456', '', 0, A('আল সাদ', 'দোহা', 'কাতার')],
      ['আব্দুল করিম', 3000, 'cash', 'চাচা', '01819876543', '', 0, A('উত্তর চন্দ্রা', 'কালিয়াকৈর', 'গাজীপুর')], ['নাসরিন আক্তার', 0, 'gift', 'প্রতিবেশী', '', 'ডিনার সেট', 4500, A('', 'বাড্ডা', 'ঢাকা')],
      ['তানভীর আহমেদ', 2000, 'nagad', 'বন্ধু', '01911223344', '', 0, A('', 'মিরপুর', 'ঢাকা')], ['রহিমা বেগম', 5000, 'cash', 'নানী', '', '', 0, A('পূর্বপাড়া', 'শ্রীপুর', 'গাজীপুর')],
      ['শফিকুল ইসলাম', 15000, 'bank', 'মামা, কাতার প্রবাসী', '+97433445566', '', 0, A('ভাটিপাড়া', 'নবীনগর', 'ব্রাহ্মণবাড়িয়া')], ['জাহিদ হাসান', 1000, 'bkash', 'স্কুল বন্ধু', '01611998877', '', 0, A('', '', '')],
      ['ফারহানা ইয়াসমিন', 0, 'gift', 'কাজিন', '', 'সোনার আংটি', 18000, A('', 'সাভার', 'ঢাকা')], ['মোহাম্মদ সেলিম', 2500, 'cash', 'গ্রামের বড় ভাই', '01556677889', '', 0, A('দক্ষিণপাড়া', 'কালিয়াকৈর', 'গাজীপুর')], ['কামরুল হাসান', 3000, 'nagad', 'অফিস', '', '', 0, A('', '', '')],
      ['মোস্তফা কামাল', 7000, 'bank', 'বাবার বন্ধু', '01712000111', '', 0, A('কলেজ রোড', 'সদর', 'কুমিল্লা')]
    ];
    const ae = [['সানিয়া খাতুন', 2000, 'cash', 'খালা'], ['রুবিনা ইসলাম', 1500, 'bkash', 'প্রতিবেশী'], ['হাবিবুর রহমান', 3000, 'cash', 'দাদা'], ['লাইলা আরজুমান্দ', 0, 'gift', 'ফুপু', '', 'বাচ্চার সোনার চেইন', 12000]];
    const DREL = [['khala', ''], ['sohokormi', ''], ['chacha', ''], ['protibeshi', ''], ['bondhu', ''], ['nani', ''], ['mama', 'কাতার প্রবাসী'], ['bondhu', 'স্কুলের বন্ধু'], ['cousin', ''], ['gramer', 'গ্রামের বড় ভাই'], ['sohokormi', ''], ['babar_bondhu', '']];
    const AREL = ['khala', 'protibeshi', 'dada', 'fufu'];
    S.events.push(w, a);
    we.forEach(function (r, i) { S.entries.push({ id: uid(), eventId: w.id, name: r[0], amount: r[2] === 'gift' ? r[6] : r[1], method: r[2], rel: DREL[i][0], note: DREL[i][1], phone: r[4] || '', item: r[5] || '', addr: r[7], date: '2027-01-12', created: base + i * 1000 * 60 * 23 }); });
    ae.forEach(function (r, i) { S.entries.push({ id: uid(), eventId: a.id, name: r[0], amount: r[2] === 'gift' ? r[6] : r[1], method: r[2], rel: AREL[i], note: '', phone: '', item: r[5] || '', addr: { area: '', thana: '', district: '' }, date: '2027-02-20', created: base + 9000000 + i * 60000 }); });
    S.given.push({ id: uid(), name: 'সানিয়া খাতুন', method: 'cash', amount: 3000, occasion: 'তাঁর ছেলের বিয়ে', date: '2025-11-08', created: Date.now() });
    S.given.push({ id: uid(), name: 'মারুফ হোসেন', method: 'gift', amount: 6000, item: 'রাইস কুকার', occasion: 'গৃহপ্রবেশ', date: '2026-03-15', created: Date.now() });
    [['venue', 25000, 'কমিউনিটি সেন্টার ভাড়া'], ['food', 38000, 'বিরিয়ানি ও বোরহানি, ২৫০ জন'], ['decor', 8000, 'স্টেজ ও ফুল'], ['photo', 6000, 'ফটোগ্রাফার']].forEach(function (x, i) {
      S.expenses.push({ id: uid(), eventId: w.id, category: x[0], amount: x[1], note: x[2], date: '2027-01-1' + (i < 2 ? 0 : 1), created: Date.now() + i });
    });
    const d1 = new Date(); d1.setDate(d1.getDate() + 12); const d0 = new Date(); d0.setDate(d0.getDate() - 2);
    S.reminders.push({ id: uid(), name: 'সানিয়া খাতুন', date: isoOf(d1), time: '10:00', note: 'তাঁর মেয়ের বিয়েতে উপহার', done: false, created: Date.now() });
    S.reminders.push({ id: uid(), name: 'মারুফ হোসেন', date: isoOf(d0), time: '09:00', note: 'আকিকার দাওয়াত — ফেরত উপহার', done: false, created: Date.now() });
    const names = ['রাকিব', 'মারুফ', 'তানভীর', 'কামরুল', 'সুমাইয়া', 'জসিম', 'নাদিয়া', 'ইমরান'];
    S.groups.unshift({ id: uid(), name: 'রাকিব ভাইয়ের বিয়ের উপহার (অফিস)', target: 8000, perHead: 1000, created: Date.now(), members: names.map(function (n, i) { return { id: uid(), name: n, paid: i < 5, amount: 1000 }; }) });
    S.sel = w.id; save(); syncReminders();
  }

  function pickEvent(title, cb) {
    if (S.events.length === 1) { cb(S.events[0].id); return; }
    if (!S.events.length) { toast(t('needEvent')); return; }
    openSheet('<h2>' + title + '</h2>' + S.events.map(function (e) { return '<button class="set-row" data-e="' + e.id + '"><div class="s-ic">' + ic('cal') + '</div><div class="s-t">' + esc(e.name) + '<div class="muted">' + t('t_' + (e.type || 'other')) + (e.date ? ' • ' + fmtDate(e.date) : '') + '</div></div>' + ic('pdf').replace('<svg', '<svg style="width:20px;height:20px;color:var(--rose)"') + '</button>'; }).join(''), function (sh) {
      sh.querySelectorAll('[data-e]').forEach(function (b) { b.onclick = function () { closeSheet(); cb(b.dataset.e); }; });
    });
  }

  /* ---------- actions ---------- */
  const ACT = {
    tab: function (d) { tab(d.v); },
    back: function () { if (!back()) tab('home'); },
    go: function (d) { go(d.v); },
    onbDone: function () { clearTimeout(onbTimer); if (S.settings.onboarded) { tab('settings'); return; } stack = [{ name: 'lang', p: {} }]; navDir = 'fwd'; render(); },
    pickLang: function (d) { S.settings.lang = d.v; save(); render(); },
    langDone: function () { S.settings.onboarded = true; save(); tab('home'); },
    selEvent: function (d) { S.sel = d.v; save(); render(); },
    newEvent: function () { eventForm(); },
    demo: function () { loadDemo(); toast(t('demoLoaded')); tab('home'); },
    newEntry: function () {
      const ev = curEvent(); if (!ev) { toast(t('needEvent')); eventForm(); return; }
      ui.draft = { amount: '', name: '', phone: '', note: '', rel: '', method: METHODS.indexOf(S.settings.defMethod) >= 0 ? S.settings.defMethod : 'cash', item: '', photos: [], eventId: ev.id, showMore: false, addr: { area: '', thana: '', district: '' } };
      const cur = stack[stack.length - 1]; go('entry', {}, cur && cur.name === 'success');
    },
    key: function (d) {
      const dr = ui.draft; if (!dr) return;
      if (d.v === 'del') dr.amount = dr.amount.slice(0, -1);
      else if (dr.amount.length < 10) { dr.amount = (dr.amount + d.v).replace(/^0+/, ''); }
      updateAmt();
    },
    method: function (d) { ui.draft.method = d.v; render(); },
    toggleMore: function () { ui.draft.showMore = !ui.draft.showMore; render(); if (ui.draft.showMore) setTimeout(function () { const p = document.getElementById('ph'); if (p && !p.value) p.focus(); }, 80); },
    voice: function () { openVoice(); },
    pickContact: function () {
      if (nat('pickContact')) { try { NB.pickContact(); } catch (e) { toast(t('contactUnavailable')); } return; }
      if (navigator.contacts && navigator.contacts.select) {
        navigator.contacts.select(['name', 'tel'], { multiple: false }).then(function (r) { if (r && r[0]) applyContact({ name: (r[0].name || [])[0] || '', phone: (r[0].tel || [])[0] || '' }); }).catch(function () {});
        return;
      }
      toast(t('contactUnavailable'));
    },
    call: function (d) { openUrl(telUrl(d.v)); },
    wa: function (d) { openUrl(waUrl(d.v)); },
    pickEntryEvent: function () {
      openSheet('<h2>' + t('forEvent') + '</h2>' + S.events.map(function (e) { return '<button class="set-row" data-e="' + e.id + '"><div class="s-ic">' + ic('cal') + '</div><div class="s-t">' + esc(e.name) + '</div>' + (e.id === ui.draft.eventId ? '<span style="color:var(--rose)">' + ic('check') + '</span>' : '') + '</button>'; }).join(''), function (sh) {
        sh.querySelectorAll('[data-e]').forEach(function (b) { b.onclick = function () { ui.draft.eventId = b.dataset.e; closeSheet(); render(); }; });
      });
    },
    saveEntry: function () {
      const dr = ui.draft; if (!dr) return; const nm = document.getElementById('nm'); if (nm) dr.name = nm.value;
      if (!evById(dr.eventId)) { toast(t('needEvent')); return; }
      if (!dr.name.trim()) { toast(t('needName')); if (nm) nm.focus(); return; }
      if (dr.method !== 'gift' && !(+dr.amount > 0)) { toast(t('needAmount')); return; }
      if (dr.method === 'gift' && !dr.item.trim()) { toast(t('needItem')); const it = document.getElementById('it'); if (it) it.focus(); return; }
      const cleanName = dr.name.trim().replace(/\s+/g, ' ');
      const dup = S.entries.find(function (x) { return x.eventId === dr.eventId && pkey(x.name) === pkey(cleanName) && x.id !== dr.id; });
      if (dup && !dr.dupOk && S.settings.dupWarn !== false) {
        confirmBox(t('dupWarn', { name: cleanName, amt: dup.method === 'gift' ? dup.item : money(dup.amount) }), t('saveAnyway'), function () { dr.dupOk = true; ACT.saveEntry(); });
        return;
      }
      const a = dr.addr || {};
      const o = { photos: (dr.photos || []).slice(), eventId: dr.eventId, name: cleanName, phone: (dr.phone || '').trim(), note: (dr.note || '').trim(), rel: (dr.rel || '').trim(), method: dr.method, amount: +dr.amount || 0, item: dr.method === 'gift' ? dr.item.trim() : '',
        addr: { area: String(a.area || '').trim(), thana: String(a.thana || '').trim(), district: String(a.district || '').trim() } };
      if (o.rel) { const rr = S.settings.recentRels || []; S.settings.recentRels = [o.rel].concat(rr.filter(function (v) { return v !== o.rel; })).slice(0, 8); }
      let id;
      if (dr.id) {
        const x = S.entries.find(function (e) { return e.id === dr.id; }); const now = Date.now();
        Object.assign(x, o, { updated: now }); x.edits = (x.edits || []).concat([now]).slice(-20);
        save(); toast(t('updated')); ui.draft = null; back(); return;
      }
      o.id = id = uid(); o.created = Date.now(); o.date = todayISO(); S.entries.push(o); S.sel = dr.eventId; save();
      ui.draft = null; stack = [{ name: 'home', p: {} }, { name: 'success', p: { id: id } }]; navDir = 'fwd'; render(); window.scrollTo(0, 0);
    },
    entrySheet: function (d) {
      const x = S.entries.find(function (e) { return e.id === d.v; }); if (!x) return; const ev = evById(x.eventId) || {};
      const as = addrStr(x.addr);
      openSheet('<div style="display:flex;gap:12px;align-items:center;margin-bottom:8px"><div class="avatar">' + esc(initial(x.name)) + '</div><div style="flex:1;min-width:0"><h2 style="margin:0">' + esc(x.name) + '</h2><div class="muted">' + esc(ev.name || '') + '</div></div></div>' +
        '<div class="kv"><span>' + (x.method === 'gift' ? t('m_gift') : t('amount')) + '</span><b>' + (x.method === 'gift' ? esc(x.item) + (x.amount ? ' (~' + moneyH(x.amount) + ')' : '') : moneyH(x.amount)) + '</b></div>' +
        '<div class="kv"><span>' + t('method') + '</span><b>' + t('m_' + x.method) + '</b></div>' +
        (x.phone ? '<div class="kv"><span>' + t('mobile') + '</span><b class="kv-ph"><span class="num">' + esc(x.phone) + '</span><button class="mini" data-x="call">' + ic('phone') + '</button><button class="mini wa" data-x="wa">' + ic('wa') + '</button></b></div>' : '') +
        (as ? '<div class="kv"><span>' + t('address') + '</span><b>' + esc(as) + '</b></div>' : '') +
        (x.rel ? '<div class="kv"><span>' + t('relation') + '</span><b>' + relChip(x.rel) + '</b></div>' : '') +
        (x.note ? '<div class="kv"><span>' + t('relationNote') + '</span><b>' + esc(x.note) + '</b></div>' : '') +
        H('entrySheetExtra', x) + '<div class="kv"><span>' + t('addedAt') + '</span><b>' + fmtDT(x.created) + '</b></div>' +
        (x.updated ? '<div class="kv"><span>' + t('editedAt') + '</span><b>' + fmtDT(x.updated) + (x.edits && x.edits.length ? ' <small class="muted">(' + t('editsN', { n: dg(x.edits.length) }) + ')</small>' : '') + '</b></div>' : '') +
        '<div class="btn-row"><button class="btn" data-x="card">' + ic('card') + t('thankCard') + '</button></div>' +
        '<div class="btn-row"><button class="btn soft" data-x="person">' + ic('user') + t('personHistory') + '</button><button class="btn soft" data-x="rem">' + ic('bell') + t('reminders') + '</button></div>' +
        '<div class="btn-row"><button class="btn ghost" data-x="edit">' + ic('edit') + t('edit') + '</button><button class="btn danger" data-x="del">' + ic('trash') + t('delete') + '</button></div>', function (sh) {
        H('entrySheetBind', sh, x);
        sh.querySelector('[data-x=card]').onclick = function () { closeSheet(); go('card', { id: x.id }); };
        sh.querySelector('[data-x=person]').onclick = function () { closeSheet(); go('person', { key: pkey(x.name) }); };
        sh.querySelector('[data-x=rem]').onclick = function () { reminderForm(null, { name: x.name, entryId: x.id }); };
        if (sh.querySelector('[data-x=call]')) { sh.querySelector('[data-x=call]').onclick = function () { openUrl(telUrl(x.phone)); }; sh.querySelector('[data-x=wa]').onclick = function () { openUrl(waUrl(x.phone)); }; }
        sh.querySelector('[data-x=edit]').onclick = function () { closeSheet(); ui.draft = Object.assign({ showMore: !!(x.phone || x.note || addrStr(x.addr)) }, x, { amount: x.amount ? String(x.amount) : '', addr: Object.assign({ area: '', thana: '', district: '' }, x.addr || {}) }); go('entry'); };
        sh.querySelector('[data-x=del]').onclick = function () {
          const idx = S.entries.indexOf(x); S.entries.splice(idx, 1); save(); closeSheet(); render();
          snackbar(t('deleted') + ': ' + x.name, function () { S.entries.splice(Math.min(idx, S.entries.length), 0, x); save(); render(); });
        };
      });
    },
    listMethod: function (d) { ui.listM = d.v; ui.listQ = ''; go('list'); },
    listM: function (d) { ui.listM = d.v; render(); },
    evTab: function (d) { ui.evTab = d.v; render(); },
    eventSheet: function (d) {
      const e = evById(d.v); const st = stats(e.id);
      openSheet('<h2>' + esc(e.name) + '</h2><div class="muted" style="margin:-8px 0 14px">' + t('t_' + e.type) + (e.date ? ' • ' + fmtDateX(e.date) : '') + (e.place ? ' • ' + esc(e.place) : '') + '</div>' +
        '<div class="ev-sum"><div><small>' + t('totalGifts') + '</small><b>' + moneyH(st.total) + '</b></div><div><small>' + t('totalExpenses') + '</small><b>' + moneyH(st.exp) + '</b></div><div><small>' + t('net') + '</small><b class="' + (st.net >= 0 ? 'pos' : 'neg') + '">' + moneyH(st.net) + '</b></div></div>' +
        '<div class="btn-row"><button class="btn" data-x="open">' + ic('home') + t('home') + '</button><button class="btn" data-x="pdf">' + ic('download') + t('pdf') + '</button></div>' +
        '<div class="btn-row"><button class="btn soft" data-x="stats">' + ic('chart') + t('stats') + '</button><button class="btn soft" data-x="exp">' + ic('wallet') + t('expenses') + '</button></div>' +
        H('eventSheetExtra', e) + '<div class="btn-row"><button class="btn ghost" data-x="edit">' + ic('edit') + t('edit') + '</button></div>', function (sh) {
        sh.querySelector('[data-x=open]').onclick = function () { S.sel = e.id; save(); closeSheet(); tab('home'); };
        sh.querySelector('[data-x=pdf]').onclick = function () { closeSheet(); exportPdf(e.id); };
        sh.querySelector('[data-x=stats]').onclick = function () { closeSheet(); go('stats', { id: e.id }); };
        sh.querySelector('[data-x=exp]').onclick = function () { closeSheet(); go('expenses', { id: e.id }); };
        sh.querySelector('[data-x=edit]').onclick = function () { eventForm(e); };
      });
    },
    stats: function (d) { go('stats', { id: d.v }); },
    expenses: function (d) { go('expenses', { id: d.v }); },
    pdf: function (d) { exportPdf(d.v); },
    pdfAny: function () { pickEvent(t('pickEventPdf'), exportPdf); },
    addExpense: function (d) { expenseForm(d.v); },
    editExpense: function (d) { const x = S.expenses.find(function (y) { return y.id === d.v; }); if (x) expenseForm(x.eventId, x); },
    reminders: function () { go('reminders'); },
    remTab: function (d) { ui.remTab = d.v; render(); },
    addReminder: function (d) { reminderForm(null, { name: d.v || '' }); },
    remEdit: function (d) { const r = S.reminders.find(function (y) { return y.id === d.v; }); if (r) reminderForm(r); },
    remToggle: function (d) {
      const r = S.reminders.find(function (y) { return y.id === d.v; }); if (!r) return;
      r.done = !r.done; r.doneAt = r.done ? Date.now() : null; save(); syncReminders(); render();
      if (r.done) snackbar(t('markDone') + ' ✓', function () { r.done = false; r.doneAt = null; save(); syncReminders(); render(); });
    },
    setPdfStyle: function (d) { S.settings.pdfStyle = d.v === 'color' ? 'color' : 'print'; save(); render(); },
    crashReport: function () { crashSheet(crashInfo() || {}, true); },
    setTheme: function (d) { S.settings.theme = d.v; save(); applyTheme(); render(); },
    person: function (d) { go('person', { key: d.v }); },
    addGiven: function (d) { givenForm(d.v); },
    givenSheet: function (d) { const g = S.given.find(function (x) { return x.id === d.v; }); if (g) givenForm(g.name, g); },
    card: function (d) { go('card', { id: d.v }); },
    cardStyle: function (d) {
      S.settings.cardStyle = d.v; save();
      document.querySelectorAll('[data-act=cardStyle]').forEach(function (b) { b.classList.toggle('on', b.dataset.v === d.v); });
      const r = stack[stack.length - 1]; const x = S.entries.find(function (e) { return e.id === r.p.id; });
      drawThankCard(document.getElementById('cv'), cardOpts(x));
    },
    shareCard: function (d) {
      const x = S.entries.find(function (e) { return e.id === d.v; }); const cv = document.getElementById('cv');
      const data = cv.toDataURL('image/png'); const text = t('shareText', { name: x.name });
      if (nat('shareImage')) { NB.shareImage(data.split(',')[1], text); return; }
      cv.toBlob(function (b) {
        const f = new File([b], 'thank-you.png', { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f], text: text }).catch(function () {});
        else { const a = document.createElement('a'); a.href = data; a.download = 'thank-you-' + Date.now() + '.png'; a.click(); }
      });
    },
    saveCard: function () {
      const data = document.getElementById('cv').toDataURL('image/png');
      if (nat('saveImage')) { NB.saveImage(data.split(',')[1]); return; }
      const a = document.createElement('a'); a.href = data; a.download = 'thank-you-' + Date.now() + '.png'; document.body.appendChild(a); a.click(); a.remove(); toast(t('imgSaved'));
    },
    newGroup: function () { groupForm(); },
    group: function (d) { ui.gFilter = 'all'; go('group', { id: d.v }); },
    gFilter: function (d) { ui.gFilter = d.v; render(); },
    groupMenu: function (d) { groupForm(S.groups.find(function (g) { return g.id === d.v; })); },
    togglePaid: function (d) {
      const g = S.groups.find(function (x) { return x.id === d.g; }); const m = g.members.find(function (x) { return x.id === d.v; });
      m.paid = !m.paid; if (m.paid && !m.amount) m.amount = g.perHead || 0; if (m.paid) m.paidAt = Date.now();
      save(); render(); if (m.paid && !m.amount) memberSheet(g, m);
    },
    memberSheet: function (d) { const g = S.groups.find(function (x) { return x.id === d.g; }); memberSheet(g, g.members.find(function (x) { return x.id === d.v; })); },
    addMembers: function (d) {
      const g = S.groups.find(function (x) { return x.id === d.v; });
      openSheet('<h2>' + t('addMembers') + '</h2><label class="field"><textarea class="input" id="aM" placeholder="' + t('membersPh') + '"></textarea></label>' +
        '<label class="field"><span>' + t('perHead') + ' (' + esc(sym()) + ')</span><input class="input num" inputmode="numeric" id="aA" value="' + (g.perHead ? dg(g.perHead) : '') + '"></label><button class="btn" id="aS">' + t('add') + '</button>', function (sh) {
        sh.querySelector('#aS').onclick = function () {
          const amt = +toWestern(sh.querySelector('#aA').value) || 0;
          sh.querySelector('#aM').value.split(/\n|,|،/).map(function (s) { return s.trim(); }).filter(Boolean).forEach(function (n) { g.members.push({ id: uid(), name: n, paid: false, amount: amt }); });
          save(); closeSheet(); render();
        };
      });
    },
    shareUnpaid: function (d) {
      const g = S.groups.find(function (x) { return x.id === d.v; });
      const list = g.members.filter(function (m) { return !m.paid; }).map(function (m, i) { return dg(i + 1) + '. ' + m.name + (m.amount ? ' — ' + money(m.amount) : ''); });
      share(t('unpaidShareHead', { g: g.name }) + '\n' + list.join('\n'));
    },
    langSheet: function () {
      openSheet('<h2>' + t('language') + '</h2>' + [['bn', 'বাংলা'], ['en', 'English'], ['ar', 'العربية']].map(function (o) { return '<button class="lang-opt ' + (L() === o[0] ? 'on' : '') + '" data-l="' + o[0] + '"><b style="flex:1">' + o[1] + '</b></button>'; }).join(''), function (sh) {
        sh.querySelectorAll('[data-l]').forEach(function (b) { b.onclick = function () { S.settings.lang = b.dataset.l; save(); closeSheet(); render(); syncReminders(); }; });
      });
    },
    curSheet: function () {
      openSheet('<h2>' + t('currency') + '</h2>' + Object.keys(CURRENCIES).map(function (c) { return '<button class="lang-opt ' + (S.settings.currency === c ? 'on' : '') + '" data-c="' + c + '"><div class="lg">' + esc(CURRENCIES[c][L()]) + '</div><b style="flex:1;font-size:15px">' + esc(CURRENCIES[c].label) + '</b></button>'; }).join(''), function (sh) {
        sh.querySelectorAll('[data-c]').forEach(function (b) { b.onclick = function () { S.settings.currency = b.dataset.c; save(); closeSheet(); render(); }; });
      });
    },
    toggleArDigits: function () { S.settings.arDigits = !S.settings.arDigits; save(); render(); },
    togglePin: function () {
      if (S.settings.pinHash) { confirmBox(t('pinOff') + '?', t('done'), function () { S.settings.pinHash = null; S.settings.pinSalt = null; save(); toast(t('pinOff')); render(); }); return; }
      ui.pinBuf = ''; ui.pinFirst = ''; go('lock', { mode: 'set' });
    },
    pinKey: function (d) {
      const r = stack[stack.length - 1]; const mode = r.p.mode;
      if (d.v === 'del') ui.pinBuf = ui.pinBuf.slice(0, -1); else if (ui.pinBuf.length < 4) ui.pinBuf += d.v;
      document.querySelectorAll('#pinDots i').forEach(function (e, i) { e.classList.toggle('on', ui.pinBuf.length > i); });
      if (ui.pinBuf.length < 4) return;
      const pin = ui.pinBuf;
      setTimeout(function () {
        ui.pinBuf = '';
        if (mode === 'set') {
          if (!ui.pinFirst) { ui.pinFirst = pin; render(); return; }
          if (ui.pinFirst !== pin) { ui.pinFirst = ''; toast(t('pinMismatch')); render(); return; }
          const salt = uid(); S.settings.pinSalt = salt; S.settings.pinHash = sha256(salt + ':' + pin); ui.pinFirst = ''; save(); unlocked = true; toast(t('pinOn')); tab('settings');
        } else {
          if (sha256(S.settings.pinSalt + ':' + pin) === S.settings.pinHash) { unlocked = true; tab('home'); if (ui.openRemAfterUnlock) { ui.openRemAfterUnlock = false; go('reminders'); } }
          else { const dots = document.getElementById('pinDots'); dots.classList.add('shake'); toast(t('wrongPin')); setTimeout(function () { render(); }, 420); }
        }
      }, 120);
    },
    exportJson: function () { download('upohar-khata-backup-' + todayISO() + '.json', 'application/json', JSON.stringify(Object.assign({}, S, { settings: Object.assign({}, S.settings, { pinHash: null, pinSalt: null }) }), null, 1)); },
    importJson: function () { document.getElementById('importFile').click(); },
    exportCsv: function () {
      const q = function (v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
      const iso = function (ts) { if (!ts) return ''; const d = new Date(ts); return isoOf(d) + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
      const rows = [['Event', 'Event date', 'Name', 'Mobile', 'Village/Area', 'Upazila/Thana', 'District', 'Relation', 'Note', 'Method', 'Amount', 'Gift item', 'Logged at', 'Last edited', 'Currency']];
      S.entries.forEach(function (x) { const e = evById(x.eventId) || {}; const a = addrOf(x); rows.push([e.name, e.date, x.name, x.phone, a.area, a.thana, a.district, x.rel ? (REL.by[x.rel] ? REL.by[x.rel].bn + ' (' + REL.by[x.rel].en + ')' : x.rel) : '', x.note, I18N.en['m_' + x.method], x.amount || 0, x.item, iso(x.created), iso(x.updated), S.settings.currency]); });
      if (S.expenses.length) {
        rows.push([]); rows.push(['Event', 'Expense category', 'Amount', 'Note', 'Date', 'Currency']);
        S.expenses.forEach(function (x) { const e = evById(x.eventId) || {}; rows.push([e.name, I18N.en['e_' + x.category], x.amount, x.note, x.date, S.settings.currency]); });
      }
      download('upohar-khata-entries-' + todayISO() + '.csv', 'text/csv', '\ufeff' + rows.map(function (r) { return r.map(q).join(','); }).join('\n'));
    },
    clearData: function () {
      confirmBox(t('confirmClear'), t('clearData'), function () {
        const keep = { lang: S.settings.lang, currency: S.settings.currency, onboarded: true, theme: S.settings.theme, accent: S.settings.accent, accentCustom: S.settings.accentCustom, fontScale: S.settings.fontScale };
        S = fresh(); Object.assign(S.settings, keep); save(); syncReminders(); ui.lastTotal = {}; toast(t('cleared')); tab('home');
      });
    },
    showIntro: function () { ui.onbI = 0; go('onb'); },
    dev: function () { go('dev'); },
    ai: function () { go('ai'); },
    openLink: function (d) { openUrl(d.v); },
    shareApp: function () { share(t('shareAppText')); },
    feedback: function () { openUrl('mailto:' + DEV.mail + '?subject=' + encodeURIComponent('উপহার খাতা – মতামত')); },
    updates: function () { if (window.UpoharUpdate) window.UpoharUpdate.openSheet(); },
    setSec: function (d) { const o = ui.setOpen || (ui.setOpen = {}); o[d.v] = !o[d.v]; const el = document.querySelector('.sg[data-sec="' + d.v + '"]'); if (el && !ui.setQ) { el.classList.toggle('open', o[d.v]); el.querySelector('.sg-h').setAttribute('aria-expanded', !!o[d.v]); } else render(); },
    setQClear: function () { ui.setQ = ''; render(); },
    cardStyleSet: function (d) { S.settings.cardStyle = d.v; save(); render(); },
    voiceLangSheet: function () {
      openSheet('<h2>' + t('voiceLangS') + '</h2>' + [['auto', t('vlAuto')], ['bn', 'বাংলা'], ['en', 'English'], ['ar', 'العربية']].map(function (o) { return '<button class="lang-opt ' + ((S.settings.voiceLang || 'auto') === o[0] ? 'on' : '') + '" data-l="' + o[0] + '"><b style="flex:1">' + o[1] + '</b></button>'; }).join(''), function (sh) {
        sh.querySelectorAll('[data-l]').forEach(function (b) { b.onclick = function () { S.settings.voiceLang = b.dataset.l; save(); closeSheet(); render(); }; });
      });
    },
    toggleDupWarn: function () { S.settings.dupWarn = S.settings.dupWarn === false; save(); render(); },
    setDefMethod: function (d) { S.settings.defMethod = d.v; save(); render(); },
    clearRecentRels: function () { S.settings.recentRels = []; save(); toast(t('done')); },
    notifPerm: function () { if (nat('requestNotifPermission')) { try { NB.requestNotifPermission(); } catch (e) {} toast(t('notifAsked')); } else if (window.Notification && Notification.requestPermission) { Notification.requestPermission().then(function (r) { toast(r === 'granted' ? t('notifOn') : t('notifOffMsg')); }); } else toast(t('notifNA')); },
    relPick: function () { const d = ui.draft; if (!d) return; relPicker(d.rel || '', function (v) { d.rel = v; render(); }); }
  };

  document.addEventListener('click', function (e) {
    const el = e.target.closest('[data-act]'); if (!el || !$app.contains(el) && !el.closest('.sheet')) return;
    const f = ACT[el.dataset.act]; if (f) { e.preventDefault(); f(el.dataset); }
  });
  let lp; document.addEventListener('pointerdown', function (e) { const k = e.target.closest('[data-act=key][data-v=del]'); if (!k) return; lp = setTimeout(function () { if (ui.draft) { ui.draft.amount = ''; updateAmt(); } }, 600); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) { document.addEventListener(n, function () { clearTimeout(lp); }); });
  document.addEventListener('keydown', function (e) {
    const r = stack[stack.length - 1]; if (!r || e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    if (e.key === 'Escape') back();
    if (sheetOpen) return;
    if (r.name === 'entry' && /^[0-9]$/.test(e.key)) ACT.key({ v: e.key });
    if (r.name === 'entry' && e.key === 'Backspace') ACT.key({ v: 'del' });
  });

  /* ---------- boot ---------- */
  // v2.4: ?lang=en|ar|bn (hreflang links of the web app) picks the language before onboarding
  try { const ql = new URLSearchParams(location.search).get('lang'); if (ql && I18N[ql] && !S.settings.onboarded) S.settings.lang = ql; } catch (e) {}
  window.__upohar = { state: function () { return S; }, go: go, tab: tab, act: ACT, version: VERSION, t: t, dg: dg, esc: esc, ic: ic, toast: toast, openSheet: openSheet, closeSheet: closeSheet, lang: function () { return L(); }, loadDemo: loadDemo, render: render, reportHTML: reportHTML, parseVoice: window.parseVoice, phoneInfo: phoneInfo, openVoice: openVoice, applyTheme: applyTheme,
    VIEWS: VIEWS, ui: ui, save: save, uid: uid, money: money, moneyH: moneyH, num: num, fmtDate: fmtDate, fmtDateX: fmtDateX, fmtDT: fmtDT, isoOf: isoOf, todayISO: todayISO, people: people, pkey: pkey, stats: stats,
    evById: evById, curEvent: curEvent, entriesOf: entriesOf, expensesOf: expensesOf, initial: initial, entryRow: entryRow, remRow: remRow, reminderForm: reminderForm, expenseForm: expenseForm, nat: nat, NB: NB,
    confirmBox: confirmBox, snackbar: snackbar, relLabel: relLabel, relChip: relChip, METHODS: METHODS, TYPES: TYPES, EXP_CATS: EXP_CATS, exportPdf: exportPdf, syncReminders: syncReminders, download: download, share: share,
    toWestern: toWestern, westernDigits: westernDigits, sym: sym, normalize: normalize, fresh: fresh, sha256: sha256, addrStr: addrStr, back: back, crashInfo: crashInfo, crashSheet: crashSheet, sysDark: sysDark, RM: RM, VERSION: VERSION,
    setState: function (n) { S = normalize(n); }, setUnlocked: function (v) { unlocked = !!v; }, isUnlocked: function () { return unlocked; }, stack: function () { return stack; }, setStack: function (st) { stack = st; },
    profReg: profReg, keyFor: keyFor, setKey: function (k) { KEY = k; }, key: function () { return KEY; }, load: load, timeStr: timeStr, dueOf: dueOf, remState: remState, openUrl: openUrl, shortMoney: shortMoney, reportData: reportData, pdfName: pdfName, CURRENCIES: CURRENCIES, aiCtx: aiCtx, importJsonText: importJsonText, setSections: setSections };
  applyTheme();
  if (!S.settings.onboarded) stack = [{ name: 'onb', p: {} }];
  else if (S.settings.pinHash && !unlocked) stack = [{ name: 'lock', p: { mode: 'unlock' } }];
  else stack = [{ name: 'home', p: {} }];
  const start = function () {
    render(); document.body.classList.add('ready'); syncReminders();
    const c = crashInfo(); if (c && c.pending) setTimeout(function () { crashSheet(c, false); }, 700);   // v2.3: the app closed last time
  };
  if (document.fonts && document.fonts.load) { Promise.race([Promise.all([document.fonts.load('400 16px "Tiro Bangla"'), document.fonts.load('600 16px "Poppins"')]), new Promise(function (r) { setTimeout(r, 700); })]).then(start, start); } else start();
})();
