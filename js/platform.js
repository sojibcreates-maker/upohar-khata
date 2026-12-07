/* উপহার খাতা v2.4 — platform layer (Android / desktop (Electron) / plain browser).
   app.js talks to one bridge object, `window.Android`. On Android the Java WebView wrapper provides it and this file
   does nothing. On desktop (window.upoharDesktop from the Electron preload) and in a plain browser this file installs a
   compatible `window.Android` shim that routes every call to the right API, and calls the same JS callbacks the Android
   app calls (onNativePdf, onNativePdfProgress, onNativeSaved, onNativeVoice, onNativeOpenFail, onNativePrint).
   No network: nothing here talks to a server (v2.4 update checks: js/update.js + the native/Electron side). Must load before app.js. */
(function () {
  'use strict';
  var html = document.documentElement;
  if (window.Android && !window.Android.__shim) { html.classList.add('pf-android'); window.UpoharPlatform = { kind: 'android' }; return; }

  var D = window.upoharDesktop || null;
  var KIND = D ? 'desktop' : 'web';
  html.classList.add('pf-' + KIND);
  if (D && D.os) html.classList.add('os-' + D.os);

  /* ---------- tiny i18n for the messages this layer adds (follows <html lang>, which app.js keeps current) ---------- */
  var MSG = {
    bn: {
      dlFolder: 'ব্রাউজারের ডাউনলোড ফোল্ডার', copied: 'কপি হয়েছে — যেখানে খুশি পেস্ট করুন',
      shareDesk: 'ফাইলটি ফোল্ডারে দেখানো হলো — WhatsApp / ইমেইলে সংযুক্ত করুন', shareImgDesk: 'ছবিটি কপি হয়েছে — WhatsApp / Messenger-এ পেস্ট করুন',
      shareWeb: 'শেয়ার এই ব্রাউজারে নেই — ফাইলটি ডাউনলোড হয়েছে, লেখা কপি হয়েছে', openFail: 'ফাইলটি খোলা যায়নি',
      noVoice: 'এই ডিভাইসে ভয়েস ইনপুট নেই — বাক্যটি নিচে লিখে দিন, অ্যাপ নিজেই নাম-টাকা বুঝে নেবে',
      printing: 'প্রিন্ট উইন্ডো খুলছে…', printWeb: 'প্রিন্ট উইন্ডোতে “Save as PDF” বেছে নিলে PDF-ও সেভ হবে',
      notifOff: 'নোটিফিকেশন বন্ধ আছে — ব্রাউজার সেটিংসে চালু করুন', notifWeb: 'রিমাইন্ডার নোটিফিকেশন আসবে যতক্ষণ অ্যাপটি খোলা থাকবে',
      notifDesk: 'রিমাইন্ডার নোটিফিকেশন আসবে যতক্ষণ অ্যাপটি চালু থাকবে'
    },
    en: {
      dlFolder: "Your browser's Downloads folder", copied: 'Copied — paste it anywhere',
      shareDesk: 'File shown in its folder — attach it in WhatsApp / email', shareImgDesk: 'Image copied — paste it into WhatsApp / Messenger',
      shareWeb: "This browser can't share — the file was downloaded and the text copied", openFail: "Couldn't open the file",
      noVoice: 'No voice input here — type the sentence below and the app picks out the name and amount',
      printing: 'Opening the print window…', printWeb: 'Choose “Save as PDF” in the print window to save a PDF too',
      notifOff: 'Notifications are blocked — allow them in the browser settings', notifWeb: 'Reminder notifications arrive while the app is open',
      notifDesk: 'Reminder notifications arrive while the app is running'
    },
    ar: {
      dlFolder: 'مجلد التنزيلات في المتصفح', copied: 'تم النسخ — الصقه أينما تريد',
      shareDesk: 'تم عرض الملف في مجلده — أرفقه في واتساب / البريد', shareImgDesk: 'تم نسخ الصورة — الصقها في واتساب / ماسنجر',
      shareWeb: 'المشاركة غير متاحة في هذا المتصفح — تم تنزيل الملف ونسخ النص', openFail: 'تعذّر فتح الملف',
      noVoice: 'لا يوجد إدخال صوتي هنا — اكتب الجملة بالأسفل وسيستخرج التطبيق الاسم والمبلغ',
      printing: 'جارٍ فتح نافذة الطباعة…', printWeb: 'اختر «حفظ كملف PDF» في نافذة الطباعة لحفظ PDF أيضًا',
      notifOff: 'الإشعارات محظورة — فعّلها من إعدادات المتصفح', notifWeb: 'تصل إشعارات التذكير ما دام التطبيق مفتوحًا',
      notifDesk: 'تصل إشعارات التذكير ما دام التطبيق يعمل'
    }
  };
  function m(k) { var l = (html.lang || 'bn').slice(0, 2); return (MSG[l] || MSG.bn)[k] || MSG.bn[k]; }
  function toast(s) {
    var d = document.createElement('div'); d.className = 'toast'; d.textContent = s; document.body.appendChild(d);
    setTimeout(function () { d.style.transition = 'opacity .3s'; d.style.opacity = 0; setTimeout(function () { d.remove(); }, 300); }, 2600);
  }
  function cb(name, arg) { setTimeout(function () { var f = window[name]; if (typeof f === 'function') { try { f(arg); } catch (e) { console.error(e); } } }, 0); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function b64ToBytes(b64) { var s = atob(b64), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  function copyText(s) {
    if (D) { D.copyText(s); return Promise.resolve(true); }
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(s).then(function () { return true; }, function () { return false; });
    return Promise.resolve(false);
  }
  function canShareFiles(files) { try { return !!(navigator.canShare && navigator.share && navigator.canShare({ files: files })); } catch (e) { return false; } }

  /* ---------- voice / contacts capability ---------- */
  var hasVoice = !D && !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  if (D) {   // Electron ships webkitSpeechRecognition but it has no speech service behind it: hide it so app.js never starts it
    try { Object.defineProperty(window, 'webkitSpeechRecognition', { value: undefined, configurable: true, writable: true }); } catch (e) {}
    try { Object.defineProperty(window, 'SpeechRecognition', { value: undefined, configurable: true, writable: true }); } catch (e) {}
  }
  if (!hasVoice) html.classList.add('pf-novoice');
  if (!(navigator.contacts && navigator.contacts.select)) html.classList.add('pf-nocontacts');
  if (!hasVoice) {   // voice sheet: no mic button, say why, the typed sentence still works
    new MutationObserver(function () {
      var st = document.getElementById('vStatus');
      if (st && !st.dataset.pf) { st.dataset.pf = '1'; st.textContent = m('noVoice'); st.classList.add('pf-note'); }
    }).observe(document.documentElement, { childList: true, subtree: true });
  }

  /* ---------- saved-file registry (web keeps blobs in memory for this session; desktop keeps paths in the main process) ---------- */
  var REG = {};      // id -> {name, mime, blob, url, kind, pages:[dataURL], html}
  var lastHtml = null, lastPdfId = null;

  function webDownload(name, blob) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 500);
    return a.href;
  }
  function webSave(name, mime, blob, kind, extra) {
    var id = uid(); var url = webDownload(name, blob);
    REG[id] = Object.assign({ name: name, mime: mime, blob: blob, url: url, kind: kind }, extra || {});
    return { ok: true, id: id, name: name, path: m('dlFolder') + ' → ' + name, saved: true, size: blob.size, kind: kind };
  }
  function deskSave(name, mime, data, isB64, kind) {
    return D.saveFile(name, mime, data, !!isB64, kind).then(function (r) { r.kind = kind; return r; });
  }
  function saved(r) { cb('onNativeSaved', r); }
  function failSaved(e) { cb('onNativeSaved', { ok: false, code: 'save', error: String(e && e.message || e) }); }

  /* ---------- print: the paginated report HTML in a hidden iframe (web) or a hidden window (desktop) ---------- */
  function printHtml(h) {
    if (!h) { cb('onNativePrint', { ok: false }); return; }
    toast(m('printing'));
    if (D) { D.printHtml(h).then(function (r) { cb('onNativePrint', r); }, function () { cb('onNativePrint', { ok: false }); }); return; }
    var f = document.createElement('iframe'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    document.body.appendChild(f);
    f.onload = function () {
      var n = 0; (function wait() {
        var w = f.contentWindow; if (!w) return;
        if (!w.__pages && n++ < 80) { setTimeout(wait, 100); return; }
        try { w.focus(); w.print(); setTimeout(function () { toast(m('printWeb')); }, 400); } catch (e) { cb('onNativePrint', { ok: false }); }
        setTimeout(function () { f.remove(); }, 60000);
      })();
    };
    f.srcdoc = h;
  }

  /* ---------- web PDF: paginated report -> each A4 page rasterised through SVG <foreignObject> (fonts inlined, all local)
     -> JPEG -> a minimal PDF 1.4 (one DCT image per A4 page), same idea as the Android JpegPdfWriter ---------- */
  var FONT_CACHE = {};
  function fontData(url) {
    if (FONT_CACHE[url]) return FONT_CACHE[url];
    FONT_CACHE[url] = fetch(url).then(function (r) { if (!r.ok) throw new Error('font ' + r.status); return r.blob(); }).then(function (b) {
      return new Promise(function (res, rej) { var fr = new FileReader(); fr.onload = function () { res(fr.result); }; fr.onerror = rej; fr.readAsDataURL(b); });
    });
    return FONT_CACHE[url];
  }
  function inlineFonts(css, baseHref) {
    var re = /url\(([^)]*fonts\/[^)]+)\)/g, urls = {}, mm;
    while ((mm = re.exec(css))) urls[mm[1]] = 1;
    var keys = Object.keys(urls);
    return Promise.all(keys.map(function (u) { return fontData(new URL(u.replace(/^["']|["']$/g, ''), baseHref).href); })).then(function (datas) {
      keys.forEach(function (u, i) { css = css.split('url(' + u + ')').join('url(' + datas[i] + ')'); });
      return css;
    });
  }
  function loadImg(src) { return new Promise(function (res, rej) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { rej(new Error('svg image')); }; im.src = src; }); }
  function pdfFromJpegs(jpegs) {   // jpegs: [{bytes:Uint8Array, w, h}]
    var enc = new TextEncoder(), parts = [], off = 0, xref = [];
    function push(x) { var b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); off += b.length; }
    var n = jpegs.length, W = 595.28, H = 841.89;
    push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'.replace(/[\u0080-\u00ff]/g, 'x'));
    function obj(i, body) { xref[i] = off; push(i + ' 0 obj\n'); if (typeof body === 'function') body(); else push(body); push('\nendobj\n'); }
    var kids = []; for (var i = 0; i < n; i++) kids.push((3 + i * 3) + ' 0 R');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Count ' + n + ' /Kids [' + kids.join(' ') + '] >>');
    jpegs.forEach(function (j, k) {
      var p = 3 + k * 3;
      obj(p, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /XObject << /Im0 ' + (p + 1) + ' 0 R >> >> /Contents ' + (p + 2) + ' 0 R >>');
      obj(p + 1, function () { push('<< /Type /XObject /Subtype /Image /Width ' + j.w + ' /Height ' + j.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + j.bytes.length + ' >>\nstream\n'); push(j.bytes); push('\nendstream'); });
      var c = 'q ' + W + ' 0 0 ' + H + ' 0 0 cm /Im0 Do Q';
      obj(p + 2, '<< /Length ' + c.length + ' >>\nstream\n' + c + '\nendstream');
    });
    var total = 3 + n * 3, xo = off;
    var x = 'xref\n0 ' + total + '\n0000000000 65535 f \n';
    for (var q = 1; q < total; q++) x += ('0000000000' + xref[q]).slice(-10) + ' 00000 n \n';
    push(x + 'trailer\n<< /Size ' + total + ' /Root 1 0 R /Info << /Producer (Upohar Khata) >> >>\nstartxref\n' + xo + '\n%%EOF\n');
    return new Blob(parts, { type: 'application/pdf' });
  }
  function webPdf(h, name) {
    var f = document.createElement('iframe');
    f.setAttribute('aria-hidden', 'true');
    f.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0;visibility:hidden';
    document.body.appendChild(f);
    function done(r) { setTimeout(function () { f.remove(); }, 0); cb('onNativePdf', r); }
    var t0 = Date.now();
    f.onload = function () {
      cb('onNativePdfProgress', { stage: 'layout' });
      (function wait() {
        var w = f.contentWindow, d = f.contentDocument;
        if (!w || (!w.__pages && !w.__pageErr)) { if (Date.now() - t0 > 30000) { done({ ok: false, code: 'timeout', error: 'layout' }); return; } setTimeout(wait, 100); return; }
        if (w.__pageErr) { done({ ok: false, code: 'render', error: w.__pageErr }); return; }
        var pages = Array.prototype.slice.call(d.querySelectorAll('#pages .page')), N = pages.length;
        var css = Array.prototype.map.call(d.querySelectorAll('style'), function (s) { return s.textContent; }).join('\n');
        var lang = d.documentElement.getAttribute('lang') || 'bn', dir = d.documentElement.getAttribute('dir') || 'ltr';
        var S = 2, PW = 1588, PH = 2246, jpegs = [], urls = [];
        inlineFonts(css, d.baseURI || location.href).then(function (css2) {
          var ser = new XMLSerializer(), i = 0;
          function next() {
            if (i >= N) return Promise.resolve();
            cb('onNativePdfProgress', { stage: 'page', page: i + 1, pages: N });
            var x = ser.serializeToString(pages[i]);
            var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + PW + '" height="' + PH + '" viewBox="0 0 793.7 1122.5">' +
              '<foreignObject x="0" y="0" width="793.7" height="1122.5"><html xmlns="http://www.w3.org/1999/xhtml" lang="' + lang + '" dir="' + dir + '"><head><style>' +
              css2.replace(/<\/?style/gi, '').replace(/]]>/g, '') + '</style></head><body style="margin:0;background:#fff">' + x + '</body></html></foreignObject></svg>';
            var src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
            return loadImg(src).then(function (im) {
              var cv = document.createElement('canvas'); cv.width = PW; cv.height = PH;
              var g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, PW, PH);
              g.drawImage(im, 0, 0, PW, PH);
              var u = cv.toDataURL('image/jpeg', 0.9);   // throws if the canvas were tainted -> caught below
              urls.push(u); jpegs.push({ bytes: b64ToBytes(u.split(',')[1]), w: PW, h: PH });
              i++; return new Promise(function (r) { setTimeout(r, 0); }).then(next);
            });
          }
          // first draw warms the inlined fonts inside the SVG image pipeline
          return loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><foreignObject width="10" height="10"><div xmlns="http://www.w3.org/1999/xhtml"><style>' + css2.replace(/<\/?style/gi, '') + '</style><span style="font-family:\'Tiro Bangla\'">অ</span><span style="font-family:\'Noto Naskh Arabic\'">ع</span><span style="font-family:Poppins">a</span></div></foreignObject></svg>')).catch(function () {}).then(next);
        }).then(function () {
          cb('onNativePdfProgress', { stage: 'save', page: N, pages: N });
          var blob = pdfFromJpegs(jpegs);
          var r = webSave(name, 'application/pdf', blob, 'pdf', { pages: urls, html: h });
          lastPdfId = r.id; r.pages = N; done(r);
        }).catch(function (e) { done({ ok: false, code: 'render', error: String(e && e.message || e) }); });
      })();
    };
    f.srcdoc = h;
  }

  /* ---------- reminders ---------- */
  var remTimers = [];
  function webNotify(it) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    var opts = { body: it.body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'rem-' + it.id, data: { openReminders: true } };
    if (navigator.serviceWorker && navigator.serviceWorker.controller) {
      navigator.serviceWorker.ready.then(function (reg) { reg.showNotification(it.title, opts); }).catch(function () { new Notification(it.title, opts); });
    } else { var n = new Notification(it.title, opts); n.onclick = function () { window.focus(); if (window.__openReminders) window.__openReminders(); n.close(); }; }
  }
  function webSync(list) {
    remTimers.forEach(clearTimeout); remTimers = [];
    list.forEach(function (it) {
      var dt = it.at - Date.now(); if (dt <= 0 || dt > 2147000000) return;   // setTimeout limit ~24.8 days; re-armed on every app start
      remTimers.push(setTimeout(function () { webNotify(it); }, dt));
    });
  }
  if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', function (e) { if (e.data && e.data.openReminders && window.__openReminders) window.__openReminders(); });
  if (D && D.onOpenReminders) D.onOpenReminders(function () { if (window.__openReminders) window.__openReminders(); });

  /* ---------- the shim ---------- */
  var A = { __shim: true, __kind: KIND };

  A.toast = function (s) { toast(s); };
  A.openUrl = function (u) {
    u = String(u || '');
    if (D) { D.openExternal(u); return; }
    if (/^(mailto|tel):/i.test(u)) { location.href = u; return; }
    window.open(u, '_blank', 'noopener');
  };
  A.shareMessage = function (text) {
    if (!D && navigator.share) { navigator.share({ text: text }).catch(function () {}); return; }
    copyText(text).then(function (ok) { toast(ok ? m('copied') : text); });
  };

  /* files: JSON backup, CSV, crash text */
  A.saveFile = function (name, mime, text) {
    if (D) { deskSave(name, mime, text, false, 'file').then(saved, failSaved); return; }
    try { saved(webSave(name, mime, new Blob([text], { type: mime }), 'file')); } catch (e) { failSaved(e); }
  };
  A.shareText = function (name, mime, text) {
    if (!D) {
      var file = new File([text], name, { type: mime });
      if (canShareFiles([file])) { navigator.share({ files: [file] }).catch(function () {}); return; }
      webSave(name, mime, file, 'file'); copyText(text).then(function () { toast(m('shareWeb')); }); return;
    }
    deskSave(name, mime, text, false, 'file').then(function (r) { if (r.ok) D.reveal(r.id); copyText(text); toast(m('shareDesk')); }, failSaved);
  };

  /* thank-you card image (never carries an amount — drawn by card.js) */
  /* v2.5: binary files (Excel .xlsx) */
  A.saveFileB64 = function (name, mime, b64) {
    if (D) { deskSave(name, mime, b64, true, 'file').then(saved, failSaved); return; }
    try { saved(webSave(name, mime, new Blob([b64ToBytes(b64)], { type: mime }), 'file')); } catch (e) { failSaved(e); }
  };
  /* v2.5: encrypted auto backup — desktop only (Documents/UpoharKhata/AutoBackup); a browser cannot write files on its own */
  if (D && D.abSave) {
    A.autoBackupSave = function (name, content, keep) { D.abSave(name, content, keep).then(function (r) { cb('onNativeAutoBackup', r); }, function (e) { cb('onNativeAutoBackup', { ok: false, error: String(e) }); }); };
    A.autoBackupList = function () { try { return D.abList(); } catch (e) { return '[]'; } };
    A.autoBackupRead = function (n) { try { return D.abRead(n); } catch (e) { return ''; } };
    A.autoBackupFolder = function () { try { return D.abFolder(); } catch (e) { return 'Documents/UpoharKhata/AutoBackup'; } };
  }
  A.saveImage = function (b64) {
    var name = 'thank-you-' + new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '') + '.png';
    if (D) { deskSave(name, 'image/png', b64, true, 'image').then(saved, failSaved); return; }
    try { saved(webSave(name, 'image/png', new Blob([b64ToBytes(b64)], { type: 'image/png' }), 'image')); } catch (e) { failSaved(e); }
  };
  A.shareImage = function (b64, text) {
    var name = 'thank-you-' + Date.now() + '.png';
    if (D) {
      D.copyImage(b64, text || '');
      deskSave(name, 'image/png', b64, true, 'image').then(function (r) { if (r.ok) D.reveal(r.id); toast(m('shareImgDesk')); }, failSaved);
      return;
    }
    var file = new File([b64ToBytes(b64)], name, { type: 'image/png' });
    if (canShareFiles([file])) { navigator.share({ files: [file], text: text }).catch(function () {}); return; }
    webSave(name, 'image/png', file, 'image');
    if (text) copyText(text); toast(m('shareWeb'));
  };

  /* PDF */
  A.savePdf = function (h, name) {
    lastHtml = h;
    if (D) {
      D.makePdf(h, name).then(function (r) { if (r && r.ok) { lastPdfId = r.id; r.kind = 'pdf'; } cb('onNativePdf', r); },
        function (e) { cb('onNativePdf', { ok: false, code: 'start', error: String(e && e.message || e) }); });
      return;
    }
    webPdf(h, name);
  };
  if (D && D.onPdfProgress) D.onPdfProgress(function (p) { cb('onNativePdfProgress', p); });
  A.printPdf = function () { printHtml(lastHtml); };
  A.printSaved = function (id) {
    if (D) { D.printSaved(id).then(function (r) { if (!r || !r.ok) printHtml(lastHtml); else cb('onNativePrint', r); }); return; }
    printHtml((REG[id] && REG[id].html) || lastHtml);
  };
  A.pdfPages = function (id) {
    if (D) return D.pdfPages(id);   // JSON string, synchronous (file:// page JPEGs rendered with the PDF)
    var r = REG[id]; if (!r || !r.pages) return JSON.stringify({ ok: false });
    return JSON.stringify({ ok: true, name: r.name, pages: r.pages });
  };
  A.pdfPageData = function (id, i) { var r = REG[id]; return r && r.pages ? r.pages[i] || '' : ''; };

  A.openSaved = function (id) {
    if (D) { D.openSaved(id).then(function (r) { if (!r || !r.ok) toast(m('openFail')); }); return; }
    var r = REG[id]; if (!r) { toast(m('openFail')); return; }
    var w = window.open(r.url, '_blank'); if (!w) location.assign(r.url);
  };
  A.shareSaved = function (id) {
    if (D) { D.reveal(id); D.copyPath(id); toast(m('shareDesk')); return; }
    var r = REG[id]; if (!r) { toast(m('openFail')); return; }
    var file = new File([r.blob], r.name, { type: r.mime });
    if (canShareFiles([file])) { navigator.share({ files: [file], title: r.name }).catch(function () {}); return; }
    webDownload(r.name, r.blob); toast(m('shareWeb'));
  };

  /* voice (Web Speech; app.js already has the Web Speech path — the shim only answers for platforms where it is missing) */
  /* contacts: app.js uses the Contact Picker API itself when present; otherwise the button is hidden via .pf-nocontacts */

  /* reminders */
  A.syncReminders = function (json) {
    var list = []; try { list = JSON.parse(json) || []; } catch (e) {}
    if (D) { D.syncReminders(list); return; }
    webSync(list);
  };
  A.requestNotifPermission = function () {
    if (D) { if (!A.__notifSaid) { A.__notifSaid = 1; toast(m('notifDesk')); } return; }
    if (!('Notification' in window)) return;
    if (Notification.permission === 'default') Notification.requestPermission().then(function (p) { toast(p === 'granted' ? m('notifWeb') : m('notifOff')); });
    else if (Notification.permission === 'denied') toast(m('notifOff'));
    else if (!A.__notifSaid) { A.__notifSaid = 1; toast(m('notifWeb')); }
  };

  /* crash report (desktop: main-process / renderer-crash log written by the Electron side) */
  if (D) {
    A.crashLog = function () { return D.crashLog(); };
    A.crashSeen = function () { D.crashSeen(); };
    A.crashDelete = function () { D.crashDelete(); };
  }

  window.Android = A;
  window.UpoharPlatform = { kind: KIND, hasVoice: hasVoice, registry: REG, pdfFromJpegs: pdfFromJpegs };

  /* web: service worker for offline use (only over http/https; file:// opens still work, just without install/offline cache) */
  /* v2.4: the registration is shared with js/update.js, which shows "নতুন ভার্শন এসেছে — রিফ্রেশ করুন" when a new deploy is waiting */
  if (!D && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.UpoharPlatform.swReady = new Promise(function (res) {
      window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(res, function () { res(null); }); });
    });
  }
})();
