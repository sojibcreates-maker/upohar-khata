# উপহার খাতা (Upohar Khata) — build notes (current: v2.4, see the v2.4 section at the end)

Offline gift ledger: web app (HTML/CSS/JS) inside a Java WebView wrapper. versionCode 5, versionName 2.3 (signed with the same key as v2–v2.2, cert SHA-256 `887285751f04df145bf9242bc625d9caf0de2a090b0326f0432180b0d2d6672c` → installs over it, data kept). APK: `../UpoharKhata_v2.3.apk`.

## Layout
- `web/` — the whole app. Open `web/index.html` in any browser.
  - `js/i18n.js` + `js/i18n2.js` (v2 strings, bn/en/ar), `js/icons.js`, `js/art.js` (animated onboarding SVGs),
    `js/charts.js` (pure-SVG animated donut/bars/timeline/sparkline), `js/voice.js` (spoken-entry parser),
    `js/report.js` (print-styled HTML for the PDF report), `js/card.js` (thank-you card canvas — never draws an amount), `js/app.js` (views, state, actions).
  - `fonts/` — **Tiro Bangla** Regular + Italic (OFL, from github.com/google/fonts `ofl/tirobangla`, licence in `fonts/OFL.txt`) is the only Bangla font;
    Poppins (Latin) and Noto Naskh Arabic kept. Noto Sans Bengali removed.
- `android/` — Java WebView wrapper (com.upohar.khata, minSdk 24, targetSdk 34, AGP 8.3.2, Gradle 8.7 wrapper).
- `test/` — Playwright scripts: `shots_v2.py` (all v2 screens, bn/en/ar/dark, overflow + JS-error checks), `pdf.py` (builds the report HTML and renders it with headless Chromium `page.pdf()` → `test/out/`), `extra_v2.py` (v1→v2 data migration, reduced motion, phone parser), `smoke.py`. Old v1 scripts: `shots.py`, `extra.py`.
- `screenshots/v2_*.png` — v2 screenshots (390×844 @2x).

## Build
1. `rm -rf android/app/src/main/assets/web && cp -r web android/app/src/main/assets/web`
2. `cd android && ./gradlew assembleDebug` → `app/build/outputs/apk/debug/app-debug.apk`
- Sandbox is aarch64: aapt2 is the static arm64 build from lzhiyong/android-sdk-tools 34.0.3, set via `android.aapt2FromMavenOverride` in `gradle.properties`. On a normal x86 machine delete that line.
- Toolchain paths used here: JDK 17 at `~/jdk-17.0.21.1+2`, SDK at `~/android` (platform 34, build-tools 34.0.0; see `local.properties`).
- **Signing:** v2 is signed with the fixed key in `android/keystore/upohar-debug.keystore` (store/key password `android`, alias `androiddebugkey`), wired in `app/build.gradle`. Keep this file: future versions signed with it install over v2. (v1 was signed with a different, now-lost debug key, so v1 → v2 needs uninstall + backup restore.)

## Data model (localStorage `upohar_khata_v1`, `v:1`, `schema:2`; v1 backups import fine)
- entry: `{id, eventId, name, phone, addr:{area, thana, district}, note, method, amount, item, date, created, updated?, edits?:[ts]}`
- `expenses: [{id, eventId, category(venue|food|decor|dress|photo|transport|other), amount, note, date}]`
- `reminders: [{id, name, entryId?, date, time, note, done}]`
- `settings.theme`: `system | light | dark`

## JS ↔ native bridge (`window.Android`)
v1: `shareImage(b64png, text)`, `saveImage(b64png)`, `saveFile(name, mime, text)`, `shareText(name, mime, text)`, `shareMessage(text)`, `toast(msg)`.
v2:
- `pickContact()` → ACTION_PICK on `ContactsContract.CommonDataKinds.Phone.CONTENT_URI` (no READ_CONTACTS needed) → `window.onNativeContact({name, phone})`.
- `startVoice(langTag)` → `RecognizerIntent.ACTION_RECOGNIZE_SPEECH` (bn-BD / en-US / ar-QA, no RECORD_AUDIO needed) → `window.onNativeVoice([alternatives])` or `null`.
- PDF / file saving: see **v2.2** below (`savePdf`, `printPdf`, `saveFile`, `saveImage`, `openSaved`, `shareSaved`).
- `syncReminders(json)` — `[{id, at(ms), title, body}]`; `ReminderStore` saves to SharedPreferences and arms `AlarmManager.setAndAllowWhileIdle`; `ReminderReceiver` posts on channel `return_gift_reminders`; `BootReceiver` re-arms on BOOT_COMPLETED / MY_PACKAGE_REPLACED. Tapping a notification opens the Reminders screen (`window.__openReminders`).
- `requestNotifPermission()` (POST_NOTIFICATIONS on Android 13+), `isSystemDark()`, `setBars(colorHex, lightBg)`, `openUrl(url)` (`tel:` → dialer, `https://wa.me/<intl>` → WhatsApp).
Browser fallbacks: Contact Picker API if present, Web Speech API if present (else type the sentence), PDF via hidden iframe + `print()`.

## v2 features
Guest mobile (BD 01x/+880, Qatar, UAE, KSA, Oman, Bahrain, Kuwait recognised; anything else allowed) + address (village/area, upazila/thana, district) in quick entry/edit, entry detail, person page (tap to call / WhatsApp), search, CSV, backup, PDF · animated onboarding (gift lid + coins/hearts, notebook→phone with voice mic, card flying to WhatsApp/Messenger/imo, collection + charts + PDF), parallax swipe, staggered text, autoplay progress dots, drifting florals, `prefers-reduced-motion` respected · push/pop screen transitions + list stagger · PDF accounts report (header, summary, gifts vs expenses, by-method table, gift items, expenses, full entry table, page x / y + generated date footer via CSS `@page` margin boxes; bn/en/ar, Arabic RTL) from the event sheet, stats screen, home quick action and Settings → Reports · Bangla/English/Arabic voice entry with confirm-before-save · return-gift reminders (upcoming/overdue/done, native notifications) · stats charts (donut by method, bars by amount range, cumulative timeline, home sparkline) · per-event expenses and net balance · dark mode (system/light/dark) · duplicate-name warning, undo after delete (snackbar), edit history timestamps.
Not added on purpose: guest QR self-entry / any network feature; home-screen widget.

## v2.1 (versionCode 3)
- **Developer page** (`VIEWS.dev`, Settings → About → “ডেভেলপার সম্পর্কে” row with avatar): photo `web/img/dev.webp` (512×512 square crop of `dev_photo.png`, WebP q95, ~38 KB) in a rose gradient ring with animated glow + scale-in, name/role/location, bio, rose “সাপোর্ট করুন / ডোনেট করুন” button (supportkori.com/sojib), link cards (Facebook hossain.sojibs, GitHub sojibcreates-maker, Support, Email mailto), app-info card (v2.1, offline line, “অ্যাপটি শেয়ার করুন” via `shareMessage`, “মতামত পাঠান” mailto with subject “উপহার খাতা – মতামত”), footer “Made with ❤ in Doha by Sojib”. No phone number / workplace. Strings in `js/i18n3.js` (bn/en/ar).
- **Links leave the app:** `MainActivity.externalIntent(url)` — `tel:` → ACTION_DIAL, `mailto:` → ACTION_SENDTO, everything else ACTION_VIEW + CATEGORY_BROWSABLE + NEW_TASK (Facebook URL opens the Facebook app if installed). Used by both `openUrl()` and `shouldOverrideUrlLoading`. Browser fallback `window.open`.
- **Relation (সম্পর্ক) picker** — `js/rel.js` (66 relations in 5 groups: পরিবার, চাচা/কাকা দিক, মামা দিক, শ্বশুরবাড়ি, অন্যান্য; bn/en/ar labels + Banglish/variant aliases). Entry field `rel` (relation key, or free text for custom). Bottom sheet: search, recently used (`settings.recentRels`, falls back to the latest entries), grouped chips, “অন্যান্য (লিখুন)” custom text, clear. Shown as a chip on entry rows, entry sheet and person page; searchable in All entries / People (any language or alias); “সম্পর্ক অনুযায়ী” card on Stats; PDF column “সম্পর্ক / নোট”; CSV has separate Relation + Note columns. Voice entry puts a spoken relation into `rel`.
  - Migration: a v2 `note` that is exactly a known relation (e.g. “খালা”) becomes `rel` and the note is cleared; any other note stays a note (rel = ''). The note field is now labelled “নোট”.
- **খাতা AI** (`js/ai_kb.js` knowledge base, `js/ai.js` engine, `VIEWS.ai`): fully on-device, no network. 124 Q&A entries with bn/en/ar/Banglish paraphrases and answers in bn/en/ar; Bangla/Arabic normalisation (ী/ি, ূ/ু, ৌ/ো, ড়/র, শ/ষ/স, ণ/ন, hasanta, য়; Arabic hamza/ta-marbuta/tashkeel) + light suffix stemming; concept (synonym) tokens; Levenshtein typo fix; word TF-IDF cosine (0.62) + char-trigram TF-IDF cosine (0.38); threshold 0.30 with a domain concept (0.5 without); low confidence → polite reply + 3 suggested questions; off-topic word/phrase list → one-line refusal.
  - Data answers from the local ledger (intent + slots: event, person — incl. Latin spelling of Bangla names, relation, method, group): event total, guest count, a person’s gifts and what I gave them, top givers/biggest gift, total by method, total by relation, unpaid group members, open reminders, net after expenses. Numerals follow the answer language (bn/ar/en). Answer language = script of the question (Banglish → Bangla).
  - Actions as chips: “এন্ট্রিতে বসান” (sentence like “হাসান ৫০০০ টাকা বিকাশ” parsed with `parseVoice`, opens Quick entry prefilled incl. relation), “PDF বানান”, open screens (stats, expenses, reminders, groups, settings, developer, links).
  - UI: fixed header, rose user bubbles, typing dots, suggestion chips, mic (native `startVoice` → `onNativeVoice`, Web Speech fallback), Arabic RTL bubbles. Entry points: floating “✦ AI” button on Home, first row in Settings.
  - Tests: `test/ai_cases.py` (123 in-scope bn/en/ar/Banglish incl. data + action questions, 22 off-topic; plus a 30+5 held-out set), runners `test/ai_test.py` and `test/ai_heldout.py` (results in `test/out/ai_results.json`). Result at build: in-scope 123/123 (100%), off-topic refused 22/22 (100%); held-out 25/30 (83.3%) on first run, 27/30 (90%) and 5/5 refusals after generic fixes (synonyms, Arabic verb forms, phonetic name match).
- `test/shots_v21.py` — v2.1 screenshots (`screenshots/v21_*.png`) + overflow/JS-error sweep of all main screens in bn light, bn dark and ar.

### Toolchain on this sandbox (home dir is wiped between sessions)
JDK: `/workspace/work/sdk/jdk` (symlinked to `~/jdk-17.0.21.1+2`); SDK rebuilt in `~/android` from `/workspace/work/sdk/{bt,pf}` (build-tools 34.0.0, platform 34) + static arm64 `aapt2`/`aapt`/`zipalign` from lzhiyong/android-sdk-tools 34.0.3; Gradle 8.7 unzipped to `~/gradle-8.7` (`gradle --no-daemon assembleDebug`). Copying the SDK out of /workspace is slow (many small files): only `android.jar` etc. are needed, `data/res` can be skipped; static arm64 `aapt2` zip was in `/tmp/android-sdk-tools-static-aarch64.zip`. Long gradle runs can be started with `setsid nohup ... &`. Headless Chromium for tests: `PLAYWRIGHT_BROWSERS_PATH=/workspace/work/pw`, `LD_LIBRARY_PATH=/workspace/work/libs/root/usr/lib/aarch64-linux-gnu`, playwright 1.49.0.

## v2.2 (versionCode 4) — PDF download fix
**Bug (real phone):** tapping PDF showed the toast and then nothing — no file, no dialog.
**Root cause (v2.1 code):**
1. `renderPdf()` built a WebView that was never attached to a window and scheduled the PDF write with `view.postDelayed(...)`. On a detached view that runnable goes into the view's private run-queue, which only runs on attach → `writePdf()` never ran, so JS was never called back. This alone explains "nothing happens".
2. Even if it had run: `android.print.PdfPrinter` subclassed `PrintDocumentAdapter.LayoutResultCallback/WriteResultCallback`, whose constructors are package-private/@hide. An app class in a fake `android.print` package is in a different runtime package (other class loader) → `IllegalAccessError` / hidden-API block on modern Android.
3. Failures were swallowed (`catch (Exception ignored)`), the JS was told nothing, `saved` was silently false on Android 7–9 without permission, and `saveFile()` on 7–9 silently turned into a share sheet.
**Fix (public APIs only):**
- `js/report.js` — the report HTML now paginates itself: content is laid out into fixed A4 `.page` boxes (210×297 mm = 793.7×1122.5 CSS px) with a running header (pages 2+), footer (generated date + “পৃষ্ঠা x / y” in bn/ar digits), table headers repeated, rows never split, headings kept with the next block, the two-column block unwrapped if too tall. Waits for `document.fonts.load()` of Tiro Bangla / Poppins / Noto Naskh Arabic + `document.fonts.ready` (6 s cap), then calls `PdfHost.ready(n)`. `window.__showPage(i)` shows one page (−1 = all). Also used for browser print and the print fallback (`@page{size:A4;margin:0}`).
- `MainActivity.startPdf()` — hidden WebView **attached** to `android.R.id.content` at index 0 (behind the app WebView, exact size 793.7·density × 1122.5·density px), JS on, `PdfHost` JS interface. For each page: `__showPage(i)` → `postVisualStateCallback` (1.5 s backstop) → `View.draw()` into a 1240×1754 bitmap (150 dpi) → JPEG q82 → `JpegPdfWriter` (new, pure java.io PDF 1.4 writer, one DCT image per A4 page, streamed — one bitmap in memory). Blank-page check retries once with `LAYER_TYPE_SOFTWARE`. 60 s native watchdog, 90 s JS watchdog. All timers use a main-looper `Handler` (never `View.post` on an unattached view).
  - Chosen over `android.graphics.pdf.PdfDocument` because PdfDocument re-encodes bitmaps losslessly (bigger files) and keeps every page in memory until `writeTo`; the JPEG writer gives ~150 KB/page and is JVM-testable. Trade-off: PDF text is an image (not selectable).
- Saving (PDF, JSON backup, CSV, thank-you card PNG — one code path `saveAndReport/publish`): file is always written to `cache/shared/` first (FileProvider), then API 29+ → `MediaStore.Downloads` (`Download/UpoharKhata`, card → `MediaStore.Images`, `Pictures/UpoharKhata`) with `IS_PENDING`, real display name read back (MediaStore renames clashes); API 24–28 → `Environment.getExternalStoragePublicDirectory(...)/UpoharKhata` after a `WRITE_EXTERNAL_STORAGE` runtime request (maxSdkVersion 28), unique “name (1).ext”, `MediaScannerConnection.scanFile`.
- PDF name: `<event>_হিসাব_<yyyyMMdd_HHmm>.pdf` (illegal chars → `_`, sanitised again natively).
- JS callbacks: `onNativePdfProgress({stage:layout|page|save, page, pages})`, `onNativePdf({ok, id, name, path, saved, pages, size, code, error})`, `onNativeSaved({...same, kind:file|image})`, `onNativeOpenFail({id, reason:noviewer|missing, kind})`, `onNativePrint({ok})`. Error codes: timeout, render, blank, write, start, decode, perm, save.
- UI (`js/app.js`, strings `js/i18n4.js`, CSS at end of `app.css`): spinner sheet “PDF তৈরি হচ্ছে…” + “পৃষ্ঠা x / y আঁকা হচ্ছে”; success sheet with the folder path + খুলুন / শেয়ার; “saved only in app” sheet (permission denied / MediaStore failed) with খুলুন / শেয়ার; error sheet with a Bangla reason + **“প্রিন্ট দিয়ে PDF সেভ”** (public `PrintManager.print(job, webView.createPrintDocumentAdapter(job), A4)`) + “আবার চেষ্টা”; no PDF viewer → toast “PDF দেখার অ্যাপ নেই” + share offer. Open = `ACTION_VIEW` (FileProvider content Uri, `FLAG_GRANT_READ_URI_PERMISSION`, chooser, checked with `queryIntentActivities`; `<queries>` for pdf, text/*, json, image/*); Share = `ACTION_SEND`.
- Removed `android/print/PdfPrinter.java`. Cache files older than 3 days are pruned at start.
- Tests: `test/pdf_v22.py` (paginator, bn + ar, 57 entries: page heights, overflow, cut rows, every row once, per-page screenshots `test/out/pdf_v22_<lang>_p<n>.png`, Chromium PDF `test/out/report_v22_<lang>.pdf`); `test/ui_v22.py` (mock bridge, sheets → `screenshots/v22_*.png`); `test/jvm/JpegPdfWriterTest.java` (plain JVM: `javac -d /tmp/jc android/app/src/main/java/com/upohar/khata/JpegPdfWriter.java test/jvm/JpegPdfWriterTest.java && java -cp /tmp/jc JpegPdfWriterTest out.pdf p1.jpg ...`).
- Not device-tested: no KVM in the sandbox, so no emulator; the native capture path is reviewed, not run.

## v2.3 (versionCode 5) — PDF-open crash fix, in-app PDF viewer, crash report, print-ready PDF
Full root-cause analysis: **`ROOT_CAUSE_v2.3.md`** (each crash-capable v2.2 line and its fix). Summary:
- **Crash fixes (MainActivity):** `onRenderProcessGone` on every WebView (main → rebuilt, PDF → job fails with a sheet, print → dropped); no `WebView.saveState` in the instance-state Bundle (TransactionTooLargeException in onStop when the PDF viewer app opened); `FileProvider.getUriForFile` never throws (`providerUri()`), `cacheDir()` never falls back outside `cache/shared/`; every `@JavascriptInterface` body in `try/catch(Throwable)`, all UI work through `onUi()` (main thread, catches + logs); MediaStore copy on a background executor (`bg()`); `onDestroy` cancels the job and destroys WebViews; saved files are also registered in SharedPreferences `saved_files` (খুলুন/শেয়ার still work after the process was killed); `ConcurrentHashMap` for the registry.
- **PDF render:** hidden WebView is exactly the page bitmap (**1654×2339 px = A4 @ 200 dpi**, JPEG q90) whatever the density; the report is scaled with `<style>html{zoom:Z}</style>` injected *before* layout (Z = (1654/density)/793.7), draw 1:1. OutOfMemoryError → automatic retry at 150 dpi (1240×1754, q85). Native watchdog 30 s per page, JS watchdog re-armed on every progress event. Page JPEGs also kept in `cache/shared/pv_<id>/p<N>.jpg` for the in-app viewer (pruned with the cache after 3 days).
- **In-app PDF viewer** (`openPdfViewer` in `js/app.js`, CSS `.pv*`): PDF success sheet → **খুলুন** opens it (never depends on another app). Swipe pages, pinch 1–5×, double-tap zoom, ‹ ›, page x / y, Back closes. Buttons **অন্য অ্যাপে খুলুন** (FileProvider chooser), **প্রিন্ট**, **শেয়ার**. Bridge: `pdfPages(id)` → `{ok,name,pages:[file:///…jpg]}`, `pdfPageData(id,i)` → data URL fallback when file:// images are blocked; pages missing → external viewer.
- **Print:** **প্রিন্ট** on the success sheet and the viewer → `printSaved(id)` → `PrintManager.print(…, new PdfFilePrintAdapter(pdf), ISO_A4 portrait)` (public `PrintDocumentAdapter`, CONTENT_TYPE_DOCUMENT, onWrite copies the file); falls back to `printPdf()` (WebView print adapter of the report HTML), which the error sheet still offers.
- **Crash report:** `App` (Application) → `CrashLog.install`: uncaught exception → `filesDir/crash_log.txt` (app version/code, Android/API, device, time, thread, stack), then the previous handler closes the app. Next launch: sheet “অ্যাপ আগের বার বন্ধ হয়ে গিয়েছিল” → **রিপোর্ট শেয়ার করুন** (`shareText` .txt) / **ঠিক আছে** (log moved to `crash_log_last.txt`). Settings → About → **ক্রাশ রিপোর্ট** shows last log + `diag_log.txt` (handled problems), share / delete. Bridge: `crashLog()`, `crashSeen()`, `crashDelete()`.
- **Print-ready report (`js/report.js`):** A4 portrait, **15 mm margins on all sides**, running header (pages 2+) and footer (generated date, “পৃষ্ঠা x / y”) inside the margins; body 11 pt, tables ≥ 9.5 pt; two styles via `settings.pdfStyle` — **`print` (default) “সাদা-কালো (প্রিন্টের জন্য)”**: white page, dark text, 0.5 pt grid on every cell, zebra #F4F4F4, no fills/gradients, header rule, greyscale logo; **`color` “রঙিন”**: the rose look. Option in Settings → রিপোর্ট → “PDF-এর ধরন”. Signature block at the end (তারিখ ____ / হিসাবরক্ষকের স্বাক্ষর ____). Entry-table columns rebalanced (time/relation wider).
- Strings: `js/i18n5.js` (bn/en/ar). Icons `close`, `print`. `VERSION` in app.js = 2.3.
- Manifest: `android:name=".App"`; configChanges + `keyboard|navigation|density`.
- **Tests:** `test/pdf_v23.py` — print/colour bn + print ar, 57 entries: page size, ≥15 mm margins, no overflow/cut rows, every entry once, min fonts, signature, no gradients in B/W; then the Android path (1654×2339 at density 2.7521 with injected zoom → JPEG q90 → JVM `JpegPdfWriter`) → `test/out/v23/report_<style>_<lang>.pdf`. `test/ui_v23.py` — mock bridge bn + ar: crash sheet on launch, success sheet 3 buttons, viewer open/swipe/data-URL fallback/double-tap zoom/buttons/back, pages-gone fallback, Settings style + crash row → `screenshots/v23_*.png`. `test/jvm/JpegPdfWriterTest.java` now reads page size from each JPEG.
- Sample: `../sample_report_v23.pdf` (B/W, bn, 57 entries, 6 pages A4 595.28×841.89 pt), `../sample_report_v23_color.pdf`, page PNGs in `../sample_report_v23_pages/`.
- Toolchain on this sandbox (Dec 2026): `~/android` (build-tools 34.0.0 incl. arm64 aapt2, platform 34) and `~/gradle-8.7` were present; `JAVA_HOME=/workspace/work/sdk/jdk`; build with `~/gradle-8.7/bin/gradle --no-daemon --offline assembleDebug`.
- Not device-tested (no KVM → no emulator).

## v2.3 desktop (Windows / Linux / macOS) + web app (PWA) — same `web/`, one platform layer
The Android APK is unchanged (versionCode 5, its `android/app/src/main/assets/web` copy was **not** re-synced). `web/` gained two files and two tags in `index.html`:
- **`web/js/platform.js`** (loaded first). On Android (`window.Android` from the Java wrapper) it only adds `html.pf-android` and returns. Elsewhere it installs a **`window.Android` shim** with the same methods and callbacks, so `app.js` is untouched:
  | bridge call | desktop (Electron, `window.upoharDesktop` from preload) | web (plain browser) |
  |---|---|---|
  | `savePdf(html,name)` | hidden window → `webContents.printToPDF` (A4, CSS page size, vector text, Tiro Bangla embedded) → `Downloads/UpoharKhata/<name>.pdf`; page JPEGs for the in-app viewer via DevTools `Page.captureScreenshot` at 2× (`Emulation` DSF 2, `captureBeyondViewport`) | report paginates in a hidden same-origin iframe → each `.page` serialised into SVG `<foreignObject>` with the report CSS and the **fonts inlined as data URLs** (fetched from `fonts/`, no CDN) → canvas 1588×2246 → JPEG q0.9 → tiny JS PDF 1.4 writer (one DCT image per A4 page, like `JpegPdfWriter`) → download; page JPEGs kept in memory for the viewer. Text is an image (not selectable); “প্রিন্ট দিয়ে PDF সেভ” (browser print → Save as PDF) gives vector text |
  | `pdfPages/pdfPageData` | `file://` JPEGs in `userData/cache/pv_<id>/` | data URLs |
  | `printSaved/printPdf` | report HTML in a hidden window → `webContents.print()` (system dialog) | hidden iframe `print()` |
  | `saveFile/saveImage` (JSON backup, CSV, card PNG) | `Downloads/UpoharKhata/` (unique “name (1).ext”), registry `userData/saved_files.json` | `<a download>` (browser Downloads) |
  | `openSaved` | `shell.openPath` | blob in a new tab |
  | `shareSaved/shareText/shareImage/shareMessage` | show in folder + copy path / text / image to clipboard (paste into WhatsApp Desktop etc.) + toast | Web Share API (files) if `navigator.canShare`, else download + copy text |
  | `openUrl` | `shell.openExternal` (http/https/mailto/tel only) | `window.open` / `location` for mailto/tel |
  | `syncReminders` | main-process check every 20 s → Electron `Notification` (click → Reminders screen) **while the app runs** | `setTimeout` + Notification API / SW `showNotification` **while the page is open** |
  | `startVoice` | not available: Electron's `webkitSpeechRecognition` is hidden (no speech service) → `html.pf-novoice` hides the mics, voice sheet shows a note, typed sentence still parsed | app.js' own Web Speech path (`bn-BD`) where the browser has it, else hidden + note |
  | `pickContact` | hidden (`html.pf-nocontacts`) | Contact Picker API where present (Android Chrome), else hidden |
  | `crashLog/crashSeen/crashDelete` | `userData/crash_log.txt` (main-process exceptions, renderer crashes → auto reload), `diag_log.txt` | not defined (no native crashes) |
- **`web/css/desktop.css`** — only for `html.pf-desktop` / `html.pf-web`: ≥ 900 px a 560 px centred column + side rail; ≥ 1180 px full sidebar (app name, “নতুন এন্ট্রি” button, labelled tabs); sheets become centred dialogs; rail mirrors to the right in Arabic. < 900 px = phone layout unchanged. Hides contact / mic buttons where unsupported.

### Desktop (`desktop/`, Electron 45.6.1 + electron-builder 26.18.0)
- `main.js` — single-instance, window 1200×820 (min 380×640), `contextIsolation:true`, `nodeIntegration:false`, `sandbox:true`; every http/https/ws request cancelled (`webRequest`), new windows denied (links → system browser), navigation away blocked, permissions: notifications + clipboard only. No auto-update, no telemetry. Data: localStorage of the `file://` origin in `userData` = `%APPDATA%\UpoharKhata` / `~/Library/Application Support/UpoharKhata` / `~/.config/UpoharKhata`. Bangla menu (ফাইল → সেভ করা ফাইলের ফোল্ডার, সম্পাদনা, দেখুন zoom/fullscreen, সাহায্য → সম্পর্কে).
- `preload.js` — `window.upoharDesktop` (fixed IPC API). `package.json` — build config (appId `com.upohar.khata`, productName “উপহার খাতা”, executable `UpoharKhata` / `upoharkhata`, AppImage `toolsets.appimage 1.0.3` = static runtime, no libfuse2/libz needed, AppRun adds `--no-sandbox` itself when user namespaces are blocked).
- Icons `desktop/build/` from `icon_512.png` (`icon.ico` 16–256, `icon.icns`, `icons/*.png`).
- **Build:** `cd desktop && npm install && bash build.sh [linux|win|mac]` (stages into `/tmp/ukdesk`, copies `../web`, artifacts → `<project>/desktop_builds/`). On a normal x64 Linux/macOS/Windows host nothing else is needed. On this **arm64 sandbox**: `.deb` needs `xz` and `ar` on PATH (extracted from Debian debs into `/tmp/xzr`); NSIS/portable need the x86-64 `makensis` → wrapped with `/workspace/work/qemu-x86_64` (x86 glibc in `/tmp/x86root` + amd64 `libz.so.1`, gconv from libc6:amd64 via `GCONV_PATH`, `NSISDIR` set). The Windows exe resources (icon, version info) are edited in JS (no wine). The **NSIS installer** target was dropped: electron-builder runs the generated uninstaller under wine, which this sandbox doesn't have → Windows ships as the portable `.exe` + `.zip` (on a Windows host add `{"target":"nsis"}` back to `build.win.target`). macOS: zip only (dmg can't be built on Linux); the `.app` bundles are **ad-hoc signed** with `rcodesign` (apple-codesign 0.29.0 aarch64-linux-musl from github.com/indygreg/apple-platform-rs, `RCODESIGN=/path/rcodesign bash build.sh mac`) and re-zipped with `zip -qry` (symlinks kept) — no Apple Developer ID, not notarized. Electron 45 needs macOS 13+. The `.deb` installs to `/opt/উপহার খাতা/` (electron-builder uses productName), launcher `upoharkhata`, postinst sets chrome-sandbox SUID only when user namespaces are off.
- Outputs (`<project>/desktop_builds/`, + `SHA256SUMS.txt`): `UpoharKhata-2.3-Windows-x64.exe` (portable), `-Windows-x64.zip`, `-Linux-x64.AppImage`, `-Linux-arm64.AppImage`, `-Linux-x64.deb`, `-Linux-arm64.deb`, `-macOS-x64.zip`, `-macOS-arm64.zip`. Previews: `../desktop_preview_v23.png`, `../web_preview_v23_wide.png`, `../web_preview_v23_mobile.png`.
- Run tests: GTK3 libs for Electron were extracted to `/tmp/gtkroot` (libgtk-3-0t64, libxinerama1, libcloudproviders0, libepoxy0) → `LD_LIBRARY_PATH=/tmp/gtkroot/usr/lib/aarch64-linux-gnu:/workspace/work/libs/root/usr/lib/aarch64-linux-gnu python3 test/desktop_v23.py [exe] [app-dir]` (Xvfb :79, DevTools port 9339, `NO_PROXY` for localhost).

### Web app (`webapp/`)
- `python3 webapp/build_web.py` → `<project>/webapp_build/` (copy of `web/` + `manifest.webmanifest`, `sw.js` from `sw.template.js` precaching every file incl. fonts with a content-hash cache name, icons 192/512 + maskable + apple-touch, favicon, head tags, README.txt) and `<project>/UpoharKhata-2.3-WebApp.zip`. Static hosting over HTTPS (or localhost); file:// works without offline cache/install.
- Test: `python3 test/web_v23.py` (http.server, Chromium 1148 at `/workspace/work/pw/chromium-1148/chrome-linux/chrome` via `executable_path`, since pip playwright is now 1.65).
- Shared UI flow for both: `test/flow_v23.py`. `test/android_noop_v23.py` checks platform.js stays a no-op with a mock `window.Android`. Results/screens: `test/out/v23web/`, `test/out/v23desk/`.

### Known limitations (v2.3 desktop / web)
- **Windows:** not code-signed → SmartScreen “Windows protected your PC” → *More info → Run anyway*. Portable exe unpacks itself on every start (a few seconds). No installer / Start-menu entry (NSIS dropped, see above). Built only — not run (no Windows/wine here).
- **macOS:** ad-hoc signed, not notarized → first start: right-click → *Open* (or System Settings → Privacy & Security → *Open Anyway*); if macOS says the app is “damaged”: `xattr -cr UpoharKhata.app`. macOS 13+. Built only — not run.
- **Linux:** AppImage: `chmod +x` then run (static runtime, no libfuse2). Tested here: arm64 unpacked build and the arm64 AppImage contents on Xvfb; x64 built only.
- **Voice entry:** desktop has none (Electron has no speech service) → mic hidden, the voice sheet says to type the sentence (parser still works). Web: Chrome/Edge/Safari Web Speech where available — the *browser's* speech service may process audio online (only when the mic is tapped); elsewhere hidden + note.
- **Contact picker:** desktop none; web only where the Contact Picker API exists (Android Chrome).
- **Reminders:** fire only while the desktop app runs / the web page is open (no background alarms; Linux needs a notification daemon; web needs notification permission).
- **Share:** desktop has no share sheet → file shown in its folder + path/text/image copied to the clipboard. Web Share with files only on browsers that support it (Chrome on Windows/ChromeOS/Android, Safari); otherwise download + copy.
- **PDF:** desktop = vector text (printToPDF). Web = page images (~300 KB/page, not selectable); browser print → “Save as PDF” gives vector text. The in-app viewer hint talks about swipe/pinch; on desktop use ‹ › buttons or arrow keys.
- **Web data** lives in that browser's localStorage for that site; clearing site data erases it, Safari may evict data of non-installed sites after weeks of no use → install the app / use Settings → Backup.

## v2.4 (versionCode 6) — update system, public GitHub repo, GitHub Pages
The old “no network features” rule is lifted **only** for update checks. Source of truth: GitHub Releases of
`sojibcreates-maker/upohar-khata` (tag `vX.Y`). API `https://api.github.com/repos/sojibcreates-maker/upohar-khata/releases/latest`
(unauthenticated, 60 req/h/IP), fallback = the redirect of `https://github.com/sojibcreates-maker/upohar-khata/releases/latest`
→ `/releases/tag/vX.Y` (asset URLs derived as `/releases/download/<tag>/<name>`). No other network calls; no user data is sent.
- **Shared logic** `web/js/update_core.js` (UMD; used by the web UI, by Electron's `updater.js` via `require`, and by
  `test/update_core.test.js`): `cmpVer` (semver, pre-release lower), `assetName(ver, platform, arch, kind)`, `pickAsset`,
  `fromApi`, `fromRedirect`, `parseSums`/`checksumOk`, `notesSnippet`/`notesLines`, `hostAllowed` (allow-list).
- **Release asset names:** `UpoharKhata-<ver>.apk`, `UpoharKhata-<ver>-Windows-x64.exe` (+ `.zip`), `-Linux-x64.AppImage`,
  `-Linux-arm64.AppImage`, `-Linux-x64.deb`, `-Linux-arm64.deb`, `-macOS-x64.zip`, `-macOS-arm64.zip`, `UpoharKhata-<ver>-WebApp.zip`,
  `SHA256SUMS.txt` (covers all). Keep these names for every future release or the updaters will not find the files.
- **UI** `web/js/update.js` + strings `web/js/i18n6.js` + CSS `.upd-*` at the end of `app.css`: banner `#updBar`
  (mobile: top; desktop/web: bottom), sheet Settings → **আপডেট** (current/latest, status, changelog, **এখনই চেক করুন**,
  auto-check switch on Android/desktop, release page link). `window.UpoharUpdate` = `{openSheet, check, state, rowText, refresh, kind}`.
  `window.__upohar` now also exposes `version, t, dg, esc, ic, toast, openSheet, closeSheet, lang`.
- **Android:** `UpdateChecker.java` (HttpURLConnection, 12 s/15 s timeouts, prefs `updates`: `auto`, `last_check`, `latest`, `error`,
  `notified`), `UpdateJobService.java` (JobScheduler periodic 24 h, `NETWORK_TYPE_ANY`, persisted; re-scheduled by `BootReceiver`).
  `MainActivity.onCreate` → `UpdateChecker.onAppStart` (only if auto, at most once per 6 h). Notification channel `app_updates`,
  id `0x5550`, title “নতুন আপডেট এসেছে — উপহার খাতা vX”, BigText = release-notes snippet, tap → `ACTION_VIEW` of the APK asset URL
  (or the release page); posted once per version and only if POST_NOTIFICATIONS is granted on 13+. Bridge: `updState()`,
  `updCheck()` → `window.onNativeUpdate(state)`, `updSetAuto(bool)` (also schedules/cancels the job), `updOpen()`.
  Manifest: `INTERNET` permission (only use), `<service .UpdateJobService permission=BIND_JOB_SERVICE>`.
  Signing: `app/build.gradle` uses `keystore/upohar-debug.keystore` (or `$UPOHAR_KEYSTORE`) **when present** — the keystore is
  not in the public repo; without it Gradle falls back to the SDK debug key (such APKs cannot update the official app).
- **Desktop:** `desktop/updater.js` (main process). Own session `upohar-updater` whose `webRequest` cancels every URL not in
  `api.github.com, github.com, objects.githubusercontent.com, release-assets.githubusercontent.com`; the window's default
  session still cancels all http/https/ws. Check 8 s after start + every 6 h (if auto) → newer → asset by
  `process.platform/arch` (AppImage if `$APPIMAGE`, else deb; Windows portable if `$PORTABLE_EXECUTABLE_FILE`) → streamed download
  with progress (`upd:status` IPC) → SHA-256 vs `SHA256SUMS.txt` → `ready`. Install: AppImage = staged as
  `.<name>.update` next to `$APPIMAGE`, atomic rename over it on “রিস্টার্ট” (then `app.relaunch({execPath:$APPIMAGE})`) or on quit;
  Windows portable = new exe next to the current one + `%TEMP%\upoharkhata-update-*.cmd` that retries `move /Y` until the
  portable launcher exits (≤ 2 min), then starts it; macOS = zip → `ditto -x -k` in `$TMPDIR/UpoharKhata-update`, helper `.sh`
  waits for the PID, swaps the `.app` (keeps `.old` until the copy succeeded), `xattr -dr com.apple.quarantine`, `open`.
  `.deb`, unpacked Windows zip, or a read-only location → file in `Downloads/UpoharKhata`, banner “ফাইল দেখুন”.
  A failed swap moves the file to `Downloads/UpoharKhata` and says so. State: `userData/update.json`; problems: `diag_log.txt`.
  Test hooks (never set in production): `UPOHAR_UPDATE_API`, `UPOHAR_UPDATE_WEB`, `UPOHAR_UPDATE_DELAY_MS`, `UPOHAR_UPDATE_INTERVAL_MS`,
  `UPOHAR_NO_UPDATE=1`. Builds go to `<project>/desktop_builds_v24/`. On this arm64 sandbox the Windows portable needs
  `ELECTRON_BUILDER_COMPRESSION_LEVEL=7` and a `7za` wrapper adding `-mmt=2` (mx=9 multi-thread 7z was OOM-killed).
- **Web/PWA:** `sw.template.js` no longer calls `skipWaiting()` on install; it waits for `{type:'skipWaiting'}` from the page.
  `platform.js` registers `sw.js` (`updateViaCache:'none'`) and exposes `UpoharPlatform.swReady`; `update.js` watches
  `updatefound` → installed worker while a controller exists → banner “নতুন ভার্শন এসেছে — রিফ্রেশ করুন” → message → `controllerchange`
  → reload. `reg.update()` hourly and on `visibilitychange`. Hosted at https://sojibcreates-maker.github.io/upohar-khata/ (all paths relative).
  `build_web.py [--out DIR] [--zip FILE] [--no-zip]` adds SEO head (title bn+en, description, keywords, canonical, hreflang bn/en/ar
  via `?lang=`, OG/Twitter `og-image.png` 1200×630 drawn with PIL+raqm, JSON-LD SoftwareApplication), `<noscript>` text,
  `sitemap.xml`, `robots.txt`, `.nojekyll`, `version.json`. On the web the page title stays the SEO title (`applyLang`).
  `?lang=en|ar|bn` selects the language before onboarding.
- **Tests:** `node test/update_core.test.js` (7 groups); `python3 test/web_update_v24.py` (Pages sub-path, SEO, SW update banner →
  refresh → new cache, offline); `python3 test/desktop_update_v24.py <arm64 AppImage>` (mock releases server on 127.0.0.1: download
  progress → ready → restart → `$APPIMAGE` replaced + relaunched with `--updated=2.5`; tampered checksum → no replace).
- **Repo / publishing:** `<project>/repo/` (git, `main`), `scripts/publish.py` (REST only: repo, main + gh-pages via Git Data API with
  tree-SHA check against local git, Pages, topics, draft release → assets via uploads.github.com → publish → verify).
