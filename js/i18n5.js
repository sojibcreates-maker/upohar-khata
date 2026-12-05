/* উপহার খাতা v2.3 — print-ready PDF, in-app PDF viewer, crash report strings */
(function () {
  const add = {
    bn: {
      print: 'প্রিন্ট', openExternal: 'অন্য অ্যাপে খুলুন', pvHint: 'পাশে সোয়াইপ করে পাতা বদলান · দুই আঙুলে জুম', pvMissing: 'PDF-এর পাতাগুলো আর নেই — আবার PDF বানান',
      pdfStyle: 'PDF-এর ধরন', ps_print: 'সাদা-কালো (প্রিন্টের জন্য)', ps_color: 'রঙিন',
      signDate: 'তারিখ', signBy: 'হিসাবরক্ষকের স্বাক্ষর',
      crashTitle: 'অ্যাপ আগের বার বন্ধ হয়ে গিয়েছিল', crashHint: 'রিপোর্টটি ডেভেলপারকে পাঠালে সমস্যাটি দ্রুত ঠিক করা যাবে। এতে আপনার হিসাবের কোনো তথ্য নেই।',
      crashShare: 'রিপোর্ট শেয়ার করুন', ok: 'ঠিক আছে', crashRow: 'ক্রাশ রিপোর্ট', crashNone: 'কোনো ক্রাশ রিপোর্ট নেই। অ্যাপ ঠিকঠাক চলছে।',
      crashDelete: 'মুছে ফেলুন', crashDeleted: 'রিপোর্ট মুছে ফেলা হয়েছে', crashDiag: 'সাম্প্রতিক সমস্যা (অ্যাপ বন্ধ হয়নি)'
    },
    en: {
      print: 'Print', openExternal: 'Open in another app', pvHint: 'Swipe for pages · pinch to zoom', pvMissing: 'The PDF pages are gone — make the PDF again',
      pdfStyle: 'PDF style', ps_print: 'Black & white (for printing)', ps_color: 'Colour',
      signDate: 'Date', signBy: 'Accountant’s signature',
      crashTitle: 'The app closed unexpectedly last time', crashHint: 'Sending this report to the developer helps fix it quickly. It contains none of your ledger data.',
      crashShare: 'Share report', ok: 'OK', crashRow: 'Crash report', crashNone: 'No crash report. The app is running fine.',
      crashDelete: 'Delete', crashDeleted: 'Report deleted', crashDiag: 'Recent problems (app did not close)'
    },
    ar: {
      print: 'طباعة', openExternal: 'فتح في تطبيق آخر', pvHint: 'اسحب لتغيير الصفحة · بإصبعين للتكبير', pvMissing: 'صفحات PDF لم تعد موجودة — أنشئ PDF من جديد',
      pdfStyle: 'نمط PDF', ps_print: 'أبيض وأسود (للطباعة)', ps_color: 'ملوّن',
      signDate: 'التاريخ', signBy: 'توقيع المحاسب',
      crashTitle: 'أُغلق التطبيق بشكل غير متوقع في المرة السابقة', crashHint: 'إرسال هذا التقرير إلى المطوّر يساعد على إصلاح المشكلة بسرعة. لا يحتوي على أي من بيانات حساباتك.',
      crashShare: 'مشاركة التقرير', ok: 'حسنًا', crashRow: 'تقرير الأعطال', crashNone: 'لا يوجد تقرير أعطال. التطبيق يعمل جيدًا.',
      crashDelete: 'حذف', crashDeleted: 'تم حذف التقرير', crashDiag: 'مشكلات حديثة (لم يُغلق التطبيق)'
    }
  };
  Object.keys(add).forEach(function (l) { Object.assign(window.I18N[l], add[l]); });
})();
