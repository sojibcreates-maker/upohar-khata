# Contributing / অবদান

ধন্যবাদ! Bug reports, translations and pull requests are welcome.

- **Bug / idea:** open an [issue](https://github.com/sojibcreates-maker/upohar-khata/issues/new/choose). Include the platform, app version (Settings → আপডেট) and steps. Never paste your backup file or anyone's phone numbers.
- **Code:** the whole UI lives in `app/web` (plain HTML/CSS/JS, no framework, no build step). Android (`app/android`) and desktop (`app/desktop`) are thin shells around it; keep platform code behind the `window.Android` bridge (`app/web/js/platform.js`).
- **Privacy rule:** the app must work fully offline. The only allowed network use is the update check against GitHub Releases. No analytics, no remote fonts/CDNs.
- **Strings:** add new text to all three languages (bn, en, ar) in an `app/web/js/i18n*.js` file.
- **Tests:** `node app/test/update_core.test.js`; UI tests use Playwright (`app/test/*.py`).
- Keep pull requests small and describe what you tested. By contributing you agree your work is released under the MIT licence.
