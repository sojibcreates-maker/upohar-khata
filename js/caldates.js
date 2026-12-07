/* উপহার খাতা v2.5 — Bangla (Bongabdo, revised Bangladesh calendar of 2019) and Hijri dates, fully offline.
   Bangla: 1 Boishakh = 14 April; Boishakh–Ashwin 31 days, Kartik–Magh 30, Falgun 29 (30 in a Gregorian leap year), Chaitra 30.
   Hijri: Intl 'islamic-umalqura' when the engine has it, else the tabular (Kuwaiti) algorithm; ±1/2 day user adjustment
   because Bangladesh follows local moon sighting. */
(function (root) {
  'use strict';
  const BN_M = { bn: ['বৈশাখ', 'জ্যৈষ্ঠ', 'আষাঢ়', 'শ্রাবণ', 'ভাদ্র', 'আশ্বিন', 'কার্তিক', 'অগ্রহায়ণ', 'পৌষ', 'মাঘ', 'ফাল্গুন', 'চৈত্র'],
    en: ['Boishakh', 'Joishtho', 'Asharh', 'Srabon', 'Bhadro', 'Ashwin', 'Kartik', 'Ogrohayon', 'Poush', 'Magh', 'Falgun', 'Choitro'],
    ar: ['بويشاخ', 'جويشطو', 'آشار', 'شرابون', 'بادرو', 'آشوين', 'كارتيك', 'أوغروهايون', 'بوش', 'ماغ', 'فالغون', 'تشويترو'] };
  const HI_M = { bn: ['মুহাররম', 'সফর', 'রবিউল আউয়াল', 'রবিউস সানি', 'জমাদিউল আউয়াল', 'জমাদিউস সানি', 'রজব', 'শাবান', 'রমজান', 'শাওয়াল', 'জিলকদ', 'জিলহজ'],
    en: ['Muharram', 'Safar', 'Rabi al-Awwal', 'Rabi al-Thani', 'Jumada al-Ula', 'Jumada al-Akhirah', 'Rajab', 'Shaban', 'Ramadan', 'Shawwal', 'Dhul Qadah', 'Dhul Hijjah'],
    ar: ['محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'] };
  const SUF = { bangla: { bn: 'বঙ্গাব্দ', en: 'Bangabda', ar: 'بنغالي' }, hijri: { bn: 'হিজরি', en: 'AH', ar: 'هـ' } };
  const DIG = { bn: '০১২৩৪৫৬৭৮৯', ar: '٠١٢٣٤٥٦٧٨٩' };
  function dg(n, l) { const d = DIG[l]; return d ? String(n).replace(/[0-9]/g, function (x) { return d[+x]; }) : String(n); }
  function parse(iso) { const p = String(iso || '').slice(0, 10).split('-').map(Number); if (p.length < 3 || !p[0] || !p[1] || !p[2]) return null; return { y: p[0], m: p[1], d: p[2] }; }
  function utc(y, m, d) { return Date.UTC(y, m - 1, d); }
  const DAY = 86400000;
  function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }

  function bangla(iso) {
    const g = parse(iso); if (!g) return null;
    const t = utc(g.y, g.m, g.d);
    let by = g.y - 593, start = utc(g.y, 4, 14);
    if (t < start) { by = g.y - 594; start = utc(g.y - 1, 4, 14); }
    let n = Math.round((t - start) / DAY);
    const gy2 = new Date(start).getUTCFullYear() + 1;                       // Falgun/Chaitra fall in this Gregorian year
    const len = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, isLeap(gy2) ? 30 : 29, 30];
    let m = 0; while (m < 11 && n >= len[m]) { n -= len[m]; m++; }
    return { y: by, m: m + 1, d: n + 1 };
  }

  let intlOk = null;
  function intlHijri(y, m, d) {
    if (intlOk === false) return null;
    try {
      const f = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { timeZone: 'UTC', year: 'numeric', month: 'numeric', day: 'numeric' });
      if (intlOk === null) intlOk = /islamic/.test(f.resolvedOptions().calendar);
      if (!intlOk) return null;
      const parts = {}; f.formatToParts(new Date(utc(y, m, d))).forEach(function (p) { parts[p.type] = p.value; });
      const r = { y: parseInt(parts.year, 10), m: parseInt(parts.month, 10), d: parseInt(parts.day, 10) };
      return r.y && r.m && r.d ? r : null;
    } catch (e) { intlOk = false; return null; }
  }
  function tabularHijri(y, m, d) {   // Kuwaiti algorithm (civil, arithmetic)
    const jd = Math.floor(utc(y, m, d) / DAY) + 2440588;   // Julian day number at noon
    let l = jd - 1948440 + 10632; const n = Math.floor((l - 1) / 10631); l = l - 10631 * n + 354;
    const j = Math.floor((10985 - l) / 5316) * Math.floor(50 * l / 17719) + Math.floor(l / 5670) * Math.floor(43 * l / 15238);
    l = l - Math.floor((30 - j) / 15) * Math.floor(17719 * j / 50) - Math.floor(j / 16) * Math.floor(15238 * j / 43) + 29;
    const hm = Math.floor(24 * l / 709), hd = l - Math.floor(709 * hm / 24), hy = 30 * n + j - 30;
    return { y: hy, m: hm, d: hd };
  }
  function hijri(iso, adj) {
    const g = parse(iso); if (!g) return null;
    const t = new Date(utc(g.y, g.m, g.d) + (adj || 0) * DAY);
    const y = t.getUTCFullYear(), m = t.getUTCMonth() + 1, d = t.getUTCDate();
    return intlHijri(y, m, d) || tabularHijri(y, m, d);
  }
  function fmt(kind, o, l) {
    if (!o) return '';
    l = DIG[l] || l === 'en' ? l : 'en';
    const names = (kind === 'bangla' ? BN_M : HI_M)[l] || (kind === 'bangla' ? BN_M : HI_M).en;
    return dg(o.d, l) + ' ' + names[o.m - 1] + ' ' + dg(o.y, l) + ' ' + SUF[kind][l];
  }
  const API = {
    bangla: bangla, hijri: hijri, isLeap: isLeap, tabularHijri: tabularHijri,
    fmtBangla: function (iso, l) { return fmt('bangla', bangla(iso), l); },
    fmtHijri: function (iso, l, adj) { return fmt('hijri', hijri(iso, adj), l); },
    usesIntl: function () { intlHijri(2026, 1, 1); return !!intlOk; },
    months: { bangla: BN_M, hijri: HI_M }
  };
  root.CalDates = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
