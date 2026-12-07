/* উপহার খাতা v2.1 — relation (সম্পর্ক) list, labels and fuzzy matching */
(function () {
  'use strict';
  // [key, bn, en, ar, aliases (bn variants / Banglish / English / Arabic)]
  const G = [
    ['family', { bn: 'পরিবার', en: 'Family', ar: 'الأسرة' }, [
      ['baba', 'বাবা', 'Father', 'الأب', 'আব্বা আব্বু পিতা baba abba abbu father dad أبي ابوي والد'],
      ['ma', 'মা', 'Mother', 'الأم', 'আম্মা আম্মু মাতা amma ammu ma mother mom mum أمي والدة'],
      ['bhai', 'ভাই', 'Brother', 'الأخ', 'bhai brother bro أخ اخ'],
      ['bon', 'বোন', 'Sister', 'الأخت', 'bon sister أخت اخت'],
      ['boro_bhai', 'বড় ভাই', 'Elder brother', 'الأخ الأكبر', 'বড়ভাই boro bhai elder brother'],
      ['choto_bhai', 'ছোট ভাই', 'Younger brother', 'الأخ الأصغر', 'ছোটভাই choto bhai younger brother'],
      ['boro_bon', 'বড় বোন', 'Elder sister', 'الأخت الكبرى', 'আপা আপু boro bon apa apu elder sister'],
      ['choto_bon', 'ছোট বোন', 'Younger sister', 'الأخت الصغرى', 'choto bon younger sister'],
      ['chele', 'ছেলে', 'Son', 'الابن', 'chele son ابن'],
      ['meye', 'মেয়ে', 'Daughter', 'الابنة', 'meye daughter ابنة بنت'],
      ['swami', 'স্বামী', 'Husband', 'الزوج', 'জামাই(স্বামী) shami swami husband زوج'],
      ['stri', 'স্ত্রী', 'Wife', 'الزوجة', 'বউ বৌ বিবি bou bou wife زوجة'],
      ['dada', 'দাদা', 'Paternal grandfather', 'الجد لأب', 'dada grandfather grandpa جد'],
      ['dadi', 'দাদি', 'Paternal grandmother', 'الجدة لأب', 'দাদী dadi grandmother grandma جدة'],
      ['nana', 'নানা', 'Maternal grandfather', 'الجد لأم', 'nana'],
      ['nani', 'নানি', 'Maternal grandmother', 'الجدة لأم', 'নানী nani']
    ]],
    ['paternal', { bn: 'চাচা / কাকা দিক', en: "Father's side", ar: 'من جهة الأب' }, [
      ['chacha', 'চাচা', 'Uncle (chacha)', 'العم', 'chacha chachu uncle عم'],
      ['kaka', 'কাকা', 'Uncle (kaka)', 'العم (كاكا)', 'kaka kaku'],
      ['chachi', 'চাচি', 'Aunt (chachi)', 'زوجة العم', 'চাচী chachi'],
      ['kaki', 'কাকি', 'Aunt (kaki)', 'زوجة العم (كاكي)', 'কাকী kaki'],
      ['chachato_bhai', 'চাচাতো ভাই', 'Cousin (chacha’s son)', 'ابن العم', 'chachato bhai'],
      ['chachato_bon', 'চাচাতো বোন', 'Cousin (chacha’s daughter)', 'ابنة العم', 'chachato bon'],
      ['fufu', 'ফুফু', 'Aunt (fufu)', 'العمة', 'ফুপু ফুপি ফুফি fufu fupu fuppi phupu عمة'],
      ['fufa', 'ফুফা', 'Uncle (fufa)', 'زوج العمة', 'ফুপা fufa fupa'],
      ['fufato_bhai', 'ফুফাতো ভাই', 'Cousin (fufu’s son)', 'ابن العمة', 'ফুপাতো ভাই fufato bhai'],
      ['fufato_bon', 'ফুফাতো বোন', 'Cousin (fufu’s daughter)', 'ابنة العمة', 'ফুপাতো বোন fufato bon']
    ]],
    ['maternal', { bn: 'মামা দিক', en: "Mother's side", ar: 'من جهة الأم' }, [
      ['mama', 'মামা', 'Uncle (mama)', 'الخال', 'মামু mama mamu خال'],
      ['mami', 'মামি', 'Aunt (mami)', 'زوجة الخال', 'মামী mami'],
      ['mamato_bhai', 'মামাতো ভাই', 'Cousin (mama’s son)', 'ابن الخال', 'mamato bhai'],
      ['mamato_bon', 'মামাতো বোন', 'Cousin (mama’s daughter)', 'ابنة الخال', 'mamato bon'],
      ['khala', 'খালা', 'Aunt (khala)', 'الخالة', 'খালামণি khala khalamoni خالة'],
      ['khalu', 'খালু', 'Uncle (khalu)', 'زوج الخالة', 'khalu'],
      ['khalato_bhai', 'খালাতো ভাই', 'Cousin (khala’s son)', 'ابن الخالة', 'khalato bhai'],
      ['khalato_bon', 'খালাতো বোন', 'Cousin (khala’s daughter)', 'ابنة الخالة', 'khalato bon']
    ]],
    ['inlaws', { bn: 'শ্বশুরবাড়ি', en: 'In-laws', ar: 'الأصهار' }, [
      ['shoshur', 'শ্বশুর', 'Father-in-law', 'الحمو', 'শশুর shoshur father-in-law حمو'],
      ['shashuri', 'শাশুড়ি', 'Mother-in-law', 'الحماة', 'শাশুরি শাশুড়ী shashuri mother-in-law حماة'],
      ['shala', 'শালা', 'Brother-in-law (wife’s brother)', 'أخو الزوجة', 'shala'],
      ['shali', 'শালী', 'Sister-in-law (wife’s sister)', 'أخت الزوجة', 'শালি shali'],
      ['dulabhai', 'দুলাভাই', 'Brother-in-law (sister’s husband)', 'زوج الأخت', 'দুলা ভাই dulabhai'],
      ['bhabi', 'ভাবি', 'Sister-in-law (brother’s wife)', 'زوجة الأخ', 'ভাবী bhabi vabi'],
      ['debor', 'দেবর', 'Brother-in-law (husband’s brother)', 'أخو الزوج', 'debor'],
      ['nonod', 'ননদ', 'Sister-in-law (husband’s sister)', 'أخت الزوج', 'nonod'],
      ['jamai', 'জামাই', 'Son-in-law', 'زوج الابنة', 'jamai son-in-law صهر'],
      ['bouma', 'বউমা', 'Daughter-in-law', 'زوجة الابن', 'বৌমা bouma daughter-in-law كنة'],
      ['beai', 'বেয়াই', 'Co-father-in-law (beai)', 'النسيب', 'বিয়াই beai biai'],
      ['beain', 'বেয়াইন', 'Co-mother-in-law (beain)', 'النسيبة', 'বিয়াইন beain biain']
    ]],
    ['others', { bn: 'অন্যান্য', en: 'Others', ar: 'آخرون' }, [
      ['cousin', 'কাজিন', 'Cousin', 'قريب (ابن العم/الخال)', 'cousin kajin'],
      ['attiyo', 'আত্মীয়', 'Relative', 'قريب', 'আত্নীয় আত্মীয় সজন attiyo relative relatives اقارب'],
      ['bondhu', 'বন্ধু', 'Friend', 'صديق', 'দোস্ত bondhu friend dost صديق'],
      ['bandhobi', 'বান্ধবী', 'Friend (female)', 'صديقة', 'bandhobi girlfriend'],
      ['babar_bondhu', 'বাবার বন্ধু', "Father's friend", 'صديق الأب', 'babar bondhu'],
      ['mayer_bandhobi', 'মায়ের বান্ধবী', "Mother's friend", 'صديقة الأم', 'mayer bandhobi'],
      ['bhaiyer_bondhu', 'ভাইয়ের বন্ধু', "Brother's friend", 'صديق الأخ', 'bhaiyer bondhu'],
      ['protibeshi', 'প্রতিবেশী', 'Neighbour', 'جار', 'প্রতিবেশি পড়শি protibeshi neighbor neighbour جيران'],
      ['sohokormi', 'সহকর্মী', 'Colleague', 'زميل عمل', 'কলিগ অফিস কলিগ colleague coworker colleagues kolig زميل'],
      ['boss', 'অফিসের বস', 'Boss', 'المدير', 'বস boss manager مدير'],
      ['shikkhok', 'শিক্ষক', 'Teacher', 'معلّم', 'স্যার শিক্ষিকা teacher sir معلم'],
      ['chhatro', 'ছাত্র', 'Student', 'طالب', 'ছাত্রী student'],
      ['gramer', 'গ্রামের মানুষ', 'From the village', 'من أهل القرية', 'গ্রামের লোক gramer villager'],
      ['probashi_bondhu', 'প্রবাসী বন্ধু', 'Friend abroad', 'صديق في الغربة', 'probashi'],
      ['porichito', 'পরিচিত', 'Acquaintance', 'معارف', 'porichito acquaintance'],
      ['otithi', 'অতিথি', 'Guest', 'ضيف', 'মেহমান guest']
    ]]
  ];
  const LIST = []; const BY = {};
  G.forEach(function (g) { g[2].forEach(function (r) { const o = { key: r[0], group: g[0], bn: r[1], en: r[2], ar: r[3], alias: r[4] || '' }; LIST.push(o); BY[o.key] = o; }); });

  function norm(s) {
    return String(s || '').normalize('NFC').toLowerCase()
      .replace(/\u09AF\u09BC/g, '\u09DF').replace(/\u09A1\u09BC/g, '\u09DC').replace(/\u09A2\u09BC/g, '\u09DD')
      .replace(/\u09C0/g, '\u09BF').replace(/\u09C2/g, '\u09C1').replace(/\u09CC/g, '\u09CB').replace(/[\u0981\u200c\u200d]/g, '').replace(/[\u09DC\u09DD]/g, '\u09B0').replace(/[ًٌٍَُِّْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
      .replace(/[’'`.,،؛;:!?()\/\-]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  const FORMS = []; // [normalized form, key] longest first
  LIST.forEach(function (o) {
    const set = {};
    [o.bn, o.en, o.ar, o.key.replace(/_/g, ' ')].forEach(function (f) { set[norm(f)] = 1; });
    o.alias.split(' ').forEach(function (a) { if (a) set[norm(a.replace(/\(.*\)/, ''))] = 1; });
    // multi-word Banglish aliases such as "boro bhai" are kept by joining adjacent alias pairs listed in bn/en
    Object.keys(set).forEach(function (f) { if (f) FORMS.push([f, o.key]); });
  });
  // Banglish two-word forms (e.g. "mamato bhai")
  LIST.forEach(function (o) { if (o.key.indexOf('_') > 0) FORMS.push([o.key.replace(/_/g, ' '), o.key]); });
  FORMS.sort(function (a, b) { return b[0].length - a[0].length; });
  const AMBIG = { 'ভাই': 1, 'বোন': 1, 'bhai': 1, 'bon': 1 }; // short words only when the whole value is that word

  function label(v, lang) { if (!v) return ''; const o = BY[v]; return o ? o[lang || 'bn'] : String(v); }
  // exact match of a whole value to a relation (for migration / custom check)
  function exact(text) {
    const n = norm(text); if (!n) return null;
    for (let i = 0; i < FORMS.length; i++) if (FORMS[i][0] === n) return FORMS[i][1];
    return null;
  }
  // find a relation mentioned inside free text (used by the assistant); handles Bangla plural/possessive endings
  function find(text) {
    const n = ' ' + norm(text) + ' ';
    for (let i = 0; i < FORMS.length; i++) {
      const f = FORMS[i][0]; if (f.length < 2 || AMBIG[f]) continue;
      const re = new RegExp('(^|\\s)' + f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(দের|দেরকে|রা|ের|র|কে|য়|য|েরা|এর|s|দ|ও|ই)?(?=\\s)');
      if (re.test(n)) return FORMS[i][1];
    }
    return null;
  }
  function searchText(v) { if (!v) return ''; const o = BY[v]; return o ? [o.bn, o.en, o.ar, o.alias].join(' ') : String(v); }
  window.REL = { groups: G.map(function (g) { return { key: g[0], label: g[1], items: g[2].map(function (r) { return r[0]; }) }; }), list: LIST, by: BY, label: label, exact: exact, find: find, norm: norm, searchText: searchText };
})();
