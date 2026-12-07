# Changelog — উপহার খাতা (Upohar Khata)

All notable changes. Versions follow `MAJOR.MINOR`; release tags are `vX.Y` on [GitHub Releases](https://github.com/sojibcreates-maker/upohar-khata/releases).

## v2.5 — 2026-12-07 · বিয়ের প্ল্যানিং / Wedding planning
- **Guest list & invitations:** invited guests per event with party size, RSVP (coming / maybe / not coming / no reply), card sent, attended, and whether they gave a gift; import from contacts; invitation message and guest list to share (never with amounts).
- **Budget & vendors:** planned vs spent per category, vendors with total, advances/instalments (each payment also recorded as an expense), amount still due, projected balance.
- **Countdown + checklist:** days left on Home; ready-made wedding checklist template; own tasks with due dates.
- **Family-wise balance:** group people into families/households and see received vs given per family.
- **Return-gift suggestion (private):** on a person's page, a rounded amount based on what they gave, adjusted for the occasion.
- **Photo + note** on entries (compressed on the device, included in backups).
- **Hijri and Bangla (Bangabda) dates** next to dates, with a ±2-day Hijri adjustment.
- **Several khatas** (e.g. family and shop), each with its own data, PIN and reminders.
- **Theme colour** (8 accents + custom) and **large text** (1.15× / 1.3×).
- **Year-end summary:** received / given / expenses per year, top events and givers; a shareable image that never shows amounts, plus a private PDF.
- **Excel (.xlsx):** export (entries, summary, expenses, given, guests) and import with automatic column matching, preview and duplicate check.
- **Password-protected backup** (AES-GCM 256, PBKDF2-SHA256) and **automatic backup** (daily/weekly, keep 3–20) to `Download/UpoharKhata/AutoBackup` on Android.
- **Fingerprint / face unlock** (Android 9+, PIN stays as fallback) and a **home-screen widget** (event total, today's gifts, countdown; amounts hidden when the PIN lock is on).
- **Settings reorganised** into collapsible sections with a search box (bn/en/ar keywords).
- **Khata AI:** ~4,500 paraphrases / 397 intents; answers about all new features and the new data (budget, vendors, guests, checklist, families, year); refuses live-information questions (exchange rates, news, weather). Honest score on a fresh held-out set written after tuning: **83.7% in-scope (77/92), 100% off-topic refusals (16/16)**.
- Fixes: phone row layout in the entry sheet; Gregorian/alt-date separator; year summary opens on the current year.
- Android versionCode 7, same signing key (installs over v2.x, data kept).

## v2.4 — 2026-12-05 · আপডেট সিস্টেম / Update system
- **Android:** update check on app start (at most once per 6 h) + a daily background check (JobScheduler, survives reboot). A new release posts one notification per version — *“নতুন আপডেট এসেছে — উপহার খাতা vX”* with release-notes snippet; tapping opens the APK download. In-app banner with **আপডেট ডাউনলোড** and the changelog. Needs the new `INTERNET` permission, used only for this check.
- **Windows / Linux / macOS:** automatic updates. Checks on start and every 6 h, downloads the right file for the OS/architecture in the background (progress banner), verifies its SHA-256 against `SHA256SUMS.txt`, then **আপডেট রেডি — রিস্টার্ট করুন**. AppImage replaces itself (also on quit), the Windows portable exe swaps itself through a helper, macOS replaces the .app bundle and clears quarantine; .deb and read-only locations get the file in `Downloads/UpoharKhata` to open. The updater runs in the main process in its own session limited to GitHub release hosts; the app window stays offline.
- **Web app / PWA:** now hosted on GitHub Pages (https://sojibcreates-maker.github.io/upohar-khata/). A new deploy shows **নতুন ভার্শন এসেছে — রিফ্রেশ করুন**; the new service worker waits until you refresh.
- **Settings → আপডেট:** current/latest version, changelog, **এখনই চেক করুন**, auto-check switch.
- SEO for the web app: title/description (Bangla + English), keywords, canonical, hreflang bn/en/ar (`?lang=en|ar`), Open Graph / Twitter image, JSON-LD, sitemap.xml, robots.txt.
- Open source under the MIT licence. Android versionCode 6, same signing key as v2–v2.3 (installs over them).

## v2.3 — 2026-12-04 · PDF crash fix, in-app PDF viewer, desktop & web apps
- Fixed a crash after creating/opening a PDF on some phones (WebView renderer loss, oversized saved state, FileProvider errors).
- In-app PDF viewer (swipe, pinch zoom, print, share, open in another app); print the saved PDF via the system print dialog.
- Crash report: if the app closed unexpectedly, the next start offers to share a report (no ledger data).
- Print-ready report: A4, 15 mm margins, B/W (default) or colour style, signature block.
- New: **Windows, macOS, Linux** desktop apps (Electron) and an installable offline **web app (PWA)** from the same code.

## v2.2 — 2026-12-04 · PDF download fix
- PDF saving rewritten with public Android APIs only (self-paginating report, page capture → PDF), saved to `Download/UpoharKhata`; clear success/error sheets; “print to PDF” fallback.

## v2.1 — 2026-12-04 · Developer page, relations, Khata AI
- Developer page with support/donate link; share-the-app and feedback.
- Relation picker (66 relations, search, recent, custom) on entries, people, stats, PDF and CSV.
- **খাতা AI**: on-device assistant (bn/en/ar/Banglish) that answers ledger questions and can prefill entries — no network.

## v2.0 — 2026-12-04 · Big update
- Guest mobile number and address; tap to call / WhatsApp.
- Animated onboarding, smoother transitions.
- PDF accounts report; voice entry (Bangla/English/Arabic); return-gift reminders with notifications; charts; per-event expenses and net balance; dark mode; duplicate warning; undo delete; edit history.

## v1.0 — 2026-12-03 · First release
- Offline gift ledger: events, quick entry (cash, bKash, Nagad, bank, gift item), people, group contributions (chanda), thank-you cards (standard, floral, modern), Bangla/English/Arabic with RTL, PIN lock, JSON backup and CSV export.
