## উপহার খাতা v2.4 — আপডেট সিস্টেম 🎉

এখন থেকে নতুন সংস্করণ এলে অ্যাপ নিজেই জানাবে।

### নতুন
- **Android:** নতুন রিলিজ এলে নোটিফিকেশন — *“নতুন আপডেট এসেছে — উপহার খাতা vX”*; ট্যাপ করলেই APK ডাউনলোড। অ্যাপের ভিতরে ব্যানার, কী কী নতুন তার তালিকা। দিনে একবার ব্যাকগ্রাউন্ডে ও অ্যাপ চালুর সময় চেক (৬ ঘণ্টায় সর্বোচ্চ একবার)।
- **Windows, Linux, macOS:** আপডেট নিজেই ব্যাকগ্রাউন্ডে ডাউনলোড হয়, SHA-256 দিয়ে যাচাই হয়, তারপর **“আপডেট রেডি — রিস্টার্ট করুন”**।
- **ওয়েব অ্যাপ:** এখন GitHub Pages-এ — https://sojibcreates-maker.github.io/upohar-khata/ — নতুন ভার্শন এলে “রিফ্রেশ করুন” দেখাবে।
- **সেটিংস → আপডেট:** বর্তমান সংস্করণ, “এখনই চেক করুন”, স্বয়ংক্রিয় চেক চালু/বন্ধ।
- অ্যাপটি এখন **ওপেন-সোর্স** (MIT)।

### গোপনীয়তা
আপনার খাতার তথ্য আগের মতোই শুধু আপনার ডিভাইসে। একমাত্র নেটওয়ার্ক ব্যবহার — GitHub থেকে নতুন সংস্করণের তথ্য পড়া ও ফাইল ডাউনলোড। কোনো ব্যক্তিগত তথ্য পাঠানো হয় না। Android অ্যাপে এজন্য `INTERNET` অনুমতি যোগ হয়েছে।

### ডাউনলোড
| প্ল্যাটফর্ম | ফাইল |
|---|---|
| Android 7.0+ | `UpoharKhata-2.4.apk` (v2.x-এর উপর সরাসরি ইনস্টল হয়, ডেটা থাকে) |
| Windows 10/11 x64 | `UpoharKhata-2.4-Windows-x64.exe` (পোর্টেবল) · `UpoharKhata-2.4-Windows-x64.zip` |
| macOS 13+ | `UpoharKhata-2.4-macOS-arm64.zip` (Apple Silicon) · `UpoharKhata-2.4-macOS-x64.zip` (Intel) |
| Linux | `UpoharKhata-2.4-Linux-x64.AppImage` / `.deb` · `UpoharKhata-2.4-Linux-arm64.AppImage` / `.deb` |
| Web | `UpoharKhata-2.4-WebApp.zip` বা সরাসরি https://sojibcreates-maker.github.io/upohar-khata/ |

যাচাই: `SHA256SUMS.txt`

**প্রথমবার চালাতে:** Windows-এ SmartScreen → *More info → Run anyway* · macOS-এ right-click → *Open* · Linux AppImage: `chmod +x` · Android: “Install unknown apps” অনুমতি দিন।

---

### English
**Update system.** Android shows a notification when a new version is released (tap → APK download) plus an in-app banner with the changelog; desktop builds download updates automatically, verify SHA-256 and install on restart (AppImage, Windows portable, macOS .app; .deb opens the downloaded package); the web app (now on GitHub Pages) offers “refresh” when a new deploy is live. Settings → Updates: current version, check now, auto-check toggle. Your ledger never leaves your device — the only network use is reading GitHub Releases. Now open source under MIT.
