/* খাতা AI — fully on-device assistant for উপহার খাতা.
   Retrieval: Bangla/Arabic normalisation + light stemming, concept (synonym) tokens, fuzzy typo correction,
   word TF-IDF cosine + char-trigram TF-IDF cosine, confidence threshold.
   Data answers: intent + slot parsing (event, person, relation, method, group) over the local ledger. No network. */
(function () {
  'use strict';
  const KB = window.KHATA_KB;
  const BD = '০১২৩৪৫৬৭৮৯', AD = '٠١٢٣٤٥٦٧٨٩';

  /* ---------- text normalisation ---------- */
  function norm(s) {
    s = String(s || '').normalize('NFC').toLowerCase();
    s = s.replace(/[০-৯]/g, function (d) { return BD.indexOf(d); }).replace(/[٠-٩]/g, function (d) { return AD.indexOf(d); });
    s = s.replace(/\u09AF\u09BC/g, '\u09DF').replace(/\u09A1\u09BC/g, '\u09DC').replace(/\u09A2\u09BC/g, '\u09DD')
      .replace(/[\u0981\u0983\u200c\u200d\u09BC]/g, '').replace(/\u09C0/g, '\u09BF').replace(/\u09C2/g, '\u09C1').replace(/\u09CC/g, '\u09CB').replace(/\u0988/g, '\u0987').replace(/\u098A/g, '\u0989')
      .replace(/[\u09DC\u09DD]/g, '\u09B0').replace(/\u09A3/g, '\u09A8').replace(/[\u09B6\u09B7]/g, '\u09B8').replace(/\u0999/g, '\u0982').replace(/\u09CE/g, '\u09A4').replace(/\u098B/g, '\u09B0\u09BF').replace(/\u09DF/g, '\u09AF')
      .replace(/্/g, '').replace(/ো/g, 'ো');
    s = s.replace(/[\u064B-\u0652\u0640\u0670]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
    s = s.replace(/[’']/g, '').replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
    return s;
  }
  const BN_SUF = ['গুলোকে', 'গুলোর', 'গুলো', 'গুলি', 'দেরকে', 'দের', 'েরকে', 'েরা', 'ের', 'টার', 'টির', 'টাকে', 'টা', 'টি', 'কে', 'তে', 'রা', 'র', 'য', 'ে'];
  const LA_SUF = ['gulo', 'der', 'er', 'ra', 'ke', 'te', 'ta', 'ti'];
  function stem(w) { const a = stem1(w); return a === w ? a : stem1(a); }
  function stem1(w) {
    if (/[\u0980-\u09FF]/.test(w)) {
      if (w.length > 3 && /বো$/.test(w)) w = w.slice(0, -1);
      if (w.length <= 2) return w;
      for (let i = 0; i < BN_SUF.length; i++) { const f = BN_SUF[i]; if (w.length - f.length >= 2 && w.endsWith(f)) return w.slice(0, -f.length); }
      return w;
    }
    if (/[\u0600-\u06FF]/.test(w)) {
      let x = w;
      if (x.length > 4) x = x.replace(/^(وال|بال|فال|كال|لل)/, 'ال');
      if (x.length > 4 && x.startsWith('ال')) x = x.slice(2);
      if (x.length > 4 && x.startsWith('و')) x = x.slice(1);
      if (x.length > 4) x = x.replace(/(ات|ون|ين|ها|هم|كم|ني)$/, '');
      return x;
    }
    if (/^[a-z]+$/.test(w) && w.length >= 5) {
      if (/(ing)$/.test(w) && w.length > 6) return w.slice(0, -3);
      if (/ies$/.test(w)) return w.slice(0, -3) + 'y';
      if (/[^s]s$/.test(w)) return w.slice(0, -1);
      for (let i = 0; i < LA_SUF.length; i++) { const f = LA_SUF[i]; if (w.length - f.length >= 4 && w.endsWith(f)) return w.slice(0, -f.length); }
    }
    return w;
  }
  const STOP = {};
  ('আমি আমার আমাকে আমরা আমাদের তুমি তোমার আপনি আপনার কি কিভাবে কিভাব কেমনে করে করব করবো করো করত করতে করা কর হয় হব হবে যায় যাব যাবে এই ওই সেই একটা একটি এক না ও এবং আর তো যে কোন একটু দয়া প্লিজ ' +
    'ami amar ami amake tumi apni ki kore korbo korte kora jay hobe ei oi ekta na o ar to je plz please pls ' +
    'i me my a an the to do does did can could would should will what is are am was of in on for it this that with and or you your be have has get please there here me ' +
    'انا أنا لي هل ما ماذا في على الى إلى عن من هذا هذه يمكن ممكن اريد أريد او أو و ان أن').split(' ').forEach(function (w) { STOP[stem(norm(w))] = 1; });

  function words(s) { return norm(s).split(' ').filter(Boolean); }
  function lev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = []; for (let j = 0; j <= b.length; j++) prev[j] = j;
    for (let i = 1; i <= a.length; i++) {
      const cur = [i]; let rowMin = i;
      for (let j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (cur[j] < rowMin) rowMin = cur[j]; }
      if (rowMin > max) return max + 1; prev = cur;
    }
    return prev[b.length];
  }
  const script = function (w) { return /[\u0980-\u09FF]/.test(w) ? 'bn' : /[\u0600-\u06FF]/.test(w) ? 'ar' : 'la'; };

  /* ---------- concept tables ---------- */
  function buildForms(map, sep) {
    const single = {}, multi = [];
    Object.keys(map).forEach(function (c) {
      map[c].split(sep).forEach(function (f) {
        const nf = norm(f); if (!nf) return;
        if (nf.indexOf(' ') < 0) { const st = stem(nf); (single[st] = single[st] || []).push(c); }
        else multi.push([c, nf, nf.split(' ').map(stem).join(' ')]);
      });
    });
    return { single: single, multi: multi };
  }
  // multi-word cue phrases are written with spaces inside one string list item only for CUE; we detect them on the normalised text
  const CON = buildForms(KB.concepts, /\s+/);
  const CUEF = buildForms(KB.cues, '|');
  const CUE_PHRASES_X = [['howmuch', 'how much'], ['count', 'how many'], ['count', 'number of'], ['howto', 'how to'], ['howto', 'how do'], ['howto', 'how can'], ['open', 'go to'], ['open', 'take me'], ['open', 'show me'],
    ['unpaid', 'not paid'], ['unpaid', 'দেয় নাই'], ['unpaid', 'দেন নাই'], ['unpaid', 'dey nai'], ['unpaid', 'لم يدفع'], ['unpaid', 'غير مدفوع'], ['count', 'كم عدد'], ['add', 'যোগ করো'], ['add', 'লিখে রাখো'], ['make', 'তৈরি করো']]
    .map(function (p) { return [p[0], norm(p[1])]; });
  const OFFSET = {}; KB.off.split(/\s+/).forEach(function (w) { if (w) OFFSET[stem(norm(w))] = 1; });
  const OFFP = (KB.offPhrases || []).map(norm);

  function analyse(text) {
    const n = norm(text);
    const raw = n.split(' ').filter(Boolean);
    const toks = raw.map(stem);
    const con = {}, cue = {};
    let off = 0;
    toks.forEach(function (t, i) {
      (CON.single[t] || []).forEach(function (c) { con[c] = (con[c] || 0) + 1; });
      (CUEF.single[t] || []).forEach(function (c) { cue[c] = 1; });
      if (OFFSET[t] || OFFSET[raw[i]]) off++;
    });
    const sn = ' ' + toks.join(' ') + ' ', rn = ' ' + n + ' ';
    CUEF.multi.forEach(function (p) { if (rn.indexOf(' ' + p[1] + ' ') >= 0 || sn.indexOf(' ' + p[2] + ' ') >= 0) cue[p[0]] = 1; });
    OFFP.forEach(function (p) { if (n.indexOf(p) >= 0) off += 2; });
    return { n: n, raw: raw, toks: toks, con: con, cue: cue, off: off };
  }

  /* ---------- index ---------- */
  const DOCS = []; // {e, lang, tw:{}, cg:{}}
  const ENT = KB.entries.map(function (r) { return { id: r[0], chips: r[1], qs: r[2].split('|'), a: { bn: r[3], en: r[4], ar: r[5] } }; });
  const VOCAB = {};
  function featWords(a) {
    const m = {};
    a.toks.forEach(function (t) { if (!t || STOP[t]) return; m[t] = (m[t] || 0) + (CON.single[t] ? 0.5 : 1); VOCAB[t] = 1; });
    Object.keys(a.con).forEach(function (c) { m['§' + c] = (m['§' + c] || 0) + 1.6; });
    return m;
  }
  function featChars(a) {
    const m = {};
    a.toks.filter(function (t) { return t && !STOP[t]; }).forEach(function (t) {
      const w = ' ' + t + ' ';
      for (let i = 0; i + 3 <= w.length; i++) { const g = w.substr(i, 3); m[g] = (m[g] || 0) + 1; }
    });
    return m;
  }
  ENT.forEach(function (e, ei) {
    e.qs.forEach(function (q) {
      const a = analyse(q);
      DOCS.push({ e: ei, q: q, lang: script(q.replace(/\s/g, '')) === 'la' ? (/[a-z]/.test(q) ? 'la' : 'la') : script(q.replace(/\s/g, '')), tw: featWords(a), cg: featChars(a) });
    });
  });
  // document frequency over entries (so many paraphrases don't dilute idf)
  function idfOf(field) {
    const df = {}; const N = ENT.length;
    const seen = ENT.map(function () { return {}; });
    DOCS.forEach(function (d) { Object.keys(d[field]).forEach(function (k) { if (!seen[d.e][k]) { seen[d.e][k] = 1; df[k] = (df[k] || 0) + 1; } }); });
    const idf = {}; Object.keys(df).forEach(function (k) { idf[k] = Math.log(1 + N / df[k]); });
    return idf;
  }
  const IDFW = idfOf('tw'), IDFC = idfOf('cg');
  function vec(m, idf) { const v = {}; let nn = 0; Object.keys(m).forEach(function (k) { const w = (m[k] < 1 ? m[k] : 1 + Math.log(m[k])) * (idf[k] || Math.log(1 + ENT.length)); v[k] = w; nn += w * w; }); v.__n = Math.sqrt(nn) || 1; return v; }
  DOCS.forEach(function (d) { d.vw = vec(d.tw, IDFW); d.vc = vec(d.cg, IDFC); });
  function cos(a, b) { let s = 0; for (const k in a) { if (k !== '__n' && b[k]) s += a[k] * b[k]; } return s / (a.__n * b.__n); }
  const VLIST = Object.keys(VOCAB).concat(Object.keys(CON.single)).concat(Object.keys(CUEF.single));

  const PHRASE_W = {}; CUEF.multi.forEach(function (p) { p[1].split(' ').concat(p[2].split(' ')).forEach(function (w) { PHRASE_W[w] = 1; }); });
  function fixTypos(a) {
    let changed = false;
    a.toks = a.toks.map(function (t) {
      if (!t || STOP[t] || VOCAB[t] || CON.single[t] || CUEF.single[t] || PHRASE_W[t] || /^\d+$/.test(t) || t.length < 4) return t;
      if (/^[a-z]+$/.test(t) && t.length < 5) return t;
      const sc = script(t); const max = t.length >= 7 ? 2 : 1; let best = null, bd = max + 1;
      for (let i = 0; i < VLIST.length; i++) { const v = VLIST[i]; if (v.length < 3 || script(v) !== sc) continue; const d = lev(t, v, max); if (d < bd) { bd = d; best = v; if (d === 0) break; } }
      if (best && bd <= max) { changed = true; return best; }
      return t;
    });
    if (changed) { // recompute concepts
      const con = {}, cue = Object.assign({}, a.cue);
      a.toks.forEach(function (t) { (CON.single[t] || []).forEach(function (c) { con[c] = (con[c] || 0) + 1; }); (CUEF.single[t] || []).forEach(function (c) { cue[c] = 1; }); });
      a.con = con; a.cue = cue;
    }
    return a;
  }
  function retrieve(a) {
    const vw = vec(featWords(a), IDFW), vc = vec(featChars(a), IDFC);
    const best = ENT.map(function () { return 0; });
    DOCS.forEach(function (d) { const s = 0.62 * cos(vw, d.vw) + 0.38 * cos(vc, d.vc); if (s > best[d.e]) best[d.e] = s; });
    return best.map(function (s, i) { return { i: i, s: s }; }).sort(function (x, y) { return y.s - x.s; });
  }

  /* ---------- language ---------- */
  const BANGLISH = {};
  ('ki kivabe kibhabe kemne koto kot taka dibo dilo dise diyeche korbo kore korte amar ami ache achhe nai nei hobe jabe kothay kar kara ke keno bolo dao mot mote sob shob theke kache ' +
    'biye onushthan chanda baki khoroch otithi somporko mama chacha khala fufu bhai bon vai apu kon gulo jodi tumi apni hoy hoyeche kemon acho dhonnobad likhbo nibo dekhbo pathabo jogajog').split(' ').forEach(function (w) { BANGLISH[w] = 1; });
  function detectLang(text, appLang) {
    if (/[\u0600-\u06FF]/.test(text)) return 'ar';
    if (/[\u0980-\u09FF]/.test(text)) return 'bn';
    const w = norm(text).split(' '); let b = 0; w.forEach(function (x) { if (BANGLISH[x]) b++; });
    if (b >= 1 && (b >= 2 || w.length <= 3)) return 'bn';
    if (/[a-z]/.test(text)) return 'en';
    return appLang;
  }

  /* ---------- chips ---------- */
  const CHIP = {
    home: [{ bn: 'হোম খুলুন', en: 'Open Home', ar: 'افتح الرئيسية' }, { type: 'tab', v: 'home' }, 'home'],
    events: [{ bn: 'অনুষ্ঠান ট্যাব', en: 'Events tab', ar: 'تبويب المناسبات' }, { type: 'tab', v: 'events' }, 'cal'],
    new_entry: [{ bn: 'নতুন এন্ট্রি', en: 'New entry', ar: 'إدخال جديد' }, { type: 'act', v: 'newEntry' }, 'plus'],
    list: [{ bn: 'সব এন্ট্রি', en: 'All entries', ar: 'كل الإدخالات' }, { type: 'go', v: 'list' }, 'search'],
    pdf: [{ bn: 'PDF বানান', en: 'Make PDF', ar: 'أنشئ PDF' }, { type: 'act', v: 'pdfAny' }, 'pdf'],
    settings: [{ bn: 'সেটিংস খুলুন', en: 'Open Settings', ar: 'افتح الإعدادات' }, { type: 'tab', v: 'settings' }, 'gear'],
    reminders: [{ bn: 'রিমাইন্ডার খুলুন', en: 'Open reminders', ar: 'افتح التذكيرات' }, { type: 'go', v: 'reminders' }, 'bell'],
    stats: [{ bn: 'পরিসংখ্যান খুলুন', en: 'Open statistics', ar: 'افتح الإحصاءات' }, { type: 'go', v: 'stats' }, 'chart'],
    expenses: [{ bn: 'খরচ খুলুন', en: 'Open expenses', ar: 'افتح المصاريف' }, { type: 'go', v: 'expenses' }, 'wallet'],
    groups: [{ bn: 'চাঁদা ট্যাব', en: 'Contributions tab', ar: 'تبويب المساهمات' }, { type: 'tab', v: 'groups' }, 'group'],
    dev: [{ bn: 'ডেভেলপার পাতা', en: 'Developer page', ar: 'صفحة المطوّر' }, { type: 'go', v: 'dev' }, 'user'],
    fb: [{ bn: 'ফেসবুক খুলুন', en: 'Open Facebook', ar: 'افتح فيسبوك' }, { type: 'link', v: 'https://www.facebook.com/hossain.sojibs' }, 'share'],
    gh: [{ bn: 'গিটহাব খুলুন', en: 'Open GitHub', ar: 'افتح GitHub' }, { type: 'link', v: 'https://github.com/sojibcreates-maker' }, 'share'],
    donate: [{ bn: 'সাপোর্ট করুন ❤', en: 'Support ❤', ar: 'ادعم ❤' }, { type: 'link', v: 'https://www.supportkori.com/sojib' }, 'heart'],
    mail: [{ bn: 'ইমেইল করুন', en: 'Send email', ar: 'أرسل بريدًا' }, { type: 'link', v: 'mailto:sojib.hossain.career@gmail.com' }, 'mail'],
    feedback: [{ bn: 'মতামত পাঠান', en: 'Send feedback', ar: 'أرسل ملاحظاتك' }, { type: 'act', v: 'feedback' }, 'mail'],
    share_app: [{ bn: 'অ্যাপ শেয়ার', en: 'Share app', ar: 'شارك التطبيق' }, { type: 'act', v: 'shareApp' }, 'share']
  };
  function chip(code, lang, extra) { const c = CHIP[code]; if (!c) return null; return { label: c[0][lang], act: Object.assign({}, c[1], extra || {}), icon: c[2] }; }
  function askChip(e, lang) { // suggestion = first paraphrase in that language
    const sc = lang === 'en' ? 'la' : lang;
    const q = e.qs.find(function (x) { return script(x.replace(/\s/g, '')) === sc && !(lang === 'en' && BANGLISH[norm(x).split(' ')[0]]); }) || e.qs[0];
    return { label: q.charAt(0).toUpperCase() + q.slice(1) + (lang === 'ar' ? '؟' : '?'), act: { type: 'ask', q: q } };
  }

  /* ---------- slot finders over the ledger ---------- */
  function tokSet(a) { const s = {}; a.toks.forEach(function (t) { s[t] = 1; }); a.raw.forEach(function (t) { s[t] = 1; }); return s; }
  const GENERIC_EV = {}; ['বিয়ে', 'বিবাহ', 'আকিকা', 'জন্মদিন', 'বিদায়', 'অনুষ্ঠান', 'wedding', 'aqiqah', 'birthday', 'farewell', 'party', 'ও', 'and', 'এর', 'of', 'the'].forEach(function (w) { GENERIC_EV[stem(norm(w))] = 1; });
  const TYPE_WORDS = { wedding: 'বিয়ে বিবাহ wedding biye زفاف عرس', aqiqah: 'আকিকা aqiqah akika عقيقة', birthday: 'জন্মদিন birthday জন্মদিনের ميلاد', farewell: 'বিদায় farewell وداع' };
  function findEvent(ctx, a) {
    const ts = tokSet(a); let best = null, bs = 0;
    ctx.S.events.forEach(function (e) {
      let s = 0; words(e.name).map(stem).forEach(function (w) { if (ts[w]) s += GENERIC_EV[w] ? 0.4 : 2; });
      const tw = TYPE_WORDS[e.type]; if (tw && tw.split(' ').some(function (w) { return ts[stem(norm(w))]; })) s += 0.6;
      if (s > bs) { bs = s; best = e; }
    });
    return bs >= 0.6 ? best : null;
  }
  // rough Bangla -> Latin romanisation so "Maruf" finds "মারুফ"
  const RM = { 'অ': 'o', 'আ': 'a', 'ই': 'i', 'উ': 'u', 'এ': 'e', 'ঐ': 'oi', 'ও': 'o', 'ঔ': 'ou', 'ক': 'k', 'খ': 'kh', 'গ': 'g', 'ঘ': 'gh', 'ং': 'ng', 'চ': 'ch', 'ছ': 'ch', 'জ': 'j', 'ঝ': 'jh', 'ঞ': 'n',
    'ট': 't', 'ঠ': 'th', 'ড': 'd', 'ঢ': 'dh', 'ত': 't', 'থ': 'th', 'দ': 'd', 'ধ': 'dh', 'ন': 'n', 'প': 'p', 'ফ': 'f', 'ব': 'b', 'ভ': 'bh', 'ম': 'm', 'য': 'y', 'র': 'r', 'ল': 'l', 'স': 's', 'হ': 'h',
    'া': 'a', 'ি': 'i', 'ু': 'u', 'ে': 'e', 'ৈ': 'oi', 'ো': 'o', 'ৃ': 'ri' };
  function roman(w) { return Array.from(w).map(function (c) { return RM[c] != null ? RM[c] : ''; }).join('').replace(/([aeiou])y/g, '$1').replace(/iya/g, 'ia'); }
  function latinClose(t, w) { const r = roman(w); if (r.length < 3 || t.length < 3) return false; const ta = t.replace(/[aeiou]+/g, 'a'), ra = r.replace(/[aeiou]+/g, 'a'); return lev(ta, ra, 1) <= (ta.length >= 6 ? 1 : 0) || lev(t, r, 2) <= (t.length >= 6 ? 2 : 1); }
  function findPerson(ctx, a, ev) {
    const ts = tokSet(a); const evw = {}; if (ev) words(ev.name).map(stem).forEach(function (w) { evw[w] = 1; });
    let best = null, bs = 0;
    ctx.people().forEach(function (p) {
      const nw = words(p.name).map(stem); let hit = 0;
      const lat = a.raw.filter(function (t) { return /^[a-z]{3,}$/.test(t) && !STOP[t] && !CON.single[stem(t)] && !CUEF.single[stem(t)] && !BANGLISH[t]; });
      nw.forEach(function (w, i) { if (w.length >= 2 && !evw[w] && !CON.single[w] && !STOP[w] && (ts[w] || (/[\u0980-\u09FF]/.test(w) && lat.some(function (t) { return latinClose(t, w); })))) hit += i === 0 ? 1.2 : 1; });
      const s = hit / Math.max(1, nw.length) + hit * 0.01;
      if (hit >= 1 && s > bs) { bs = s; best = p; }
    });
    return best;
  }
  function findGroup(ctx, a) {
    const ts = tokSet(a); let best = null, bs = 0;
    ctx.S.groups.forEach(function (g) { let s = 0; words(g.name).map(stem).forEach(function (w) { if (ts[w] && !STOP[w] && w.length > 1) s++; }); if (s > bs) { bs = s; best = g; } });
    return bs >= 2 ? best : null;
  }
  const METHOD_SLOT = [['bkash', 'বিকাশ bkash bikash بيكاش'], ['nagad', 'nagad ناجاد নগদে'], ['bank', 'ব্যাংক ব্যাঙ্ক bank بنك تحويل'], ['cash', 'ক্যাশ হাতে cash نقدا نقد كاش নগদ'], ['gift', 'উপহার সামগ্রী সামগ্রী gift item items হدية عينية']];
  function findMethod(a) {
    const ts = tokSet(a);
    if (/নগদ\s*\(?nagad|nagad/.test(a.n)) return 'nagad';
    if (/সামগ্রী|gift item|عيني/.test(a.n)) return 'gift';
    for (let i = 0; i < METHOD_SLOT.length; i++) if (METHOD_SLOT[i][1].split(' ').some(function (w) { return ts[stem(norm(w))]; })) return METHOD_SLOT[i][0];
    return null;
  }

  /* ---------- answer builders ---------- */
  const T = {
    noEvent: { bn: 'এখনো কোনো অনুষ্ঠান নেই। আগে একটি অনুষ্ঠান তৈরি করুন, বা সেটিংস থেকে ডেমো ডেটা দেখে নিন।', en: 'There are no events yet. Create an event first, or try the demo data from Settings.', ar: 'لا توجد مناسبات بعد. أنشئ مناسبة أولًا أو جرّب البيانات التجريبية.' },
    refuse: { bn: 'দুঃখিত, আমি শুধু উপহার খাতা অ্যাপ আর আপনার খাতার হিসাব নিয়েই সাহায্য করতে পারি 🙂', en: 'Sorry — I can only help with the Upohar Khata app and your own records 🙂', ar: 'عذرًا، أستطيع المساعدة في تطبيق دفتر الهدايا وسجلاتك فقط 🙂' },
    fallback: { bn: 'ঠিক বুঝতে পারিনি 🙏 আমি শুধু উপহার খাতা নিয়ে জানি। এগুলোর কোনোটা জানতে চাইছেন?', en: 'I didn’t quite get that 🙏 I only know about Upohar Khata. Did you mean one of these?', ar: 'لم أفهم تمامًا 🙏 أعرف فقط عن دفتر الهدايا. هل تقصد أحد هذه؟' }
  };
  const L3 = function (o, l) { return o[l] || o.en; };
  function evName(e) { return '**' + e.name + '**'; }
  function relOf(x) { return x.rel || ''; }

  function ansTotal(ctx, ev, l) {
    const st = ctx.stats(ev.id); const M = function (n) { return ctx.money(n, l); }; const D = function (n) { return ctx.dg(n, l); };
    const g = st.by.gift.n;
    const txt = {
      bn: evName(ev) + ' — মোট **' + M(st.total) + '** উঠেছে, ' + D(st.guests) + ' জন অতিথির কাছ থেকে (' + D(st.n) + 'টি এন্ট্রি)।' + (g ? ' এর বাইরে উপহার সামগ্রী ' + D(g) + 'টি।' : '') + (st.exp ? '\nখরচ ' + M(st.exp) + ', নিট ' + M(st.net) + '।' : ''),
      en: evName(ev) + ' — total collected **' + M(st.total) + '** from ' + D(st.guests) + ' guests (' + D(st.n) + ' entries).' + (g ? ' Plus ' + D(g) + ' gift item(s).' : '') + (st.exp ? '\nExpenses ' + M(st.exp) + ', net ' + M(st.net) + '.' : ''),
      ar: evName(ev) + ' — المجموع **' + M(st.total) + '** من ' + D(st.guests) + ' ضيفًا (' + D(st.n) + ' إدخال).' + (g ? ' بالإضافة إلى ' + D(g) + ' هدية عينية.' : '') + (st.exp ? '\nالمصاريف ' + M(st.exp) + '، والصافي ' + M(st.net) + '.' : '')
    }[l];
    return { text: txt, chips: [chip('stats', l, { p: { id: ev.id } }), { label: L3({ bn: 'PDF বানান', en: 'Make PDF', ar: 'أنشئ PDF' }, l), act: { type: 'pdf', v: ev.id }, icon: 'pdf' }] };
  }
  function ansGuests(ctx, ev, l) {
    const st = ctx.stats(ev.id); const D = function (n) { return ctx.dg(n, l); };
    return { text: { bn: evName(ev) + '-এ ' + D(st.guests) + ' জন অতিথি উপহার দিয়েছেন (' + D(st.n) + 'টি এন্ট্রি)। গড় উপহার ' + ctx.money(st.avg, l) + '।',
      en: evName(ev) + ' has ' + D(st.guests) + ' guests who gave gifts (' + D(st.n) + ' entries). Average gift ' + ctx.money(st.avg, l) + '.',
      ar: 'في ' + evName(ev) + ' قدّم ' + D(st.guests) + ' ضيفًا هدايا (' + D(st.n) + ' إدخال). متوسط الهدية ' + ctx.money(st.avg, l) + '.' }[l], chips: [chip('list', l)] };
  }
  function ansPerson(ctx, p, l) {
    const M = function (n) { return ctx.money(n, l); }; const D = function (n) { return ctx.dg(n, l); };
    const rec = ctx.S.entries.filter(function (x) { return ctx.pkey(x.name) === p.key; });
    const giv = ctx.S.given.filter(function (x) { return ctx.pkey(x.name) === p.key; });
    const items = rec.filter(function (x) { return x.method === 'gift'; }).map(function (x) { return x.item; }).filter(Boolean);
    const lines = rec.filter(function (x) { return x.method !== 'gift'; }).map(function (x) { const e = ctx.evById(x.eventId) || {}; return '• ' + (e.name || '') + ': ' + M(x.amount) + ' (' + ctx.t('m_' + x.method, l) + ')'; });
    const rel = (rec.find(relOf) || {}).rel;
    const head = { bn: '**' + p.name + '**' + (rel ? ' (' + ctx.rel(rel, 'bn') + ')' : '') + ' থেকে পেয়েছেন মোট **' + M(p.rec) + '**' + (rec.length > 1 ? ' — ' + D(rec.length) + ' বার' : '') + '।',
      en: 'From **' + p.name + '**' + (rel ? ' (' + ctx.rel(rel, 'en') + ')' : '') + ' you received **' + M(p.rec) + '**' + (rec.length > 1 ? ' over ' + D(rec.length) + ' entries' : '') + '.',
      ar: 'استلمت من **' + p.name + '**' + (rel ? ' (' + ctx.rel(rel, 'ar') + ')' : '') + ' مجموع **' + M(p.rec) + '**.' }[l];
    const it = items.length ? { bn: '\nউপহার সামগ্রী: ' + items.join(', '), en: '\nGift items: ' + items.join(', '), ar: '\nهدايا عينية: ' + items.join('، ') }[l] : '';
    const gv = giv.length ? { bn: '\nআপনি তাঁকে দিয়েছেন: **' + M(p.give) + '**' + (giv.some(function (x) { return x.method === 'gift'; }) ? ' + উপহার' : '') + '।', en: '\nYou gave them: **' + M(p.give) + '**' + (giv.some(function (x) { return x.method === 'gift'; }) ? ' + gift' : '') + '.', ar: '\nأعطيته أنت: **' + M(p.give) + '**.' }[l]
      : { bn: '\nআপনি তাঁকে এখনো কিছু দিয়েছেন বলে লেখা নেই।', en: '\nNothing recorded yet that you gave them.', ar: '\nلم تسجّل بعد أنك أعطيته شيئًا.' }[l];
    return { text: head + (lines.length > 1 ? '\n' + lines.slice(0, 5).join('\n') : '') + it + gv, chips: [{ label: L3({ bn: p.name + '-এর হিসাব', en: p.name + '’s history', ar: 'سجل ' + p.name }, l), act: { type: 'go', v: 'person', p: { key: p.key } }, icon: 'user' }] };
  }
  function ansTop(ctx, ev, l) {
    const M = function (n) { return ctx.money(n, l); }; const D = function (n) { return ctx.dg(n, l); };
    const list = ctx.entriesOf(ev.id); const cash = list.filter(function (x) { return x.method !== 'gift'; }).sort(function (a, b) { return b.amount - a.amount; });
    if (!list.length) return { text: { bn: evName(ev) + '-এ এখনো কোনো এন্ট্রি নেই।', en: evName(ev) + ' has no entries yet.', ar: 'لا إدخالات في ' + evName(ev) + ' بعد.' }[l], chips: [chip('new_entry', l)] };
    const gift = list.filter(function (x) { return x.method === 'gift' && x.amount; }).sort(function (a, b) { return b.amount - a.amount; })[0];
    const top = cash.slice(0, 3).map(function (x, i) { return D(i + 1) + '. ' + x.name + (x.rel ? ' (' + ctx.rel(x.rel, l) + ')' : '') + ' — ' + M(x.amount); }).join('\n');
    const b = cash[0];
    const txt = {
      bn: evName(ev) + ' — সবচেয়ে বড় উপহার দিয়েছেন **' + b.name + '**: **' + M(b.amount) + '** (' + ctx.t('m_' + b.method, 'bn') + ')।\nশীর্ষ দাতা:\n' + top + (gift ? '\nসবচেয়ে দামি উপহার সামগ্রী: ' + gift.item + ' (≈' + M(gift.amount) + ') — ' + gift.name : ''),
      en: evName(ev) + ' — the biggest gift was from **' + b.name + '**: **' + M(b.amount) + '** (' + ctx.t('m_' + b.method, 'en') + ').\nTop givers:\n' + top + (gift ? '\nMost valuable gift item: ' + gift.item + ' (≈' + M(gift.amount) + ') — ' + gift.name : ''),
      ar: evName(ev) + ' — أكبر هدية من **' + b.name + '**: **' + M(b.amount) + '**.\nأكثر المهدين:\n' + top + (gift ? '\nأثمن هدية عينية: ' + gift.item + ' (≈' + M(gift.amount) + ') — ' + gift.name : '')
    }[l];
    return { text: txt, chips: [chip('stats', l, { p: { id: ev.id } })] };
  }
  function ansMethod(ctx, ev, m, l) {
    const st = ctx.stats(ev.id); const r = st.by[m]; const ML = ctx.t('m_' + m, l);
    if (m === 'gift') return { text: { bn: evName(ev) + '-এ উপহার সামগ্রী এসেছে ' + ctx.dg(r.n, l) + 'টি।', en: evName(ev) + ' received ' + ctx.dg(r.n, l) + ' gift item(s).', ar: 'وصل إلى ' + evName(ev) + ' ' + ctx.dg(r.n, l) + ' هدية عينية.' }[l], chips: [chip('list', l)] };
    return { text: { bn: evName(ev) + '-এ ' + ML + ' মাধ্যমে এসেছে **' + ctx.money(r.sum, l) + '** (' + ctx.dg(r.n, l) + 'টি এন্ট্রি)। মোটের ' + ctx.dg(st.total ? Math.round(r.sum / st.total * 100) : 0, l) + '%।',
      en: evName(ev) + ' — via ' + ML + ': **' + ctx.money(r.sum, l) + '** (' + ctx.dg(r.n, l) + ' entries), ' + ctx.dg(st.total ? Math.round(r.sum / st.total * 100) : 0, l) + '% of the total.',
      ar: evName(ev) + ' — عبر ' + ML + ': **' + ctx.money(r.sum, l) + '** (' + ctx.dg(r.n, l) + ' إدخال)، ' + ctx.dg(st.total ? Math.round(r.sum / st.total * 100) : 0, l) + '% من المجموع.' }[l], chips: [chip('stats', l, { p: { id: ev.id } })] };
  }
  function ansRelation(ctx, key, ev, l) {
    const M = function (n) { return ctx.money(n, l); }; const D = function (n) { return ctx.dg(n, l); };
    const list = ctx.S.entries.filter(function (x) { return x.rel === key && (!ev || x.eventId === ev.id); });
    const RL = ctx.rel(key, l); const sum = list.reduce(function (a, x) { return a + (x.method === 'gift' ? 0 : (+x.amount || 0)); }, 0);
    const scope = ev ? { bn: evName(ev) + '-এ ', en: ' in ' + evName(ev), ar: ' في ' + evName(ev) } : { bn: 'সব অনুষ্ঠান মিলিয়ে ', en: ' across all events', ar: ' في كل المناسبات' };
    if (!list.length) return { text: { bn: scope.bn + '“' + RL + '” সম্পর্কের কারো এন্ট্রি পাইনি। এন্ট্রিতে “সম্পর্ক” বোতাম দিয়ে সম্পর্ক যোগ করতে পারেন।', en: 'No entries marked “' + RL + '”' + scope.en + '. Add relations with the “Relation” button on an entry.', ar: 'لا إدخالات بقرابة «' + RL + '»' + scope.ar + '.' }[l], chips: [] };
    const ppl = list.map(function (x) { return '• ' + x.name + ' — ' + (x.method === 'gift' ? (x.item || ctx.t('m_gift', l)) : M(x.amount)); }).slice(0, 6).join('\n');
    return { text: { bn: scope.bn + '“' + RL + '” সম্পর্কের ' + D(list.length) + ' জনের কাছ থেকে মোট **' + M(sum) + '**:\n' + ppl,
      en: 'From your “' + RL + '” relatives' + scope.en + ': **' + M(sum) + '** from ' + D(list.length) + ' entries:\n' + ppl,
      ar: 'من «' + RL + '»' + scope.ar + ': **' + M(sum) + '** من ' + D(list.length) + ' إدخال:\n' + ppl }[l], chips: ev ? [chip('stats', l, { p: { id: ev.id } })] : [] };
  }
  function ansUnpaid(ctx, g, l) {
    const gs = g ? [g] : ctx.S.groups;
    if (!gs.length) return { text: { bn: 'এখনো কোনো চাঁদা গ্রুপ নেই। “চাঁদা” ট্যাব থেকে নতুন চাঁদা খুলুন।', en: 'No contribution groups yet. Create one from the “Contributions” tab.', ar: 'لا توجد مساهمات بعد. أنشئ واحدة من تبويب المساهمات.' }[l], chips: [chip('groups', l)] };
    const out = gs.map(function (gr) {
      const un = (gr.members || []).filter(function (m) { return !m.paid; });
      const due = un.reduce(function (a, m) { return a + (+m.amount || +gr.perHead || 0); }, 0);
      if (!un.length) return { bn: '**' + gr.name + '** — সবাই দিয়েছেন 🎉', en: '**' + gr.name + '** — everyone has paid 🎉', ar: '**' + gr.name + '** — الجميع دفعوا 🎉' }[l];
      const names = un.map(function (m) { return m.name; }).join(l === 'ar' ? '، ' : ', ');
      return { bn: '**' + gr.name + '** — ' + ctx.dg(un.length, l) + ' জন এখনো দেননি: ' + names + (due ? '। বাকি ' + ctx.money(due, l) + '।' : '।'),
        en: '**' + gr.name + '** — ' + ctx.dg(un.length, l) + ' still to pay: ' + names + (due ? '. Outstanding ' + ctx.money(due, l) + '.' : '.'),
        ar: '**' + gr.name + '** — ' + ctx.dg(un.length, l) + ' لم يدفعوا بعد: ' + names + (due ? '. المتبقي ' + ctx.money(due, l) + '.' : '.') }[l];
    });
    return { text: out.join('\n'), chips: [chip('groups', l)] };
  }
  function ansReminders(ctx, l) {
    const open = ctx.S.reminders.filter(function (r) { return !r.done; }).sort(function (a, b) { return ctx.dueOf(a) - ctx.dueOf(b); });
    if (!open.length) return { text: { bn: 'কোনো খোলা রিমাইন্ডার নেই ✅', en: 'No open reminders ✅', ar: 'لا توجد تذكيرات مفتوحة ✅' }[l], chips: [chip('reminders', l)] };
    const lines = open.slice(0, 5).map(function (r) { const od = ctx.remState(r) === 'overdue'; return '• ' + r.name + ' — ' + ctx.dt(ctx.dueOf(r), l) + (od ? { bn: ' (সময় পেরিয়েছে)', en: ' (overdue)', ar: ' (متأخر)' }[l] : '') + (r.note ? ' · ' + r.note : ''); }).join('\n');
    return { text: { bn: 'খোলা রিমাইন্ডার ' + ctx.dg(open.length, 'bn') + 'টি:\n' + lines, en: open.length + ' open reminder(s):\n' + lines, ar: 'التذكيرات المفتوحة (' + ctx.dg(open.length, 'ar') + '):\n' + lines }[l], chips: [chip('reminders', l)] };
  }
  function ansNet(ctx, ev, l) {
    const st = ctx.stats(ev.id); const M = function (n) { return ctx.money(n, l); };
    const pos = st.net >= 0;
    return { text: { bn: evName(ev) + ' — উপহার ' + M(st.total) + ' − খরচ ' + M(st.exp) + ' = নিট **' + M(st.net) + '** (' + (pos ? 'উদ্বৃত্ত' : 'ঘাটতি') + ')।',
      en: evName(ev) + ' — gifts ' + M(st.total) + ' − expenses ' + M(st.exp) + ' = net **' + M(st.net) + '** (' + (pos ? 'surplus' : 'deficit') + ').',
      ar: evName(ev) + ' — الهدايا ' + M(st.total) + ' − المصاريف ' + M(st.exp) + ' = الصافي **' + M(st.net) + '** (' + (pos ? 'فائض' : 'عجز') + ').' }[l], chips: [chip('expenses', l, { p: { id: ev.id } })] };
  }

  /* ---------- main ---------- */
  const Q_WORD = /(^|\s)(কত|কতো|কে|কারা|কার|কি|কী|কোন|কবে|কয়|কিভাবে|কীভাবে|how|what|who|which|when|كم|من|ما|ماذا|هل|كيف|koto|ke|kara|ki|kon|kobe)(\s|$)|[?？؟]/;
  function ask(q, ctx) {
    const lang = detectLang(q, ctx.appLang);
    let a = fixTypos(analyse(q));
    const res = function (kind, id, body) { return Object.assign({ kind: kind, id: id, lang: lang, chips: [] }, body); };
    const evSlot = findEvent(ctx, a);
    const cur = evSlot || ctx.curEvent();
    const isHowto = !!a.cue.howto;
    const quest = Q_WORD.test(norm(q).replace(/\s+/g, ' ')) || /[?؟]/.test(q);

    // math / clearly off-topic
    if (/\d+\s*[+\-*/×÷x]\s*\d+/.test(norm(q).replace(/(\d)\s*x\s*(\d)/, '$1x$2')) && !/টাকা|taka|ريال/.test(q)) return res('refuse', 'off', { text: T.refuse[lang] });

    // action: new entry from a sentence such as "হাসান ৫০০০ টাকা বিকাশ"
    if (!isHowto && !a.off && ctx.parseVoice && !(a.cue.howmuch || a.cue.who || a.cue.count || a.cue.top || a.cue.unpaid)) {
      const cleaned = q.replace(/নতুন এন্ট্রি|এন্ট্রি করো|এন্ট্রি দাও|এন্ট্রি|যোগ করো|লিখে রাখো|লিখো|add entry|new entry|add|entry|record|أضف إدخال|أضف|سجل/gi, ' ');
      const pv = ctx.parseVoice(cleaned);
      if (pv && pv.ok && (pv.amount >= 10 || pv.method === 'gift') && pv.name && !/[?؟]/.test(q) && pv.name.split(/\s+/).length <= 4 && !findMethodOnly(pv.name)) {
        if (!cur) return res('data', 'noEvent', { text: T.noEvent[lang], chips: [chip('events', lang)] });
        const relK = window.REL && (REL.find(cleaned) || (pv.note && REL.exact(pv.note)));
        const d = { name: pv.name, amount: String(Math.round(pv.amount || 0)), method: pv.method || 'cash', item: pv.item || '', note: relK ? '' : (pv.note || ''), rel: relK || '', eventId: cur.id };
        const ML = ctx.t('m_' + d.method, lang);
        const txt = { bn: 'এভাবে বুঝেছি — নাম: **' + d.name + '**, ' + (d.method === 'gift' ? 'উপহার: ' + (d.item || '—') : 'টাকা: **' + ctx.money(+d.amount, 'bn') + '**') + ', পদ্ধতি: ' + ML + (d.rel ? ', সম্পর্ক: ' + ctx.rel(d.rel, 'bn') : '') + '। অনুষ্ঠান: ' + cur.name + '।\nঠিক থাকলে নিচে চাপুন — সেভের আগে দেখে নিতে পারবেন।',
          en: 'Here’s what I understood — name: **' + d.name + '**, ' + (d.method === 'gift' ? 'gift: ' + (d.item || '—') : 'amount: **' + ctx.money(+d.amount, 'en') + '**') + ', method: ' + ML + (d.rel ? ', relation: ' + ctx.rel(d.rel, 'en') : '') + '. Event: ' + cur.name + '.\nTap below to open it — you can check before saving.',
          ar: 'هذا ما فهمته — الاسم: **' + d.name + '**، ' + (d.method === 'gift' ? 'الهدية: ' + (d.item || '—') : 'المبلغ: **' + ctx.money(+d.amount, 'ar') + '**') + '، الطريقة: ' + ML + '. المناسبة: ' + cur.name + '.\nاضغط بالأسفل لفتحه والتحقق قبل الحفظ.' }[lang];
        return res('action', 'new_entry', { text: txt, chips: [{ label: L3({ bn: 'এন্ট্রিতে বসান', en: 'Open as entry', ar: 'افتحه كإدخال' }, lang), act: { type: 'entry', d: d }, icon: 'check' }] });
      }
    }

    const domN = Object.keys(a.con).filter(function (c) { return c !== 'money'; }).length;
    if (a.off && domN === 0 && !findPerson(ctx, a, evSlot)) return res('refuse', 'off', { text: T.refuse[lang] });
    const dataCtx = !isHowto;
    const hasData = ctx.S.events.length > 0;
    const person = hasData ? findPerson(ctx, a, evSlot) : null;
    let relKey = window.REL ? REL.find(q) : null; if (relKey === 'otithi' || relKey === 'porichito') relKey = null;
    const method = findMethod(a);
    const amountQ = a.cue.howmuch || a.cue.total || a.cue.give || a.cue.receive;

    if (dataCtx) {
      // action: make a PDF / open a screen
      if (a.con.pdf && (a.cue.make || a.cue.open) && !quest) {
        if (!cur) return res('data', 'noEvent', { text: T.noEvent[lang] });
        return res('action', 'pdf_make', { text: { bn: evName(cur) + '-এর PDF হিসাব রিপোর্ট বানাতে নিচে চাপুন।', en: 'Tap below to make the PDF report for ' + evName(cur) + '.', ar: 'اضغط بالأسفل لإنشاء تقرير PDF لـ ' + evName(cur) + '.' }[lang], chips: [{ label: L3({ bn: 'PDF বানান', en: 'Make PDF', ar: 'أنشئ PDF' }, lang), act: { type: 'pdf', v: cur.id }, icon: 'pdf' }] });
      }
      if (a.cue.open && !quest) {
        const scr = a.con.reminder ? 'reminders' : a.con.chart ? 'stats' : a.con.expense ? 'expenses' : a.con.group ? 'groups' : a.con.setting ? 'settings' : a.con.dev ? 'dev' : a.con.event ? 'events' : null;
        if (scr) return res('action', 'open_' + scr, { text: { bn: 'নিচে চাপুন 👇', en: 'Tap below 👇', ar: 'اضغط بالأسفل 👇' }[lang], chips: [chip(scr, lang, cur && (scr === 'stats' || scr === 'expenses') ? { p: { id: cur.id } } : null)] });
      }
      if (hasData) {
        if (a.cue.unpaid && (a.con.group || a.cue.who || a.cue.list || a.cue.give || !a.con.reminder)) return res('data', 'unpaid', ansUnpaid(ctx, findGroup(ctx, a), lang));
        if (a.con.reminder && (a.cue.upcoming || a.cue.list || a.cue.who || a.cue.count || quest)) return res('data', 'reminders', ansReminders(ctx, lang));
        if (person && (amountQ || a.cue.who || quest)) return res('data', 'person', ansPerson(ctx, person, lang));
        if (relKey && (amountQ || quest || a.cue.list)) return res('data', 'relation', ansRelation(ctx, relKey, evSlot, lang));
        if ((a.con.net || (a.con.expense && (amountQ || a.cue.top))) && !a.cue.add && cur) return res('data', 'net', ansNet(ctx, cur, lang));
        if (a.cue.top && (a.cue.who || a.con.gift || a.cue.give || a.con.money || a.con.guest || quest) && cur) return res('data', 'top', ansTop(ctx, cur, lang));
        if (method && amountQ && cur) return res('data', 'method', ansMethod(ctx, cur, method, lang));
        if ((a.cue.count && (a.con.guest || a.con.entry)) || (a.con.guest && a.cue.howmuch && !a.con.money)) { if (cur) return res('data', 'guests', ansGuests(ctx, cur, lang)); }
        if (cur && (a.cue.total || a.cue.receive || (a.cue.howmuch && (a.con.money || evSlot || a.con.gift || a.con.event))) && !a.con.expense) return res('data', 'total', ansTotal(ctx, cur, lang));
      } else if (amountQ && (a.con.money || a.con.event || a.con.guest || a.cue.total)) {
        return res('data', 'noEvent', { text: T.noEvent[lang], chips: [chip('events', lang)] });
      }
    }

    // knowledge base
    const ranked = retrieve(a);
    const top = ranked[0]; const e = ENT[top.i];
    const dom = Object.keys(a.con).filter(function (c) { return c !== 'app' || Object.keys(a.con).length === 1; }).length;
    if (a.off && !(top.s >= 0.5 && dom >= 1)) return res('refuse', 'off', { text: T.refuse[lang] });
    const TH = 0.30;
    if (top.s >= TH && (dom >= 1 || top.s >= 0.5)) {
      return res('kb', e.id, { score: top.s, text: e.a[lang], chips: (e.chips || []).map(function (c) { return chip(c, lang, c === 'stats' && cur ? { p: { id: cur.id } } : c === 'expenses' && cur ? { p: { id: cur.id } } : null); }).filter(Boolean) });
    }
    if (dom >= 1 && top.s >= 0.16) {
      return res('fallback', 'fallback', { score: top.s, text: T.fallback[lang], chips: ranked.slice(0, 3).map(function (r) { return askChip(ENT[r.i], lang); }) });
    }
    return res('refuse', 'off', { score: top.s, text: T.refuse[lang] });
  }
  function findMethodOnly(name) { return /^(বিকাশ|নগদ|ব্যাংক|ক্যাশ|cash|bkash|bank|nagad)$/i.test(String(name).trim()); }

  window.KhataAI = { analyse: function (q) { return fixTypos(analyse(q)); }, ask: ask, norm: norm, stem: stem, size: ENT.length, entries: ENT.map(function (e) { return e.id; }) };
})();
