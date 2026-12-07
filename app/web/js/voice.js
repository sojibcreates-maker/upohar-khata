/* Voice-entry parser: "হাসান মাহমুদ পাঁচ হাজার টাকা বিকাশ" -> {name, amount, method, item, note} */
(function () {
  'use strict';
  const BNW = ('শূন্য এক দুই তিন চার পাঁচ ছয় সাত আট নয় দশ এগারো বারো তেরো চৌদ্দ পনেরো ষোলো সতেরো আঠারো উনিশ বিশ ' +
    'একুশ বাইশ তেইশ চব্বিশ পঁচিশ ছাব্বিশ সাতাশ আঠাশ উনত্রিশ ত্রিশ একত্রিশ বত্রিশ তেত্রিশ চৌত্রিশ পঁয়ত্রিশ ছত্রিশ সাঁইত্রিশ আটত্রিশ উনচল্লিশ চল্লিশ ' +
    'একচল্লিশ বিয়াল্লিশ তেতাল্লিশ চুয়াল্লিশ পঁয়তাল্লিশ ছেচল্লিশ সাতচল্লিশ আটচল্লিশ উনপঞ্চাশ পঞ্চাশ একান্ন বায়ান্ন তিপ্পান্ন চুয়ান্ন পঞ্চান্ন ছাপ্পান্ন সাতান্ন আটান্ন উনষাট ষাট ' +
    'একষট্টি বাষট্টি তেষট্টি চৌষট্টি পঁয়ষট্টি ছেষট্টি সাতষট্টি আটষট্টি উনসত্তর সত্তর একাত্তর বাহাত্তর তিয়াত্তর চুয়াত্তর পঁচাত্তর ছিয়াত্তর সাতাত্তর আটাত্তর উনআশি আশি ' +
    'একাশি বিরাশি তিরাশি চুরাশি পঁচাশি ছিয়াশি সাতাশি অষ্টআশি উননব্বই নব্বই একানব্বই বিরানব্বই তিরানব্বই চুরানব্বই পঁচানব্বই ছিয়ানব্বই সাতানব্বই আটানব্বই নিরানব্বই').split(' ');
  function nb(s) { // normalise Bangla spelling variants
    return String(s || '').normalize('NFC').replace(/\u09AF\u09BC/g, '\u09DF').replace(/\u09A1\u09BC/g, '\u09DC').replace(/\u09A2\u09BC/g, '\u09DD')
      .replace(/ঊ/g, 'উ').replace(/ী/g, 'ি').replace(/ূ/g, 'ু').replace(/[\u200c\u200d]/g, '');
  }
  const NUM = {};
  BNW.forEach(function (w, i) { NUM[nb(w)] = i; });
  // common spoken variants
  [['দু', 2], ['দুটো', 2], ['একটা', 1], ['ছয়', 6], ['ছয়', 6], ['নয়', 9], ['নয়', 9], ['ষোল', 16], ['আঠার', 18], ['পনের', 15], ['তের', 13], ['বার', 12], ['এগার', 11], ['সতের', 17], ['চোদ্দ', 14],
    ['পাচ', 5], ['পাঁচশ', 500], ['আটাশ', 28], ['উনিশ', 19], ['বিস', 20], ['আটাশি', 88], ['অষ্টাশি', 88]].forEach(function (p) { NUM[nb(p[0])] = p[1]; });
  const FRAC = { 'দেড়': 1.5, 'আড়াই': 2.5, 'one and a half': 1.5 };
  Object.keys(FRAC).forEach(function (k) { FRAC[nb(k)] = FRAC[k]; });
  const EN = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, a: 1, an: 1 };
  const AR = { 'واحد': 1, 'اثنان': 2, 'اثنين': 2, 'ثلاثة': 3, 'ثلاث': 3, 'أربعة': 4, 'اربعة': 4, 'أربع': 4, 'خمسة': 5, 'خمس': 5, 'ستة': 6, 'ست': 6, 'سبعة': 7, 'سبع': 7, 'ثمانية': 8, 'ثمان': 8, 'تسعة': 9, 'تسع': 9, 'عشرة': 10, 'عشر': 10,
    'عشرين': 20, 'عشرون': 20, 'ثلاثين': 30, 'أربعين': 40, 'اربعين': 40, 'خمسين': 50, 'ستين': 60, 'سبعين': 70, 'ثمانين': 80, 'تسعين': 90, 'ألفين': 2000, 'الفين': 2000, 'مئتين': 200, 'مائتين': 200 };
  // multipliers
  const MUL = {};
  [['শ', 100], ['শো', 100], ['শত', 100], ['hundred', 100], ['مئة', 100], ['مائة', 100], ['مية', 100],
    ['হাজার', 1000], ['thousand', 1000], ['k', 1000], ['ألف', 1000], ['الف', 1000], ['آلاف', 1000], ['الاف', 1000],
    ['লাখ', 100000], ['লক্ষ', 100000], ['lakh', 100000], ['lac', 100000], ['কোটি', 10000000], ['million', 1000000], ['مليون', 1000000]].forEach(function (p) { MUL[nb(p[0])] = p[1]; });
  const HALF = [nb('সাড়ে'), 'saare', 'sare'];
  const FILLER = ['টাকা', 'টাকার', 'টাকায়', 'taka', 'tk', 'tk.', 'টা', 'টি', 'দিয়েছে', 'দিয়েছেন', 'দিলো', 'দিল', 'দিলেন', 'দিছে', 'দিয়েছে।', 'রিয়াল', 'riyal', 'riyals', 'qr', 'qar', 'ريال', 'ر.ق', 'دينار', 'درهم', 'sar', 'aed', 'dollar', 'dollars', 'ডলার', 'gave', 'given', 'from', 'থেকে', 'কাছ', 'মাধ্যমে', 'দিয়ে', 'via', 'by', 'and', 'ও', 'এবং', 'و', 'من', 'جنيه', 'and', 'only', 'মাত্র', 'জনাব', 'mr', 'mr.'].map(nb);
  const METHOD = [
    ['bkash', ['বিকাশ', 'বিকাশে', 'বিকাশের', 'বিকেশ', 'bkash', 'b-kash', 'bikash', 'بيكاش', 'بكاش']],
    ['nagad', ['nagad', 'নগদে', 'نجد', 'ناجاد', 'نقاد']],
    ['bank', ['ব্যাংক', 'ব্যাংকে', 'ব্যাঙ্ক', 'ব্যাঙ্কে', 'bank', 'transfer', 'بنك', 'تحويل']],
    ['gift', ['উপহার', 'গিফট', 'গিফ্ট', 'gift', 'present', 'هدية', 'هديه']],
    ['cash', ['নগদ', 'ক্যাশ', 'ক্যাশে', 'হাতে', 'cash', 'نقد', 'نقدا', 'نقدًا', 'كاش']]
  ].map(function (m) { return [m[0], m[1].map(nb)]; });

  function toW(s) { return s.replace(/[০-৯]/g, function (d) { return '০১২৩৪৫৬৭৮৯'.indexOf(d); }).replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }); }
  function stripP(w) { return w.replace(/^[\s,.;:!?।"'“”()\-]+|[\s,.;:!?।"'“”()\-]+$/g, ''); }
  function digitVal(w) { const s = toW(w).replace(/[,٬]/g, ''); if (/^\d+(\.\d+)?k$/i.test(s)) return parseFloat(s) * 1000; if (/^\d+(\.\d+)?$/.test(s)) return parseFloat(s); return null; }
  function arWord(w) { let x = w.replace(/^و/, ''); if (AR[x] != null) return AR[x]; if (AR[w] != null) return AR[w]; return null; }
  function classify(raw) {
    const w = nb(stripP(raw)).toLowerCase(); if (!w) return { k: 'skip' };
    const dv = digitVal(w); if (dv != null) return { k: 'num', v: dv };
    if (NUM[w] != null) return { k: 'num', v: NUM[w] };
    if (FRAC[w] != null) return { k: 'num', v: FRAC[w] };
    if (EN[w] != null && w !== 'a' && w !== 'an') return { k: 'num', v: EN[w] };
    const a = arWord(w); if (a != null) return { k: 'num', v: a };
    if (MUL[w] != null) return { k: 'mul', v: MUL[w] };
    const wa = w.replace(/^و/, ''); if (MUL[wa] != null) return { k: 'mul', v: MUL[wa] };
    if (HALF.indexOf(w) >= 0) return { k: 'half' };
    // joined forms: "পাঁচশো", "পাঁচহাজার", "৫হাজার", "দুইশ"
    const mk = Object.keys(MUL).sort(function (x, y) { return y.length - x.length; });
    for (let i = 0; i < mk.length; i++) {
      const m = mk[i]; if (m.length < 2 && m !== 'শ') continue;
      if (w.length > m.length && w.endsWith(m)) {
        const pre = w.slice(0, -m.length); const pv = NUM[pre] != null ? NUM[pre] : FRAC[pre] != null ? FRAC[pre] : digitVal(pre);
        if (pv != null) return { k: 'num', v: pv * MUL[m], joined: true };
      }
    }
    for (let i = 0; i < METHOD.length; i++) if (METHOD[i][1].indexOf(w) >= 0) return { k: 'method', v: METHOD[i][0] };
    if (FILLER.indexOf(w) >= 0) return { k: 'filler' };
    return { k: 'word', w: stripP(raw) };
  }
  function evalRun(toks) { // standard spoken-number evaluation
    let total = 0, cur = 0, half = false, any = false;
    toks.forEach(function (t) {
      if (t.k === 'half') { half = true; return; }
      if (t.k === 'num') { let v = t.v; if (half) { v += 0.5; half = false; } if (t.joined && t.v >= 1000) { total += cur + v; cur = 0; } else cur += v; any = true; return; }
      if (t.k === 'mul') {
        if (t.v === 100) cur = (cur || 1) * 100;
        else { total += (cur || 1) * t.v; cur = 0; }
        any = true;
      }
    });
    return any ? Math.round(total + cur) : 0;
  }

  window.parseVoice = function (text) {
    const raw = String(text || '').replace(/([০-৯0-9])([^\s০-৯0-9,.٬])/g, '$1 $2').split(/\s+/).filter(Boolean);
    const toks = raw.map(classify);
    // find the longest numeric run
    let best = null;
    for (let i = 0; i < toks.length; i++) {
      if (!/^(num|mul|half)$/.test(toks[i].k)) continue;
      let j = i; while (j < toks.length && /^(num|mul|half)$/.test(toks[j].k)) j++;
      const run = toks.slice(i, j); const v = evalRun(run);
      if (v > 0 && (!best || v > best.v || (j - i) > (best.j - best.i))) best = { i: i, j: j, v: v };
      i = j - 1;
    }
    let method = null; toks.forEach(function (t) { if (t.k === 'method' && (!method || method === 'cash')) method = t.v; });
    const before = [], after = [];
    toks.forEach(function (t, i) {
      if (t.k !== 'word') return;
      if (best && i >= best.j) after.push(t.w); else if (!best || i < best.i) before.push(t.w); else after.push(t.w);
    });
    let name = before.join(' '); let rest = after.join(' ');
    if (!name && rest) { const parts = after.slice(); name = parts.slice(0, Math.min(3, parts.length)).join(' '); rest = parts.slice(3).join(' '); }
    if (method === 'gift') {
      const g = toks.findIndex(function (t) { return t.k === 'method' && t.v === 'gift'; });
      const cut = best ? Math.min(best.i, g) : g;
      name = toks.slice(0, cut).filter(function (t) { return t.k === 'word'; }).map(function (t) { return t.w; }).join(' ');
      rest = toks.slice(g + 1).filter(function (t, k) { const i = g + 1 + k; return t.k === 'word' && !(best && i >= best.i && i < best.j); }).map(function (t) { return t.w; }).join(' ');
    }
    const r = { name: name.trim(), amount: best ? best.v : 0, method: method || (best ? 'cash' : null), item: '', note: '' };
    if (r.method === 'gift') { r.item = rest.trim(); } else r.note = rest.trim();
    r.ok = !!(r.name && (r.amount > 0 || (r.method === 'gift' && r.item)));
    return r;
  };
})();
