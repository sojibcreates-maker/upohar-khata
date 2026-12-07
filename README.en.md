<div align="center">

<img src="docs/icon.png" alt="Upohar Khata app icon" width="112">

# Upohar Khata – Wedding Gift Money Tracker (উপহার খাতা)

**A free, offline, open-source app to record wedding gifts and group contributions** — who gave how much (cash, bKash, Nagad, bank) or which gift, with totals, a print-ready PDF report and thank-you cards. Bangla, English and Arabic. Android, Windows, macOS, Linux and the web.

[![Latest release](https://img.shields.io/github/v/release/sojibcreates-maker/upohar-khata?label=release&color=C97B84)](https://github.com/sojibcreates-maker/upohar-khata/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/sojibcreates-maker/upohar-khata/total?color=B0636D)](https://github.com/sojibcreates-maker/upohar-khata/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![Platforms](https://img.shields.io/badge/platforms-Android%20%7C%20Windows%20%7C%20macOS%20%7C%20Linux%20%7C%20Web-informational)](#download)
[![Web app](https://img.shields.io/badge/web%20app-open-C97B84)](https://sojibcreates-maker.github.io/upohar-khata/)

**[Download](#download)** · **[Web app](https://sojibcreates-maker.github.io/upohar-khata/)** · **[বাংলা README](README.md)** · **[Changelog](CHANGELOG.md)**

<img src="docs/screenshots/home_en.png" alt="Upohar Khata home screen in English" width="210"> <img src="docs/screenshots/entry_en.png" alt="New gift entry" width="210"> <img src="docs/screenshots/charts_en.png" alt="Gift statistics charts" width="210"> <img src="docs/screenshots/home_ar.png" alt="Arabic RTL interface" width="210">

</div>

## What is it?

At Bangladeshi and South-Asian weddings, aqiqahs and birthdays, gifts are traditionally written in a paper notebook (*upohar khata*). This app replaces that notebook: log each gift in a couple of taps, see live totals per event, find what a relative gave years later, set return-gift reminders, and export a clean A4 PDF for the family. **No internet, no account, no tracking — your data stays on your device.**

## Features

- Quick entry: name, amount, method (cash, bKash, Nagad, bank, gift item), phone, address (village/area, upazila/thana, district), relation (66 family relations), note
- Voice entry in Bangla, English and Arabic (“Hasan five thousand taka bKash”)
- Multiple events (wedding, aqiqah, birthday, farewell, other) and group contributions (*chanda*) with paid/unpaid tracking
- Print-ready PDF report (B/W or colour, A4, summary, by-method totals, full entry table, signature block) with an in-app viewer and printing
- Thank-you cards to share on WhatsApp / Messenger / imo (no amounts on the card)
- Charts (by method, amount range, timeline, relation), expenses and net balance
- Return-gift reminders with notifications
- *Khata AI*: an on-device assistant that answers questions about your ledger — no internet
- Backup/restore (one JSON file works on every platform), CSV export, PIN lock, dark mode
- **v2.5:** guest list & RSVP tracker, budget & vendor payments, countdown + wedding checklist, family-wise give/take balance, private return-gift suggestion, photos & notes on gifts, Hijri and Bangla (Bangabda) dates, several khatas (ledgers), accent colour, large text, year-end summary (shareable image never shows amounts), Excel (.xlsx) export/import, password-protected + automatic backups, fingerprint unlock and a home-screen widget on Android, reorganised Settings with search, smarter Khata AI
- **v2.4:** update notifications on Android; automatic background download + verified install on Windows, Linux and macOS; “new version — refresh” for the web app

## Download

Latest: **[v2.5 – all files](https://github.com/sojibcreates-maker/upohar-khata/releases/latest)**

| Platform | File | Notes |
|---|---|---|
| Android 7.0+ | [UpoharKhata-2.5.apk](https://github.com/sojibcreates-maker/upohar-khata/releases/download/v2.5/UpoharKhata-2.5.apk) | installs over v2.x, data kept |
| Windows 10/11 x64 | [UpoharKhata-2.5-Windows-x64.exe](https://github.com/sojibcreates-maker/upohar-khata/releases/download/v2.5/UpoharKhata-2.5-Windows-x64.exe) | portable, no install · [.zip](https://github.com/sojibcreates-maker/upohar-khata/releases/download/v2.5/UpoharKhata-2.5-Windows-x64.zip) |
| macOS 13+ Apple Silicon | [UpoharKhata-2.5-macOS-arm64.zip](https://github.com/sojibcreates-maker/upohar-khata/releases/download/v2.5/UpoharKhata-2.5-macOS-arm64.zip) | |
| macOS 13+ Intel | [UpoharKhata-2.5-macOS-x64.zip](https://github.com/sojibcreates-maker/upohar-khata/releases/download/v2.5/UpoharKhata-2.5-macOS-x64.zip) | |
| Linux x64 | [AppImage](https://github.com/sojibcreates-maker/upohar-khata/releases/download/v2.5/UpoharKhata-2.5-Linux-x64.AppImage) · [.deb](https://github.com/sojibcreates-maker/upohar-khata/releases/download/v2.5/UpoharKhata-2.5-Linux-x64.deb) | |
| Linux arm64 | [AppImage](https://github.com/sojibcreates-maker/upohar-khata/releases/download/v2.5/UpoharKhata-2.5-Linux-arm64.AppImage) · [.deb](https://github.com/sojibcreates-maker/upohar-khata/releases/download/v2.5/UpoharKhata-2.5-Linux-arm64.deb) | Raspberry Pi 4/5 (64-bit) etc. |
| Web / PWA | [sojibcreates-maker.github.io/upohar-khata](https://sojibcreates-maker.github.io/upohar-khata/) | install from the browser menu · [.zip](https://github.com/sojibcreates-maker/upohar-khata/releases/download/v2.5/UpoharKhata-2.5-WebApp.zip) |

Checksums: [SHA256SUMS.txt](https://github.com/sojibcreates-maker/upohar-khata/releases/download/v2.5/SHA256SUMS.txt)

## Installing

- **Android:** open the APK, allow “Install unknown apps”, tap Install (Play Protect → *More details → Install anyway*). New versions show a notification; tapping it downloads the APK.
- **Windows:** the app is not code-signed, so SmartScreen shows “Windows protected your PC” → *More info → Run anyway*. Updates download by themselves; click “Restart” when ready.
- **macOS:** unzip, move *UpoharKhata.app* to Applications, then **right-click → Open** the first time (not notarized). If macOS says it is damaged: `xattr -cr /Applications/UpoharKhata.app`.
- **Linux:** `chmod +x UpoharKhata-2.5-Linux-x64.AppImage && ./UpoharKhata-2.5-Linux-x64.AppImage` (no libfuse2 needed), or `sudo apt install ./UpoharKhata-2.5-Linux-x64.deb`.
- **Web:** open the site and choose *Install app / Add to Home screen*; it then works offline.

## Privacy

All data stays on your device: no server, account, sync, ads or analytics. The only network request is the **update check**, which reads the public GitHub release info (`api.github.com/repos/sojibcreates-maker/upohar-khata/releases/latest`) and downloads the new version's files — nothing about you or your ledger is sent. Desktop downloads are verified with SHA-256 against the release's `SHA256SUMS.txt`; the desktop window itself is blocked from all network access. Automatic checks can be turned off in Settings → Updates.

## FAQ

**Is it free?** Yes, MIT-licensed. You can [support the developer](https://www.supportkori.com/sojib).
**Does it need internet?** No. Only the update check and sharing through other apps use the network.
**How do I move my data to a new phone or PC?** Settings → Backup creates one JSON file; restore it on any platform.
**What currencies?** BDT (৳), QAR, SAR, AED, USD.

## Developer

**Md Sojib Hossain** — [Facebook](https://www.facebook.com/hossain.sojibs) · [GitHub](https://github.com/sojibcreates-maker) · [Support / donate](https://www.supportkori.com/sojib) · [sojib.hossain.career@gmail.com](mailto:sojib.hossain.career@gmail.com)

Bugs and ideas: [open an issue](https://github.com/sojibcreates-maker/upohar-khata/issues/new/choose). If the app helps you, please ⭐ the repo.

## License

[MIT](LICENSE) © 2026 Md Sojib Hossain. Fonts (Tiro Bangla, Poppins, Noto Naskh Arabic) are under the SIL Open Font License.
