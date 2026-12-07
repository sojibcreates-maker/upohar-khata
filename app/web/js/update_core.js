/* উপহার খাতা v2.4 — update logic shared by the web UI (js/update.js), the Electron main process (desktop/main.js)
   and the Node unit tests (test/update_core.test.js). Pure functions, no I/O, no network.
   The only update source is GitHub Releases of sojibcreates-maker/upohar-khata. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.UpdateCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var OWNER = 'sojibcreates-maker', REPO = 'upohar-khata';
  var API_LATEST = 'https://api.github.com/repos/' + OWNER + '/' + REPO + '/releases/latest';
  var WEB_LATEST = 'https://github.com/' + OWNER + '/' + REPO + '/releases/latest';
  var RELEASES = 'https://github.com/' + OWNER + '/' + REPO + '/releases';
  // hosts the desktop updater may contact (release API, release pages, release-asset CDN)
  var ALLOWED_HOSTS = ['api.github.com', 'github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com'];

  /** "v2.4" / "2.4.0" / "V2.10-beta.1" → {nums:[2,4,0], pre:''} or null */
  function parseVer(v) {
    if (v == null) return null;
    var m = String(v).trim().match(/^[vV]?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:[-+]?([0-9A-Za-z.-]*))?$/);
    if (!m) return null;
    return { nums: [+m[1], +(m[2] || 0), +(m[3] || 0)], pre: m[4] || '' };
  }
  /** semver compare: -1 if a<b, 0 equal, 1 if a>b. A pre-release (2.4.0-beta) is lower than 2.4.0. Unparsable = lowest. */
  function cmpVer(a, b) {
    var x = parseVer(a), y = parseVer(b);
    if (!x && !y) return 0; if (!x) return -1; if (!y) return 1;
    for (var i = 0; i < 3; i++) { if (x.nums[i] !== y.nums[i]) return x.nums[i] < y.nums[i] ? -1 : 1; }
    if (x.pre === y.pre) return 0;
    if (!x.pre) return 1; if (!y.pre) return -1;
    return x.pre < y.pre ? -1 : 1;
  }
  function isNewer(latest, current) { return cmpVer(latest, current) > 0; }
  /** "v2.4" → "2.4" (display / file names) */
  function cleanVer(v) { var p = parseVer(v); if (!p) return String(v || ''); var s = p.nums[0] + '.' + p.nums[1] + (p.nums[2] ? '.' + p.nums[2] : ''); return s + (p.pre ? '-' + p.pre : ''); }

  /** Markdown release body → short plain text (notification snippet). */
  function notesSnippet(body, max) {
    max = max || 180;
    var s = String(body || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/^#{1,6}\s*/gm, '')
      .replace(/^\s*[-*+]\s+/gm, '• ')
      .replace(/[*_`>|]/g, '')
      .replace(/\r/g, '')
      .split('\n').map(function (l) { return l.trim(); }).filter(Boolean).join(' · ');
    if (s.length > max) s = s.slice(0, max - 1).replace(/\s+\S*$/, '') + '…';
    return s;
  }
  /** Markdown body → list of changelog lines for the in-app sheet (bullets/headings kept as text, max n lines). */
  function notesLines(body, n) {
    n = n || 14;
    return String(body || '').replace(/\r/g, '').replace(/```[\s\S]*?```/g, '').split('\n')
      .map(function (l) { return l.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_`>|]/g, '').trim(); })
      .filter(function (l) { return l && !/^[-:\s]{3,}$/.test(l); })
      .map(function (l) { return l.replace(/^#{1,6}\s*/, '').replace(/^[-+]\s+/, '• '); })
      .slice(0, n);
  }

  /** Release-asset name for a desktop platform. Naming convention of the release:
   *  UpoharKhata-<ver>-Windows-x64.exe · -Linux-x64.AppImage · -Linux-arm64.AppImage · -Linux-x64.deb · -Linux-arm64.deb · -macOS-x64.zip · -macOS-arm64.zip
   *  kind: 'appimage' | 'deb' | 'portable' | 'mac' (default chosen from platform). Returns null when there is no build. */
  function assetName(ver, platform, arch, kind) {
    var v = cleanVer(ver);
    var a = arch === 'arm64' || arch === 'aarch64' ? 'arm64' : (arch === 'x64' || arch === 'x86_64' || arch === 'amd64') ? 'x64' : null;
    if (!a) return null;
    if (platform === 'win32') return a === 'x64' ? 'UpoharKhata-' + v + '-Windows-x64.exe' : null;
    if (platform === 'darwin') return 'UpoharKhata-' + v + '-macOS-' + a + '.zip';
    if (platform === 'linux') return 'UpoharKhata-' + v + '-Linux-' + a + (kind === 'deb' ? '.deb' : '.AppImage');
    if (platform === 'android') return 'UpoharKhata-' + v + '.apk';
    return null;
  }
  /** Picks the asset object from a release's assets array (exact name first, then a case-insensitive match). */
  function pickAsset(assets, name) {
    if (!name || !assets || !assets.length) return null;
    var low = name.toLowerCase(), i;
    for (i = 0; i < assets.length; i++) if (assets[i] && assets[i].name === name) return assets[i];
    for (i = 0; i < assets.length; i++) if (assets[i] && String(assets[i].name).toLowerCase() === low) return assets[i];
    return null;
  }
  /** Direct download URL that works without the API (used when the API is rate-limited). */
  function downloadUrl(tag, name) { return RELEASES + '/download/' + encodeURIComponent(tag) + '/' + encodeURIComponent(name); }

  /** GitHub API "release" JSON → normalised info {version, tag, name, notes, page, published, assets:[{name,url,size}]} */
  function fromApi(j) {
    if (!j || !j.tag_name || j.draft || j.prerelease) return null;
    return {
      version: cleanVer(j.tag_name), tag: j.tag_name, name: j.name || j.tag_name, notes: j.body || '',
      page: j.html_url || (RELEASES + '/tag/' + j.tag_name), published: j.published_at || '',
      assets: (j.assets || []).map(function (a) { return { name: a.name, url: a.browser_download_url, size: a.size || 0 }; }),
      source: 'api'
    };
  }
  /** Redirect target of github.com/.../releases/latest ("…/releases/tag/v2.5") → info with derived asset URLs (no sizes, no notes). */
  function fromRedirect(location, names) {
    var m = String(location || '').match(/\/releases\/tag\/([^/?#]+)/);
    if (!m) return null;
    var tag = decodeURIComponent(m[1]);
    if (!parseVer(tag)) return null;
    var v = cleanVer(tag);
    var list = [];
    (names || []).forEach(function (f) { list = list.concat(typeof f === 'function' ? f(v) : f); });
    list = list.filter(Boolean);
    return {
      version: v, tag: tag, name: tag, notes: '', page: RELEASES + '/tag/' + tag, published: '',
      assets: list.map(function (n) { return { name: n, url: downloadUrl(tag, n), size: 0 }; }), source: 'redirect'
    };
  }

  /** SHA256SUMS.txt ("<hex>  <name>" or "<hex> *<name>") → {name: hex} */
  function parseSums(text) {
    var out = {};
    String(text || '').split(/\r?\n/).forEach(function (l) {
      var m = l.trim().match(/^([0-9a-fA-F]{64})\s+\*?(.+)$/);
      if (m) out[m[2].trim().replace(/^.*[\\/]/, '')] = m[1].toLowerCase();
    });
    return out;
  }
  function checksumOk(sums, name, hex) { var want = sums && sums[name]; return !!(want && hex && want === String(hex).toLowerCase()); }

  function hostAllowed(url, extra) {
    var h;
    try { h = new URL(url).hostname.toLowerCase(); } catch (e) { return false; }
    if (!/^https:/i.test(url) && !(extra && extra.length)) return false;
    return ALLOWED_HOSTS.indexOf(h) >= 0 || !!(extra && extra.indexOf(h) >= 0);
  }

  return {
    OWNER: OWNER, REPO: REPO, API_LATEST: API_LATEST, WEB_LATEST: WEB_LATEST, RELEASES: RELEASES, ALLOWED_HOSTS: ALLOWED_HOSTS,
    parseVer: parseVer, cmpVer: cmpVer, isNewer: isNewer, cleanVer: cleanVer, notesSnippet: notesSnippet, notesLines: notesLines,
    assetName: assetName, pickAsset: pickAsset, downloadUrl: downloadUrl, fromApi: fromApi, fromRedirect: fromRedirect,
    parseSums: parseSums, checksumOk: checksumOk, hostAllowed: hostAllowed
  };
});
