// Unit tests for web/js/update_core.js (version compare, asset selection, checksum, fallback parsing, host allow-list).
// Run: node app/test/update_core.test.js
'use strict';
const assert = require('assert');
const crypto = require('crypto');
const C = require('../web/js/update_core.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok', n, name); };

t('cmpVer basics', () => {
  assert.strictEqual(C.cmpVer('2.4', '2.3'), 1);
  assert.strictEqual(C.cmpVer('v2.4', '2.4'), 0);
  assert.strictEqual(C.cmpVer('v2.4.0', '2.4'), 0);
  assert.strictEqual(C.cmpVer('2.10', '2.9'), 1);           // numeric, not string compare
  assert.strictEqual(C.cmpVer('3.0', '2.99.99'), 1);
  assert.strictEqual(C.cmpVer('2.4.1', '2.4'), 1);
  assert.strictEqual(C.cmpVer('2.4', '2.4.1'), -1);
  assert.strictEqual(C.cmpVer('2.5-beta.1', '2.5'), -1);     // pre-release lower
  assert.strictEqual(C.cmpVer('2.5-beta.2', '2.5-beta.1'), 1);
  assert.strictEqual(C.cmpVer('garbage', '1.0'), -1);
  assert.strictEqual(C.isNewer('v2.5', '2.4'), true);
  assert.strictEqual(C.isNewer('v2.4', '2.4'), false);
  assert.strictEqual(C.isNewer('v2.3', '2.4'), false);
  assert.strictEqual(C.cleanVer('v2.4'), '2.4');
  assert.strictEqual(C.cleanVer('v2.4.0'), '2.4');
  assert.strictEqual(C.cleanVer('V2.4.3'), '2.4.3');
});

t('asset names per platform/arch', () => {
  assert.strictEqual(C.assetName('v2.5', 'win32', 'x64'), 'UpoharKhata-2.5-Windows-x64.exe');
  assert.strictEqual(C.assetName('v2.5', 'win32', 'arm64'), null);
  assert.strictEqual(C.assetName('2.5', 'linux', 'x64'), 'UpoharKhata-2.5-Linux-x64.AppImage');
  assert.strictEqual(C.assetName('2.5', 'linux', 'arm64'), 'UpoharKhata-2.5-Linux-arm64.AppImage');
  assert.strictEqual(C.assetName('2.5', 'linux', 'x64', 'deb'), 'UpoharKhata-2.5-Linux-x64.deb');
  assert.strictEqual(C.assetName('2.5', 'linux', 'arm64', 'deb'), 'UpoharKhata-2.5-Linux-arm64.deb');
  assert.strictEqual(C.assetName('2.5', 'darwin', 'x64'), 'UpoharKhata-2.5-macOS-x64.zip');
  assert.strictEqual(C.assetName('2.5', 'darwin', 'arm64'), 'UpoharKhata-2.5-macOS-arm64.zip');
  assert.strictEqual(C.assetName('2.5', 'android', 'arm64'), 'UpoharKhata-2.5.apk');
  assert.strictEqual(C.assetName('2.5', 'linux', 'ia32'), null);
  assert.strictEqual(C.assetName('2.5', 'freebsd', 'x64'), null);
});

const apiRelease = {
  tag_name: 'v2.5', name: 'উপহার খাতা v2.5', draft: false, prerelease: false, html_url: 'https://github.com/sojibcreates-maker/upohar-khata/releases/tag/v2.5',
  body: '## নতুন\n- আপডেট নোটিফিকেশন\n- **দ্রুত** PDF\n\n[link](https://x.y) ![img](a.png)',
  assets: ['UpoharKhata-2.5.apk', 'UpoharKhata-2.5-Linux-arm64.AppImage', 'UpoharKhata-2.5-Windows-x64.exe', 'SHA256SUMS.txt'].map((n, i) => ({
    name: n, size: 1000 + i, browser_download_url: 'https://github.com/sojibcreates-maker/upohar-khata/releases/download/v2.5/' + n }))
};

t('fromApi + pickAsset', () => {
  const r = C.fromApi(apiRelease);
  assert.strictEqual(r.version, '2.5');
  assert.strictEqual(r.assets.length, 4);
  const a = C.pickAsset(r.assets, C.assetName(r.version, 'linux', 'arm64'));
  assert.ok(a && a.url.endsWith('/UpoharKhata-2.5-Linux-arm64.AppImage'));
  assert.strictEqual(C.pickAsset(r.assets, 'upoharkhata-2.5.apk').name, 'UpoharKhata-2.5.apk');   // case-insensitive fallback
  assert.strictEqual(C.pickAsset(r.assets, C.assetName('2.5', 'darwin', 'arm64')), null);
  assert.strictEqual(C.fromApi(Object.assign({}, apiRelease, { draft: true })), null);
  assert.strictEqual(C.fromApi(Object.assign({}, apiRelease, { prerelease: true })), null);
  assert.strictEqual(C.fromApi({}), null);
});

t('fallback redirect parsing', () => {
  const r = C.fromRedirect('https://github.com/sojibcreates-maker/upohar-khata/releases/tag/v2.6', [(v) => ['SHA256SUMS.txt', C.assetName(v, 'linux', 'x64')]]);
  assert.strictEqual(r.version, '2.6');
  assert.strictEqual(r.tag, 'v2.6');
  assert.deepStrictEqual(r.assets.map((a) => a.name), ['SHA256SUMS.txt', 'UpoharKhata-2.6-Linux-x64.AppImage']);
  assert.strictEqual(r.assets[1].url, 'https://github.com/sojibcreates-maker/upohar-khata/releases/download/v2.6/UpoharKhata-2.6-Linux-x64.AppImage');
  assert.strictEqual(C.fromRedirect('https://github.com/sojibcreates-maker/upohar-khata/releases', []), null);
  assert.strictEqual(C.fromRedirect('https://github.com/x/y/releases/tag/nightly', []), null);
});

t('SHA256SUMS parsing + checksum', () => {
  const data = Buffer.from('hello update');
  const hex = crypto.createHash('sha256').update(data).digest('hex');
  const sums = C.parseSums(hex + '  UpoharKhata-2.5-Linux-arm64.AppImage\n' + 'A'.repeat(64) + ' *UpoharKhata-2.5.apk\r\nnot a line\n');
  assert.strictEqual(sums['UpoharKhata-2.5-Linux-arm64.AppImage'], hex);
  assert.strictEqual(sums['UpoharKhata-2.5.apk'], 'a'.repeat(64));
  assert.strictEqual(Object.keys(sums).length, 2);
  assert.strictEqual(C.checksumOk(sums, 'UpoharKhata-2.5-Linux-arm64.AppImage', hex), true);
  assert.strictEqual(C.checksumOk(sums, 'UpoharKhata-2.5-Linux-arm64.AppImage', hex.toUpperCase()), true);
  assert.strictEqual(C.checksumOk(sums, 'UpoharKhata-2.5-Linux-arm64.AppImage', 'b'.repeat(64)), false);
  assert.strictEqual(C.checksumOk(sums, 'missing.bin', hex), false);
  assert.strictEqual(C.checksumOk(null, 'x', hex), false);
});

t('release notes → snippet / lines', () => {
  const s = C.notesSnippet(apiRelease.body);
  assert.ok(s.startsWith('নতুন · • আপডেট নোটিফিকেশন'), s);
  assert.ok(!/[*#!\[\]]/.test(s), s);
  assert.ok(C.notesSnippet('x'.repeat(400), 100).length <= 100);
  assert.deepStrictEqual(C.notesLines(apiRelease.body).slice(0, 3), ['নতুন', '• আপডেট নোটিফিকেশন', '• দ্রুত PDF']);
});

t('updater host allow-list', () => {
  assert.ok(C.hostAllowed('https://api.github.com/repos/sojibcreates-maker/upohar-khata/releases/latest'));
  assert.ok(C.hostAllowed('https://github.com/sojibcreates-maker/upohar-khata/releases/download/v2.5/x'));
  assert.ok(C.hostAllowed('https://objects.githubusercontent.com/github-production-release-asset/x'));
  assert.ok(C.hostAllowed('https://release-assets.githubusercontent.com/github-production-release-asset/x'));
  assert.ok(!C.hostAllowed('http://github.com/x'));                    // https only
  assert.ok(!C.hostAllowed('https://evil.com/github.com'));
  assert.ok(!C.hostAllowed('https://github.com.evil.com/'));
  assert.ok(!C.hostAllowed('https://www.google.com/'));
  assert.ok(!C.hostAllowed('not a url'));
  assert.ok(C.hostAllowed('http://127.0.0.1:8080/x', ['127.0.0.1']));  // test-only extra host
});

console.log('\nALL ' + n + ' update_core tests passed');
