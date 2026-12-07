/* উপহার খাতা v2.5 — core additions: look (accent colour, large text, Bangla/Hijri dates), several khatas (profiles),
   photos on entries, biometric unlock, password-protected (AES-GCM) backups + auto backup, Excel export/import,
   Android home-screen widget feed, Settings rows for all of these. Everything is on-device. */
(function () {
  'use strict';
  const U = window.__upohar; if (!U) return;
  const HK = window.__hooks = window.__hooks || {};
  const t = U.t, esc = U.esc, dg = U.dg, ic = U.ic, toast = U.toast;
  const S = function () { return U.state(); };
  const L = function () { return U.lang(); };
  const NB = U.NB, nat = U.nat;
  const ACT = U.act;
  window.__v25 = window.__v25 || {};
  const V = window.__v25;

  /* ================= look: accent colour + large text ================= */
  const ACCENTS = { rose: '#C97B84', teal: '#2A9D8F', emerald: '#2E8B57', navy: '#3D5A98', plum: '#8E5A9B', amber: '#C98A2B', slate: '#5B6B7A', crimson: '#B4434F' };
  function hexRgb(h) { h = String(h || '').replace('#', ''); if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join(''); const n = parseInt(h, 16); if (isNaN(n) || h.length !== 6) return null; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function rgbHex(r) { return '#' + r.map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }).join(''); }
  function mix(a, b, k) { return [0, 1, 2].map(function (i) { return a[i] * (1 - k) + b[i] * k; }); }
  function accentVars(hex, dark) {
    const c = hexRgb(hex); if (!c) return null;
    const W = [255, 255, 255], K = [0, 0, 0], D = [21, 17, 19];
    if (dark) {
      const rose = mix(c, W, 0.18);
      return { '--rose': rgbHex(rose), '--rose-l': rgbHex(mix(c, W, 0.35)), '--rose-d': rgbHex(mix(c, W, 0.38)), '--blush': rgbHex(mix(c, D, 0.72)), '--blush2': rgbHex(mix(c, D, 0.82)), '--rose-rgb': rose.map(Math.round).join(',') };
    }
    return { '--rose': rgbHex(c), '--rose-l': rgbHex(mix(c, W, 0.32)), '--rose-d': rgbHex(mix(c, K, 0.14)), '--blush': rgbHex(mix(c, W, 0.82)), '--blush2': rgbHex(mix(c, W, 0.9)), '--line': rgbHex(mix(c, W, 0.88)), '--bg': rgbHex(mix(c, W, 0.96)), '--rose-rgb': c.join(',') };
  }
  const VAR_KEYS = ['--rose', '--rose-l', '--rose-d', '--blush', '--blush2', '--line', '--bg', '--rose-rgb'];
  HK.applyLook = function (st, dark) {
    const root = document.documentElement;
    VAR_KEYS.forEach(function (k) { root.style.removeProperty(k); });
    const a = st.accent || 'rose';
    const hex = a === 'custom' ? st.accentCustom : ACCENTS[a];
    if (a !== 'rose' && hex) { const v = accentVars(hex, dark); if (v) Object.keys(v).forEach(function (k) { root.style.setProperty(k, v[k]); }); }
    const fs = +st.fontScale || 1;
    root.style.setProperty('--fs', String(fs));
    root.classList.toggle('fs-on', fs > 1.01);
    root.setAttribute('data-accent', a);
  };
  V.accentVars = accentVars; V.ACCENTS = ACCENTS;

  /* ================= alternative dates ================= */
  HK.dateAlt = function (iso) {
    const ad = S().settings.altDates || {}; if (!window.CalDates || (!ad.bangla && !ad.hijri)) return '';
    const out = [];
    if (ad.bangla) out.push(esc(CalDates.fmtBangla(iso, L())));
    if (ad.hijri) out.push(esc(CalDates.fmtHijri(iso, L(), +ad.hijriAdj || 0)));
    return out.join(' · ');
  };

  /* ================= several khatas (profiles) ================= */
  const PROF = 'upohar_profiles';
  function reg() { return U.profReg(); }
  function setReg(r) { try { localStorage.setItem(PROF, JSON.stringify(r)); } catch (e) {} }
  function profName(p) { return p && p.name ? p.name : t('mainKhata'); }
  function activeProf() { const r = reg(); return r.list.find(function (p) { return p.id === r.active; }) || r.list[0]; }
  V.profiles = { reg: reg, active: activeProf, name: profName };
  function switchTo(id) {
    const r = reg(); if (!r.list.some(function (p) { return p.id === id; })) return;
    U.save(); r.active = id; setReg(r);
    U.setKey(U.keyFor(id)); U.setState(U.load());
    const st = S();
    if (!st.settings.onboarded) { st.settings.onboarded = true; U.save(); }
    U.applyTheme(); U.syncReminders();
    U.ui.lastTotal = {}; U.ui.setQ = '';
    if (st.settings.pinHash) { U.setUnlocked(false); U.ui.pinBuf = ''; U.ui.bioTried = false; U.setStack([{ name: 'lock', p: { mode: 'unlock' } }]); U.render(); }
    else U.tab('home');
    toast(t('profSwitched', { name: profName(activeProf()) }));
    pushWidget(true);
  }
  function createProf(name, copySettings) {
    const r = reg(); const id = 'p' + U.uid();
    r.list.push({ id: id, name: name, created: Date.now() }); setReg(r);
    const cur = S().settings; const f = U.fresh();
    Object.assign(f.settings, { lang: cur.lang, currency: cur.currency, onboarded: true, theme: cur.theme, accent: cur.accent, accentCustom: cur.accentCustom, fontScale: cur.fontScale, altDates: Object.assign({}, cur.altDates) });
    if (copySettings === false) Object.assign(f.settings, {});
    try { localStorage.setItem(U.keyFor(id), JSON.stringify(f)); } catch (e) { toast('Storage error'); return null; }
    return id;
  }
  function profSheet() {
    const r = reg();
    U.openSheet('<h2>' + t('khatas') + '</h2><div class="muted" style="margin:-8px 0 12px">' + t('khatasSub') + '</div>' +
      r.list.map(function (p) {
        const on = p.id === r.active; let n = 0, lock = false;
        try { const d = JSON.parse(localStorage.getItem(U.keyFor(p.id)) || 'null'); if (d) { n = (d.entries || []).length; lock = !!(d.settings && d.settings.pinHash); } } catch (e) {}
        return '<div class="prof-row' + (on ? ' on' : '') + '"><button class="prof-main" data-p="' + p.id + '"><span class="avatar">' + esc(U.initial(profName(p))) + '</span><span class="pm-t"><b>' + esc(profName(p)) + (lock ? ' ' + ic('lock', 'pm-lock') : '') + '</b><small>' + t('entriesN', { n: dg(n) }) + (on ? ' · ' + t('profActive') : '') + '</small></span></button>' +
          '<button class="icon-btn" data-pe="' + p.id + '" aria-label="' + t('edit') + '">' + ic('edit') + '</button></div>';
      }).join('') +
      '<button class="btn soft mt" id="pfNew">' + ic('plus') + t('profNew') + '</button>', function (sh) {
      sh.querySelectorAll('[data-p]').forEach(function (b) { b.onclick = function () { U.closeSheet(); if (b.dataset.p !== reg().active) switchTo(b.dataset.p); }; });
      sh.querySelectorAll('[data-pe]').forEach(function (b) { b.onclick = function () { profEdit(b.dataset.pe); }; });
      sh.querySelector('#pfNew').onclick = function () { profEdit(null); };
    });
  }
  function profEdit(id) {
    const r = reg(); const p = id ? r.list.find(function (x) { return x.id === id; }) : null;
    U.openSheet('<h2>' + (p ? t('profRename') : t('profNew')) + '</h2>' +
      '<label class="field"><span>' + t('profName') + '</span><input class="input" id="pfN" placeholder="' + t('profNamePh') + '" value="' + esc(p ? p.name : '') + '"></label>' +
      (p ? '' : '<div class="muted" style="margin:-4px 0 10px;font-size:13px">' + t('profNewHint') + '</div>') +
      '<div class="btn-row">' + (p && p.id !== r.active && p.id !== 'main' ? '<button class="btn danger" id="pfDel">' + ic('trash') + '</button>' : '') + '<button class="btn" id="pfS" style="flex:2">' + t('save') + '</button></div>', function (sh) {
      const inp = sh.querySelector('#pfN'); setTimeout(function () { inp.focus(); }, 60);
      if (sh.querySelector('#pfDel')) sh.querySelector('#pfDel').onclick = function () {
        U.confirmBox(t('profDelConfirm', { name: profName(p) }), t('delete'), function () {
          const rr = reg(); rr.list = rr.list.filter(function (x) { return x.id !== p.id; }); setReg(rr);
          try { localStorage.removeItem(U.keyFor(p.id)); } catch (e) {} toast(t('deleted')); U.render();
        });
      };
      sh.querySelector('#pfS').onclick = function () {
        const name = inp.value.trim(); if (!name) { toast(t('needName')); inp.focus(); return; }
        if (p) { const rr = reg(); rr.list.forEach(function (x) { if (x.id === p.id) x.name = name; }); setReg(rr); U.closeSheet(); U.render(); return; }
        const nid = createProf(name); U.closeSheet(); if (nid) switchTo(nid);
      };
    });
  }
  ACT.profSheet = profSheet;
  HK.homeProfile = function () { const r = reg(); if (r.list.length < 2) return ''; return '<button class="prof-chip" data-act="profSheet">' + ic('swap') + '<span>' + esc(profName(activeProf())) + '</span></button>'; };
  // reminders of every khata stay armed (the native side holds one list)
  HK.allReminders = function () {
    const r = reg(); if (r.list.length < 2) return '';
    let all = [];
    r.list.forEach(function (p) {
      if (p.id === r.active) { all = all.concat(S().reminders); return; }
      try { const d = JSON.parse(localStorage.getItem(U.keyFor(p.id)) || 'null'); if (d && Array.isArray(d.reminders)) all = all.concat(d.reminders); } catch (e) {}
    });
    return all;
  };

  /* ================= photos ================= */
  const PH = (function () {
    let dbp = null;
    function db() {
      if (dbp) return dbp;
      dbp = new Promise(function (res, rej) {
        if (!window.indexedDB) { rej(new Error('no idb')); return; }
        let rq; try { rq = indexedDB.open('upohar_photos', 1); } catch (e) { rej(e); return; }
        rq.onupgradeneeded = function () { rq.result.createObjectStore('p'); };
        rq.onsuccess = function () { res(rq.result); }; rq.onerror = function () { rej(rq.error); };
      });
      dbp.catch(function () { dbp = null; });
      return dbp;
    }
    function tx(mode, fn) { return db().then(function (d) { return new Promise(function (res, rej) { const x = d.transaction('p', mode); const st = x.objectStore('p'); const r = fn(st); x.oncomplete = function () { res(r && r.result); }; x.onerror = function () { rej(x.error); }; }); }); }
    const LS = 'upohar_photo_';
    return {
      put: function (id, data) {
        if (nat('photoPut')) { try { if (NB.photoPut(id, data.split(',')[1])) return Promise.resolve(true); } catch (e) {} }
        return tx('readwrite', function (s) { return s.put(data, id); }).then(function () { return true; }, function () { try { localStorage.setItem(LS + id, data); return true; } catch (e) { return false; } });
      },
      get: function (id) {
        if (nat('photoGet')) { try { const d = NB.photoGet(id); if (d) return Promise.resolve(d); } catch (e) {} }
        return tx('readonly', function (s) { return s.get(id); }).then(function (v) { return v || localStorage.getItem(LS + id); }, function () { return localStorage.getItem(LS + id); });
      },
      del: function (id) {
        if (nat('photoDel')) { try { NB.photoDel(id); } catch (e) {} }
        try { localStorage.removeItem(LS + id); } catch (e) {}
        return tx('readwrite', function (s) { return s.delete(id); }).catch(function () {});
      }
    };
  })();
  V.photos = PH;
  function photoIds(st) { const ids = []; st.entries.concat(st.given || []).forEach(function (x) { (x.photos || []).forEach(function (p) { const id = typeof p === 'string' ? p : p && p.id; if (id) ids.push(id); }); }); return ids; }
  function collectPhotos(st) { const ids = photoIds(st); const out = {}; return Promise.all(ids.map(function (id) { return PH.get(id).then(function (d) { if (d) out[id] = d; }); })).then(function () { return out; }); }
  HK.restorePhotos = function (map) { Object.keys(map || {}).forEach(function (id) { PH.put(id, map[id]); }); };
  function compress(file) {
    return new Promise(function (res, rej) {
      const fr = new FileReader();
      fr.onload = function () {
        const img = new Image();
        img.onload = function () {
          const M = 1280; let w = img.naturalWidth, h = img.naturalHeight; const k = Math.min(1, M / Math.max(w, h)); w = Math.round(w * k); h = Math.round(h * k);
          const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
          res(c.toDataURL('image/jpeg', 0.72));
        };
        img.onerror = function () { rej(new Error('image')); }; img.src = fr.result;
      };
      fr.onerror = function () { rej(fr.error); }; fr.readAsDataURL(file);
    });
  }
  V.compress = compress;
  function normPhotos(arr) { return (arr || []).map(function (p) { return typeof p === 'string' ? { id: p, cap: '' } : p; }).filter(function (p) { return p && p.id; }); }
  // fill <img data-ph> once they are on screen
  function fillPhotos(rootEl) { (rootEl || document).querySelectorAll('img[data-ph]:not([data-done])').forEach(function (im) { im.setAttribute('data-done', '1'); PH.get(im.dataset.ph).then(function (d) { if (d) im.src = d; else im.classList.add('ph-miss'); }); }); }
  new MutationObserver(function () { fillPhotos(); }).observe(document.body, { childList: true, subtree: true });
  function thumbs(list, editable) {
    return '<div class="ph-strip">' + list.map(function (p, i) { return '<div class="ph-th"><img data-ph="' + esc(p.id) + '" alt="" data-act="photoView" data-v="' + esc(p.id) + '">' + (editable ? '<button class="ph-x" data-act="photoDel" data-v="' + i + '" aria-label="' + t('delete') + '">' + ic('close') + '</button>' : '') + (p.cap ? '<small>' + esc(p.cap) + '</small>' : '') + '</div>'; }).join('') + '</div>';
  }
  HK.entryExtra = function (d) {
    d.photos = normPhotos(d.photos);
    return '<div class="ph-box"><div class="ph-head"><span>' + ic('image') + t('photoNote') + '</span>' +
      '<label class="ph-btn">' + ic('camera') + '<span>' + t('camera') + '</span><input type="file" accept="image/*" capture="environment" class="hide" data-phin="1"></label>' +
      '<label class="ph-btn">' + ic('image') + '<span>' + t('gallery') + '</span><input type="file" accept="image/*" multiple class="hide" data-phin="1"></label></div>' +
      (d.photos.length ? thumbs(d.photos, true) + '<input class="input ph-cap" id="phCap" placeholder="' + t('photoCapPh') + '" value="' + esc((d.photos[0] && d.photos[0].cap) || '') + '">' : '') + '</div>';
  };
  document.addEventListener('change', function (e) {
    const inp = e.target; if (!inp || !inp.dataset || !inp.dataset.phin) return;
    const d = U.ui.draft; const files = Array.prototype.slice.call(inp.files || []); inp.value = '';
    if (!d || !files.length) return;
    d.photos = normPhotos(d.photos);
    Promise.all(files.slice(0, 6).map(function (f) { return compress(f).then(function (data) { const id = 'ph' + U.uid(); return PH.put(id, data).then(function (ok) { if (ok) d.photos.push({ id: id, cap: '' }); else toast(t('photoFail')); }); }, function () { toast(t('photoFail')); }); }))
      .then(function () { syncDraft(); U.render(); });
  });
  document.addEventListener('input', function (e) { if (e.target && e.target.id === 'phCap' && U.ui.draft && U.ui.draft.photos && U.ui.draft.photos[0]) U.ui.draft.photos[0].cap = e.target.value; });
  function syncDraft() { const nm = document.getElementById('nm'); if (nm && U.ui.draft) U.ui.draft.name = nm.value; }
  ACT.photoDel = function (dd) { const d = U.ui.draft; if (!d) return; syncDraft(); d.photos = normPhotos(d.photos); const p = d.photos.splice(+dd.v, 1)[0]; const used = p && S().entries.some(function (x) { return normPhotos(x.photos).some(function (q) { return q.id === p.id; }); }); if (p && !used) PH.del(p.id); U.render(); };
  ACT.photoView = function (dd) {
    PH.get(dd.v).then(function (data) {
      if (!data) return;
      const o = document.createElement('div'); o.className = 'ph-view'; o.innerHTML = '<img alt="" src="' + data + '"><button class="icon-btn" aria-label="close">' + ic('close') + '</button>';
      o.onclick = function () { o.remove(); }; document.body.appendChild(o);
    });
  };
  HK.entrySheetExtra = function (x) { const ps = normPhotos(x.photos); return ps.length ? '<div class="kv kv-photos"><span>' + t('photos') + '</span>' + thumbs(ps, false) + '</div>' : ''; };

  /* ================= biometric unlock ================= */
  function bioState() { if (!nat('bioAvailable')) return 'none'; try { return String(NB.bioAvailable() || 'none'); } catch (e) { return 'none'; } }
  V.bioState = bioState;
  function bioPrompt(cb) {
    window.onNativeBio = function (r) { window.onNativeBio = null; cb(r || { ok: false }); };
    try { NB.bioAuth(t('bioTitle'), t('bioSub'), t('bioUsePin')); } catch (e) { window.onNativeBio = null; cb({ ok: false, err: String(e) }); }
  }
  HK.lockExtra = function () { const st = S().settings; if (!st.bio || bioState() !== 'ok') return ''; return '<button class="btn soft mt bio-btn" data-act="bioUnlock" style="max-width:320px">' + ic('finger') + t('bioUnlock') + '</button>'; };
  HK.lockAfter = function () { const st = S().settings; if (!st.bio || bioState() !== 'ok' || U.ui.bioTried) return; U.ui.bioTried = true; setTimeout(ACT.bioUnlock, 350); };
  ACT.bioUnlock = function () {
    bioPrompt(function (r) {
      if (!r.ok) { if (r.err && r.err !== 'cancel') toast(t('bioFail')); return; }
      U.setUnlocked(true); U.ui.bioTried = false; U.tab('home');
      if (U.ui.openRemAfterUnlock) { U.ui.openRemAfterUnlock = false; U.go('reminders'); }
    });
  };
  ACT.toggleBio = function () {
    const st = S().settings;
    if (st.bio) { st.bio = false; U.save(); U.render(); toast(t('bioOff')); return; }
    const b = bioState();
    if (b !== 'ok') { toast(t(b === 'nohw' ? 'bioNoHw' : b === 'none_enrolled' ? 'bioNoEnroll' : 'bioNA')); return; }
    if (!st.pinHash) { toast(t('bioNeedPin')); return; }
    bioPrompt(function (r) { if (r.ok) { st.bio = true; U.save(); U.render(); toast(t('bioOn')); } else if (r.err !== 'cancel') toast(t('bioFail')); });
  };
  // PIN turned off → biometric off too
  const oldTogglePin = ACT.togglePin;
  ACT.togglePin = function (d) { oldTogglePin(d); const st = S().settings; if (!st.pinHash && st.bio) { st.bio = false; U.save(); } };
  // lock screen is shown again → biometric may run again
  const oldLang = null; void oldLang;

  /* ================= bytes download (xlsx etc.) ================= */
  function b64(u8) { let s = ''; const CH = 0x8000; for (let i = 0; i < u8.length; i += CH) s += String.fromCharCode.apply(null, u8.subarray(i, i + CH)); return btoa(s); }
  function unb64(s) { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
  V.b64 = b64; V.unb64 = unb64;
  function downloadBytes(name, mime, u8) {
    if (nat('saveFileB64')) { NB.saveFileB64(name, mime, b64(u8)); return; }
    const bl = new Blob([u8], { type: mime }); const a = document.createElement('a'); a.href = URL.createObjectURL(bl); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 800); toast(t('exported'));
  }
  V.downloadBytes = downloadBytes;

  /* ================= encrypted backup (AES-GCM 256, PBKDF2-SHA256) ================= */
  const ITER = 250000; const FMT = 'upohar-khata-encrypted';
  function subtle() { return window.crypto && window.crypto.subtle; }
  function rnd(n) { const a = new Uint8Array(n); crypto.getRandomValues(a); return a; }
  function deriveBits(pass, salt, iter) {
    return subtle().importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits'])
      .then(function (k) { return subtle().deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt, iterations: iter }, k, 256); })
      .then(function (bits) { return new Uint8Array(bits); });
  }
  function aesKey(raw) { return subtle().importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']); }
  function encryptWithRaw(obj, raw, salt, iter) {
    const iv = rnd(12);
    return aesKey(raw).then(function (k) { return subtle().encrypt({ name: 'AES-GCM', iv: iv }, k, new TextEncoder().encode(JSON.stringify(obj))); })
      .then(function (ct) { return JSON.stringify({ format: FMT, v: 1, app: 'উপহার খাতা', appVersion: U.VERSION, created: new Date().toISOString(), kdf: { name: 'PBKDF2', hash: 'SHA-256', iter: iter, salt: b64(salt) }, alg: 'AES-GCM', iv: b64(iv), data: b64(new Uint8Array(ct)) }); });
  }
  function encrypt(obj, pass) { const salt = rnd(16); return deriveBits(pass, salt, ITER).then(function (raw) { return encryptWithRaw(obj, raw, salt, ITER); }); }
  function isEnc(o) { return o && o.format === FMT && o.data && o.iv && o.kdf; }
  function decrypt(o, pass) {
    return deriveBits(pass, unb64(o.kdf.salt), +o.kdf.iter || ITER).then(aesKey)
      .then(function (k) { return subtle().decrypt({ name: 'AES-GCM', iv: unb64(o.iv) }, k, unb64(o.data)); })
      .then(function (pt) { return JSON.parse(new TextDecoder().decode(pt)); });
  }
  V.crypto = { encrypt: encrypt, decrypt: decrypt, isEnc: isEnc, encryptWithRaw: encryptWithRaw, deriveBits: deriveBits };
  function backupPayload() {
    const st = S();
    const o = JSON.parse(JSON.stringify(st)); o.settings.pinHash = null; o.settings.pinSalt = null; o.settings.bio = false;
    if (o.settings.autoBackup) delete o.settings.autoBackup.k;
    o.__khata = profName(activeProf());
    return collectPhotos(st).then(function (ph) { if (Object.keys(ph).length) o.__photos = ph; return o; });
  }
  function stamp() { const d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '_' + p(d.getHours()) + p(d.getMinutes()); }
  function passSheet(title, sub, confirm2, cb) {
    U.openSheet('<h2>' + title + '</h2><div class="muted" style="margin:-8px 0 12px;font-size:13.5px">' + sub + '</div>' +
      '<label class="field"><span>' + t('bkPass') + '</span><input class="input" type="password" id="bkP" autocomplete="new-password"></label>' +
      (confirm2 ? '<label class="field"><span>' + t('bkPass2') + '</span><input class="input" type="password" id="bkP2" autocomplete="new-password"></label>' : '') +
      '<button class="btn" id="bkGo">' + ic('lock') + t('continue') + '</button>', function (sh) {
      const p1 = sh.querySelector('#bkP'); setTimeout(function () { p1.focus(); }, 60);
      sh.querySelector('#bkGo').onclick = function () {
        const a = p1.value; if (a.length < 6) { toast(t('bkPassShort')); return; }
        if (confirm2 && a !== sh.querySelector('#bkP2').value) { toast(t('bkPassMismatch')); return; }
        cb(a);
      };
    });
  }
  ACT.encBackup = function () {
    if (!subtle()) { toast(t('bkNoCrypto')); return; }
    passSheet(t('bkEncTitle'), t('bkEncSub'), true, function (pass) {
      U.openSheet('<div class="center fprog"><div class="spin"></div><h2>' + t('bkWorking') + '</h2></div>');
      backupPayload().then(function (o) { return encrypt(o, pass); }).then(function (txt) {
        U.closeSheet(); U.download('UpoharKhata_backup_' + stamp() + '.ukb', 'application/json', txt);
      }).catch(function (e) { U.closeSheet(); toast(t('bkFail') + ' ' + (e && e.message || '')); });
    });
  };
  ACT.exportJson = function () {
    backupPayload().then(function (o) { U.download('upohar-khata-backup-' + U.todayISO() + '.json', 'application/json', JSON.stringify(o, null, 1)); });
  };
  function restoreEncrypted(o) {
    if (!subtle()) { toast(t('bkNoCrypto')); return; }
    passSheet(t('bkRestoreTitle'), t('bkRestoreSub', { date: esc(String(o.created || '').slice(0, 16).replace('T', ' ')) }), false, function (pass) {
      decrypt(o, pass).then(function (d) { U.closeSheet(); U.importJsonText(d); }, function () { toast(t('bkWrongPass')); });
    });
  }
  V.restoreEncrypted = restoreEncrypted;
  HK.importFile = function (f) {
    const nm = String(f.name || '').toLowerCase();
    if (/\.xlsx$/.test(nm) || f.type === XLSX.MIME) { const r = new FileReader(); r.onload = function () { xlsxImport(new Uint8Array(r.result), f.name); }; r.readAsArrayBuffer(f); return true; }
    const r = new FileReader();
    r.onload = function () { let o = null; try { o = JSON.parse(r.result); } catch (e) {} if (isEnc(o)) restoreEncrypted(o); else U.importJsonText(r.result); };
    r.readAsText(f); return true;
  };

  /* ---------- auto backup ---------- */
  function abCfg() { const st = S(); st.settings.autoBackup = Object.assign({ freq: 'off', keep: 5, last: 0 }, st.settings.autoBackup || {}); return st.settings.autoBackup; }
  function abSupported() { return nat('autoBackupSave'); }
  V.abSupported = abSupported;
  function abDue() { const c = abCfg(); if (c.freq === 'off' || !c.k || !abSupported()) return false; const gap = c.freq === 'weekly' ? 7 * 864e5 : 864e5; return Date.now() - (c.last || 0) >= gap - 60000; }
  let abRunning = false;
  function runAuto(force) {
    if (abRunning || (!force && !abDue())) return Promise.resolve(false);
    const c = abCfg(); if (!c.k) return Promise.resolve(false);
    abRunning = true;
    const name = 'UpoharKhata_auto_' + stamp() + '.ukb';
    return backupPayload().then(function (o) { return encryptWithRaw(o, unb64(c.k.raw), unb64(c.k.salt), c.k.iter); }).then(function (txt) {
      return new Promise(function (res) {
        window.onNativeAutoBackup = function (r) { window.onNativeAutoBackup = null; res(r || {}); };
        try { NB.autoBackupSave(name, txt, +c.keep || 5); } catch (e) { res({ ok: false, error: String(e) }); }
        setTimeout(function () { if (window.onNativeAutoBackup) { window.onNativeAutoBackup = null; res({ ok: false, error: 'timeout' }); } }, 20000);
      });
    }).then(function (r) {
      abRunning = false; const cc = abCfg();
      if (r.ok) { cc.last = Date.now(); cc.lastName = r.name || name; cc.lastPath = r.path || ''; cc.err = ''; } else cc.err = r.error || 'fail';
      try { localStorage.setItem(U.key(), JSON.stringify(S())); } catch (e) {}
      return !!r.ok;
    }, function (e) { abRunning = false; abCfg().err = String(e && e.message || e); return false; });
  }
  V.runAuto = runAuto;
  ACT.autoBackupSheet = function () {
    const c = abCfg();
    if (!abSupported()) { U.openSheet('<h2>' + t('abTitle') + '</h2><p class="muted">' + t('abWebNote') + '</p><button class="btn" data-act="encBackup">' + ic('lock') + t('bkEncRow') + '</button>'); return; }
    const sel = function (k, v, opts) { return '<div class="seg">' + opts.map(function (o) { return '<button class="' + (String(v) === String(o[0]) ? 'on' : '') + '" data-' + k + '="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>'; };
    U.openSheet('<h2>' + t('abTitle') + '</h2><div class="muted" style="margin:-8px 0 12px;font-size:13.5px">' + t('abSub') + '</div>' +
      '<div class="field"><span>' + t('abFreq') + '</span>' + sel('f', c.freq, [['off', t('abOff')], ['daily', t('abDaily')], ['weekly', t('abWeekly')]]) + '</div>' +
      '<div class="field"><span>' + t('abKeep') + '</span>' + sel('k', c.keep, [[3, dg(3)], [5, dg(5)], [10, dg(10)], [20, dg(20)]]) + '</div>' +
      '<div class="kv"><span>' + t('abPassword') + '</span><b>' + (c.k ? '✓ ' + t('abPassSet') : t('abPassNone')) + '</b></div>' +
      '<div class="kv"><span>' + t('abLast') + '</span><b>' + (c.last ? esc(U.fmtDT(c.last)) : '—') + (c.err ? ' <small class="neg">(' + esc(t('abErr')) + ')</small>' : '') + '</b></div>' +
      '<div class="kv"><span>' + t('abWhere') + '</span><b>' + esc(nat('autoBackupFolder') ? NB.autoBackupFolder() : 'Download/UpoharKhata/AutoBackup') + '</b></div>' +
      '<div class="btn-row"><button class="btn soft" id="abPass">' + ic('key') + (c.k ? t('abChangePass') : t('abSetPass')) + '</button><button class="btn" id="abNow">' + ic('archive') + t('abNow') + '</button></div>' +
      '<button class="btn ghost mt" id="abList">' + ic('upload') + t('abRestore') + '</button>', function (sh) {
      sh.querySelectorAll('[data-f]').forEach(function (b) { b.onclick = function () { if (b.dataset.f !== 'off' && !abCfg().k) { toast(t('abNeedPass')); return; } abCfg().freq = b.dataset.f; U.save(); ACT.autoBackupSheet(); }; });
      sh.querySelectorAll('[data-k]').forEach(function (b) { b.onclick = function () { abCfg().keep = +b.dataset.k; U.save(); ACT.autoBackupSheet(); }; });
      sh.querySelector('#abPass').onclick = function () {
        if (!subtle()) { toast(t('bkNoCrypto')); return; }
        passSheet(t('abSetPass'), t('abPassSub'), true, function (pass) {
          const salt = rnd(16); deriveBits(pass, salt, ITER).then(function (raw) { const cc = abCfg(); cc.k = { raw: b64(raw), salt: b64(salt), iter: ITER }; if (cc.freq === 'off') cc.freq = 'weekly'; U.save(); toast(t('abPassSaved')); ACT.autoBackupSheet(); });
        });
      };
      sh.querySelector('#abNow').onclick = function () { if (!abCfg().k) { toast(t('abNeedPass')); return; } toast(t('bkWorking')); runAuto(true).then(function (ok) { toast(ok ? t('abDone') : t('bkFail')); ACT.autoBackupSheet(); }); };
      sh.querySelector('#abList').onclick = function () { abRestoreList(); };
    });
  };
  function abRestoreList() {
    let list = []; try { list = JSON.parse(NB.autoBackupList() || '[]'); } catch (e) {}
    U.openSheet('<h2>' + t('abRestore') + '</h2>' + (list.length ? list.map(function (f) { return '<button class="set-row" data-n="' + esc(f.name) + '"><div class="s-ic">' + ic('archive') + '</div><div class="s-t">' + esc(f.name) + '<div class="muted">' + esc(U.fmtDT(f.time)) + ' · ' + dg(Math.max(1, Math.round((f.size || 0) / 1024))) + ' KB</div></div></button>'; }).join('') : '<p class="muted">' + t('abNone') + '</p>') +
      '<button class="btn ghost mt" data-act="importJson">' + ic('upload') + t('abPickFile') + '</button>', function (sh) {
      sh.querySelectorAll('[data-n]').forEach(function (b) { b.onclick = function () { let txt = ''; try { txt = NB.autoBackupRead(b.dataset.n); } catch (e) {} let o = null; try { o = JSON.parse(txt); } catch (e) {} if (isEnc(o)) restoreEncrypted(o); else toast(t('badFile')); }; });
    });
  }
  let abTimer = null;
  function scheduleAuto() { clearTimeout(abTimer); abTimer = setTimeout(function () { runAuto(false); }, 8000); }

  /* ================= Android home-screen widget feed ================= */
  let wTimer = null;
  function pushWidget(now) {
    if (!nat('widgetUpdate')) return;
    clearTimeout(wTimer);
    wTimer = setTimeout(function () {
      try {
        const st = S(); const ev = U.curEvent(); const today = U.todayISO();
        let tot = 0, td = 0, guests = 0;
        if (ev) { const s = U.stats(ev.id); tot = s.total; guests = s.guests; U.entriesOf(ev.id).forEach(function (x) { if (x.method !== 'gift' && U.isoOf(new Date(x.created || 0)) === today) td += +x.amount || 0; }); }
        let days = null; if (ev && ev.date) days = Math.round((new Date(ev.date + 'T00:00:00') - new Date(today + 'T00:00:00')) / 864e5);
        const locked = !!st.settings.pinHash;
        const o = { app: t('appName'), khata: reg().list.length > 1 ? profName(activeProf()) : '', event: ev ? ev.name : t('wNoEvent'), lang: L(), rtl: L() === 'ar', locked: locked,
          total: ev ? (locked ? '••••' : U.money(tot)) : '', totalLbl: t('totalAmount'), today: ev && !locked ? t('wToday', { amt: U.money(td) }) : '', guests: ev ? t('guestsN', { n: dg(guests) }) : '',
          countdown: days == null ? '' : days > 0 ? t('cdDays', { n: dg(days) }) : days === 0 ? t('cdToday') : '', add: t('wAdd'), updated: Date.now(),
          eventDate: ev && ev.date ? String(ev.date).slice(0, 10) : '', cdTpl: t('cdDays'), cdToday: t('cdToday'), todayDate: today, color: (getComputedStyle(document.documentElement).getPropertyValue('--rose') || '').trim() };
        NB.widgetUpdate(JSON.stringify(o));
      } catch (e) {}
    }, now ? 50 : 1200);
  }
  V.pushWidget = pushWidget;
  const prevAfter = HK.afterSave;
  HK.afterSave = function (st) { if (prevAfter) prevAfter(st); pushWidget(false); if (abCfg().freq !== 'off') scheduleAuto(); };

  /* ================= Excel (.xlsx) export ================= */
  function relTxt(k) { return k ? (window.REL && REL.by[k] ? REL.label(k, L()) : k) : ''; }
  ACT.exportXlsx = function () {
    const st = S(); const evName = function (id) { const e = U.evById(id); return e ? e.name : ''; };
    const H = ['xEvent', 'xEvDate', 'xName', 'xMobile', 'xArea', 'xThana', 'xDistrict', 'xRelation', 'xNote', 'xMethod', 'xAmount', 'xItem', 'xDate'].map(function (k) { return t(k); });
    const rows = [H].concat(st.entries.map(function (x) { const e = U.evById(x.eventId) || {}; const a = x.addr || {}; return [e.name || '', e.date || '', x.name, x.phone || '', a.area || '', a.thana || '', a.district || '', relTxt(x.rel), x.note || '', t('m_' + x.method), +x.amount || 0, x.item || '', x.date || U.isoOf(new Date(x.created || Date.now()))]; }));
    const exp = [[t('xEvent'), t('xCategory'), t('xAmount'), t('xNote'), t('xDate')]].concat(st.expenses.map(function (x) { return [evName(x.eventId), t('e_' + x.category), +x.amount || 0, x.note || '', x.date || '']; }));
    const giv = [[t('xName'), t('xOccasion'), t('xMethod'), t('xAmount'), t('xItem'), t('xDate')]].concat(st.given.map(function (x) { return [x.name, x.occasion || '', t('m_' + x.method), +x.amount || 0, x.item || '', x.date || '']; }));
    const gst = [[t('xEvent'), t('xName'), t('xMobile'), t('gPeople'), t('gCard'), t('gRsvp'), t('gAttended')]].concat((st.guests || []).map(function (g) { return [evName(g.eventId), g.name, g.phone || '', +g.party || 1, g.card ? '✓' : '', t('rs_' + (g.rsvp || 'pending')), g.attended ? '✓' : '']; }));
    const sum = [[t('xEvent'), t('xEvDate'), t('totalGifts'), t('totalExpenses'), t('net'), t('guests')]].concat(st.events.map(function (e) { const s = U.stats(e.id); return [e.name, e.date || '', s.total, s.exp, s.net, s.guests]; }));
    const sheets = [{ name: t('xsEntries'), rows: rows, widths: [22, 12, 22, 16, 16, 14, 14, 14, 18, 12, 12, 16, 12] }, { name: t('xsSummary'), rows: sum, widths: [24, 12, 14, 14, 14, 10] }];
    if (st.expenses.length) sheets.push({ name: t('xsExpenses'), rows: exp, widths: [22, 14, 12, 26, 12] });
    if (st.given.length) sheets.push({ name: t('xsGiven'), rows: giv, widths: [22, 20, 12, 12, 16, 12] });
    if ((st.guests || []).length) sheets.push({ name: t('xsGuests'), rows: gst, widths: [22, 22, 16, 8, 8, 12, 8] });
    downloadBytes('UpoharKhata_' + U.todayISO() + '.xlsx', XLSX.MIME, XLSX.write(sheets));
  };
  ACT.importXlsx = function () { const f = document.getElementById('importFile'); if (f) f.click(); };

  /* ================= Excel (.xlsx) / CSV-like import with column mapping ================= */
  const FIELDS = ['name', 'amount', 'method', 'phone', 'rel', 'note', 'item', 'date', 'event', 'area', 'thana', 'district'];
  const GUESS = {
    name: 'name নাম নামঃ guest অতিথি দাতা الاسم اسم', amount: 'amount টাকা পরিমাণ amt taka টাকার المبلغ مبلغ value মূল্য', method: 'method মাধ্যম পদ্ধতি type طريقة payment',
    phone: 'mobile phone মোবাইল ফোন নম্বর الجوال هاتف رقم', rel: 'relation সম্পর্ক القرابة صلة', note: 'note নোট মন্তব্য ملاحظة remarks', item: 'item gift উপহার সামগ্রী هدية',
    date: 'date তারিখ التاريخ', event: 'event অনুষ্ঠান المناسبة', area: 'area village গ্রাম এলাকা القرية', thana: 'thana upazila থানা উপজেলা', district: 'district জেলা المحافظة'
  };
  function norm(s) { return String(s == null ? '' : s).toLowerCase().replace(/[\s_\-:.()\/]+/g, ' ').trim(); }
  function guessMap(head) {
    const map = {}; const used = {};
    FIELDS.forEach(function (f) {
      const words = GUESS[f].split(' ');
      for (let i = 0; i < head.length; i++) { if (used[i]) continue; const h = norm(head[i]); if (!h) continue; if (words.some(function (w) { return h === w || h.split(' ').indexOf(w) >= 0 || (w.length > 3 && h.indexOf(w) >= 0); })) { map[f] = i; used[i] = 1; break; } }
    });
    // own export headers (current language labels)
    const own = { name: 'xName', amount: 'xAmount', method: 'xMethod', phone: 'xMobile', rel: 'xRelation', note: 'xNote', item: 'xItem', date: 'xDate', event: 'xEvent', area: 'xArea', thana: 'xThana', district: 'xDistrict' };
    Object.keys(own).forEach(function (f) { ['bn', 'en', 'ar'].forEach(function (l) { const lab = norm((I18N[l] || {})[own[f]]); const i = head.map(norm).indexOf(lab); if (lab && i >= 0) map[f] = i; }); });
    return map;
  }
  function parseMethod(v) {
    const s = norm(v); if (!s) return null;
    if (/bkash|বিকাশ|بيكاش/.test(s)) return 'bkash';
    if (/nagad|নগদ \(nagad\)|ناجاد/.test(s)) return 'nagad';
    if (/bank|ব্যাংক|ব্যাঙ্ক|بنك|transfer/.test(s)) return 'bank';
    if (/gift|উপহার|সামগ্রী|هدية|عيني/.test(s)) return 'gift';
    if (/cash|নগদ|ক্যাশ|হাতে|نقد|كاش/.test(s)) return 'cash';
    return null;
  }
  function parseAmount(v) { if (typeof v === 'number') return v; const s = U.westernDigits(String(v || '')).replace(/[,٬\s]/g, '').replace(/[^\d.]/g, ''); return +s || 0; }
  function parseDate(v) {
    if (typeof v === 'number') return XLSX.serialToISO(v) || '';
    const s = U.westernDigits(String(v || '')).trim(); let m;
    if ((m = /^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/.exec(s))) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
    if ((m = /^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/.exec(s))) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
    return '';
  }
  function cellStr(v) { return v == null ? '' : String(v).trim(); }
  function buildRows(rows, hi, map, target) {
    const out = []; const st = S();
    for (let r = hi + 1; r < rows.length; r++) {
      const row = rows[r] || []; const g = function (f) { return map[f] != null && map[f] >= 0 ? row[map[f]] : ''; };
      const name = cellStr(g('name')).replace(/\s+/g, ' '); if (!name) continue;
      const item = cellStr(g('item')); let method = parseMethod(g('method')) || (item && !parseAmount(g('amount')) ? 'gift' : 'cash');
      const relRaw = cellStr(g('rel')); const relK = relRaw && window.REL ? (REL.exact(relRaw) || REL.find(relRaw)) : '';
      const evNm = cellStr(g('event'));
      out.push({ name: name, amount: parseAmount(g('amount')), method: method, phone: cellStr(g('phone')), rel: relK || relRaw, note: cellStr(g('note')), item: method === 'gift' ? (item || '—') : '', date: parseDate(g('date')),
        addr: { area: cellStr(g('area')), thana: cellStr(g('thana')), district: cellStr(g('district')) }, evName: target === '__col' ? evNm : '' });
    }
    return out;
  }
  function xlsxImport(bytes, fname) {
    let wb; try { wb = XLSX.read(bytes); } catch (e) { toast(t('xlsBad')); return; }
    const imp = { wb: wb, sheet: 0, fname: fname };
    V.lastImport = imp;
    loadSheet(imp); mapSheet(imp);
  }
  V.xlsxImport = xlsxImport;
  function loadSheet(imp) {
    imp.rows = imp.wb.rows(imp.sheet);
    imp.hi = imp.rows.findIndex(function (r) { return r && r.filter(function (c) { return cellStr(c); }).length >= 2; }); if (imp.hi < 0) imp.hi = 0;
    imp.head = (imp.rows[imp.hi] || []).map(cellStr);
    imp.map = guessMap(imp.head);
    const st = S(); imp.target = imp.map.event != null ? '__col' : (st.sel || (st.events[0] && st.events[0].id) || '__new');
    imp.skipDup = true;
  }
  function dupKey(eid, x) { return eid + '|' + U.pkey(x.name) + '|' + (x.method === 'gift' ? 'g:' + U.pkey(x.item) : (+x.amount || 0)); }
  function plan(imp) {
    const st = S(); const rows = buildRows(imp.rows, imp.hi, imp.map, imp.target);
    const have = {}; st.entries.forEach(function (x) { have[dupKey(x.eventId, x)] = 1; });
    const evByName = {}; st.events.forEach(function (e) { evByName[U.pkey(e.name)] = e.id; });
    let dup = 0, ok = 0, bad = 0; const seen = {};
    rows.forEach(function (x) {
      const eid = imp.target === '__col' ? (evByName[U.pkey(x.evName)] || 'new:' + U.pkey(x.evName || imp.newName || t('xlsNewEvent'))) : imp.target === '__new' ? 'new:' + U.pkey(imp.newName || t('xlsNewEvent')) : imp.target;
      x._eid = eid;
      if (x.method !== 'gift' && !(x.amount > 0)) { x._bad = true; bad++; return; }
      const k = dupKey(eid, x); x._dup = !!(have[k] || seen[k]); seen[k] = 1; if (x._dup) dup++; else ok++;
    });
    return { rows: rows, dup: dup, ok: ok, bad: bad };
  }
  function mapSheet(imp) {
    const st = S(); const p = plan(imp);
    const colOpts = function (f) { return '<option value="-1">' + t('xlsNone') + '</option>' + imp.head.map(function (h, i) { return '<option value="' + i + '"' + (imp.map[f] === i ? ' selected' : '') + '>' + esc(h || (t('xlsCol') + ' ' + (i + 1))) + '</option>'; }).join(''); };
    const prev = p.rows.slice(0, 5).map(function (x) { return '<tr class="' + (x._bad ? 'bad' : x._dup ? 'dup' : '') + '"><td>' + esc(x.name) + '</td><td>' + (x.method === 'gift' ? esc(x.item) : U.money(x.amount)) + '</td><td>' + t('m_' + x.method) + '</td><td>' + esc(relTxt(x.rel)) + '</td><td>' + (x._bad ? '✗' : x._dup ? t('xlsDupShort') : '✓') + '</td></tr>'; }).join('');
    U.openSheet('<h2>' + t('xlsImportTitle') + '</h2><div class="muted" style="margin:-8px 0 10px;font-size:13px">' + esc(imp.fname || '') + ' · ' + t('xlsRowsN', { n: dg(p.rows.length) }) + '</div>' +
      (imp.wb.sheets.length > 1 ? '<label class="field"><span>' + t('xlsSheet') + '</span><select class="input" id="xsS">' + imp.wb.sheets.map(function (s, i) { return '<option value="' + i + '"' + (i === imp.sheet ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') + '</select></label>' : '') +
      '<label class="field"><span>' + t('xlsTarget') + '</span><select class="input" id="xsT">' + st.events.map(function (e) { return '<option value="' + e.id + '"' + (imp.target === e.id ? ' selected' : '') + '>' + esc(e.name) + '</option>'; }).join('') +
      '<option value="__col"' + (imp.target === '__col' ? ' selected' : '') + '>' + t('xlsUseCol') + '</option><option value="__new"' + (imp.target === '__new' ? ' selected' : '') + '>' + t('xlsNewEvent') + '</option></select></label>' +
      (imp.target === '__new' ? '<label class="field"><span>' + t('evName') + '</span><input class="input" id="xsN" value="' + esc(imp.newName || '') + '" placeholder="' + t('evNamePh') + '"></label>' : '') +
      '<div class="xls-map">' + FIELDS.filter(function (f) { return f !== 'event' || imp.target === '__col'; }).map(function (f) { return '<label><span>' + t('xf_' + f) + (f === 'name' || f === 'amount' ? ' *' : '') + '</span><select class="input" data-f="' + f + '">' + colOpts(f) + '</select></label>'; }).join('') + '</div>' +
      '<div class="sec-h"><h3>' + t('xlsPreview') + '</h3></div><div class="xls-prev"><table><thead><tr><th>' + t('xf_name') + '</th><th>' + t('xf_amount') + '</th><th>' + t('xf_method') + '</th><th>' + t('xf_rel') + '</th><th></th></tr></thead><tbody>' + prev + '</tbody></table></div>' +
      '<div class="xls-sum">' + t('xlsSum', { ok: dg(p.ok), dup: dg(p.dup), bad: dg(p.bad) }) + '</div>' +
      (p.dup ? '<button class="set-row" id="xsD"><div class="s-ic">' + ic('info') + '</div><div class="s-t">' + t('xlsSkipDup') + '</div><span class="switch ' + (imp.skipDup ? 'on' : '') + '"></span></button>' : '') +
      '<button class="btn mt" id="xsGo">' + ic('upload') + t('xlsImportN', { n: dg(p.ok + (imp.skipDup ? 0 : p.dup)) }) + '</button>', function (sh) {
      const re = function () { mapSheet(imp); };
      if (sh.querySelector('#xsS')) sh.querySelector('#xsS').onchange = function (e) { imp.sheet = +e.target.value; loadSheet(imp); re(); };
      sh.querySelector('#xsT').onchange = function (e) { imp.target = e.target.value; re(); };
      if (sh.querySelector('#xsN')) sh.querySelector('#xsN').onchange = function (e) { imp.newName = e.target.value; };
      sh.querySelectorAll('[data-f]').forEach(function (s) { s.onchange = function () { imp.map[s.dataset.f] = +s.value; re(); }; });
      if (sh.querySelector('#xsD')) sh.querySelector('#xsD').onclick = function () { imp.skipDup = !imp.skipDup; re(); };
      sh.querySelector('#xsGo').onclick = function () { if (sh.querySelector('#xsN')) imp.newName = sh.querySelector('#xsN').value; const r = doImport(imp); U.closeSheet(); toast(t('xlsDone', { n: dg(r.added), s: dg(r.skipped) })); U.tab('home'); };
    });
  }
  function doImport(imp) {
    const st = S(); const p = plan(imp); const created = {}; let added = 0, skipped = 0; const now = Date.now();
    p.rows.forEach(function (x, i) {
      if (x._bad || (x._dup && imp.skipDup)) { skipped++; return; }
      let eid = x._eid;
      if (/^new:/.test(eid)) {
        if (!created[eid]) { const nm = imp.target === '__col' && x.evName ? x.evName : (imp.newName || t('xlsNewEvent')); const e = { id: U.uid(), name: nm, type: 'other', date: x.date || U.todayISO(), place: '', host: '', created: now }; st.events.push(e); created[eid] = e.id; }
        eid = created[eid];
      }
      st.entries.push({ id: U.uid(), eventId: eid, name: x.name, amount: x.amount, method: x.method, rel: x.rel || '', note: x.note, phone: x.phone, item: x.item, addr: x.addr, date: x.date || U.todayISO(), created: now + i, photos: [], imported: 1 });
      added++;
    });
    const first = Object.values(created)[0] || (imp.target !== '__col' && imp.target !== '__new' ? imp.target : null); if (first) st.sel = first;
    U.save(); return { added: added, skipped: skipped };
  }
  V.xlsx = { guessMap: guessMap, plan: plan, doImport: doImport, parseMethod: parseMethod, parseDate: parseDate, loadSheet: loadSheet };

  /* ================= settings rows ================= */
  ACT.toggleAltDate = function (d) { const a = S().settings.altDates; a[d.v] = !a[d.v]; U.save(); U.render(); };
  ACT.setHijriAdj = function (d) { S().settings.altDates.hijriAdj = +d.v; U.save(); U.render(); };
  ACT.setFontScale = function (d) { S().settings.fontScale = +d.v; U.save(); U.applyTheme(); U.render(); };
  ACT.accentSheet = function () {
    const st = S().settings;
    U.openSheet('<h2>' + t('accentS') + '</h2><div class="acc-grid">' + Object.keys(ACCENTS).map(function (k) { return '<button class="acc' + ((st.accent || 'rose') === k ? ' on' : '') + '" data-a="' + k + '" style="--c:' + ACCENTS[k] + '"><i></i><span>' + t('ac_' + k) + '</span></button>'; }).join('') +
      '<label class="acc' + (st.accent === 'custom' ? ' on' : '') + '" style="--c:' + esc(st.accentCustom || '#888888') + '"><i class="acc-custom"></i><span>' + t('ac_custom') + '</span><input type="color" id="accC" value="' + esc(st.accentCustom || '#7a5cc9') + '"></label></div>' +
      '<div class="muted" style="font-size:13px;margin-top:8px">' + t('accentHint') + '</div>', function (sh) {
      sh.querySelectorAll('[data-a]').forEach(function (b) { b.onclick = function () { st.accent = b.dataset.a; U.save(); U.applyTheme(); U.closeSheet(); U.render(); }; });
      sh.querySelector('#accC').addEventListener('input', function (e) { st.accent = 'custom'; st.accentCustom = e.target.value; U.applyTheme(); });
      sh.querySelector('#accC').addEventListener('change', function (e) { st.accent = 'custom'; st.accentCustom = e.target.value; U.save(); U.applyTheme(); U.closeSheet(); U.render(); });
    });
  };
  ACT.widgetHelp = function () { U.openSheet('<h2>' + t('widgetS') + '</h2><p style="line-height:1.7">' + t('widgetHelp') + '</p>' + (nat('widgetPin') ? '<button class="btn" id="wPin">' + ic('widget') + t('widgetAdd') + '</button>' : ''), function (sh) { const b = sh.querySelector('#wPin'); if (b) b.onclick = function () { try { NB.widgetPin(); } catch (e) {} U.closeSheet(); }; }); };
  HK.settingsRows = function (k) {
    const st = S().settings; const ad = st.altDates || {}; const c = abCfg(); const r = reg();
    const bio = bioState();
    const out = {
      profile: [['khata profile খাতা প্রোফাইল একাধিক দفتر ملفات switch', k.row('profSheet', 'swap', t('khatas'), esc(profName(activeProf())), null, r.list.length > 1 ? t('khatasN', { n: dg(r.list.length) }) : t('khatasSub'))]],
      look: [
        ['accent colour color রং রঙ থিম কালার لون', k.row('accentSheet', 'palette', t('accentS'), '<span class="acc-dot" style="background:var(--rose)"></span>' + t('ac_' + (st.accent || 'rose')))],
        ['large text font size বড় লেখা ফন্ট আকার حجم الخط كبير', k.label('textsize', t('fontS')) + k.seg('setFontScale', st.fontScale || 1, [[1, t('fs1')], [1.15, t('fs2')], [1.3, t('fs3')]])],
        ['bangla date বাংলা তারিখ সন বঙ্গাব্দ التاريخ البنغالي', k.row('toggleAltDate" data-v="bangla', 'cal', t('altBangla'), null, k.sw(ad.bangla), window.CalDates ? CalDates.fmtBangla(U.todayISO(), L()) : '')],
        ['hijri date আরবি হিজরি তারিখ চাঁদ التاريخ الهجري', k.row('toggleAltDate" data-v="hijri', 'moon', t('altHijri'), null, k.sw(ad.hijri), window.CalDates ? CalDates.fmtHijri(U.todayISO(), L(), +ad.hijriAdj || 0) : '')]
      ].concat(ad.hijri ? [['hijri adjust সমন্বয় تعديل', k.label('sliders', t('hijriAdj')) + k.seg('setHijriAdj', +ad.hijriAdj || 0, [[-2, dg('-2')], [-1, dg('-1')], [0, dg(0)], [1, dg('+1')], [2, dg('+2')]])]] : [])
        .concat(nat('widgetUpdate') ? [['widget home screen উইজেট হোম স্ক্রিন أداة', k.row('widgetHelp', 'widget', t('widgetS'))]] : []),
      reports: [
        ['excel xlsx export এক্সেল এক্সপোর্ট إكسل تصدير', k.row('exportXlsx', 'table', t('xlsExport'), null, null, t('xlsExportSub'))],
        ['year summary বছরের সারাংশ বার্ষিক ملخص السنة', k.row('yearView', 'star', t('yearS'), null, null, t('yearSub'))]
      ],
      security: bio === 'none' ? [] : [['fingerprint biometric face আঙুলের ছাপ বায়োমেট্রিক বصمة', k.row('toggleBio', 'finger', t('bioS'), null, k.sw(!!st.bio), bio === 'ok' ? t('bioSub2') : t(bio === 'nohw' ? 'bioNoHw' : bio === 'none_enrolled' ? 'bioNoEnroll' : 'bioNA'))]],
      backup: [['password encrypted backup পাসওয়ার্ড এনক্রিপ্ট ব্যাকআপ مشفر كلمة', k.row('encBackup', 'lock', t('bkEncRow'), null, null, t('bkEncRowSub'))],
        ['auto backup অটো স্বয়ংক্রিয় ব্যাকআপ تلقائي', k.row('autoBackupSheet', 'archive', t('abTitle'), abSupported() ? (c.freq === 'off' ? t('abOff') : t(c.freq === 'daily' ? 'abDaily' : 'abWeekly')) : null, null, abSupported() && c.last ? t('abLastShort', { d: U.fmtDT(c.last) }) : (abSupported() ? t('abSub') : t('abWebShort')))]],
      backup2: [['excel xlsx import এক্সেল ইমপোর্ট استيراد', k.row('importXlsx', 'table', t('xlsImport'), null, null, t('xlsImportSub'))]],
      notif: []
    };
    if (HK.settingsRows2) { const o2 = HK.settingsRows2(k); Object.keys(o2).forEach(function (s) { out[s] = (out[s] || []).concat(o2[s]); }); }
    return out;
  };

  /* ---------- boot ---------- */
  U.applyTheme();
  setTimeout(function () { pushWidget(true); runAuto(false); }, 3000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) setTimeout(function () { runAuto(false); }, 1500); });
})();
