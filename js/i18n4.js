/* উপহার খাতা v2.2 — file save / PDF feedback strings */
(function () {
  const add = {
    bn: {
      pdfMaking: 'PDF তৈরি হচ্ছে…', pdfPrep: 'রিপোর্ট সাজানো হচ্ছে', pdfPageOf: 'পৃষ্ঠা {i} / {n} আঁকা হচ্ছে', pdfSaving: 'ফোনে সেভ হচ্ছে…', pdfKeep: 'একটু অপেক্ষা করুন',
      pdfSaved: 'PDF সেভ হয়েছে', fileSaved: 'ফাইল সেভ হয়েছে', imgSavedT: 'ছবি সেভ হয়েছে', savedPath: 'ফোনের ফোল্ডার:',
      pdfPages: '{n} পৃষ্ঠা', open: 'খুলুন', share: 'শেয়ার',
      notPublic: 'ফাইল তৈরি হয়েছে, কিন্তু Download ফোল্ডারে রাখা যায়নি', notPublicImg: 'ছবি তৈরি হয়েছে, কিন্তু গ্যালারিতে রাখা যায়নি',
      notPublicHint: 'নিচের “শেয়ার” দিয়ে Drive/WhatsApp-এ বা অন্য ফোল্ডারে রাখতে পারেন।', permDenied: 'স্টোরেজের অনুমতি দেওয়া হয়নি।',
      pdfFail: 'PDF তৈরি করা যায়নি', saveFail: 'সেভ করা যায়নি', errWhy: 'কারণ',
      e_timeout: 'অনেক সময় লেগেছে, PDF শেষ হয়নি।', e_render: 'রিপোর্টের পাতা আঁকা যায়নি।', e_blank: 'রিপোর্টের পাতা ফাঁকা এসেছে।',
      e_write: 'ফাইল লেখা যায়নি — ফোনে জায়গা কম থাকতে পারে।', e_start: 'PDF শুরু করা যায়নি।', e_decode: 'ছবিটি পড়া যায়নি।', err_other: 'অজানা সমস্যা হয়েছে।',
      printHint: 'বিকল্প: প্রিন্ট অপশন খুলে “Save as PDF / PDF হিসেবে সেভ” বেছে নিন।', printPdf: 'প্রিন্ট দিয়ে PDF সেভ', retry: 'আবার চেষ্টা',
      printFail: 'প্রিন্ট অপশন খোলা যায়নি', noViewer: 'PDF দেখার অ্যাপ নেই', noViewerFile: 'এই ফাইল খোলার অ্যাপ নেই', noViewerHint: 'শেয়ার করে অন্য অ্যাপে (যেমন Drive) খুলতে পারেন।'
    },
    en: {
      pdfMaking: 'Making the PDF…', pdfPrep: 'Laying out the report', pdfPageOf: 'Drawing page {i} of {n}', pdfSaving: 'Saving to your phone…', pdfKeep: 'Please wait a moment',
      pdfSaved: 'PDF saved', fileSaved: 'File saved', imgSavedT: 'Image saved', savedPath: 'Folder on your phone:',
      pdfPages: '{n} pages', open: 'Open', share: 'Share',
      notPublic: 'The file was made but couldn’t be put in Downloads', notPublicImg: 'The image was made but couldn’t be put in the gallery',
      notPublicHint: 'Use “Share” to keep it in Drive, WhatsApp or another folder.', permDenied: 'Storage permission was not given.',
      pdfFail: 'Couldn’t create the PDF', saveFail: 'Couldn’t save', errWhy: 'Reason',
      e_timeout: 'It took too long and didn’t finish.', e_render: 'A report page couldn’t be drawn.', e_blank: 'A report page came out blank.',
      e_write: 'The file couldn’t be written — the phone may be low on space.', e_start: 'The PDF couldn’t be started.', e_decode: 'The image couldn’t be read.', err_other: 'Something went wrong.',
      printHint: 'Alternative: open the print screen and choose “Save as PDF”.', printPdf: 'Save PDF via Print', retry: 'Try again',
      printFail: 'Couldn’t open printing', noViewer: 'No app to view PDFs', noViewerFile: 'No app can open this file', noViewerHint: 'Share it to open it in another app (e.g. Drive).'
    },
    ar: {
      pdfMaking: 'جارٍ إنشاء PDF…', pdfPrep: 'تنسيق التقرير', pdfPageOf: 'رسم الصفحة {i} من {n}', pdfSaving: 'الحفظ على الهاتف…', pdfKeep: 'انتظر قليلًا',
      pdfSaved: 'تم حفظ PDF', fileSaved: 'تم حفظ الملف', imgSavedT: 'تم حفظ الصورة', savedPath: 'المجلد على الهاتف:',
      pdfPages: '{n} صفحات', open: 'فتح', share: 'مشاركة',
      notPublic: 'تم إنشاء الملف لكن تعذّر وضعه في التنزيلات', notPublicImg: 'تم إنشاء الصورة لكن تعذّر وضعها في المعرض',
      notPublicHint: 'استخدم «مشاركة» لحفظه في Drive أو واتساب أو مجلد آخر.', permDenied: 'لم يُمنح إذن التخزين.',
      pdfFail: 'تعذّر إنشاء PDF', saveFail: 'تعذّر الحفظ', errWhy: 'السبب',
      e_timeout: 'استغرق وقتًا طويلًا ولم يكتمل.', e_render: 'تعذّر رسم صفحة من التقرير.', e_blank: 'خرجت صفحة فارغة.',
      e_write: 'تعذّرت كتابة الملف — قد تكون مساحة الهاتف ممتلئة.', e_start: 'تعذّر بدء إنشاء PDF.', e_decode: 'تعذّرت قراءة الصورة.', err_other: 'حدث خطأ.',
      printHint: 'بديل: افتح شاشة الطباعة واختر «حفظ كـ PDF».', printPdf: 'حفظ PDF عبر الطباعة', retry: 'إعادة المحاولة',
      printFail: 'تعذّر فتح الطباعة', noViewer: 'لا يوجد تطبيق لعرض PDF', noViewerFile: 'لا يوجد تطبيق لفتح هذا الملف', noViewerHint: 'شاركه لفتحه في تطبيق آخر (مثل Drive).'
    }
  };
  Object.keys(add).forEach(function (l) { Object.assign(window.I18N[l], add[l]); });
})();
