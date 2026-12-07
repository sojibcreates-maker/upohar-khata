/* উপহার খাতা v2.4 — update UI (banner + Settings → আপডেট sheet), one file for all platforms.
   Backends:
     android : window.Android.updState()/updCheck()/updSetAuto(b)/updOpen() — the Java side checks GitHub Releases
               (start, max once per 6 h + a daily background job) and posts the system notification; it calls
               window.onNativeUpdate(state) when a check finishes.
     desktop : window.upoharDesktop.upd* — the Electron main process checks, downloads, verifies, installs (desktop/updater.js).
     web     : service worker — a new deploy is detected by the browser (registration.update), the new worker waits,
               "রিফ্রেশ" tells it to take over and the page reloads.
   State shape: {current, auto, lastCheck, phase: idle|checking|uptodate|available|downloading|ready|error, latest:{version,notes,page,apk},
                 progress:{got,total}, manual, kind, error, file} */
(function () {
  'use strict';
  var U = window.__upohar, C = window.UpdateCore;
  if (!U || !C) return;
  var t = U.t, esc = U.esc, dg = U.dg;
  var html = document.documentElement;
  var A = window.Android && !window.Android.__shim && typeof window.Android.updState === 'function' ? window.Android : null;
  var D = window.upoharDesktop && typeof window.upoharDesktop.updState === 'function' ? window.upoharDesktop : null;
  var KIND = A ? 'android' : D ? 'desktop' : 'web';
  var st = { current: U.version, auto: true, phase: 'idle', latest: null, lastCheck: 0 };
  var webWaiting = null;         // waiting ServiceWorker (web)
  var DISMISS = 'upohar_upd_dismissed';

  function parse(s) { if (!s) return null; if (typeof s === 'object') return s; try { return JSON.parse(s); } catch (e) { return null; } }
  function pull() {
    var n = null;
    try { n = A ? parse(A.updState()) : D ? parse(D.updState()) : null; } catch (e) { n = null; }
    if (n) st = Object.assign({ current: U.version }, n);
    return st;
  }
  function newer() { return !!(st.latest && st.latest.version && C.isNewer(st.latest.version, st.current || U.version)); }
  function dismissed() { try { return localStorage.getItem(DISMISS) === key(); } catch (e) { return false; } }
  function key() { return (st.latest && st.latest.version || '') + ':' + st.phase; }
  function pct() { var p = st.progress; return p && p.total ? Math.min(100, Math.round(p.got * 100 / p.total)) : 0; }
  function mb(n) { return (n / 1048576).toFixed(1) + ' MB'; }

  /* ---------- actions ---------- */
  function check() {
    if (KIND === 'web') {
      st.phase = 'checking'; refresh();
      var done = function () { if (st.phase === 'checking') st.phase = webWaiting ? 'available' : 'uptodate'; st.lastCheck = Date.now(); refresh(); };
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
        navigator.serviceWorker.getRegistration().then(function (r) { if (!r) { done(); return; } return r.update().then(function () { setTimeout(done, 1500); }); }).catch(done);
      } else done();
      return;
    }
    st.phase = 'checking'; refresh();
    if (A) { try { A.updCheck(); } catch (e) { st.phase = 'error'; refresh(); } return; }
    D.updCheck().then(function (s) { if (s) { st = Object.assign(st, s); refresh(); } });
  }
  function primary() {
    if (KIND === 'web') { applyWeb(); return; }
    if (A) { try { A.updOpen(); } catch (e) {} return; }
    if (st.phase === 'ready') { if (st.manual) D.updOpenFile(); else D.updInstall(); return; }
    D.updOpenPage();
  }
  function setAuto(v) {
    st.auto = !!v;
    if (A) { try { A.updSetAuto(!!v); if (v && A.requestNotifPermission) A.requestNotifPermission(); } catch (e) {} }
    if (D) D.updSetAuto(!!v).then(function (s) { if (s) { st = Object.assign(st, s); refresh(); } });
    refresh();
  }
  function applyWeb() {
    if (webWaiting) { try { webWaiting.postMessage({ type: 'skipWaiting' }); } catch (e) { location.reload(); } }
    else location.reload();
  }

  /* ---------- banner ---------- */
  function bannerModel() {
    if (dismissed()) return null;
    if (KIND === 'web') return st.phase === 'available' && webWaiting ? { text: t('updWebNew'), btn: t('updRefresh') } : null;
    if (!newer()) return null;
    var v = dg(st.latest.version);
    if (st.phase === 'downloading') return { text: t('updDownloading', { v: v }), sub: dg(pct() + '%') + (st.progress && st.progress.total ? ' · ' + dg(mb(st.progress.got)) + ' / ' + dg(mb(st.progress.total)) : ''), bar: pct() };
    if (st.phase === 'ready') return st.manual ? { text: st.kind === 'deb' ? t('updManualDeb') : t('updManual'), btn: t('updOpenFile') } : { text: t('updReady'), sub: 'v' + v, btn: t('updRestart') };
    if (KIND === 'android' || st.phase === 'available' || st.phase === 'uptodate' || st.phase === 'idle' || st.phase === 'error') return { text: t('updAvailable', { v: v }), btn: KIND === 'android' ? t('updDownload') : t('updOpenPage') };
    return null;
  }
  function renderBanner() {
    var m = bannerModel(), el = document.getElementById('updBar');
    if (!m) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'updBar'; el.className = 'upd-bar'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.innerHTML = '<button class="ub-main" data-u="sheet"><span class="ub-ic">' + window.ic('download') + '</span><span class="ub-t"><b>' + esc(m.text) + '</b>' + (m.sub ? '<small>' + esc(m.sub) + '</small>' : '') + '</span></button>' +
      (m.btn ? '<button class="ub-btn" data-u="go">' + esc(m.btn) + '</button>' : '') +
      (st.phase !== 'downloading' ? '<button class="ub-x" data-u="x" aria-label="close">×</button>' : '') +
      (m.bar != null ? '<i class="ub-prog" style="width:' + m.bar + '%"></i>' : '');
    el.querySelector('[data-u=sheet]').onclick = openSheet;
    var g = el.querySelector('[data-u=go]'); if (g) g.onclick = primary;
    var x = el.querySelector('[data-u=x]'); if (x) x.onclick = function () { try { localStorage.setItem(DISMISS, key()); } catch (e) {} el.remove(); };
  }

  /* ---------- Settings → আপডেট sheet ---------- */
  var sheetEl = null;
  function statusLine() {
    if (st.phase === 'checking') return t('updChecking');
    if (KIND === 'web') return st.phase === 'available' && webWaiting ? t('updWebNew') : st.phase === 'uptodate' ? t('updUpToDate') : t('updWebSub');
    if (st.phase === 'downloading') return t('updDownloading', { v: dg(st.latest.version) }) + ' · ' + dg(pct() + '%');
    if (st.phase === 'ready' && newer()) return st.manual ? (st.kind === 'deb' ? t('updManualDeb') : t('updManual')) : t('updReady');
    if (newer()) return t('updAvailable', { v: dg(st.latest.version) });
    if (st.phase === 'error') return t('updError');
    if (st.phase === 'uptodate' || st.lastCheck) return t('updUpToDate');
    return t('updNever');
  }
  function lastLine() {
    if (!st.lastCheck) return '';
    var d = new Date(st.lastCheck);
    var s = d.toLocaleString(U.lang() === 'ar' ? 'ar' : U.lang() === 'bn' ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    return t('updLast', { t: s });
  }
  function sheetHTML() {
    var nw = newer() || (KIND === 'web' && webWaiting);
    var notes = st.latest && st.latest.notes ? C.notesLines(st.latest.notes, 16) : [];
    var showAuto = KIND !== 'web';
    var btn = '';
    if (KIND === 'web' && webWaiting) btn = '<button class="btn" data-u="go">' + window.ic('download') + esc(t('updRefresh')) + '</button>';
    else if (nw && KIND === 'android') btn = '<button class="btn" data-u="go">' + window.ic('download') + esc(t('updDownload')) + '</button>';
    else if (nw && KIND === 'desktop' && st.phase === 'ready') btn = '<button class="btn" data-u="go">' + esc(st.manual ? t('updOpenFile') : t('updRestart')) + '</button>';
    return '<div class="upd-sheet"><h2>' + esc(t('updTitle')) + '</h2>' +
      '<div class="upd-vers"><div><small>' + esc(t('updCurrent')) + '</small><b class="num">v' + esc(dg(st.current || U.version)) + '</b></div>' +
      (st.latest && st.latest.version ? '<div><small>' + esc(t('updLatest')) + '</small><b class="num' + (nw ? ' new' : '') + '">v' + esc(dg(st.latest.version)) + '</b></div>' : '') + '</div>' +
      '<div class="upd-status ' + (nw ? 'new' : st.phase === 'error' ? 'err' : '') + '" id="updStatus">' + esc(statusLine()) + (lastLine() ? '<small>' + esc(lastLine()) + '</small>' : '') + '</div>' +
      (st.phase === 'downloading' ? '<div class="upd-prog"><i style="width:' + pct() + '%"></i></div>' : '') +
      (nw && KIND !== 'web' ? '<div class="upd-notes"><h3>' + esc(t('updChangelog')) + '</h3>' + (notes.length ? '<ul>' + notes.map(function (l) { return '<li>' + esc(l.replace(/^•\s*/, '')) + '</li>'; }).join('') + '</ul>' : '<p class="muted">' + esc(t('updNoNotes')) + '</p>') + '</div>' : '') +
      (showAuto ? '<button class="set-row" data-u="auto"><div class="s-t">' + esc(t('updAuto')) + '<div class="muted">' + esc(KIND === 'desktop' ? t('updAutoSubDesk') : t('updAutoSub')) + '</div></div><span class="switch ' + (st.auto ? 'on' : '') + '"></span></button>' : '') +
      '<div class="btn-row">' + (btn ? btn : '') + '<button class="btn ghost" data-u="check"' + (st.phase === 'checking' || st.phase === 'downloading' ? ' disabled' : '') + '>' + esc(t('updCheckNow')) + '</button></div>' +
      (KIND !== 'web' ? '<button class="upd-link" data-u="page">' + esc(t('updOpenPage')) + ' ↗</button>' : '') + '</div>';
  }
  function bindSheet(sh) {
    sheetEl = sh;
    var g = sh.querySelector('[data-u=go]'); if (g) g.onclick = primary;
    var c = sh.querySelector('[data-u=check]'); if (c) c.onclick = check;
    var a = sh.querySelector('[data-u=auto]'); if (a) a.onclick = function () { setAuto(!st.auto); };
    var p = sh.querySelector('[data-u=page]'); if (p) p.onclick = function () {
      var u = (st.latest && st.latest.page) || C.WEB_LATEST;
      if (D) D.updOpenPage(); else if (window.Android && window.Android.openUrl) window.Android.openUrl(u); else window.open(u, '_blank', 'noopener');
    };
  }
  function openSheet() { pull(); U.openSheet('<div id="updSheetBox">' + sheetHTML() + '</div>', bindSheet, function () { sheetEl = null; }); }
  function refreshSheet() {
    var box = document.getElementById('updSheetBox'); if (!box) { sheetEl = null; return; }
    box.innerHTML = sheetHTML(); bindSheet(box);
  }
  function refreshRow() { var r = document.getElementById('updRowSub'); if (r) r.textContent = rowText(); }
  function rowText() { return statusLine(); }
  function refresh() { renderBanner(); refreshSheet(); refreshRow(); }

  /* ---------- wiring ---------- */
  window.onNativeUpdate = function (s) { s = parse(s); if (s) st = Object.assign({ current: U.version }, s); refresh(); };
  if (D && D.onUpdStatus) D.onUpdStatus(function (s) { if (s) { st = Object.assign({ current: U.version }, s); refresh(); } });

  if (KIND === 'web' && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    var reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (webWaiting && !reloading) { reloading = true; location.reload(); } });
    var watch = function (reg) {
      if (!reg) return;
      var found = function (w) { if (w && navigator.serviceWorker.controller) { webWaiting = w; st.phase = 'available'; refresh(); } };
      if (reg.waiting) found(reg.waiting);
      reg.addEventListener('updatefound', function () {
        var w = reg.installing; if (!w) return;
        w.addEventListener('statechange', function () { if (w.state === 'installed') found(w); });
      });
      // look for a new deploy now and then (browsers also check on every navigation)
      setInterval(function () { reg.update().catch(function () {}); }, 60 * 60 * 1000);
      document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') reg.update().catch(function () {}); });
    };
    (window.UpoharPlatform && window.UpoharPlatform.swReady ? window.UpoharPlatform.swReady : navigator.serviceWorker.getRegistration()).then(watch, function () {});
  }

  window.UpoharUpdate = { openSheet: openSheet, check: check, state: function () { return st; }, rowText: rowText, refresh: refresh, kind: KIND, _setWaiting: function (w) { webWaiting = w; st.phase = 'available'; refresh(); } };
  pull();
  refresh();
})();
