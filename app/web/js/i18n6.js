/* উপহার খাতা v2.4 — update strings (bn/en/ar) */
(function () {
  const add = {
    bn: {
      updRow: 'আপডেট', updTitle: 'আপডেট', updCurrent: 'বর্তমান সংস্করণ', updLatest: 'সর্বশেষ সংস্করণ', updCheckNow: 'এখনই চেক করুন',
      updAuto: 'স্বয়ংক্রিয়ভাবে আপডেট চেক', updAutoSub: 'দিনে একবার GitHub-এ নতুন সংস্করণ দেখে — আপনার কোনো তথ্য পাঠানো হয় না',
      updAutoSubDesk: 'চালু করার সময় ও প্রতি ৬ ঘণ্টায় GitHub-এ দেখে, নতুন হলে নিজেই ডাউনলোড করে — আপনার কোনো তথ্য পাঠানো হয় না',
      updChecking: 'চেক করা হচ্ছে…', updUpToDate: 'আপনি সর্বশেষ সংস্করণ ব্যবহার করছেন', updAvailable: 'নতুন আপডেট এসেছে — v{v}',
      updDownload: 'আপডেট ডাউনলোড', updDownloading: 'আপডেট ডাউনলোড হচ্ছে — v{v}', updReady: 'আপডেট রেডি — রিস্টার্ট করুন', updRestart: 'রিস্টার্ট',
      updManual: 'আপডেট ডাউনলোড হয়েছে — ফাইলটি খুলে ইনস্টল করুন', updManualDeb: 'নতুন .deb ডাউনলোড হয়েছে — খুলে ইনস্টল করুন', updOpenFile: 'ফাইল দেখুন',
      updError: 'চেক করা যায়নি — ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন', updLast: 'শেষ চেক: {t}', updNever: 'এখনো চেক করা হয়নি',
      updChangelog: 'কী কী নতুন', updOpenPage: 'রিলিজ পেজ', updLater: 'পরে', updWebNew: 'নতুন ভার্শন এসেছে — রিফ্রেশ করুন', updRefresh: 'রিফ্রেশ',
      updWebSub: 'ওয়েব অ্যাপ নিজেই নতুন ভার্শন খোঁজে; পেলে এখানে জানাবে', updNoNotes: 'বিস্তারিত রিলিজ পেজে দেখুন',
      updFailedReplace: 'নিজে থেকে বসানো যায়নি — নতুন ফাইলটি Downloads/UpoharKhata ফোল্ডারে রাখা আছে', updDl: 'ডাউনলোড হয়েছে'
    },
    en: {
      updRow: 'Updates', updTitle: 'Updates', updCurrent: 'Current version', updLatest: 'Latest version', updCheckNow: 'Check now',
      updAuto: 'Check for updates automatically', updAutoSub: 'Looks for a new version on GitHub once a day — none of your data is sent',
      updAutoSubDesk: 'Looks on GitHub at start and every 6 hours and downloads a new version by itself — none of your data is sent',
      updChecking: 'Checking…', updUpToDate: "You're on the latest version", updAvailable: 'New update available — v{v}',
      updDownload: 'Download update', updDownloading: 'Downloading update — v{v}', updReady: 'Update ready — restart', updRestart: 'Restart',
      updManual: 'Update downloaded — open the file to install it', updManualDeb: 'New .deb downloaded — open it to install', updOpenFile: 'Show file',
      updError: "Couldn't check — check your internet connection and try again", updLast: 'Last check: {t}', updNever: 'Not checked yet',
      updChangelog: "What's new", updOpenPage: 'Release page', updLater: 'Later', updWebNew: 'A new version is here — refresh', updRefresh: 'Refresh',
      updWebSub: 'The web app looks for new versions by itself and tells you here', updNoNotes: 'See the release page for details',
      updFailedReplace: "Couldn't install it automatically — the new file is in Downloads/UpoharKhata", updDl: 'Downloaded'
    },
    ar: {
      updRow: 'التحديثات', updTitle: 'التحديثات', updCurrent: 'الإصدار الحالي', updLatest: 'أحدث إصدار', updCheckNow: 'تحقق الآن',
      updAuto: 'التحقق من التحديثات تلقائيًا', updAutoSub: 'يبحث عن إصدار جديد على GitHub مرة يوميًا — لا تُرسل أي من بياناتك',
      updAutoSubDesk: 'يبحث على GitHub عند التشغيل وكل 6 ساعات وينزّل الإصدار الجديد تلقائيًا — لا تُرسل أي من بياناتك',
      updChecking: 'جارٍ التحقق…', updUpToDate: 'أنت تستخدم أحدث إصدار', updAvailable: 'تحديث جديد متاح — v{v}',
      updDownload: 'تنزيل التحديث', updDownloading: 'جارٍ تنزيل التحديث — v{v}', updReady: 'التحديث جاهز — أعد التشغيل', updRestart: 'إعادة التشغيل',
      updManual: 'تم تنزيل التحديث — افتح الملف لتثبيته', updManualDeb: 'تم تنزيل ملف ‎.deb جديد — افتحه للتثبيت', updOpenFile: 'عرض الملف',
      updError: 'تعذّر التحقق — تأكد من الاتصال بالإنترنت وحاول مجددًا', updLast: 'آخر تحقق: {t}', updNever: 'لم يتم التحقق بعد',
      updChangelog: 'ما الجديد', updOpenPage: 'صفحة الإصدار', updLater: 'لاحقًا', updWebNew: 'إصدار جديد متاح — حدّث الصفحة', updRefresh: 'تحديث',
      updWebSub: 'يبحث تطبيق الويب عن الإصدارات الجديدة بنفسه ويخبرك هنا', updNoNotes: 'التفاصيل في صفحة الإصدار',
      updFailedReplace: 'تعذّر التثبيت تلقائيًا — الملف الجديد في Downloads/UpoharKhata', updDl: 'تم التنزيل'
    }
  };
  Object.keys(add).forEach(function (l) { Object.assign(window.I18N[l], add[l]); });
})();
