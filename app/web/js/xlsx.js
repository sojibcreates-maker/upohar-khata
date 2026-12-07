/* উপহার খাতা v2.5 — tiny offline .xlsx writer/reader (no network, no library).
   Writer: Office Open XML workbook, inline strings, stored (uncompressed) ZIP — opens in Excel, LibreOffice, Google Sheets, WPS.
   Reader: ZIP (stored + deflate via a built-in inflater), sharedStrings / inlineStr / numbers / booleans, first or named sheet. */
(function (root) {
  'use strict';
  /* ---------- CRC32 + UTF-8 ---------- */
  const CRC = (function () { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function utf8(s) { return new TextEncoder().encode(s); }
  function unutf8(b) { return new TextDecoder('utf-8').decode(b); }

  /* ---------- ZIP (store) ---------- */
  function zip(files) { // [{name, data:Uint8Array}]
    const parts = [], central = []; let off = 0;
    const dosTime = 0, dosDate = ((2026 - 1980) << 9) | (1 << 5) | 1;
    files.forEach(function (f) {
      const nm = utf8(f.name), d = f.data, crc = crc32(d);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, dosTime, true); h.setUint16(12, dosDate, true); h.setUint32(14, crc, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true);
      h.setUint16(26, nm.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), nm, d);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint16(12, dosTime, true); c.setUint16(14, dosDate, true); c.setUint32(16, crc, true); c.setUint32(20, d.length, true); c.setUint32(24, d.length, true);
      c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), nm);
      off += 30 + nm.length + d.length;
    });
    const csize = central.reduce(function (a, b) { return a + b.length; }, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
    const all = parts.concat(central, [new Uint8Array(e.buffer)]);
    const out = new Uint8Array(all.reduce(function (a, b) { return a + b.length; }, 0)); let p = 0;
    all.forEach(function (b) { out.set(b, p); p += b.length; });
    return out;
  }

  /* ---------- inflate (RFC 1951) ---------- */
  function inflate(src) {
    let pos = 0, bit = 0, bitcnt = 0; let out = new Uint8Array(Math.max(1024, src.length * 4)), op = 0;
    function need(n) { while (bitcnt < n) { if (pos >= src.length) throw new Error('inflate: eof'); bit |= src[pos++] << bitcnt; bitcnt += 8; } }
    function bits(n) { need(n); const v = bit & ((1 << n) - 1); bit >>>= n; bitcnt -= n; return v; }
    function put(b) { if (op >= out.length) { const o = new Uint8Array(out.length * 2); o.set(out); out = o; } out[op++] = b; }
    function build(lengths, n) { const count = new Uint16Array(16), offs = new Uint16Array(16), sym = new Uint16Array(n); for (let i = 0; i < n; i++) count[lengths[i]]++; count[0] = 0; for (let i = 1; i < 16; i++) offs[i] = offs[i - 1] + count[i - 1]; for (let i = 0; i < n; i++) if (lengths[i]) sym[offs[lengths[i]]++] = i; return { count: count, sym: sym }; }
    function decode(h) { let code = 0, first = 0, index = 0; for (let len = 1; len < 16; len++) { code |= bits(1); const c = h.count[len]; if (code - c < first) return h.sym[index + (code - first)]; index += c; first += c; first <<= 1; code <<= 1; } throw new Error('inflate: bad code'); }
    const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
    const DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], DE = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
    let fixedL = null, fixedD = null;
    function block(lh, dh) {
      for (;;) {
        let s = decode(lh);
        if (s < 256) put(s);
        else if (s === 256) return;
        else { s -= 257; const len = LB[s] + bits(LE[s]); const ds = decode(dh); const dist = DB[ds] + bits(DE[ds]); for (let i = 0; i < len; i++) put(out[op - dist]); }
      }
    }
    let last;
    do {
      last = bits(1); const type = bits(2);
      if (type === 0) { bit = 0; bitcnt = 0; const len = src[pos] | (src[pos + 1] << 8); pos += 4; for (let i = 0; i < len; i++) put(src[pos++]); }
      else if (type === 1) {
        if (!fixedL) { const l = new Uint8Array(288); for (let i = 0; i < 144; i++) l[i] = 8; for (let i = 144; i < 256; i++) l[i] = 9; for (let i = 256; i < 280; i++) l[i] = 7; for (let i = 280; i < 288; i++) l[i] = 8; fixedL = build(l, 288); const d = new Uint8Array(30).fill(5); fixedD = build(d, 30); }
        block(fixedL, fixedD);
      } else if (type === 2) {
        const hl = bits(5) + 257, hd = bits(5) + 1, hc = bits(4) + 4; const ORD = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
        const cl = new Uint8Array(19); for (let i = 0; i < hc; i++) cl[ORD[i]] = bits(3);
        const ch = build(cl, 19); const lens = new Uint8Array(hl + hd); let i = 0;
        while (i < hl + hd) { const sy = decode(ch); if (sy < 16) lens[i++] = sy; else { let rep = 0, v = 0; if (sy === 16) { v = lens[i - 1]; rep = 3 + bits(2); } else if (sy === 17) rep = 3 + bits(3); else rep = 11 + bits(7); while (rep--) lens[i++] = v; } }
        block(build(lens.subarray(0, hl), hl), build(lens.subarray(hl), hd));
      } else throw new Error('inflate: bad block');
    } while (!last);
    return out.subarray(0, op);
  }

  function unzip(buf) {
    const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf); const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    let e = -1; for (let i = b.length - 22; i >= Math.max(0, b.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error('not a zip');
    const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const files = {};
    for (let k = 0; k < n; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('bad zip');
      const method = dv.getUint16(p + 10, true), csz = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
      const name = unutf8(b.subarray(p + 46, p + 46 + nl));
      const lnl = dv.getUint16(lo + 26, true), lxl = dv.getUint16(lo + 28, true); const ds = lo + 30 + lnl + lxl;
      const raw = b.subarray(ds, ds + csz);
      files[name] = { method: method, raw: raw };
      p += 46 + nl + xl + cl;
    }
    return { names: Object.keys(files), get: function (nm) { const f = files[nm]; if (!f) return null; return f.method === 0 ? f.raw : f.method === 8 ? inflate(f.raw) : null; }, text: function (nm) { const d = this.get(nm); return d ? unutf8(d) : null; } };
  }

  /* ---------- XLSX write ---------- */
  function x(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ''); }
  function col(i) { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  function sheetXml(rows, widths) {
    const cols = widths && widths.length ? '<cols>' + widths.map(function (w, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; }).join('') + '</cols>' : '';
    const body = rows.map(function (r, ri) {
      return '<row r="' + (ri + 1) + '">' + r.map(function (v, ci) {
        if (v == null || v === '') return '';
        const ref = col(ci) + (ri + 1); const st = ri === 0 ? ' s="1"' : '';
        if (typeof v === 'number' && isFinite(v)) return '<c r="' + ref + '"' + st + '><v>' + v + '</v></c>';
        return '<c r="' + ref + '" t="inlineStr"' + st + '><is><t xml:space="preserve">' + x(v) + '</t></is></c>';
      }).join('') + '</row>';
    }).join('');
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' + cols + '<sheetData>' + body + '</sheetData></worksheet>';
  }
  function write(sheets) { // [{name, rows:[[...]], widths:[...]}]
    const F = [];
    const ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      sheets.map(function (s, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') + '</Types>';
    F.push({ name: '[Content_Types].xml', data: utf8(ct) });
    F.push({ name: '_rels/.rels', data: utf8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>') });
    const used = {};
    const wb = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
      sheets.map(function (s, i) { let nm = String(s.name || 'Sheet' + (i + 1)).replace(/[\\/?*\[\]:]/g, ' ').slice(0, 31) || 'Sheet' + (i + 1); while (used[nm]) nm = nm.slice(0, 28) + ' ' + (i + 1); used[nm] = 1; return '<sheet name="' + x(nm) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets></workbook>';
    F.push({ name: 'xl/workbook.xml', data: utf8(wb) });
    F.push({ name: 'xl/_rels/workbook.xml.rels', data: utf8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      sheets.map(function (s, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') +
      '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>') });
    F.push({ name: 'xl/styles.xml', data: utf8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>') });
    sheets.forEach(function (s, i) { F.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: utf8(sheetXml(s.rows, s.widths)) }); });
    return zip(F);
  }

  /* ---------- XLSX read ---------- */
  function decodeXml(s) { return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, function (_, n) { return String.fromCodePoint(+n); }).replace(/&#x([0-9a-f]+);/gi, function (_, n) { return String.fromCodePoint(parseInt(n, 16)); }).replace(/&amp;/g, '&'); }
  function texts(xml) { const out = []; const re = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>|<t\s*\/>/g; let m; while ((m = re.exec(xml))) out.push(m[1] ? decodeXml(m[1]) : ''); return out.join(''); }
  function colIdx(ref) { const m = /^([A-Z]+)/.exec(ref || ''); if (!m) return -1; let n = 0; for (let i = 0; i < m[1].length; i++) n = n * 26 + (m[1].charCodeAt(i) - 64); return n - 1; }
  function read(buf) {
    const z = unzip(buf);
    const wb = z.text('xl/workbook.xml'); if (!wb) throw new Error('not an xlsx');
    const rels = z.text('xl/_rels/workbook.xml.rels') || '';
    const sst = []; const ss = z.text('xl/sharedStrings.xml');
    if (ss) { const re = /<si>([\s\S]*?)<\/si>/g; let m; while ((m = re.exec(ss))) sst.push(texts(m[1])); }
    const sheets = []; const sre = /<sheet\b([^>]*)\/?>/g; let m;
    while ((m = sre.exec(wb))) {
      const nm = /name="([^"]*)"/.exec(m[1]); const rid = /r:id="([^"]*)"/.exec(m[1]) || /\bid="([^"]*)"/.exec(m[1]);
      let target = null;
      if (rid) { const rr = new RegExp('<Relationship\\b[^>]*Id="' + rid[1] + '"[^>]*>'); const rm = rr.exec(rels); if (rm) { const tg = /Target="([^"]*)"/.exec(rm[0]); if (tg) target = tg[1].replace(/^\/?xl\//, '').replace(/^\//, ''); } }
      sheets.push({ name: nm ? decodeXml(nm[1]) : 'Sheet', path: 'xl/' + (target || 'worksheets/sheet' + (sheets.length + 1) + '.xml') });
    }
    function rowsOf(path) {
      const xml = z.text(path) || ''; const rows = []; const rre = /<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g; let r;
      while ((r = rre.exec(xml))) {
        const row = []; const cre = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g; let c; let ci = 0;
        while ((c = cre.exec(r[1] || ''))) {
          const at = c[1]; const ref = /\br="([A-Z]+\d+)"/.exec(at); const tp = /\bt="([^"]*)"/.exec(at); const inner = c[2] || '';
          const idx = ref ? colIdx(ref[1]) : ci; ci = idx + 1;
          let v = null; const vm = /<v>([\s\S]*?)<\/v>/.exec(inner);
          const t = tp ? tp[1] : 'n';
          if (t === 's') v = vm ? sst[+vm[1]] : '';
          else if (t === 'inlineStr') v = texts(inner);
          else if (t === 'str') v = vm ? decodeXml(vm[1]) : '';
          else if (t === 'b') v = vm ? vm[1] === '1' : '';
          else v = vm ? (isNaN(+vm[1]) ? decodeXml(vm[1]) : +vm[1]) : '';
          row[idx] = v;
        }
        for (let i = 0; i < row.length; i++) if (row[i] === undefined) row[i] = '';
        rows.push(row);
      }
      return rows;
    }
    return { sheets: sheets.map(function (s) { return s.name; }), rows: function (i) { const s = sheets[i || 0]; return s ? rowsOf(s.path) : []; } };
  }
  function serialToISO(n) { if (typeof n !== 'number' || n < 20000 || n > 80000) return null; const d = new Date(Math.round((n - 25569) * 86400000)); return d.toISOString().slice(0, 10); }
  const API = { write: write, read: read, zip: zip, unzip: unzip, inflate: inflate, crc32: crc32, serialToISO: serialToISO, MIME: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
  root.XLSX = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
