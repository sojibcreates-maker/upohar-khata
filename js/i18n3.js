/* উপহার খাতা v2.1 — developer page, relation picker, Khata AI strings */
(function () {
  const add = {
    bn: {
      devTitle: 'ডেভেলপার', aboutDev: 'ডেভেলপার সম্পর্কে', aboutDevSub: 'মোঃ সজীব হোসেন',
      devName: 'মোঃ সজীব হোসেন', devRole: 'অ্যাপ ডেভেলপার ও ক্রিয়েটর', devLoc: 'দোহা, কাতার 🇶🇦', devFrom: 'বাংলাদেশ থেকে 🇧🇩',
      devBio: 'প্রবাসে থেকেও মানুষের দৈনন্দিন সমস্যার সহজ ডিজিটাল সমাধান বানাতে ভালোবাসি। উপহার খাতা তৈরি করেছি যাতে বিয়ে-অনুষ্ঠানের উপহারের হিসাব আর কাগজের খাতায় হারিয়ে না যায়।',
      devLinks: 'খুঁজে পাবেন এখানে', devSupport: 'সাপোর্ট করুন / ডোনেট করুন', devSupportLine: 'অ্যাপটি ভালো লাগলে একটি কফির দাম দিয়ে পাশে থাকুন',
      devContact: 'যোগাযোগ', devAppInfo: 'অ্যাপের তথ্য', devVersion: 'সংস্করণ {v}', devOffline: 'ইন্টারনেট ছাড়াই চলে, আপনার তথ্য শুধু আপনার ফোনে',
      shareApp: 'অ্যাপটি শেয়ার করুন', sendFeedback: 'মতামত পাঠান',
      shareAppText: 'উপহার খাতা — বিয়ে ও অনুষ্ঠানের উপহার, চাঁদা আর খরচের হিসাব রাখার সহজ অফলাইন অ্যাপ। কাগজের খাতার দিন শেষ! 🎁\nডেভেলপার: মোঃ সজীব হোসেন — facebook.com/hossain.sojibs',
      relation: 'সম্পর্ক', relPick: 'সম্পর্ক বেছে নিন', relSearch: 'সম্পর্ক খুঁজুন (যেমন: মামা)', relRecent: 'সম্প্রতি ব্যবহৃত', relCustom: 'অন্যান্য (লিখুন)',
      relCustomPh: 'নিজে লিখুন, যেমন: দূরসম্পর্কের ভাই', relClear: 'সম্পর্ক মুছুন', relNone: 'সম্পর্ক নেই', relCustomTag: 'নিজের লেখা', relNoMatch: 'মিলছে না — “অন্যান্য (লিখুন)” দিয়ে লিখুন',
      byRelation: 'সম্পর্ক অনুযায়ী', relOthers: 'অন্যান্য সম্পর্ক', relAndNote: 'সম্পর্ক / নোট',
      aiName: 'খাতা AI', aiSub: 'শুধু উপহার খাতা নিয়ে সাহায্য করি · অফলাইন', aiHello: 'আসসালামু আলাইকুম! আমি খাতা AI। উপহার খাতা অ্যাপ কীভাবে চালাবেন বা আপনার হিসাব নিয়ে প্রশ্ন করুন — যেমন “রাকিবের বিয়েতে মোট কত টাকা?”',
      aiPh: 'প্রশ্ন লিখুন…', aiSettingsRow: 'খাতা AI — প্রশ্ন করুন', aiTry: 'যা জিজ্ঞেস করতে পারেন', aiListening: 'শুনছি…', aiOffline: 'অফলাইন · তথ্য ফোনেই থাকে'
    },
    en: {
      devTitle: 'Developer', aboutDev: 'About the developer', aboutDevSub: 'Md Sojib Hossain',
      devName: 'Md Sojib Hossain', devRole: 'App developer & creator', devLoc: 'Doha, Qatar 🇶🇦', devFrom: 'From Bangladesh 🇧🇩',
      devBio: 'Even while living abroad, I love building simple digital solutions for people’s everyday problems. I made Upohar Khata so that the gift records of weddings and celebrations never get lost in a paper notebook again.',
      devLinks: 'Find me here', devSupport: 'Support / Donate', devSupportLine: 'If you like the app, stand by me with the price of a coffee',
      devContact: 'Contact', devAppInfo: 'App info', devVersion: 'Version {v}', devOffline: 'Works without internet — your data stays only on your phone',
      shareApp: 'Share the app', sendFeedback: 'Send feedback',
      shareAppText: 'Upohar Khata — a simple offline app to keep track of wedding & event gifts, contributions and expenses. No more paper notebooks! 🎁\nDeveloper: Md Sojib Hossain — facebook.com/hossain.sojibs',
      relation: 'Relation', relPick: 'Choose relation', relSearch: 'Search relation (e.g. uncle)', relRecent: 'Recently used', relCustom: 'Other (type it)',
      relCustomPh: 'Type your own, e.g. distant cousin', relClear: 'Clear relation', relNone: 'No relation', relCustomTag: 'Custom', relNoMatch: 'No match — use “Other (type it)”',
      byRelation: 'By relation', relOthers: 'Other relations', relAndNote: 'Relation / note',
      aiName: 'Khata AI', aiSub: 'Helps only with Upohar Khata · offline', aiHello: 'Hi! I’m Khata AI. Ask me how to use Upohar Khata or about your own records — e.g. “How much did I get in total?”',
      aiPh: 'Type a question…', aiSettingsRow: 'Khata AI — ask a question', aiTry: 'Things you can ask', aiListening: 'Listening…', aiOffline: 'Offline · data stays on your phone'
    },
    ar: {
      devTitle: 'المطوّر', aboutDev: 'عن المطوّر', aboutDevSub: 'محمد سجيب حسين',
      devName: 'محمد سجيب حسين', devRole: 'مطوّر تطبيقات', devLoc: 'الدوحة، قطر 🇶🇦', devFrom: 'من بنغلاديش 🇧🇩',
      devBio: 'حتى وأنا في الغربة، أحب أن أصنع حلولًا رقمية بسيطة لمشكلات الناس اليومية. صنعت «دفتر الهدايا» حتى لا يضيع حساب هدايا الأعراس والمناسبات في دفاتر الورق بعد اليوم.',
      devLinks: 'تجدني هنا', devSupport: 'ادعمني / تبرّع', devSupportLine: 'إن أعجبك التطبيق، كن بجانبي بثمن فنجان قهوة',
      devContact: 'تواصل', devAppInfo: 'معلومات التطبيق', devVersion: 'الإصدار {v}', devOffline: 'يعمل بدون إنترنت، وبياناتك على هاتفك فقط',
      shareApp: 'شارك التطبيق', sendFeedback: 'أرسل ملاحظاتك',
      shareAppText: 'دفتر الهدايا — تطبيق بسيط بلا إنترنت لتسجيل هدايا الأعراس والمناسبات والمساهمات والمصاريف. وداعًا للدفاتر الورقية! 🎁\nالمطوّر: محمد سجيب حسين — facebook.com/hossain.sojibs',
      relation: 'القرابة', relPick: 'اختر القرابة', relSearch: 'ابحث عن القرابة (مثال: خال)', relRecent: 'المستخدمة مؤخرًا', relCustom: 'أخرى (اكتبها)',
      relCustomPh: 'اكتبها بنفسك، مثال: قريب بعيد', relClear: 'مسح القرابة', relNone: 'بدون قرابة', relCustomTag: 'مخصّص', relNoMatch: 'لا يوجد تطابق — استخدم «أخرى (اكتبها)»',
      byRelation: 'حسب القرابة', relOthers: 'قرابات أخرى', relAndNote: 'القرابة / ملاحظة',
      aiName: 'مساعد الدفتر', aiSub: 'أساعد في دفتر الهدايا فقط · بلا إنترنت', aiHello: 'مرحبًا! أنا مساعد الدفتر. اسألني عن طريقة استخدام التطبيق أو عن سجلاتك — مثل «كم المجموع في المناسبة؟»',
      aiPh: 'اكتب سؤالك…', aiSettingsRow: 'مساعد الدفتر — اسأل', aiTry: 'يمكنك أن تسأل', aiListening: 'أستمع…', aiOffline: 'بلا إنترنت · بياناتك على هاتفك'
    }
  };
  Object.keys(add).forEach(function (l) { Object.assign(window.I18N[l], add[l]); });
  // note field is now only a note (relation has its own picker)
  Object.assign(window.I18N.bn, { relationNote: 'নোট', notePh: 'যেমন: বাড্ডা থেকে এসেছেন' });
  Object.assign(window.I18N.en, { relationNote: 'Note', notePh: 'e.g. came from Badda' });
  Object.assign(window.I18N.ar, { relationNote: 'ملاحظة', notePh: 'مثال: جاء من بادا' });
})();
