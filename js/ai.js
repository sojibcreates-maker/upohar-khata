/* খাতা AI — fully on-device assistant for উপহার খাতা.
   Retrieval: Bangla/Arabic normalisation + light stemming, concept (synonym) tokens, fuzzy typo correction,
   word TF-IDF cosine + char-trigram TF-IDF cosine, confidence threshold.
   Data answers: intent + slot parsing (event, person, relation, method, group) over the local ledger. No network. */
(function () {
  'use strict';
  /* v2.5: knowledge base = part 1 (ai_kb.js) + parts 2–4 (v2.5 features, etiquette, Islamic occasions, chanda,
     budgeting, troubleshooting) + paraphrase banks for data questions; duplicate ids are merged. */
  const KB = (function () {
    const B = window.KHATA_KB || { entries: [], concepts: {}, cues: {}, off: '', offPhrases: [] };
    const parts = [window.KHATA_KB2, window.KHATA_KB3, window.KHATA_KB4].filter(Boolean);
    const byId = {}; const entries = [];
    B.entries.concat.apply(B.entries, parts.map(function (p) { return p.entries || []; })).forEach(function (r) {
      if (byId[r[0]]) { byId[r[0]][2] += '|' + r[2]; return; }
      const c = r.slice(); byId[r[0]] = c; entries.push(c);
    });
    const concepts = Object.assign({}, B.concepts); parts.forEach(function (p) { Object.keys(p.concepts || {}).forEach(function (k) { concepts[k] = (concepts[k] ? concepts[k] + ' ' : '') + p.concepts[k]; }); });
    const data = []; parts.forEach(function (p) { (p.data || []).forEach(function (d) { data.push(d); }); });
    return { entries: entries, concepts: concepts, cues: B.cues, off: B.off + ' ' + parts.map(function (p) { return p.off || ''; }).join(' '), offPhrases: B.offPhrases, domain: B.domain, data: data };
  })();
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
  const BN_SUF = ['গুলোতে', 'গুলোকে', 'গুলোর', 'গুলো', 'গুলি', 'দিগকে', 'দেরকে', 'দের', 'খানা', 'খানি', 'টুকু', 'েরকে', 'েরা', 'েতে', 'ের', 'টার', 'টির', 'টাকে', 'টাতে', 'টা', 'টি', 'কে', 'তে', 'রা', 'র', 'য', 'ে'];
  // v2.5: Banglish spelling key — bh/v, ph/f, sh/s, doubled letters, ee/oo → one form (kibhabe = kivabe, shob = sob)
  function latinKey(w) { return w.replace(/bh/g, 'v').replace(/ph/g, 'f').replace(/sh/g, 's').replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/([a-z])\1+/g, '$1').replace(/w/g, 'o'); }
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
    if (/^[a-z]+$/.test(w)) w = latinKey(w);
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
  const ENT = KB.entries.map(function (r) { return { id: r[0], chips: r[1], qs: r[2].split('|'), a: { bn: r[3], en: r[4], ar: r[5] } }; })
    .concat(KB.data.map(function (d) { return { id: d[0], data: d[0], chips: [], qs: d[1].split('|'), a: null }; }));
  /* v2.5 augmentation (index time, counted separately from hand-written paraphrases):
     1) every Bangla paraphrase is also indexed in Banglish (rough romanisation, the way people type it);
     2) informal/dialect verb forms (করবো→করব/করমু, কিভাবে→কেমনে…) get one variant each. */
  const RM2 = { 'অ': 'o', 'আ': 'a', 'ই': 'i', 'ঈ': 'i', 'উ': 'u', 'ঊ': 'u', 'এ': 'e', 'ঐ': 'oi', 'ও': 'o', 'ঔ': 'ou', 'ঋ': 'ri', 'ক': 'k', 'খ': 'kh', 'গ': 'g', 'ঘ': 'gh', 'ঙ': 'ng', 'চ': 'c', 'ছ': 'ch', 'জ': 'j', 'ঝ': 'jh', 'ঞ': 'n',
    'ট': 't', 'ঠ': 'th', 'ড': 'd', 'ঢ': 'dh', 'ণ': 'n', 'ত': 't', 'থ': 'th', 'দ': 'd', 'ধ': 'dh', 'ন': 'n', 'প': 'p', 'ফ': 'f', 'ব': 'b', 'ভ': 'v', 'ম': 'm', 'য': 'j', 'য়': 'y', 'র': 'r', 'ড়': 'r', 'ঢ়': 'r', 'ল': 'l', 'শ': 's', 'ষ': 's', 'স': 's', 'হ': 'h', 'ৎ': 't', 'ং': 'ng', 'ঃ': '', 'ঁ': '',
    'া': 'a', 'ি': 'i', 'ী': 'i', 'ু': 'u', 'ূ': 'u', 'ৃ': 'ri', 'ে': 'e', 'ৈ': 'oi', 'ো': 'o', 'ৌ': 'ou', '্': '' };
  const VOWEL_SIGN = /[\u09BE-\u09CC\u09D7]/, CONS = /[\u0995-\u09B9\u09DC-\u09DF]/;
  function romanBn(text) {
    return String(text).normalize('NFC').split(/\s+/).map(function (w) {
      const ch = Array.from(w); let out = '';
      for (let i = 0; i < ch.length; i++) {
        const c = ch[i]; const m = RM2[c];
        if (m == null) { if (/[a-z0-9]/i.test(c)) out += c.toLowerCase(); continue; }
        out += m;
        const nx = ch[i + 1];
        if (CONS.test(c) && nx && CONS.test(nx) && i < ch.length - 2) out += 'o';      // inherent vowel inside a word
      }
      return out;
    }).join(' ').replace(/\s+/g, ' ').trim();
  }
  const DIALECT = [[/করবো/g, 'করমু'], [/করব(?!ো)/g, 'করুম'], [/দিবো/g, 'দিমু'], [/দেবো/g, 'দিমু'], [/নিবো/g, 'নিমু'], [/যাবো/g, 'যামু'], [/কিভাবে|কীভাবে/g, 'কেমনে'], [/কেমনে/g, 'কিভাবে'], [/কত(?!ো)/g, 'কতো'], [/নেই/g, 'নাই'], [/দিয়েছে/g, 'দিছে'], [/পেয়েছি/g, 'পাইছি'], [/করেছি/g, 'করছি'], [/হয়েছে/g, 'হইছে'], [/চাই/g, 'চাইতেছি']];
  const AUG = { hand: 0, roman: 0, dialect: 0 };
  ENT.forEach(function (e) {
    AUG.hand += e.qs.length;
    const extra = []; const seen = {}; e.qs.forEach(function (q) { seen[q] = 1; });
    e.qs.forEach(function (q) {
      if (!/[\u0980-\u09FF]/.test(q)) return;
      const r = romanBn(q); if (r && !seen[r]) { seen[r] = 1; extra.push(r); AUG.roman++; }
      for (let i = 0; i < DIALECT.length; i++) { if (DIALECT[i][0].test(q)) { DIALECT[i][0].lastIndex = 0; const v = q.replace(DIALECT[i][0], DIALECT[i][1]); DIALECT[i][0].lastIndex = 0; if (!seen[v]) { seen[v] = 1; extra.push(v); AUG.dialect++; } break; } }
    });
    e.qs = e.qs.concat(extra);
  });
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
    'া': 'a', 'ি': 'i', 'ু': 'u', 'ে': 'e', 'ৈ': 'oi', 'ো': 'o', 'ৃ': 'ri', 'শ': 'sh', 'ষ': 'sh', 'য়': 'y', 'ড়': 'r', 'ঢ়': 'r', 'ৎ': 't', 'ঈ': 'i', 'ঊ': 'u', 'ী': 'i', 'ূ': 'u', 'ণ': 'n', 'ঙ': 'ng' };
  function roman(w) { return Array.from(w).map(function (c) { return RM[c] != null ? RM[c] : ''; }).join('').replace(/([aeiou])y/g, '$1').replace(/iya/g, 'ia'); }
  function skel(x) { return latinKey(String(x)).replace(/kh/g, 'k').replace(/gh/g, 'g').replace(/th/g, 't').replace(/dh/g, 'd').replace(/ch/g, 'c').replace(/jh/g, 'j').replace(/q/g, 'k').replace(/z/g, 'j').replace(/[aeiouyhw]+/g, ''); }
  function latinClose(t, w) { const r = roman(w); if (t.length >= 4 && r.length >= 3) { const a1 = skel(t), b1 = skel(r); if (a1.length >= 3 && a1 === b1) return true; } if (r.length < 3 || t.length < 3) return false; const ta = t.replace(/[aeiou]+/g, 'a'), ra = r.replace(/[aeiou]+/g, 'a'); return lev(ta, ra, 1) <= (ta.length >= 6 ? 1 : 0) || lev(t, r, 2) <= (t.length >= 6 ? 2 : 1); }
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
  const METHOD_SLOT = [['bkash', 'বিকাশ bkash bikash بيكاش'], ['nagad', 'nagad ناجاد নগদে'], ['bank', 'ব্যাংক ব্যাঙ্ক bank بنك تحويل'], ['cash', 'ক্যাশ হাতে cash نقدا نقد كاش নগদ'], ['gift', 'সামগ্রী item items عينية عيني']];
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
    live: { bn: 'দুঃখিত, রেট, দাম, খবর বা আবহাওয়ার মতো লাইভ তথ্য আমি দিতে পারি না — খাতা AI পুরোপুরি অফলাইন, শুধু অ্যাপ আর আপনার খাতার হিসাব নিয়ে সাহায্য করে 🙂', en: 'Sorry — I can’t give live information such as exchange rates, prices, news or weather. Khata AI is fully offline and only helps with the app and your own records 🙂', ar: 'عذرًا، لا أستطيع تقديم معلومات مباشرة مثل أسعار الصرف أو الأسعار أو الأخبار أو الطقس — المساعد يعمل دون إنترنت ويساعد في التطبيق وسجلاتك فقط 🙂' },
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

  /* ---------- v2.5 data answers ---------- */
  const SUM = function (list) { return list.reduce(function (a, x) { return a + (x.method === 'gift' ? 0 : (+x.amount || 0)); }, 0); };
  const LL = function (o, l) { return o[l] || o.en; };
  const V25 = function () { return window.__v25 || {}; };
  const BULLET = function (arr) { return arr.map(function (s) { return '• ' + s; }).join('\n'); };
  function noData(l) { return { text: LL({ bn: 'এ বিষয়ে আপনার খাতায় এখনো কোনো তথ্য নেই।', en: 'There’s nothing about that in your khata yet.', ar: 'لا توجد بيانات عن ذلك بعد.' }, l), chips: [] }; }
  const DATA_H = {
    total_all: function (ctx, s, l) {
      const evs = ctx.S.events.map(function (e) { return { e: e, st: ctx.stats(e.id) }; }).sort(function (a, b) { return b.st.total - a.st.total; });
      const tot = evs.reduce(function (a, x) { return a + x.st.total; }, 0), n = evs.reduce(function (a, x) { return a + x.st.n; }, 0);
      const lines = BULLET(evs.slice(0, 6).map(function (x) { return x.e.name + ' — ' + ctx.money(x.st.total, l); }));
      return { text: LL({ bn: 'সব অনুষ্ঠান মিলিয়ে ' + ctx.dg(evs.length, l) + 'টি অনুষ্ঠানে মোট **' + ctx.money(tot, l) + '** (' + ctx.dg(n, l) + 'টি এন্ট্রি):\n', en: 'Across ' + evs.length + ' events you received **' + ctx.money(tot, l) + '** (' + n + ' entries):\n', ar: 'في ' + ctx.dg(evs.length, l) + ' مناسبات المجموع **' + ctx.money(tot, l) + '**:\n' }, l) + lines, chips: [chip('events', l)] };
    },
    compare_events: function (ctx, s, l) {
      const evs = ctx.S.events.map(function (e) { return { e: e, st: ctx.stats(e.id) }; }).sort(function (a, b) { return b.st.total - a.st.total; });
      if (evs.length < 2) return { text: LL({ bn: 'তুলনার জন্য অন্তত দুটি অনুষ্ঠান লাগবে।', en: 'You need at least two events to compare.', ar: 'تحتاج مناسبتين على الأقل للمقارنة.' }, l), chips: [chip('events', l)] };
      const lines = BULLET(evs.map(function (x) { return '**' + x.e.name + '** — ' + ctx.money(x.st.total, l) + ' · ' + LL({ bn: ctx.dg(x.st.guests, l) + ' জন, গড় ', en: x.st.guests + ' guests, avg ', ar: ctx.dg(x.st.guests, l) + ' ضيف، متوسط ' }, l) + ctx.money(x.st.avg, l) + (x.st.exp ? LL({ bn: ', নিট ', en: ', net ', ar: '، الصافي ' }, l) + ctx.money(x.st.net, l) : ''); }));
      const d = evs[0].st.total - evs[1].st.total;
      return { text: lines + '\n' + LL({ bn: 'সবচেয়ে বেশি উঠেছে **' + evs[0].e.name + '**-এ, পরেরটির চেয়ে ' + ctx.money(d, l) + ' বেশি।', en: '**' + evs[0].e.name + '** collected the most, ' + ctx.money(d, l) + ' more than the next.', ar: 'الأكثر **' + evs[0].e.name + '** بفارق ' + ctx.money(d, l) + '.' }, l), chips: [chip('events', l)] };
    },
    events_list: function (ctx, s, l) {
      const evs = ctx.S.events;
      return { text: LL({ bn: 'আপনার খাতায় ' + ctx.dg(evs.length, l) + 'টি অনুষ্ঠান:\n', en: 'You have ' + evs.length + ' events:\n', ar: 'لديك ' + ctx.dg(evs.length, l) + ' مناسبات:\n' }, l) + BULLET(evs.map(function (e) { return e.name + ' (' + ctx.t('t_' + (e.type || 'other'), l) + (e.date ? ', ' + ctx.date(e.date, l) : '') + ')'; })), chips: [chip('events', l)] };
    },
    avg_gift: function (ctx, s, l) {
      const st = ctx.stats(s.ev.id); const all = ctx.S.entries.filter(function (x) { return x.method !== 'gift'; }); const avgAll = all.length ? SUM(all) / all.length : 0;
      return { text: LL({ bn: evName(s.ev) + '-এ গড় উপহার **' + ctx.money(st.avg, l) + '** (' + ctx.dg(st.cashN, l) + 'টি নগদ/মোবাইল এন্ট্রি)। সব অনুষ্ঠান মিলিয়ে গড় ' + ctx.money(avgAll, l) + '।', en: 'Average gift at ' + evName(s.ev) + ': **' + ctx.money(st.avg, l) + '** (' + st.cashN + ' money entries). Across all events: ' + ctx.money(avgAll, l) + '.', ar: 'متوسط الهدية في ' + evName(s.ev) + ': **' + ctx.money(st.avg, l) + '**، وفي كل المناسبات ' + ctx.money(avgAll, l) + '.' }, l), chips: [chip('stats', l, { p: { id: s.ev.id } })] };
    },
    min_gift: function (ctx, s, l) {
      const list = ctx.entriesOf(s.ev.id).filter(function (x) { return x.method !== 'gift' && +x.amount > 0; }).sort(function (a, b) { return a.amount - b.amount; });
      if (!list.length) return noData(l);
      const low = list.slice(0, 3).map(function (x, i) { return ctx.dg(i + 1, l) + '. ' + x.name + ' — ' + ctx.money(x.amount, l); }).join('\n');
      return { text: LL({ bn: evName(s.ev) + '-এ সবচেয়ে কম দিয়েছেন **' + list[0].name + '**: ' + ctx.money(list[0].amount, l) + '।\n', en: 'Smallest gift at ' + evName(s.ev) + ': **' + list[0].name + '**, ' + ctx.money(list[0].amount, l) + '.\n', ar: 'أقل هدية في ' + evName(s.ev) + ': **' + list[0].name + '** ' + ctx.money(list[0].amount, l) + '.\n' }, l) + low, chips: [chip('list', l)] };
    },
    count_people: function (ctx, s, l) {
      const ps = ctx.people(); const rec = ps.filter(function (p) { return p.rec > 0; }).length; const giv = ps.filter(function (p) { return p.give > 0; }).length;
      return { text: LL({ bn: 'খাতায় মোট **' + ctx.dg(ps.length, l) + ' জন** মানুষ — ' + ctx.dg(rec, l) + ' জনের কাছ থেকে পেয়েছেন, ' + ctx.dg(giv, l) + ' জনকে দিয়েছেন।', en: '**' + ps.length + ' people** in your khata — received from ' + rec + ', gave to ' + giv + '.', ar: 'في دفترك **' + ctx.dg(ps.length, l) + '** شخصًا.' }, l), chips: [chip('events', l)] };
    },
    gift_items: function (ctx, s, l) {
      const items = ctx.S.entries.filter(function (x) { return x.method === 'gift' && (!s.evSlot || x.eventId === s.evSlot.id); });
      if (!items.length) return { text: LL({ bn: 'কোনো উপহার সামগ্রী লেখা নেই।', en: 'No gift items recorded.', ar: 'لا توجد هدايا عينية.' }, l), chips: [] };
      const v = items.reduce(function (a, x) { return a + (+x.amount || 0); }, 0);
      return { text: LL({ bn: ctx.dg(items.length, l) + 'টি উপহার সামগ্রী' + (v ? ' (আনুমানিক ' + ctx.money(v, l) + ')' : '') + ':\n', en: items.length + ' gift item(s)' + (v ? ' (≈' + ctx.money(v, l) + ')' : '') + ':\n', ar: ctx.dg(items.length, l) + ' هدايا عينية:\n' }, l) + BULLET(items.slice(0, 10).map(function (x) { return (x.item || '—') + ' — ' + x.name + (x.amount ? ' (≈' + ctx.money(x.amount, l) + ')' : ''); })), chips: [{ label: LL({ bn: 'উপহার সামগ্রী', en: 'Gift items', ar: 'الهدايا العينية' }, l), act: { type: 'go', v: 'list' }, icon: 'gift' }] };
    },
    total_range: function (ctx, s, l) {
      const r = s.range || rangeOf('month'); const list = ctx.S.entries.filter(function (x) { const t = x.created || 0; return t >= r.from && t < r.to; });
      const giv = ctx.S.given.filter(function (x) { const t = x.date ? new Date(x.date + 'T12:00:00').getTime() : (x.created || 0); return t >= r.from && t < r.to; });
      return { text: LL({ bn: r.bn + ' পেয়েছেন **' + ctx.money(SUM(list), l) + '** (' + ctx.dg(list.length, l) + 'টি এন্ট্রি)' + (giv.length ? ', দিয়েছেন ' + ctx.money(SUM(giv), l) : '') + '।', en: r.en + ' you received **' + ctx.money(SUM(list), l) + '** (' + list.length + ' entries)' + (giv.length ? ' and gave ' + ctx.money(SUM(giv), l) : '') + '.', ar: r.ar + ' استلمت **' + ctx.money(SUM(list), l) + '** (' + ctx.dg(list.length, l) + ' إدخال).' }, l), chips: [] };
    },
    not_returned: function (ctx, s, l) {
      const ps = ctx.people().filter(function (p) { return p.rec > 0 && p.give === 0 && !ctx.S.given.some(function (g) { return ctx.pkey(g.name) === p.key; }); }).sort(function (a, b) { return b.rec - a.rec; });
      if (!ps.length) return { text: LL({ bn: 'যাঁরা দিয়েছেন সবাইকে আপনি কিছু না কিছু দিয়েছেন বলে লেখা আছে 👍', en: 'Everyone who gave you something has a return recorded 👍', ar: 'سجّلت ردًا لكل من أهداك 👍' }, l), chips: [] };
      return { text: LL({ bn: ctx.dg(ps.length, l) + ' জন আপনাকে দিয়েছেন কিন্তু আপনি তাঁদের এখনো কিছু দেননি (খাতা অনুযায়ী):\n', en: ps.length + ' people gave to you but nothing given back yet (per your khata):\n', ar: ctx.dg(ps.length, l) + ' أشخاص أهدوك ولم تسجّل ردًا لهم:\n' }, l) + BULLET(ps.slice(0, 8).map(function (p) { return p.name + ' — ' + ctx.money(p.rec, l); })) + (ps.length > 8 ? '\n…' : '') + LL({ bn: '\nকারো নামে রিমাইন্ডার দিয়ে রাখতে পারেন।', en: '\nYou can set a reminder for anyone.', ar: '\nيمكنك ضبط تذكير.' }, l), chips: [chip('reminders', l)] };
    },
    given_total: function (ctx, s, l) {
      const g = ctx.S.given; const tot = SUM(g);
      if (!g.length) return { text: LL({ bn: 'আপনি কাউকে দিয়েছেন বলে এখনো কিছু লেখা নেই — মানুষের পাতায় “আমি দিয়েছি — যোগ করুন”।', en: 'Nothing recorded as given yet — use “I gave — add” on a person’s page.', ar: 'لم تسجّل ما أعطيته بعد.' }, l), chips: [] };
      return { text: LL({ bn: 'আপনি মোট **' + ctx.money(tot, l) + '** দিয়েছেন (' + ctx.dg(g.length, l) + 'বার):\n', en: 'You have given **' + ctx.money(tot, l) + '** in total (' + g.length + ' times):\n', ar: 'أعطيت **' + ctx.money(tot, l) + '** (' + ctx.dg(g.length, l) + ' مرات):\n' }, l) + BULLET(g.slice(0, 8).map(function (x) { return x.name + ' — ' + (x.method === 'gift' ? (x.item || ctx.t('m_gift', l)) : ctx.money(x.amount, l)) + (x.occasion ? ' (' + x.occasion + ')' : ''); })), chips: [] };
    },
    balance_overall: function (ctx, s, l) {
      const rec = SUM(ctx.S.entries), giv = SUM(ctx.S.given), d = rec - giv;
      return { text: LL({ bn: 'মোট পেয়েছেন **' + ctx.money(rec, l) + '**, দিয়েছেন **' + ctx.money(giv, l) + '** — পার্থক্য ' + ctx.money(d, l) + '। (উপহার সামগ্রী বাদে)', en: 'Received **' + ctx.money(rec, l) + '**, given **' + ctx.money(giv, l) + '** — difference ' + ctx.money(d, l) + ' (excluding gift items).', ar: 'استلمت **' + ctx.money(rec, l) + '** وأعطيت **' + ctx.money(giv, l) + '**، الفرق ' + ctx.money(d, l) + '.' }, l), chips: [] };
    },
    expense_cat: function (ctx, s, l) {
      const ex = ctx.expensesOf(s.ev.id); if (!ex.length) return { text: LL({ bn: evName(s.ev) + '-এ কোনো খরচ লেখা নেই।', en: 'No expenses recorded for ' + evName(s.ev) + '.', ar: 'لا مصاريف في ' + evName(s.ev) + '.' }, l), chips: [chip('expenses', l, { p: { id: s.ev.id } })] };
      const by = {}; ex.forEach(function (x) { by[x.category] = (by[x.category] || 0) + (+x.amount || 0); });
      const ks = Object.keys(by).sort(function (a, b) { return by[b] - by[a]; }); const tot = ex.reduce(function (a, x) { return a + (+x.amount || 0); }, 0);
      return { text: LL({ bn: evName(s.ev) + '-এ সবচেয়ে বেশি খরচ **' + ctx.t('e_' + ks[0], l) + '** খাতে: ' + ctx.money(by[ks[0]], l) + ' (মোট খরচ ' + ctx.money(tot, l) + '):\n', en: 'Biggest expense at ' + evName(s.ev) + ': **' + ctx.t('e_' + ks[0], l) + '** ' + ctx.money(by[ks[0]], l) + ' (total ' + ctx.money(tot, l) + '):\n', ar: 'أكبر مصروف: **' + ctx.t('e_' + ks[0], l) + '** ' + ctx.money(by[ks[0]], l) + ':\n' }, l) + BULLET(ks.map(function (k) { return ctx.t('e_' + k, l) + ' — ' + ctx.money(by[k], l) + ' (' + ctx.dg(Math.round(by[k] / tot * 100), l) + '%)'; })), chips: [chip('expenses', l, { p: { id: s.ev.id } })] };
    },
    district: function (ctx, s, l) {
      const by = {}; ctx.S.entries.forEach(function (x) { const d = (x.addr && (x.addr.district || x.addr.thana)) || ''; if (!d) return; (by[d] = by[d] || []).push(x); });
      if (s.place) {
        const list = ctx.S.entries.filter(function (x) { const a = x.addr || {}; return [a.district, a.thana, a.area].some(function (v) { return v && norm(v).indexOf(s.place) >= 0; }); });
        if (!list.length) return noData(l);
        return { text: LL({ bn: '“' + s.placeName + '” থেকে ' + ctx.dg(list.length, l) + 'টি এন্ট্রি, মোট ' + ctx.money(SUM(list), l) + ':\n', en: list.length + ' entries from “' + s.placeName + '”, total ' + ctx.money(SUM(list), l) + ':\n', ar: ctx.dg(list.length, l) + ' إدخالات من «' + s.placeName + '»:\n' }, l) + BULLET(list.slice(0, 10).map(function (x) { return x.name + ' — ' + (x.method === 'gift' ? (x.item || '') : ctx.money(x.amount, l)); })), chips: [chip('list', l)] };
      }
      const ks = Object.keys(by).sort(function (a, b) { return SUM(by[b]) - SUM(by[a]); });
      if (!ks.length) return { text: LL({ bn: 'এন্ট্রিগুলোতে ঠিকানা (জেলা) লেখা নেই।', en: 'No addresses (districts) recorded on entries.', ar: 'لا عناوين مسجلة.' }, l), chips: [] };
      return { text: LL({ bn: 'জেলা/থানা অনুযায়ী:\n', en: 'By district/thana:\n', ar: 'حسب المحافظة:\n' }, l) + BULLET(ks.slice(0, 8).map(function (k) { return k + ' — ' + ctx.dg(by[k].length, l) + LL({ bn: ' জন, ', en: ' entries, ', ar: '، ' }, l) + ctx.money(SUM(by[k]), l); })), chips: [] };
    },
    last_entry: function (ctx, s, l) {
      const list = ctx.S.entries.slice().sort(function (a, b) { return (b.created || 0) - (a.created || 0); }).slice(0, 5);
      if (!list.length) return noData(l);
      return { text: LL({ bn: 'সর্বশেষ এন্ট্রি:\n', en: 'Latest entries:\n', ar: 'آخر الإدخالات:\n' }, l) + BULLET(list.map(function (x) { const e = ctx.evById(x.eventId) || {}; return x.name + ' — ' + (x.method === 'gift' ? (x.item || '') : ctx.money(x.amount, l)) + ' · ' + (e.name || '') + ' · ' + ctx.dt(x.created, l); })), chips: [chip('list', l)] };
    },
    person_phone: function (ctx, s, l) {
      if (!s.person) return { text: LL({ bn: 'কার নম্বর জানতে চান? নামসহ জিজ্ঞেস করুন।', en: 'Whose number? Ask with the name.', ar: 'رقم من؟ اذكر الاسم.' }, l), chips: [] };
      const p = s.person;
      return { text: '**' + p.name + '**' + (p.phone ? ' — ' + LL({ bn: 'মোবাইল: ', en: 'mobile: ', ar: 'الجوال: ' }, l) + p.phone : LL({ bn: ' — মোবাইল নম্বর লেখা নেই', en: ' — no mobile recorded', ar: ' — لا يوجد رقم' }, l)) + (p.addr ? '\n' + LL({ bn: 'ঠিকানা: ', en: 'Address: ', ar: 'العنوان: ' }, l) + p.addr : ''), chips: [{ label: LL({ bn: p.name + '-এর হিসাব', en: p.name + '’s history', ar: 'سجل ' + p.name }, l), act: { type: 'go', v: 'person', p: { key: p.key } }, icon: 'user' }] };
    },
    chanda_paid: function (ctx, s, l) {
      const gs = s.group ? [s.group] : ctx.S.groups; if (!gs.length) return { text: T.noGroup[l] || T.noGroup.en, chips: [chip('groups', l)] };
      return { text: gs.map(function (g) { const pd = (g.members || []).filter(function (m) { return m.paid; }); return '**' + g.name + '** — ' + LL({ bn: ctx.dg(pd.length, l) + ' জন দিয়েছেন', en: pd.length + ' paid', ar: ctx.dg(pd.length, l) + ' دفعوا' }, l) + (pd.length ? ': ' + pd.map(function (m) { return m.name + (m.amount ? ' (' + ctx.money(m.amount, l) + ')' : ''); }).join(l === 'ar' ? '، ' : ', ') : ''); }).join('\n'), chips: [chip('groups', l)] };
    },
    chanda_status: function (ctx, s, l) {
      const gs = s.group ? [s.group] : ctx.S.groups; if (!gs.length) return { text: T.noGroup[l] || T.noGroup.en, chips: [chip('groups', l)] };
      return { text: gs.map(function (g) {
        const got = (g.members || []).filter(function (m) { return m.paid; }).reduce(function (a, m) { return a + (+m.amount || 0); }, 0); const tg = +g.target || 0;
        return '**' + g.name + '** — ' + LL({ bn: 'উঠেছে ' + ctx.money(got, l) + (tg ? ' / লক্ষ্য ' + ctx.money(tg, l) + ' (' + ctx.dg(Math.round(got / tg * 100), l) + '%), বাকি ' + ctx.money(Math.max(0, tg - got), l) : ''), en: 'collected ' + ctx.money(got, l) + (tg ? ' of ' + ctx.money(tg, l) + ' (' + Math.round(got / tg * 100) + '%), ' + ctx.money(Math.max(0, tg - got), l) + ' to go' : ''), ar: 'جُمع ' + ctx.money(got, l) + (tg ? ' من ' + ctx.money(tg, l) + '، المتبقي ' + ctx.money(Math.max(0, tg - got), l) : '') }, l);
      }).join('\n'), chips: [chip('groups', l)] };
    },
    countdown: function (ctx, s, l) {
      const ev = s.ev; const up = ctx.S.events.filter(function (e) { return e.date && daysTo(e.date) >= 0; }).sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
      if (!ev.date) return { text: LL({ bn: evName(ev) + '-এর তারিখ দেওয়া নেই। অনুষ্ঠান এডিট করে তারিখ দিন।', en: evName(ev) + ' has no date. Edit the event to add one.', ar: 'لا تاريخ لـ ' + evName(ev) + '.' }, l), chips: [chip('events', l)] };
      const d = daysTo(ev.date);
      const txt = d > 0 ? LL({ bn: evName(ev) + ' — আর **' + ctx.dg(d, l) + ' দিন** বাকি (' + ctx.date(ev.date, l) + ')।', en: evName(ev) + ' — **' + d + ' days** to go (' + ctx.date(ev.date, l) + ').', ar: evName(ev) + ' — باقي **' + ctx.dg(d, l) + ' يوم** (' + ctx.date(ev.date, l) + ').' }, l)
        : d === 0 ? LL({ bn: evName(ev) + ' আজই! 🎉', en: evName(ev) + ' is today! 🎉', ar: evName(ev) + ' اليوم! 🎉' }, l)
        : LL({ bn: evName(ev) + ' ' + ctx.dg(-d, l) + ' দিন আগে হয়ে গেছে।', en: evName(ev) + ' was ' + (-d) + ' days ago.', ar: evName(ev) + ' كانت قبل ' + ctx.dg(-d, l) + ' يوم.' }, l);
      const other = up.filter(function (e) { return e.id !== ev.id; })[0];
      return { text: txt + (other ? '\n' + LL({ bn: 'পরের অনুষ্ঠান: ', en: 'Next: ', ar: 'التالية: ' }, l) + other.name + ' (' + ctx.dg(daysTo(other.date), l) + LL({ bn: ' দিন', en: ' days', ar: ' يوم' }, l) + ')' : ''), chips: [{ label: LL({ bn: 'চেকলিস্ট', en: 'Checklist', ar: 'المهام' }, l), act: { type: 'go', v: 'checklist', p: { id: ev.id } }, icon: 'check' }] };
    },
    checklist_pending: function (ctx, s, l) {
      const ts = ctx.S.tasks.filter(function (x) { return x.eventId === s.ev.id; }); const open = ts.filter(function (x) { return !x.done; }).sort(function (a, b) { return String(a.due || '9').localeCompare(String(b.due || '9')); });
      const go = { label: LL({ bn: 'চেকলিস্ট খুলুন', en: 'Open checklist', ar: 'افتح المهام' }, l), act: { type: 'go', v: 'checklist', p: { id: s.ev.id } }, icon: 'check' };
      if (!ts.length) return { text: LL({ bn: evName(s.ev) + '-এর চেকলিস্ট খালি — “টেমপ্লেট” দিয়ে কাজ যোগ করুন।', en: 'The checklist for ' + evName(s.ev) + ' is empty — add the template.', ar: 'قائمة المهام فارغة.' }, l), chips: [go] };
      if (!open.length) return { text: LL({ bn: 'সব কাজ শেষ! ✅', en: 'All tasks done! ✅', ar: 'أُنجزت كل المهام ✅' }, l), chips: [go] };
      const today = new Date().toISOString().slice(0, 10);
      return { text: LL({ bn: evName(s.ev) + ' — ' + ctx.dg(open.length, l) + '/' + ctx.dg(ts.length, l) + 'টি কাজ বাকি:\n', en: evName(s.ev) + ' — ' + open.length + '/' + ts.length + ' tasks left:\n', ar: evName(s.ev) + ' — ' + ctx.dg(open.length, l) + ' مهام متبقية:\n' }, l) + BULLET(open.slice(0, 7).map(function (x) { return x.title + (x.due ? ' — ' + ctx.date(x.due, l) + (x.due < today ? LL({ bn: ' (সময় পেরিয়েছে)', en: ' (overdue)', ar: ' (متأخر)' }, l) : '') : ''); })), chips: [go] };
    },
    guest_status: function (ctx, s, l) {
      const v = V25(); if (!v.guestStats) return noData(l); const g = v.guestStats(s.ev.id);
      const go = { label: LL({ bn: 'অতিথি তালিকা', en: 'Guest list', ar: 'قائمة الضيوف' }, l), act: { type: 'go', v: 'guests', p: { id: s.ev.id } }, icon: 'user' };
      if (!g.n) return { text: LL({ bn: evName(s.ev) + '-এর অতিথি তালিকা এখনো খালি।', en: 'No guest list yet for ' + evName(s.ev) + '.', ar: 'لا قائمة ضيوف بعد.' }, l), chips: [go] };
      return { text: LL({ bn: evName(s.ev) + ' — দাওয়াত ' + ctx.dg(g.n, l) + ' জন (' + ctx.dg(g.people, l) + ' মানুষ), কার্ড গেছে ' + ctx.dg(g.card, l) + ' জনকে।\nআসবেন ' + ctx.dg(g.yes, l) + ' (' + ctx.dg(g.yesPeople, l) + ' মানুষ), হয়তো ' + ctx.dg(g.maybe, l) + ', আসবেন না ' + ctx.dg(g.no, l) + ', উত্তর নেই ' + ctx.dg(g.pending, l) + '। এসেছেন ' + ctx.dg(g.attended, l) + ', উপহার দিয়েছেন ' + ctx.dg(g.gave, l) + '।',
        en: evName(s.ev) + ' — invited ' + g.n + ' (' + g.people + ' people), cards sent ' + g.card + '.\nComing ' + g.yes + ' (' + g.yesPeople + ' people), maybe ' + g.maybe + ', not coming ' + g.no + ', no reply ' + g.pending + '. Attended ' + g.attended + ', gave a gift ' + g.gave + '.',
        ar: evName(s.ev) + ' — مدعوون ' + ctx.dg(g.n, l) + '، سيحضر ' + ctx.dg(g.yes, l) + '، ربما ' + ctx.dg(g.maybe, l) + '، لن يحضر ' + ctx.dg(g.no, l) + '، بلا رد ' + ctx.dg(g.pending, l) + '.' }, l), chips: [go] };
    },
    budget_status: function (ctx, s, l) {
      const v = V25(); if (!v.budgetStats) return noData(l); const b = v.budgetStats(s.ev.id);
      const go = { label: LL({ bn: 'বাজেট খুলুন', en: 'Open budget', ar: 'افتح الميزانية' }, l), act: { type: 'go', v: 'budget', p: { id: s.ev.id } }, icon: 'wallet' };
      if (!b.plan) return { text: LL({ bn: evName(s.ev) + '-এ বাজেট দেওয়া নেই। এ পর্যন্ত খরচ ' + ctx.money(b.spent, l) + '।', en: 'No budget set for ' + evName(s.ev) + '. Spent so far ' + ctx.money(b.spent, l) + '.', ar: 'لا ميزانية محددة. المصروف ' + ctx.money(b.spent, l) + '.' }, l), chips: [go] };
      const over = Object.keys(b.cats).filter(function (c) { return b.cats[c].plan && b.cats[c].spent > b.cats[c].plan; });
      return { text: LL({ bn: evName(s.ev) + ' — বাজেট ' + ctx.money(b.plan, l) + ', খরচ ' + ctx.money(b.spent, l) + ', বাকি **' + ctx.money(b.left, l) + '**।' + (over.length ? '\nবাজেট ছাড়িয়েছে: ' + over.map(function (c) { return ctx.t('e_' + c, l); }).join(', ') + '।' : '') + (b.due ? '\nভেন্ডরের পাওনা ' + ctx.money(b.due, l) + '।' : ''),
        en: evName(s.ev) + ' — budget ' + ctx.money(b.plan, l) + ', spent ' + ctx.money(b.spent, l) + ', left **' + ctx.money(b.left, l) + '**.' + (over.length ? '\nOver budget: ' + over.map(function (c) { return ctx.t('e_' + c, l); }).join(', ') + '.' : '') + (b.due ? '\nOwed to vendors ' + ctx.money(b.due, l) + '.' : ''),
        ar: evName(s.ev) + ' — الميزانية ' + ctx.money(b.plan, l) + '، المصروف ' + ctx.money(b.spent, l) + '، المتبقي **' + ctx.money(b.left, l) + '**.' }, l), chips: [go] };
    },
    vendor_due_data: function (ctx, s, l) {
      const v = V25(); if (!v.budgetStats) return noData(l); const b = v.budgetStats(s.ev.id);
      const go = { label: LL({ bn: 'বাজেট খুলুন', en: 'Open budget', ar: 'افتح الميزانية' }, l), act: { type: 'go', v: 'budget', p: { id: s.ev.id } }, icon: 'wallet' };
      if (!b.vend.length) return { text: LL({ bn: evName(s.ev) + '-এ কোনো ভেন্ডর যোগ করা নেই।', en: 'No vendors added for ' + evName(s.ev) + '.', ar: 'لا موردين.' }, l), chips: [go] };
      return { text: LL({ bn: 'ভেন্ডরদের মোট বাকি **' + ctx.money(b.due, l) + '**:\n', en: 'Total owed to vendors **' + ctx.money(b.due, l) + '**:\n', ar: 'المستحق للموردين **' + ctx.money(b.due, l) + '**:\n' }, l) + BULLET(b.vend.map(function (x) { return x.v.name + ' — ' + LL({ bn: 'বাকি ', en: 'due ', ar: 'متبقٍ ' }, l) + ctx.money(x.due, l) + ' / ' + ctx.money(+x.v.total || 0, l); })), chips: [go] };
    },
    family_balance_data: function (ctx, s, l) {
      const v = V25(); const fs = ctx.S.families || []; if (!fs.length || !v.famStats) return { text: LL({ bn: 'কোনো পরিবার বানানো নেই — সেটিংস → পরিবার অনুযায়ী হিসাব।', en: 'No families yet — Settings → Family balances.', ar: 'لا عائلات بعد.' }, l), chips: [] };
      const pick = s.family ? [s.family] : fs;
      return { text: pick.map(function (f) { const st = v.famStats(f); return '**' + f.name + '** — ' + LL({ bn: 'পেয়েছি ' + ctx.money(st.rec, l) + ', দিয়েছি ' + ctx.money(st.give, l) + ', নিট ' + ctx.money(st.net, l), en: 'received ' + ctx.money(st.rec, l) + ', given ' + ctx.money(st.give, l) + ', net ' + ctx.money(st.net, l), ar: 'استلمت ' + ctx.money(st.rec, l) + '، أعطيت ' + ctx.money(st.give, l) + '، الصافي ' + ctx.money(st.net, l) }, l); }).join('\n'), chips: [{ label: LL({ bn: 'পরিবার', en: 'Families', ar: 'العائلات' }, l), act: { type: 'go', v: 'families' }, icon: 'user' }] };
    },
    return_suggest_data: function (ctx, s, l) {
      const v = V25(); if (!s.person) return { text: LL({ bn: 'কাকে ফেরত দেবেন? নামসহ জিজ্ঞেস করুন, যেমন “মারুফকে ফেরত কত দেবো?”', en: 'Return to whom? Ask with a name, e.g. “how much should I return to Maruf?”', ar: 'لمن؟ اذكر الاسم.' }, l), chips: [] };
      const sg = v.suggestFor ? v.suggestFor(s.person.key, s.occ || null) : null;
      if (!sg || sg.noValue) return { text: LL({ bn: s.person.name + ' আপনাকে টাকা দিয়েছেন বলে লেখা নেই, তাই পরামর্শ দেওয়া গেল না।', en: 'No cash gift from ' + s.person.name + ' is recorded, so I can’t suggest an amount.', ar: 'لا هدية مسجلة من ' + s.person.name + '.' }, l), chips: [] };
      return { text: LL({ bn: '🔒 (শুধু আপনার জন্য) ' + s.person.name + '-কে ' + ctx.t('t_' + sg.occ, l) + '-এ ফেরত দিতে পারেন প্রায় **' + ctx.money(sg.amount, l) + '** (' + ctx.money(sg.upTo, l) + ' পর্যন্ত)। তিনি ' + (sg.ev.name || '') + '-এ দিয়েছিলেন ' + ctx.money(sg.base, l) + '।' + (sg.back ? ' এরপর আপনি দিয়েছেন ' + ctx.money(sg.back, l) + (sg.done ? ' — ফেরত দেওয়া হয়ে গেছে।' : '।') : ''),
        en: '🔒 (private) For ' + s.person.name + ' at a ' + ctx.t('t_' + sg.occ, l) + ', about **' + ctx.money(sg.amount, l) + '** (up to ' + ctx.money(sg.upTo, l) + '). They gave ' + ctx.money(sg.base, l) + ' at ' + (sg.ev.name || '') + '.' + (sg.back ? ' You have since given ' + ctx.money(sg.back, l) + (sg.done ? ' — already returned.' : '.') : ''),
        ar: '🔒 (خاص) لـ ' + s.person.name + ' نحو **' + ctx.money(sg.amount, l) + '**؛ أعطاك ' + ctx.money(sg.base, l) + '.' }, l), chips: [{ label: LL({ bn: s.person.name + '-এর হিসাব', en: s.person.name + '’s history', ar: 'سجل ' + s.person.name }, l), act: { type: 'go', v: 'person', p: { key: s.person.key } }, icon: 'user' }] };
    },
    year_summary_data: function (ctx, s, l) {
      const v = V25(); if (!v.yearStats) return noData(l); const y = s.year || String(new Date().getFullYear()); const st = v.yearStats(y);
      return { text: LL({ bn: ctx.dg(y, l) + ' সালে পেয়েছেন **' + ctx.money(st.rec, l) + '**, দিয়েছেন ' + ctx.money(st.give, l) + ', খরচ ' + ctx.money(st.exp, l) + '। ' + ctx.dg(st.events.length, l) + 'টি অনুষ্ঠান, ' + ctx.dg(st.guests, l) + ' জন দাতা' + (st.events[0] ? '; সেরা: ' + st.events[0].e.name + ' (' + ctx.money(st.events[0].sum, l) + ')' : '') + '।',
        en: 'In ' + y + ' you received **' + ctx.money(st.rec, l) + '**, gave ' + ctx.money(st.give, l) + ', spent ' + ctx.money(st.exp, l) + '. ' + st.events.length + ' events, ' + st.guests + ' givers' + (st.events[0] ? '; top: ' + st.events[0].e.name + ' (' + ctx.money(st.events[0].sum, l) + ')' : '') + '.',
        ar: 'في ' + ctx.dg(y, l) + ' استلمت **' + ctx.money(st.rec, l) + '** وأعطيت ' + ctx.money(st.give, l) + '.' }, l), chips: [{ label: LL({ bn: 'বছরের সারাংশ', en: 'Year summary', ar: 'ملخص السنة' }, l), act: { type: 'go', v: 'year', p: { y: y } }, icon: 'chart' }] };
    },
    khata_list: function (ctx, s, l) {
      const v = V25(); const r = v.profiles ? v.profiles.reg() : { list: [{ id: 'main', name: '' }], active: 'main' };
      const nm = function (p) { return v.profiles ? v.profiles.name(p) : (p.name || 'main'); };
      return { text: LL({ bn: 'আপনার ' + ctx.dg(r.list.length, l) + 'টি খাতা: ', en: 'You have ' + r.list.length + ' khata(s): ', ar: 'لديك ' + ctx.dg(r.list.length, l) + ' دفاتر: ' }, l) + r.list.map(function (p) { return nm(p) + (p.id === r.active ? LL({ bn: ' (খোলা)', en: ' (open)', ar: ' (مفتوح)' }, l) : ''); }).join(l === 'ar' ? '، ' : ', '), chips: [chip('settings', l)] };
    },
    method_breakdown: function (ctx, s, l) {
      const st = ctx.stats(s.ev.id);
      return { text: evName(s.ev) + ':\n' + BULLET(['cash', 'bkash', 'nagad', 'bank'].map(function (m) { return ctx.t('m_' + m, l) + ' — ' + ctx.money(st.by[m].sum, l) + ' (' + ctx.dg(st.by[m].n, l) + ', ' + ctx.dg(st.total ? Math.round(st.by[m].sum / st.total * 100) : 0, l) + '%)'; }).concat(st.by.gift.n ? [ctx.t('m_gift', l) + ' — ' + ctx.dg(st.by.gift.n, l)] : [])), chips: [chip('stats', l, { p: { id: s.ev.id } })] };
    },
    relation_breakdown: function (ctx, s, l) {
      const list = ctx.S.entries.filter(function (x) { return x.rel && (!s.evSlot || x.eventId === s.evSlot.id); });
      if (!list.length) return { text: LL({ bn: 'এন্ট্রিগুলোতে সম্পর্ক দেওয়া নেই।', en: 'No relations recorded on entries.', ar: 'لا قرابات مسجلة.' }, l), chips: [] };
      const by = {}; list.forEach(function (x) { (by[x.rel] = by[x.rel] || []).push(x); });
      const ks = Object.keys(by).sort(function (a, b) { return SUM(by[b]) - SUM(by[a]); });
      return { text: LL({ bn: 'সম্পর্ক অনুযায়ী (সবচেয়ে বেশি আগে):\n', en: 'By relation (highest first):\n', ar: 'حسب القرابة:\n' }, l) + BULLET(ks.slice(0, 8).map(function (k) { return ctx.rel(k, l) + ' — ' + ctx.money(SUM(by[k]), l) + ' (' + ctx.dg(by[k].length, l) + ')'; })), chips: [] };
    }
  };
  T.noGroup = { bn: 'এখনো কোনো চাঁদা গ্রুপ নেই। “চাঁদা” ট্যাব থেকে নতুন চাঁদা খুলুন।', en: 'No contribution groups yet. Create one from the “Contributions” tab.', ar: 'لا توجد مساهمات بعد.' };
  function daysTo(iso) { const t = new Date(); t.setHours(0, 0, 0, 0); return Math.round((new Date(String(iso).slice(0, 10) + 'T00:00:00') - t) / 864e5); }
  function rangeOf(k) {
    const now = new Date(); const d0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const R = {
      today: { from: d0.getTime(), to: d0.getTime() + 864e5, bn: 'আজ', en: 'Today', ar: 'اليوم' },
      week: { from: d0.getTime() - ((d0.getDay() + 1) % 7) * 864e5, to: d0.getTime() + 864e5, bn: 'এই সপ্তাহে', en: 'This week', ar: 'هذا الأسبوع' },
      month: { from: new Date(now.getFullYear(), now.getMonth(), 1).getTime(), to: new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime(), bn: 'এই মাসে', en: 'This month', ar: 'هذا الشهر' },
      lastmonth: { from: new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime(), to: new Date(now.getFullYear(), now.getMonth(), 1).getTime(), bn: 'গত মাসে', en: 'Last month', ar: 'الشهر الماضي' },
      year: { from: new Date(now.getFullYear(), 0, 1).getTime(), to: new Date(now.getFullYear() + 1, 0, 1).getTime(), bn: 'এই বছরে', en: 'This year', ar: 'هذا العام' },
      lastyear: { from: new Date(now.getFullYear() - 1, 0, 1).getTime(), to: new Date(now.getFullYear(), 0, 1).getTime(), bn: 'গত বছরে', en: 'Last year', ar: 'العام الماضي' }
    };
    return R[k];
  }
  function findRange(n) {
    if (/গত মাস|last month|الشهر الماضي|got mas/.test(n)) return rangeOf('lastmonth');
    if (/গত বছর|last year|العام الماضي|السنه الماضيه|got bochor/.test(n)) return rangeOf('lastyear');
    if (/এই মাস|এ মাস|চলতি মাস|this month|هذا الشهر|ei mas/.test(n)) return rangeOf('month');
    if (/এই বছর|এ বছর|চলতি বছর|this year|هذا العام|هذه السنه|ei bochor/.test(n)) return rangeOf('year');
    if (/এই সপ্তাহ|এ সপ্তাহ|this week|هذا الاسبوع/.test(n)) return rangeOf('week');
    if (/(^|\s)(আজ|আজকে|today|اليوم|aj|ajke)(\s|$)/.test(n)) return rangeOf('today');
    return null;
  }
  function findPlace(ctx, a) {
    const ts = tokSet(a); const seen = {};
    for (let i = 0; i < ctx.S.entries.length; i++) {
      const ad = ctx.S.entries[i].addr || {};
      const vals = [ad.district, ad.thana, ad.area];
      for (let j = 0; j < vals.length; j++) { const v = vals[j]; if (!v || seen[v]) continue; seen[v] = 1; const w = stem(norm(v).split(' ')[0] || ''); if (w.length >= 2 && ts[w]) return { place: norm(v).split(' ')[0], placeName: v }; }
    }
    return null;
  }
  function findFamily(ctx, a) { const ts = tokSet(a); return (ctx.S.families || []).find(function (f) { return words(f.name).map(stem).some(function (w) { return w.length > 1 && !STOP[w] && ts[w] && !GENERIC_FAM[w]; }); }) || null; }
  const GENERIC_FAM = {}; ['পরিবার', 'family', 'عائله'].forEach(function (w) { GENERIC_FAM[stem(norm(w))] = 1; });
  function findYear(n) { const m = /(?:^|\s)(19\d\d|20\d\d)(?:\s|$)/.exec(n); if (m && !/সাল|সন|বছর|year|summary|সারাংশ|سنة|عام|ملخص/.test(n)) return null; return m ? m[1] : (/এই বছর|এ বছর|this year|هذا العام/.test(n) ? String(new Date().getFullYear()) : null); }
  function findOcc(n) { for (const k in TYPE_WORDS) { if (TYPE_WORDS[k].split(' ').some(function (w) { return n.indexOf(norm(w)) >= 0; })) return k; } return null; }

  // wrappers so the paraphrase banks can reach the v2.1 answers too
  Object.assign(DATA_H, {
    total: function (ctx, s, l) { return ansTotal(ctx, s.ev, l); },
    guests: function (ctx, s, l) { return ansGuests(ctx, s.ev, l); },
    top: function (ctx, s, l) { return ansTop(ctx, s.ev, l); },
    method: function (ctx, s, l) { return s.method ? ansMethod(ctx, s.ev, s.method, l) : DATA_H.method_breakdown(ctx, s, l); },
    relation: function (ctx, s, l) { return s.rel ? ansRelation(ctx, s.rel, s.evSlot, l) : DATA_H.relation_breakdown(ctx, s, l); },
    person: function (ctx, s, l) { return s.person ? ansPerson(ctx, s.person, l) : { text: LL({ bn: 'কার হিসাব জানতে চান? নামসহ জিজ্ঞেস করুন।', en: 'Whose record? Ask with the name.', ar: 'سجل من؟ اذكر الاسم.' }, l), chips: [chip('list', l)] }; },
    unpaid: function (ctx, s, l) { return ansUnpaid(ctx, s.group, l); },
    reminders: function (ctx, s, l) { return ansReminders(ctx, l); },
    net: function (ctx, s, l) { return ansNet(ctx, s.ev, l); }
  });

  /* ---------- main ---------- */
  const Q_WORD = /(^|\s)(কত|কতো|কে|কারা|কার|কি|কী|কোন|কবে|কয়|কিভাবে|কীভাবে|how|what|who|which|when|كم|من|ما|ماذا|هل|كيف|koto|ke|kara|ki|kon|kobe)(\s|$)|[?？؟]/;

  /* v2.5 tuning: live information is always refused (the assistant is offline) */
  const LIVE_CUR = /(ডলার|ডলারের|রিয়াল|রিয়েল|রিয়ালের|দিরহাম|ইউরো|পাউন্ড|রুপি|রুপির|টাকার মান|dollar|usd|riyal|riyal's|dirham|euro|pound|rupee|bitcoin|crypto|বিটকয়েন|دولار|الدولار|ريال|الريال|درهم|يورو|جنيه|بيتكوين|doller|dolar)/i;
  const LIVE_RATE = /(রেট|(^|[\s,।?])দর([\s,।?]|$)|বিনিময় হার|এক্সচেঞ্জ|exchange|\brates?\b|سعر|أسعار|اسعار|كم يساوي|\bret\b)/i;
  const LIVE_NOW = /(আজ|আজকে|আজকের|এখন|এখনকার|বর্তমান|today|\bnow\b|\bcurrent\b|\blive\b|\blatest\b|اليوم|الآن|حاليا|حاليًا|aj\b|ajke|ekhon)/i;
  const LIVE_WHAT = /((^|[\s,।?])দাম([\s,।?]|$)|দামটা|রেট|(^|[\s,।?])দর([\s,।?]|$)|\bprices?\b|\brates?\b|খবর|সংবাদ|news|আবহাওয়া|weather|স্কোর|score|তাপমাত্রা|temperature|سعر|أسعار|أخبار|اخبار|طقس|الطقس|نتيجة|dam\b|khobor|abohawa)/i;
  const LIVE_ALONE = /(আবহাওয়া|weather|طقس|الطقس|শেয়ার বাজার|শেয়ারবাজার|stock market|البورصة|খেলার স্কোর|live score|সোনার দাম আজ|gold rate|gold price today|سعر الذهب)/i;
  function isLive(q) { const s = String(q); if (LIVE_ALONE.test(s)) return true; if (LIVE_CUR.test(s) && (LIVE_RATE.test(s) || LIVE_NOW.test(s))) return true; return LIVE_NOW.test(s) && LIVE_WHAT.test(s) && !/(খাতা|অ্যাপ|এন্ট্রি|উঠেছে|পেয়েছি|দিয়েছি|খরচ|বাজেট|app|entry|entries|received|budget|expense|تطبيق|دفتر)/i.test(s); }

  /* v2.5 tuning: sub-intent routing inside feature families the retriever confuses (biometric, vendor, budget, …).
     Each route = [target KB id, context regex, cue regex, optional veto regex]; first match wins. */
  const R_BIO = /(আঙুল|আঙ্গুল|ফিঙ্গার|ফিঙার|fingerprint|finger|বায়োমেট্রিক|বায়োমেট্রিক|biometric|ফেস আনলক|face unlock|face id|بصمة|البصمة|angul|fingerprnt)/i;
  const ROUTES = [
    ['bio_unavailable', R_BIO, /(আসছে না|আসে না|আসেনা|নেই কেন|নাই কেন|দেখাচ্ছে না|দেখায় না|দেখাচ্ছেনা|পাচ্ছি না|পাই না|অপশন নেই|অপশন নাই|খুঁজে পাচ্ছি|not show|missing|not available|unavailable|isn.?t there|don.?t see|can.?t see|can.?t find|no option|grayed|disabled|لا يظهر|لا تظهر|غير متاح|غير موجود|ase na|nai keno|dekhay na)/i],
    ['bio_fallback', R_BIO, /(কাজ না করলে|কাজ করছে না|কাজ করে না|না মিললে|মিলছে না|মেলে না|ভেজা|কেটে|ব্যর্থ|ঢুকবো কিভাবে|ঢুকব কিভাবে|ঢুকতে পারছি না|fail|fails|failed|doesn.?t work|not working|won.?t work|not recogni|wet|injur|instead|other way|لا تعمل|فشل|فشلت|لم تنجح|kaj na kor|kaj kore na)/i],
    ['bio_enable', R_BIO, /(চালু|অন করব|অন করবো|দিয়ে খুল|দিয়ে খোল|দিয়ে আনলক|খুলতে চাই|লক দিব|লক দেব|লাগাব|সেট করব|enable|turn on|switch on|set up|setup|use .*to (open|unlock)|unlock (the app )?with|open (the app )?with|تفعيل|فعّل|فعل|افتح|chalu|on korbo)/i],
    ['xlsx_duplicates', /(এক্সেল|একসেল|excel|xlsx|শিট|spreadsheet|إكسل|اكسل)/i, /(দুইবার|দুবার|দু বার|ডুপ্লিকেট|একই লোক|একই নাম|আবার ঢুক|দুই বার|duplicate|twice|double|again|مكرر|مكررة|مرتين|duibar)/i],
    ['auto_backup_keep', /(ব্যাকআপ|ব্যাক আপ|backup|backups|نسخ|النسخ)/i, /(কয়টা|কয়টি|কতগুলো|কতগুলি|কত গুলো|কতটা|how many|number of|كم نسخة|كم عدد|koyta)/i],
    ['guest_import_contacts', /(অতিথি তালিকা|অতিথির তালিকা|অতিথি লিস্ট|গেস্ট লিস্ট|অতিথি যোগ|অতিথিদের যোগ|অতিথি আনা|মেহমান যোগ|দাওয়াতি|দাওয়াতের|guest ?list|guests list|add (my )?guests|import (my )?guests|invite|invitee|قائمة الضيوف|المدعوين|إضافة الضيوف|اضافة الضيوف|otithi jog|otithi list)/i, /(ফোনবুক|ফোন বুক|কন্টাক্ট|কনট্যাক্ট|কন্টাক্টস|যোগাযোগ তালিকা|phonebook|phone book|contacts|contact list|address book|جهات الاتصال|contact theke)/i],
    ['vendor_pay', /(ভেন্ডর|ভেন্ডার|ডেকোরেটর|ডেকোরেটরকে|ক্যাটারার|ক্যাটারিং|বাবুর্চি|বাবুর্চিকে|ফটোগ্রাফার|ফটোগ্রাফারকে|কমিউনিটি সেন্টার|ভেন্যু ভাড়া|vendor|caterer|decorator|photographer|cook|مورد|متعهد|المصور)/i, /(অগ্রিম|অ্যাডভান্স|এডভান্স|বায়না|কিস্তি|আংশিক|পেমেন্ট দিলাম|পেমেন্ট করলাম|টাকা দিলাম|দিলাম|দিয়েছি|দিছি|পরিশোধ|শোধ|advance|deposit|installment|instalment|part payment|paid|pay |payment|دفعة|عربون|دفعت|سددت|dilam)/i, /(কত বাকি|কত টাকা বাকি|how much (is )?(left|due)|كم المتبقي)/i],
    ['family_assign', /(পরিবার|পরিবারের|পরিবারে|খানা|গোষ্ঠী|family|families|household|عائلة|العائلة|أسرة|poribar)/i, /(কোন পরিবারের|পরিবারে (যোগ|রাখ|দিব|দেব|ঢোকা|ঢুকা|নিব|আন)|পরিবারের সদস্য (যোগ|বানা|করব)|সদস্য (যোগ|বানা)|কে কোন পরিবারের|assign|add (someone|a person|people|him|her|them|.*) to (a |the |my )?family|put .* in(to)? (a |the )?family|family member|members? to|أضف .*(عائلة|العائلة)|ضم .*العائلة|poribare jog)/i],
    ['budget_simple_wedding', /(বিয়ে|বিয়ের|বিবাহ|wedding|marriage|زواج|عرس|biye)/i, /(অল্প টাকায়|কম টাকায়|কম খরচে|অল্প খরচে|কম বাজেটে|অল্প বাজেটে|সাদামাটা|সাদাসিধে|সাধারণভাবে|সাধারণ বিয়ে|খরচ কমিয়ে|simple wedding|low budget|low.cost|cheap|small budget|on a budget|بتكلفة قليلة|ميزانية قليلة|بسيط|kom khoroch|kom takay)/i],
    ['budget_save_monthly', /(প্রতি মাসে|মাসে মাসে|মাসে কত|মাসিক|monthly|per month|each month|every month|a month|كل شهر|شهريا|شهريًا|mase koto|prothi mase)/i, /(জমা|জমাব|জমালে|সঞ্চয়|সেভ|save|saving|savings|set aside|ادخر|أدخر|توفير|joma)/i],
    ['budget_set', /(বাজেট|বাজেটের|budget|ميزانية|الميزانية)/i, /(ঠিক করে রাখ|ঠিক করব|ঠিক করবো|সেট করব|সেট করবো|বসাব|বসাবো|কোথায় লিখ|কোথায় রাখ|কোথায় দিব|কোথায় দেব|কোথায় সেট|set (a |the |my )?budget|enter (a |the |my )?budget|where (do|can) i (set|put|enter|add)|add (a |the )?budget|أين أضع|حدد|أحدد|kothay set)/i, /(ছাড়িয়ে|ছাড়াল|বেশি হয়ে|over|exceed|তুলনা|compare)/i],
    ['housewarming_gift', /(নতুন বাসা|নতুন বাসায়|নতুন বাড়ি|নতুন বাড়িতে|নতুন ফ্ল্যাট|নতুন ঘর|গৃহপ্রবেশ|বাসায় উঠ|বাড়িতে উঠ|ফ্ল্যাটে উঠ|বাসা বদল|housewarming|house warming|new (home|house|flat|apartment)|moved (in|into)|بيت جديد|منزل جديد|شقة جديدة|notun basa|notun bari)/i, /./],
    ['hajj_return_gift', /((^|[\s,।?])(হজ|হজ্জ|হজ্ব|হজে|হজ্জে|উমরা|উমরাহ|উমরায়)|hajj|umrah|(^|\s)(ال)?(حج|عمرة)(\s|$|ة))/i, /(ফিরে|থেকে এসে|এসে|ফেরার পর|ফিরলে|return|back from|after|coming back|بعد|عودة|عاد|কি দে|কি দিব|উপহার|হাদিয়া|gift|present|هدية|هدايا|ki dibo)/i],
    ['chanda_leftover', /(চাঁদা|চাঁদার|চাদা|তোলা টাকা|উঠানো টাকা|chanda|collection|pool|جمع|المساهمة|التبرع)/i, /(বেঁচে|বেচে|বাড়তি|অতিরিক্ত|উদ্বৃত্ত|বেশি উঠ|বেশি উঠে|leftover|left over|surplus|extra money|excess|money left|remaining money|فائض|متبقي|زائد|beche)/i],
    ['thank_you_message_template', /(ধন্যবাদ|শুকরিয়া|কৃতজ্ঞতা|thank|thanks|شكر|الشكر|dhonnobad)/i, /(কি লিখ|কী লিখ|কি বলে|কী বলে|লিখে দাও|মেসেজ|ম্যাসেজ|বার্তা|টেক্সট|নমুনা|text|message|wording|words|what (to|should i) (write|say)|template|sample|ماذا أكتب|ماذا اكتب|رسالة|نص|ki likhbo)/i, /(কার্ড|card|بطاقة|ছবি|image)/i],
    ['return_suggest_private', /(ফেরত|return|رد|إرجاع|ferot)/i, /(পরামর্শ|সাজেস্ট|suggest)/i, null, /(অন্য কেউ|কেউ দেখ|দেখতে পাবে|গোপন|প্রাইভেট|private|someone see|others see|visible|يرى|خاص|سري)/i],
    ['return_suggest', /(ফেরত|return|رد|إرجاع|ferot)/i, /(অ্যাপ|এপ|app|সাজেস্ট|suggest|পরামর্শ দেয়|পরামর্শ দিবে|বলে দেয়|বলে দিবে|বলে দেবে|recommend|يقترح|اقتراح|التطبيق)/i, /(অন্য কেউ|কেউ দেখ|গোপন|private|someone see|others see)/i],
    ['widget_privacy', /(উইজেট|widget|ويدجت|الأداة)/i, /(টাকা|অঙ্ক|অংক|amount|money|দেখে ফেল|কেউ দেখ|অন্যরা|গোপন|প্রাইভেসি|privacy|private|others|someone|see my|المبلغ|المال|يرى|خصوصية)/i],
    ['mahr_what', /(দেনমোহর|দেন মোহর|মোহরানা|মোহর|কাবিন|mahr|mehr|mohor|denmohor|dower|مهر|المهر)/i, /./]
  ];
  function route(q) {
    const s = String(q);
    for (let i = 0; i < ROUTES.length; i++) {
      const r = ROUTES[i]; if (!r[1].test(s) || !r[2].test(s)) continue;
      if (r[3] && r[3].test(s)) continue; if (r[4] && !r[4].test(s)) continue;
      const e = ENT.find(function (x) { return x.id === r[0] && !x.data; }); if (e) return e;
    }
    return null;
  }
  function ask(q, ctx) {
    const lang = detectLang(q, ctx.appLang);
    let a = fixTypos(analyse(q));
    const res = function (kind, id, body) { return Object.assign({ kind: kind, id: id, lang: lang, chips: [] }, body); };
    const evSlot = findEvent(ctx, a);
    const cur = evSlot || ctx.curEvent();
    const isHowto = !!a.cue.howto;
    const quest = Q_WORD.test(norm(q).replace(/\s+/g, ' ')) || /[?؟]/.test(q);
    const doQ = /(করবো|করব|দিবো|দেবো|দিব|নিবো|নেবো|বানাবো|রাখবো|খুলবো|যাবো|পাবো|লিখবো|তুলবো|সাজাবো|মিলাবো|আনবো|পাঠাবো|বসাবো|দেখাবো|শেয়ার করবো|ধরবো|কিনবো|korbo|dibo|nibo|banabo|rakhbo|khulbo|jabo|pabo|likhbo|tulbo|anbo|pathabo)(\s|$|\?|,)/.test(String(q)) || /(^|\s)(should i|shall i|i want to|i would like|how should|what should|can i|could i)(\s|$)/i.test(q);
    const wantQ = /(চাই|চাইছি|দরকার|want to|would like|أريد|اريد|ابغى|أبغى|chai)(\s|$|\?|,|।)/.test(String(q));
    const capQ = /(পারবে|পারবো|পারি|যায়|যাবে|হবে|থাকবে|দিবে|দেবে|সম্ভব|is it possible|can you|will it|does it|do you)(\s|$|\?|,)/.test(String(q)) && /[?؟]|কি |কী |ki /.test(String(q) + ' ');
    const trouble = /(আসছে না|হচ্ছে না|হয় না|হচ্ছেনা|পারছি না|পাচ্ছি না|কাজ করে না|দেখাচ্ছে না|খুলছে না|বুঝতেছে না|বুঝছে না|not working|doesn.?t|isn.?t|can.?t|won.?t|problem|error|সমস্যা|ভুল দেখা|لا يعمل|مشكلة)/i.test(String(q));
    const advice = /(উচিত|দেওয়া ঠিক|দেয়া ঠিক|দিলে ঠিক|দেওয়া মানানসই|দেওয়া হয়|দেয়া হয়|দিতে হয়|দেওয়া ভালো|দেওয়া যায়|দেই|দেয়\b|দেয়$|দেয় |দেয়\?|নিয়ে যাবো|নিবো|করতে হয়|করা হয়|কমাবো|কমানো|কমিয়ে|should|how much to give|what to give|appropriate|reduce|cut cost|save money|المبلغ المناسب|مناسب كهدية|ماذا أهدي|ماذا اهدي|uchit)/i.test(String(q)) && !/দিয়েছে|পেয়েছি|দিয়েছেন|দিল|উঠেছে|এসেছে|gave|received|got/.test(String(q));
    const cond = /(গেলে|হলে|করলে|দিলে|থাকলে)(\s|$)/.test(String(q)) || /(^|\s)(if|what happens)(\s|$)/i.test(q);
    const generalQ = /(ওঠে|থাকে|লাগে|বোঝায়)(\s|$|\?)/.test(String(q));
    const soft = isHowto || doQ || wantQ || capQ || trouble || advice || cond || generalQ;
    if (isLive(q)) return res('refuse', 'off', { text: T.live[lang] });
    const rtE = route(q);
    if (rtE) return res('kb', rtE.id, { score: 1, routed: true, text: rtE.a[lang], chips: (rtE.chips || []).map(function (c) { return chip(c, lang, (c === 'stats' || c === 'expenses') && cur ? { p: { id: cur.id } } : null); }).filter(Boolean) });

    // math / clearly off-topic
    if (/\d+\s*[+\-*/×÷x]\s*\d+/.test(String(q).replace(/[০-৯]/g, function (d) { return BD.indexOf(d); }).replace(/[٠-٩]/g, function (d) { return AD.indexOf(d); }).toLowerCase().replace(/(\d)\s*x\s*(\d)/, '$1x$2')) && !/টাকা|taka|ريال/.test(q)) return res('refuse', 'off', { text: T.refuse[lang] });

    // action: new entry from a sentence such as "হাসান ৫০০০ টাকা বিকাশ"
    const n0 = norm(q), qq = String(q).toLowerCase();
    const quest0 = Q_WORD.test(norm(q).replace(/\s+/g, ' ')) || /[?؟]/.test(q);
    const v25c = quest0 || soft || /average|গড়|(^|\s)list|items|latest|summary|সারাংশ/i.test(q) || a.con.year || a.con.checklist || a.con.budget || a.con.guestlist || a.con.family || a.con.suggest || a.con.countdown || a.con.profile || a.con.vendor;
    if (!isHowto && !a.off && !v25c && !findRange(n0) && !(findYear(n0) && /সাল|সন|বছর|year|سنة|عام/.test(n0)) && ctx.parseVoice && !(a.cue.howmuch || a.cue.who || a.cue.count || a.cue.top || a.cue.unpaid || a.cue.total)) {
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
    const dataCtx = !soft && a.off < 2;
    const hasData = ctx.S.events.length > 0;
    const person = hasData ? findPerson(ctx, a, evSlot) : null;
    let relKey = window.REL ? REL.find(q) : null; if (relKey === 'otithi' || relKey === 'porichito') relKey = null;
    const method = findMethod(a);
    const amountQ = a.cue.howmuch || a.cue.total || a.cue.give || a.cue.receive;

    if (hasData && !doQ && !wantQ && !a.con.family && /দেওয়া নেওয়া|দেওয়া-নেওয়া|দেয়া নেয়া|give and take|give vs|given vs|received vs|الأخذ والعطاء|deya neya/i.test(String(q)) && /কেমন|কত|how|كيف|كم|koto|kemon/i.test(String(q))) return res('data', 'balance_overall', DATA_H.balance_overall(ctx, {}, lang));
    if (hasData && !isHowto && person && /ফেরত|return|ارد|أرد|ferot|give back/i.test(String(q) + ' ' + norm(q)) && (amountQ || /কত|কতো|how much|كم|koto|উচিত|should/i.test(q))) {
      const sl0 = { ev: cur, evSlot: evSlot, person: person, occ: findOcc(norm(q)) };
      return res('data', 'return_suggest_data', DATA_H.return_suggest_data(ctx, sl0, lang));
    }
    if (hasData && !isHowto && !person && /ফেরত|return|ferot|أرد|ارد/i.test(String(q)) && /(দিইনি|দেইনি|দেই নাই|দিই নাই|দেওয়া হয়নি|দেওয়া হয় নি|দেয়া হয়নি|হয়নি|not returned|haven.?t returned|not .*given back|still owe|لم ارد|لم أرد|ferot dei ni|ferot deini)/i.test(String(q)) && /(কাদের|কারা|কাকে|কে কে|who|whom|list|তালিকা|من |لمن|kader)/i.test(String(q))) {
      return res('data', 'not_returned', DATA_H.not_returned(ctx, { ev: cur, evSlot: evSlot }, lang));
    }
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
        const slots = { ev: cur, evSlot: evSlot, person: person, rel: relKey, method: method, group: findGroup(ctx, a), range: findRange(n0), year: findYear(n0), family: findFamily(ctx, a), occ: findOcc(n0) };
        const D = function (hd) { return res('data', hd, DATA_H[hd](ctx, slots, lang)); };
        const has = function (re) { return re.test(qq) || re.test(n0); };
        const RET = has(/ফেরত|return|ارد|أرد|ferot|give back/);
        if (RET && person && (amountQ || has(/উচিত|should|দেবো|দিবো|দিব|dibo|koto/))) return D('return_suggest_data');
        if (RET && !person && has(/দিইনি|দেইনি|দেই নাই|দিই নাই|দেওয়া হয়নি|দেওয়া হয় নি|হয়নি|not returned|haven.?t returned|not .*given back|still owe|لم ارد|لم أرد|baki|বাকি/)) return D('not_returned');
        if (a.con.year && !isHowto && (has(/সারাংশ|summary|ملخص|sarangsho/) || /(?:^|\s)(19\d\d|20\d\d)(?:\s|$)/.test(n0))) return D('year_summary_data');
        if (has(/দিন বাকি|দিন আছে|days left|days until|days to go|how many days|كم يوم|كم يومًا|din baki/) && !isHowto) return D('countdown');
        if (a.con.checklist && !isHowto && (a.cue.unpaid || has(/বাকি|হয়নি|হয় নি|হয়নাই|করা হয়নি|এখনো|এখনও|অসম্পূর্ণ|pending|left|remaining|not done|undone|unfinished|incomplete|still to do|متبق|لم تنجز|لم يتم|baki|hoyni/))) return D('checklist_pending');
        if (a.con.guestlist && !isHowto && !a.cue.add && (a.cue.count || a.cue.howmuch || has(/কতজন|কয়জন|how many/))) return D('guest_status');
        if (a.con.vendor && !isHowto && (a.cue.unpaid || a.cue.howmuch)) return D('vendor_due_data');
        if (a.con.budget && !isHowto && (a.cue.howmuch || a.cue.unpaid || has(/বাকি|left|over|ছাড়িয়ে|ছাড়াল|متبق|baki/))) return D('budget_status');
        if (a.con.family && !isHowto && !a.cue.add && (quest || has(/হিসাব|balance|দেওয়া নেওয়া|رصيد/))) return D('family_balance_data');
        if (a.con.profile && !isHowto && has(/কয়টা|কয়টি|কোন খাতা|how many|which|كم دفتر|koyta/)) return D('khata_list');
        if (a.con.group && !isHowto && has(/টার্গেট|লক্ষ্য|target|progress|কতদূর|কত উঠ|কত টাকা উঠ|هدف|تقدم/)) return D('chanda_status');
        if (a.con.group && !isHowto && !a.cue.unpaid && has(/দিয়েছে|দিয়েছেন|দিল|দিছে|paid|دفع/) && (a.cue.who || a.cue.list)) return D('chanda_paid');
        if (!isHowto && !person && has(/(আমি|ami).*(দিয়েছি|দিলাম|দিছি|dilam|diyechi)|have i given|did i give|i gave|i have given|total i gave|كم اعطيت|كم أعطيت/) && !has(/কাকে|whom/)) return D('given_total');
        if (!isHowto && !a.con.family && has(/দেওয়া নেওয়া|দেওয়া-নেওয়া|দেয়া নেয়া|give and take|give vs|given vs|received vs|الاخذ والعطاء|الأخذ والعطاء|deya neya/)) return D('balance_overall');
        if (!isHowto && amountQ && !a.con.expense && has(/সব অনুষ্ঠান|সব মিলিয়ে|সব মিলে|সর্বমোট|সব খাতা|across all|all events|every event|overall|grand total|كل المناسبات|sob milie|sorbomot/)) return D('total_all');
        if (!isHowto && has(/তুলনা|compare|বনাম|কোনটায় বেশি|কোনটাতে বেশি|কোনটায় বেশী|কোন অনুষ্ঠানে বেশি|কোন অনুষ্ঠানে সবচেয়ে বেশি|কোন অনুষ্ঠানে বেশী|kon (onushthan|onushthane|onusthane|event|evente)|konta(y|te)? beshi|which event|which occasion|أي مناسبة|مقارنة|قارن|tulona/) && ctx.S.events.length > 1) return D('compare_events');
        if (!isHowto && slots.range && amountQ && !a.con.expense) return D('total_range');
        if (!isHowto && has(/কয়টা অনুষ্ঠান|কয়টি অনুষ্ঠান|কতগুলো অনুষ্ঠান|কোন কোন অনুষ্ঠান|অনুষ্ঠানের তালিকা|how many events|list (my |all )?events|كم مناسبة|koyta onushthan/)) return D('events_list');
        if (!isHowto && has(/কতজন মানুষ|কত জন মানুষ|কতজনের হিসাব|কত জনের হিসাব|how many people|number of people|كم شخص/)) return D('count_people');
        if (!isHowto && !a.cue.add && has(/উপহার সামগ্রী|উপহারের জিনিস|টাকা ছাড়া|টাকা বাদে|নগদ ছাড়া|জিনিসপত্র|কি কি জিনিস|কী কী জিনিস|কোন কোন জিনিস|non.?cash|in kind|besides money|other than money|غير النقد|taka chara|ki ki jinis|কি কি উপহার|কী কী উপহার|gift items|items i|what items|الهدايا العينيه|الهدايا العينية|ki ki gift/)) return D('gift_items');
        if (!isHowto && has(/সবচেয়ে কম|সবচাইতে কম|সর্বনিম্ন|least|smallest|lowest|minimum|اقل|أقل|اصغر|أصغر|sobceye kom|sobcheye kom|sob ceye kom/)) return D('min_gift');
        if (!isHowto && has(/গড়|গড়ে|average|mean|متوسط|gore /)) return D('avg_gift');
        if (!isHowto && !method && has(/কোন মাধ্যমে|কোন পদ্ধতিতে|মাধ্যম অনুযায়ী|পদ্ধতি অনুযায়ী|by method|each method|by payment|حسب الطريق|madhyom onujayi/)) return D('method_breakdown');
        if (!isHowto && has(/কোন সম্পর্ক|সম্পর্ক অনুযায়ী|by relation|which relatives|حسب القرابه|حسب القرابة|somporko onujayi/)) return D('relation_breakdown');
        if (a.con.expense && !isHowto && !a.cue.add && (a.cue.top || has(/কোন খাতে|খাত অনুযায়ী|category|সবচেয়ে বড় খরচ|biggest expense|اكبر مصروف|أكبر مصروف/))) return D('expense_cat');
        if (!isHowto && person && has(/মোবাইল|নম্বর|নাম্বার|ফোন|phone|number|contact|ঠিকানা|address|رقم|عنوان|hatef/)) return D('person_phone');
        if (!isHowto && has(/সর্বশেষ|শেষ এন্ট্রি|শেষে কে|latest|last entr|most recent|last recorded|آخر ادخال|آخر إدخال|shesh entry/)) return D('last_entry');
        if (!isHowto && (has(/জেলা অনুযায়ী|কোন জেলা|থানা অনুযায়ী|by district|from which district|حسب المحافظه/) || (findPlace(ctx, a) && !a.con.phone && !a.off && has(/থেকে|from|কারা|who|জেলা|district|থানা|গ্রাম|من /)))) { const pl = findPlace(ctx, a); if (pl) { slots.place = pl.place; slots.placeName = pl.placeName; } return D('district'); }
        if (a.cue.unpaid && (a.con.group || a.cue.who || a.cue.list || a.cue.give || !a.con.reminder)) return res('data', 'unpaid', ansUnpaid(ctx, findGroup(ctx, a), lang));
        if (a.con.reminder && (a.cue.upcoming || a.cue.list || a.cue.who || a.cue.count || quest)) return res('data', 'reminders', ansReminders(ctx, lang));
        if (person && (amountQ || a.cue.who || quest || has(/হিসাব|হিসেব|record|history|سجل|hisab/))) return res('data', 'person', ansPerson(ctx, person, lang));
        if (relKey && (amountQ || quest || a.cue.list)) return res('data', 'relation', ansRelation(ctx, relKey, evSlot, lang));
        if ((a.con.net || (a.con.expense && (amountQ || a.cue.top))) && !a.cue.add && !a.con.offline && cur) return res('data', 'net', ansNet(ctx, cur, lang));
        if (a.cue.top && (a.cue.who || a.con.gift || a.cue.give || a.con.money || a.con.guest || quest) && cur) return res('data', 'top', ansTop(ctx, cur, lang));
        if ((a.cue.count && (a.con.guest || a.con.entry || a.con.gift)) || (a.con.guest && a.cue.howmuch && !a.con.money)) { if (cur) return res('data', 'guests', ansGuests(ctx, cur, lang)); }
        if (method && amountQ && cur) return res('data', 'method', ansMethod(ctx, cur, method, lang));
        if (cur && (a.cue.total || a.cue.receive || (a.cue.howmuch && (a.con.money || evSlot || a.con.gift || a.con.event))) && !a.con.expense && !a.con.app && !a.con.update && !a.con.notif && !a.con.budget) return res('data', 'total', ansTotal(ctx, cur, lang));
      } else if (amountQ && (a.con.money || a.con.event || a.con.guest || a.cue.total)) {
        return res('data', 'noEvent', { text: T.noEvent[lang], chips: [chip('events', lang)] });
      }
    }

    // knowledge base
    const ranked = retrieve(a).filter(function (r) { return !(ENT[r.i].data && (soft || a.cue.add)); });
    const top = ranked[0]; const e = ENT[top.i];
    const dom = Object.keys(a.con).filter(function (c) { return c !== 'app' || Object.keys(a.con).length === 1; }).length;
    if (a.off && !(top.s >= 0.6 && dom >= 1)) return res('refuse', 'off', { text: T.refuse[lang] });
    const TH = 0.30;
    if (top.s >= TH && (dom >= 1 || top.s >= 0.5) && e.data) {
      if (!hasData || !cur) return res('data', 'noEvent', { text: T.noEvent[lang], chips: [chip('events', lang)] });
      const sl = { ev: cur, evSlot: evSlot, person: person, rel: relKey, method: method, group: findGroup(ctx, a), range: findRange(norm(q)), year: findYear(norm(q)), family: findFamily(ctx, a), occ: findOcc(norm(q)) };
      const pl = findPlace(ctx, a); if (pl) { sl.place = pl.place; sl.placeName = pl.placeName; }
      const out = DATA_H[e.data] ? DATA_H[e.data](ctx, sl, lang) : null;
      if (out) return res('data', e.data, Object.assign({ score: top.s }, out));
    }
    if (top.s >= TH && (dom >= 1 || top.s >= 0.5)) {
      return res('kb', e.id, { score: top.s, text: e.a[lang], chips: (e.chips || []).map(function (c) { return chip(c, lang, c === 'stats' && cur ? { p: { id: cur.id } } : c === 'expenses' && cur ? { p: { id: cur.id } } : null); }).filter(Boolean) });
    }
    if (dom >= 1 && top.s >= 0.16) {
      return res('fallback', 'fallback', { score: top.s, text: T.fallback[lang], chips: ranked.slice(0, 3).map(function (r) { return askChip(ENT[r.i], lang); }) });
    }
    return res('refuse', 'off', { score: top.s, text: T.refuse[lang] });
  }
  function findMethodOnly(name) { return /^(বিকাশ|নগদ|ব্যাংক|ক্যাশ|cash|bkash|bank|nagad)$/i.test(String(name).trim()); }

  const RULE_INTENTS = ['new_entry', 'pdf_make', 'open_reminders', 'open_stats', 'open_expenses', 'open_groups', 'open_settings', 'open_dev', 'open_events', 'noEvent'];
  window.KhataAI = { analyse: function (q) { return fixTypos(analyse(q)); }, ask: ask, norm: norm, stem: stem, size: ENT.length, entries: ENT.map(function (e) { return e.id; }), romanBn: romanBn,
    paraphraseSet: function () { const S = new Set(); ENT.forEach(function (e) { e.qs.forEach(function (q) { S.add(norm(q)); }); }); return S; },
    stats: function () { const kb = ENT.filter(function (e) { return !e.data; }).length, dp = ENT.length - kb; return { kbEntries: kb, dataIntents: dp, ruleIntents: RULE_INTENTS.length, intents: kb + dp + RULE_INTENTS.length, paraphrasesHand: AUG.hand, paraphrasesRomanised: AUG.roman, paraphrasesDialect: AUG.dialect, paraphrasesTotal: AUG.hand + AUG.roman + AUG.dialect, concepts: Object.keys(KB.concepts).length }; } };
})();
