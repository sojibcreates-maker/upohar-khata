/* Print-styled HTML for the event accounts PDF (vector text, real shaping) */
(function () {
  'use strict';
  function e(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function cssStr(s) { return '"' + String(s || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ') + '"'; }
  function table(head, rows, cls, colgroup) {
    return '<table class="' + (cls || '') + '">' + (colgroup || '') + '<thead><tr>' + head.map(function (h) { return '<th>' + e(h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r, i) { return '<tr' + (i % 2 ? ' class="z"' : '') + '>' + r.map(function (c) { return '<td>' + (c && c.html != null ? c.html : e(c)) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>';
  }

  /* Runs INSIDE the report page: splits #flow into fixed-height A4 .page boxes (header/footer, page x / y),
     repeating table headers and never cutting a table row. Signals window.PdfHost.ready(n) (Android) when done. */
  function paginator() {
    var C = window.__RCFG, flow = document.getElementById('flow'), box = document.getElementById('pages'), pages = [], cur = null;
    var DIG = { bengali: '০১২৩৪৫৬৭৮৯', 'arabic-indic': '٠١٢٣٤٥٦٧٨٩' };
    function dg(n) { var d = DIG[C.counter]; return d ? String(n).replace(/[0-9]/g, function (x) { return d[+x]; }) : String(n); }
    function el(tag, cls, txt) { var x = document.createElement(tag); if (cls) x.className = cls; if (txt != null) x.textContent = txt; return x; }
    function fits() { return cur.scrollHeight <= cur.clientHeight + 0.5; }
    function isEmpty() { var k = cur.children; return k.length === 0 || (k.length === 1 && k[0].tagName === 'H2'); }
    function newPage() {
      var carry = null, last = cur && cur.lastElementChild;
      if (last && last.tagName === 'H2' && cur.children.length > 1) { carry = last; cur.removeChild(last); }
      var pg = el('div', 'page');
      if (pages.length) { var r = el('div', 'pg-run'); r.appendChild(el('b', '', C.ev)); r.appendChild(el('span', '', C.run)); pg.appendChild(r); }
      cur = el('div', 'pg-body'); pg.appendChild(cur);
      var f = el('div', 'pg-foot'); f.appendChild(el('span', '', C.foot)); f.appendChild(el('span', 'pn')); pg.appendChild(f);
      box.appendChild(pg); pages.push(pg);
      if (carry) cur.appendChild(carry);
    }
    function placeTable(t) {
      var head = t.tHead, cg = t.querySelector('colgroup'), rows = t.tBodies[0] ? Array.prototype.slice.call(t.tBodies[0].rows) : [];
      function shell() { var s = t.cloneNode(false); if (cg) s.appendChild(cg.cloneNode(true)); if (head) s.appendChild(head.cloneNode(true)); var tb = document.createElement('tbody'); s.appendChild(tb); cur.appendChild(s); return tb; }
      var tb = shell(), n = 0;
      if (!rows.length && !fits()) { cur.removeChild(tb.parentNode); newPage(); shell(); return; }
      for (var i = 0; i < rows.length; i++) {
        var row = rows[i]; tb.appendChild(row);
        if (fits()) { n++; continue; }
        tb.removeChild(row);
        if (n === 0) { cur.removeChild(tb.parentNode); if (!isEmpty()) newPage(); }
        else newPage();
        tb = shell(); tb.appendChild(row); n = 1;
      }
    }
    function place(x) {
      if (x.tagName === 'H2') { cur.appendChild(x); if (!fits()) { cur.removeChild(x); newPage(); cur.appendChild(x); } return; }
      if (x.tagName === 'TABLE') { placeTable(x); return; }
      cur.appendChild(x); if (fits()) return;
      cur.removeChild(x);
      if (!isEmpty()) { newPage(); cur.appendChild(x); if (fits()) return; cur.removeChild(x); }
      if (x.classList.contains('two')) {
        Array.prototype.slice.call(x.children).forEach(function (col) { Array.prototype.slice.call(col.children).forEach(place); });
        return;
      }
      cur.appendChild(x); // taller than a whole page: keep it (clipped) rather than lose it
    }
    function run() {
      if (window.__pages) return;
      try {
        newPage();
        Array.prototype.slice.call(flow.children).forEach(place);
        flow.style.display = 'none';
        var n = pages.length;
        pages.forEach(function (p, i) { p.querySelector('.pn').textContent = C.page + ' ' + dg(i + 1) + ' / ' + dg(n); });
        window.__pages = n; document.documentElement.setAttribute('data-pages', n);
        if (window.PdfHost) window.PdfHost.ready(n);
      } catch (e) { window.__pageErr = String(e); if (window.PdfHost) window.PdfHost.fail('paginate: ' + e); }
    }
    window.__showPage = function (i) {
      document.body.classList.toggle('one', i >= 0);
      pages.forEach(function (p, k) { p.classList.toggle('on', k === i); });
      window.scrollTo(0, 0);
      return pages.length;
    };
    var fams = ['"Tiro Bangla"', '"Poppins"', '"Noto Naskh Arabic"'], ps = [];
    try { if (document.fonts && document.fonts.load) fams.forEach(function (f) { ps.push(document.fonts.load('16px ' + f, 'অআ abc عربي')); }); } catch (e) {}
    var ready = Promise.all(ps).then(function () { return document.fonts ? document.fonts.ready : null; });
    var to = new Promise(function (r) { setTimeout(r, 6000); });
    Promise.race([ready, to]).then(function () { requestAnimationFrame(function () { setTimeout(run, 30); }); }, run);
  }
  window.buildReport = function (o) {
    const b = o.base || '';
    const bodyFont = o.lang === 'ar' ? '"Noto Naskh Arabic","Tiro Bangla","Poppins",serif' : o.lang === 'bn' ? '"Tiro Bangla","Noto Naskh Arabic","Poppins",serif' : '"Poppins","Tiro Bangla","Noto Naskh Arabic",sans-serif';
    const numFont = '"Poppins","Tiro Bangla","Noto Naskh Arabic",sans-serif';
    const W = o.lang === 'bn' ? 400 : 600;            // Tiro Bangla has no bold: never fake it
    const print = o.style !== 'color';                  // v2.3: print-friendly (B/W) is the default
    const css = '@font-face{font-family:"Tiro Bangla";src:url(' + b + 'fonts/TiroBangla-Regular.ttf) format("truetype");font-weight:400;font-style:normal}' +
      '@font-face{font-family:"Tiro Bangla";src:url(' + b + 'fonts/TiroBangla-Italic.ttf) format("truetype");font-weight:400;font-style:italic}' +
      '@font-face{font-family:"Poppins";src:url(' + b + 'fonts/Poppins-Regular.ttf) format("truetype");font-weight:400}' +
      '@font-face{font-family:"Poppins";src:url(' + b + 'fonts/Poppins-Medium.ttf) format("truetype");font-weight:500}' +
      '@font-face{font-family:"Poppins";src:url(' + b + 'fonts/Poppins-SemiBold.ttf) format("truetype");font-weight:600}' +
      '@font-face{font-family:"Noto Naskh Arabic";src:url(' + b + 'fonts/NotoNaskhArabic.ttf) format("truetype");font-weight:400 700}' +
      '@page{size:A4 portrait;margin:0}' +
      /* v2.3 print-ready layout: A4, 15 mm margins on every side; running header and footer sit INSIDE the margins */
      '.page{width:210mm;height:297mm;padding:15mm 15mm 15mm;display:flex;flex-direction:column;overflow:hidden;position:relative;background:#fff;break-after:page;page-break-after:always}' +
      '.page:last-child{break-after:auto;page-break-after:auto}' +
      '.pg-run{flex:none;display:flex;justify-content:space-between;gap:10px;font-size:9pt;color:#555;border-bottom:0.5pt solid #999;padding:0 0 4px;margin-bottom:5px}' +
      '.pg-run b{color:#222;font-weight:' + W + '}' +
      '.pg-body{flex:1 1 auto;min-height:0;overflow:hidden}' +
      '.pg-foot{flex:none;height:9mm;margin-top:2mm;display:flex;justify-content:space-between;align-items:flex-end;gap:10px;font-size:9pt;color:#555;border-top:0.5pt solid #999;padding:0 0 1px}' +
      '#flow{position:absolute;top:0;left:0;width:180mm;visibility:hidden}' +
      'body.one .page{display:none}body.one .page.on{display:flex}' +
      '@media print{body.one .page{display:flex}}' +
      '*{box-sizing:border-box}html{-webkit-print-color-adjust:exact;print-color-adjust:exact;background:#fff}' +
      'body{margin:0;font-family:' + bodyFont + ';color:#1A1A1A;font-size:11pt;line-height:1.42;font-synthesis:none;background:#fff}' +
      '.num{font-family:' + numFont + ';direction:ltr;unicode-bidi:isolate;white-space:nowrap}' +
      '.hd{padding:2px 0 10px;display:flex;gap:14px;align-items:center;position:relative;overflow:hidden}' +
      '.hd .logo{width:50px;height:50px;flex:none;background:#fff;border-radius:50%;padding:5px}.hd .logo svg{width:100%;height:100%;display:block}' +
      '.hd .app{font-size:10.5pt;letter-spacing:.3px}.hd h1{margin:2px 0 0;font-size:19pt;font-weight:' + W + ';line-height:1.25}' +
      '.hd .fl{position:absolute;inset-inline-end:-6px;bottom:-6px;width:140px}' +
      '.meta{display:flex;flex-wrap:wrap;gap:4px 18px;margin:8px 0 0;font-size:10.5pt;color:#444}.meta b{color:#111;font-weight:' + W + '}' +
      'h2{font-size:13pt;font-weight:' + W + ';margin:16px 0 6px;break-after:avoid;display:flex;align-items:center;gap:8px}h2:before{content:"";width:3px;height:14px;display:inline-block}' +
      '.cards{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:12px}' +
      '.cd{padding:8px 10px;background:#fff}' +
      '.cd .l{font-size:9.5pt}.cd .v{font-size:14pt;font-weight:600;margin-top:2px}.cd .s{font-size:9pt}' +
      '.two{display:grid;grid-template-columns:1.15fr 1fr;gap:12px}' +
      'table{width:100%;border-collapse:collapse;font-size:9.5pt}' +
      'th{font-weight:' + W + ';text-align:start;padding:5px 5px;font-size:9.5pt}' +
      'td{padding:4px 5px;vertical-align:top}tr{break-inside:avoid}' +
      '.ent td{font-size:9.5pt}.ent td:first-child{text-align:center}.ent .nm{font-weight:' + W + ';font-size:10pt}' +
      '.amt{text-align:end;white-space:nowrap}.mut{font-size:9.5pt}' +
      '.bar{height:4px;margin-top:3px;overflow:hidden}.bar i{display:block;height:100%}' +
      '.tot td{font-weight:600}' +
      '.net{display:flex;gap:8px;margin-top:6px}.net .cd{flex:1}' +
      '.empty{font-size:10pt;padding:8px 4px}' +
      '.mt td:nth-child(n+2),.mt th:nth-child(n+2){text-align:end}.mt tr:last-child td,tr.tt td{font-weight:600}' +
      '.sign{margin-top:22px;display:grid;grid-template-columns:1fr 1fr;gap:28px;break-inside:avoid;font-size:11pt}' +
      '.sign .ln{border-bottom:0.75pt solid #333;height:30px;margin-bottom:5px}.sign .lb{color:#333}.sign .hint{grid-column:1/-1;font-size:9.5pt;color:#555;margin-top:-14px}' +
      (print ?
      /* "সাদা-কালো (প্রিন্টের জন্য)": white paper, dark text, hairlines only — prints well in B/W and saves ink */
      '.hd{border-bottom:1.25pt solid #222}.hd .app{color:#444}.hd .fl{display:none}.hd .logo{border:0.5pt solid #999;filter:grayscale(1)}' +
      'h2{color:#111}h2:before{background:#333}' +
      '.cd{border:0.5pt solid #888}.cd .l,.cd .s{color:#444}.cd.ac{border:1.25pt solid #222}' +
      'th,td{border:0.5pt solid #777}th{background:#fff;color:#111;border-bottom:1pt solid #222}' +
      'tbody tr.z td{background:#F4F4F4}.ent td:first-child,.mut{color:#444}.gift{color:#111;font-style:italic}' +
      '.bar{background:#E2E2E2}.bar i{background:#555}' +
      '.tot td,.mt tr:last-child td,tr.tt td{border-top:1pt solid #222;background:#fff}' +
      '.pos{color:#1E5631}.neg{color:#8B1A1A}.empty{color:#555}'
      :
      /* "রঙিন": the rose look, still on white with the new margins */
      '.hd{background:linear-gradient(135deg,#FBEFF0,#F7E4E6);border-radius:14px;padding:12px 16px}.hd .app{color:#B0636D}.hd .fl{opacity:.55}' +
      'h2{color:#B0636D}h2:before{background:#C97B84;border-radius:3px}' +
      '.cd{border:1px solid #F0E4E5;border-radius:12px}.cd .l,.cd .s{color:#9A9194}.cd.ac{background:#C97B84;border-color:#C97B84;color:#fff}.cd.ac .l,.cd.ac .s{color:#FBE3E3}' +
      'th{background:#FBEFF0;color:#8E5A63;border-bottom:1.5px solid #E3A3AA}td{border-bottom:1px solid #F3E9EA}tbody tr.z td{background:#FFFBFB}' +
      '.ent td:first-child,.mut{color:#9A9194}.gift{color:#8E5A63}.bar{background:#F7E4E6;border-radius:5px}.bar i{background:#C97B84;border-radius:5px}' +
      '.tot td,.mt tr:last-child td,tr.tt td{border-top:1.5px solid #E3A3AA;background:#fff}.pos{color:#3E7D57}.neg{color:#C0504D}.empty{color:#9A9194}' +
      '.pg-run b{color:#B0636D}');
    let h = '<!doctype html><html lang="' + o.lang + '" dir="' + o.dir + '"><head><meta charset="utf-8"><title>' + e(o.title) + '</title><style>' + css + '</style></head><body><div id="flow">';
    h += '<div class="hd"><div class="logo">' + (o.logo || '') + '</div><div style="flex:1;min-width:0;position:relative"><div class="app">' + e(o.appName) + ' • ' + e(o.reportTitle) + '</div><h1>' + e(o.event.name) + '</h1></div><div class="fl">' + (o.floral || '') + '</div></div>';
    h += '<div class="meta">' + o.event.meta.filter(function (m) { return m[1]; }).map(function (m) { return '<span>' + e(m[0]) + ': <b>' + e(m[1]) + '</b></span>'; }).join('') + '</div>';
    h += '<div class="cards">' + o.cards.map(function (c) { return '<div class="cd' + (c.accent ? ' ac' : '') + '"><div class="l">' + e(c.label) + '</div><div class="v num">' + e(c.value) + '</div>' + (c.sub ? '<div class="s">' + e(c.sub) + '</div>' : '') + '</div>'; }).join('') + '</div>';
    if (o.net) {
      h += '<h2>' + e(o.net.title) + '</h2><div class="net">' + o.net.items.map(function (c) { return '<div class="cd"><div class="l">' + e(c.label) + '</div><div class="v num ' + (c.cls || '') + '">' + e(c.value) + '</div>' + (c.sub ? '<div class="s">' + e(c.sub) + '</div>' : '') + '</div>'; }).join('') + '</div>';
    }
    h += '<div class="two"><div><h2>' + e(o.methodTitle) + '</h2>' + table(o.methodHead, o.methods.map(function (m) {
      return [{ html: e(m[0]) + '<div class="bar"><i style="width:' + m[3] + '%"></i></div>' }, { html: '<span class="num">' + e(m[1]) + '</span>' }, { html: '<span class="num">' + e(m[2]) + '</span>' }, { html: '<span class="num">' + e(m[4]) + '</span>' }];
    }).concat(o.methodTotal ? [o.methodTotal.map(function (x) { return { html: '<span class="num">' + e(x) + '</span>' }; })] : []), 'mt') + '</div>';
    h += '<div><h2>' + e(o.giftTitle) + '</h2>' + (o.gifts.length ? table(o.giftHead, o.gifts.map(function (g) { return [g[0], { html: '<span class="gift">' + e(g[1]) + '</span>' }, g[2], { html: '<span class="num">' + e(g[3]) + '</span>' }]; })) +
      (o.giftTotal ? '<div class="mut" style="margin:6px 4px">' + e(o.giftTotal) + '</div>' : '') : '<div class="empty">—</div>') + '</div></div>';
    if (o.expenses && o.expenses.length) {
      h += '<h2>' + e(o.expTitle) + '</h2>' + table(o.expHead, o.expenses.map(function (x) { return [x[0], x[1], { html: '<span class="num">' + e(x[2]) + '</span>' }, { html: '<span class="num">' + e(x[3]) + '</span>' }]; }));
    }
    h += '<h2>' + e(o.entriesTitle) + '</h2>' + table(o.head, o.rows.map(function (r) {
      return [{ html: '<span class="num">' + e(r[0]) + '</span>' }, { html: '<span class="nm">' + e(r[1]) + '</span>' }, { html: '<span class="num">' + e(r[2]) + '</span>' }, r[3], r[4],
        { html: r[8] ? '<span class="gift">' + e(r[5]) + '</span>' : '<span class="num">' + e(r[5]) + '</span>' }, r[6], { html: '<span class="mut">' + e(r[7]) + '</span>' }];
    }), 'ent', '<colgroup><col style="width:5%"><col style="width:14%"><col style="width:12.5%"><col style="width:16%"><col style="width:8.5%"><col style="width:11.5%"><col style="width:17.5%"><col style="width:15%"></colgroup>');
    if (!o.rows.length) h += '<div class="empty">—</div>';
    if (o.sign) h += '<div class="sign"><div><div class="ln"></div><div class="lb">' + e(o.sign.date) + '</div></div><div><div class="ln"></div><div class="lb">' + e(o.sign.by) + '</div></div></div>';
    const cfg = { run: o.appName + ' • ' + o.reportTitle, ev: o.event.name, foot: o.footerLeft, page: o.pageLabel, counter: o.counter };
    h += '</div><div id="pages"></div><script>window.__RCFG=' + JSON.stringify(cfg).replace(/</g, '\\u003c') + ';(' + paginator.toString() + ')();<\/script></body></html>';
    return h;
  };
})();
