/* উপহার খাতা v2.5 — desktop updater (Electron main process only).
   Source: GitHub Releases of sojibcreates-maker/upohar-khata (api.github.com, fallback: the github.com/…/releases/latest redirect).
   Runs in its own session ("updater") whose only reachable hosts are api.github.com, github.com, objects.githubusercontent.com and
   release-assets.githubusercontent.com. The app window's session stays fully offline. Nothing about the user's data is sent:
   the requests are a plain GET of the public release JSON and of the release files.
   Flow: check on start + every 6 h → newer version → pick asset by platform/arch → download in the background (progress to the
   renderer) → verify SHA-256 against SHA256SUMS.txt from the same release → "ready" → install:
     AppImage        : atomic rename over $APPIMAGE (also done on quit), relaunch
     Windows portable: new exe next to $PORTABLE_EXECUTABLE_FILE, helper .cmd waits for the exe to unlock, swaps, relaunches
     macOS zip       : extracted with ditto, helper script waits for exit, replaces the .app bundle, clears quarantine, reopens
     .deb / no write access / unpacked zip: file kept in Downloads/UpoharKhata, the user opens it. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFileSync } = require('child_process');
const core = require('./web/js/update_core.js');

const SIX_H = 6 * 3600e3;

module.exports = function createUpdater(o) {
  const { app, session, shell, getWin, outDir, diag, userData } = o;
  const CURRENT = core.cleanVer(app.getVersion());
  const STATE_FILE = path.join(userData, 'update.json');
  // test hooks (local mock server); production builds never set these
  const API = process.env.UPOHAR_UPDATE_API || core.API_LATEST;
  const WEB = process.env.UPOHAR_UPDATE_WEB || core.WEB_LATEST;
  const TEST_HOSTS = process.env.UPOHAR_UPDATE_API ? ['127.0.0.1', 'localhost'] : [];
  const INTERVAL = +process.env.UPOHAR_UPDATE_INTERVAL_MS || SIX_H;

  let cfg = { auto: true, lastCheck: 0, ready: null, notified: '' };
  try { Object.assign(cfg, JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'))); } catch (e) {}
  const saveCfg = () => { try { fs.mkdirSync(userData, { recursive: true }); fs.writeFileSync(STATE_FILE, JSON.stringify(cfg)); } catch (e) { diag('update cfg: ' + e); } };

  let st = { current: CURRENT, phase: 'idle', latest: null, progress: null, error: '', manual: false, file: '', kind: '' };
  let busy = null, timer = null, installing = false;

  const ses = session.fromPartition('upohar-updater', { cache: false });
  ses.webRequest.onBeforeRequest((d, cb) => {
    const ok = core.hostAllowed(d.url, TEST_HOSTS);
    if (!ok) diag('updater blocked ' + d.url);
    cb({ cancel: !ok });
  });
  ses.setPermissionRequestHandler((_w, _p, cb) => cb(false));

  function status() { return Object.assign({}, st, { auto: !!cfg.auto, lastCheck: cfg.lastCheck || 0 }); }
  function emit() { const w = getWin(); if (w && !w.isDestroyed()) { try { w.webContents.send('upd:status', status()); } catch (e) {} } }
  function set(p) { Object.assign(st, p); emit(); }

  const HDR = { 'User-Agent': 'UpoharKhata/' + CURRENT + ' (' + process.platform + '; ' + process.arch + ')' };
  async function fetchOk(url, extra) {
    const r = await ses.fetch(url, Object.assign({ cache: 'no-store', headers: Object.assign({}, HDR, extra || {}) }));
    return r;
  }

  /* ---------- what to install on this machine ---------- */
  function plan(ver) {
    const p = process.platform, a = process.arch;
    if (p === 'linux') {
      const img = process.env.APPIMAGE;
      if (img) {
        const dir = path.dirname(img);
        let writable = true; try { fs.accessSync(dir, fs.constants.W_OK); fs.accessSync(img, fs.constants.W_OK); } catch (e) { writable = false; }
        return { kind: 'appimage', name: core.assetName(ver, p, a, 'appimage'), target: img, writable, manual: !writable };
      }
      return { kind: 'deb', name: core.assetName(ver, p, a, 'deb'), manual: true };
    }
    if (p === 'win32') {
      const exe = process.env.PORTABLE_EXECUTABLE_FILE;
      const name = core.assetName(ver, p, a);
      if (exe) {
        const dir = path.dirname(exe);
        let writable = true; try { fs.accessSync(dir, fs.constants.W_OK); } catch (e) { writable = false; }
        return { kind: 'portable', name, target: exe, writable, manual: !writable };
      }
      return { kind: 'winzip', name, manual: true };
    }
    if (p === 'darwin') {
      const bundle = path.resolve(process.execPath, '..', '..', '..');
      let writable = /\.app$/i.test(bundle) && app.isPackaged;
      if (writable) { try { fs.accessSync(path.dirname(bundle), fs.constants.W_OK); fs.accessSync(bundle, fs.constants.W_OK); } catch (e) { writable = false; } }
      return { kind: 'mac', name: core.assetName(ver, p, a), target: bundle, writable, manual: !writable };
    }
    return { kind: 'none', name: null, manual: true };
  }
  function allNames(v) {
    return ['SHA256SUMS.txt', core.assetName(v, process.platform, process.arch, 'appimage'), core.assetName(v, process.platform, process.arch, 'deb')].filter(Boolean);
  }

  /* ---------- check ---------- */
  async function latestRelease() {
    let r;
    try {
      r = await fetchOk(API, { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' });
      if (r.ok) { const info = core.fromApi(await r.json()); if (info) return info; throw new Error('no release'); }
      if (r.status === 404) throw Object.assign(new Error('no release yet'), { code: 'none' });
      diag('update API ' + r.status + ' → fallback');
    } catch (e) { if (e.code === 'none') throw e; diag('update API: ' + e.message + ' → fallback'); }
    // rate-limited (403/429) or API unreachable: follow the release page redirect
    r = await fetchOk(WEB, { Accept: 'text/html' });
    const info = core.fromRedirect(r.url, [allNames]);
    if (!info) throw new Error('fallback: no tag in ' + r.url);
    return info;
  }

  async function check(manual) {
    if (busy) return busy;
    busy = (async () => {
      if (st.phase === 'downloading') return status();
      if (st.phase !== 'ready') set({ phase: 'checking', error: '' });
      try {
        const rel = await latestRelease();
        cfg.lastCheck = Date.now(); saveCfg();
        const latest = { version: rel.version, tag: rel.tag, notes: rel.notes, page: rel.page, published: rel.published };
        if (!core.isNewer(rel.version, CURRENT)) { set({ phase: 'uptodate', latest }); return status(); }
        if (st.phase === 'ready' && st.latest && st.latest.version === rel.version) return status();
        set({ latest, phase: 'available' });
        await download(rel);
      } catch (e) {
        diag('update check: ' + (e.stack || e));
        cfg.lastCheck = cfg.lastCheck || 0;
        if (st.phase !== 'ready') set({ phase: e.code === 'none' ? 'uptodate' : 'error', error: String(e.message || e) });
      }
      return status();
    })().finally(() => { busy = null; });
    return busy;
  }

  /* ---------- download + verify ---------- */
  async function sha256File(f) {
    return new Promise((res, rej) => { const h = crypto.createHash('sha256'); fs.createReadStream(f).on('data', (d) => h.update(d)).on('end', () => res(h.digest('hex'))).on('error', rej); });
  }
  async function download(rel) {
    const pl = plan(rel.version);
    if (!pl.name) { set({ phase: 'available', manual: true, kind: 'none' }); return; }
    const asset = core.pickAsset(rel.assets, pl.name) || (rel.source === 'redirect' ? { name: pl.name, url: core.downloadUrl(rel.tag, pl.name), size: 0 } : null);
    if (!asset) { set({ phase: 'available', manual: true, kind: pl.kind, error: 'no asset ' + pl.name }); return; }
    const sumsAsset = core.pickAsset(rel.assets, 'SHA256SUMS.txt') || { url: core.downloadUrl(rel.tag, 'SHA256SUMS.txt') };
    const r0 = await fetchOk(sumsAsset.url);
    if (!r0.ok) throw new Error('SHA256SUMS.txt ' + r0.status);
    const sums = core.parseSums(await r0.text());
    if (!sums[pl.name]) throw new Error('SHA256SUMS.txt has no ' + pl.name);

    // where the file goes
    let dir;
    if (pl.kind === 'appimage' && pl.writable) dir = path.dirname(pl.target);
    else if (pl.kind === 'portable' && pl.writable) dir = path.dirname(pl.target);
    else if (pl.kind === 'mac' && pl.writable) dir = path.join(os.tmpdir(), 'UpoharKhata-update');
    else dir = outDir();
    fs.mkdirSync(dir, { recursive: true });
    let final = path.join(dir, pl.kind === 'appimage' && pl.writable ? '.' + pl.name + '.update' : pl.name);
    if (pl.target && path.resolve(final) === path.resolve(pl.target)) final += '.new';
    const part = final + '.part';

    set({ phase: 'downloading', kind: pl.kind, manual: !!pl.manual, progress: { got: 0, total: asset.size || 0 }, error: '' });
    const r = await fetchOk(asset.url, { Accept: 'application/octet-stream' });
    if (!r.ok || !r.body) throw new Error('download ' + r.status);
    const total = +r.headers.get('content-length') || asset.size || 0;
    const h = crypto.createHash('sha256');
    const ws = fs.createWriteStream(part);
    let got = 0, lastEmit = 0;
    try {
      const reader = r.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const b = Buffer.from(value.buffer, value.byteOffset, value.byteLength);
        h.update(b); got += b.length;
        if (!ws.write(b)) await new Promise((res) => ws.once('drain', res));
        const now = Date.now();
        if (now - lastEmit > 250) { lastEmit = now; set({ progress: { got, total } }); }
      }
      await new Promise((res, rej) => ws.end((e) => (e ? rej(e) : res())));
    } catch (e) { try { ws.destroy(); fs.rmSync(part, { force: true }); } catch (x) {} throw e; }
    const hex = h.digest('hex');
    if (!core.checksumOk(sums, pl.name, hex)) { fs.rmSync(part, { force: true }); throw new Error('checksum mismatch for ' + pl.name); }
    fs.rmSync(final, { force: true }); fs.renameSync(part, final);
    if (pl.kind === 'appimage') { try { fs.chmodSync(final, 0o755); } catch (e) {} }
    let extracted = '';
    if (pl.kind === 'mac' && pl.writable) {
      const ex = path.join(dir, 'app-' + rel.version); fs.rmSync(ex, { recursive: true, force: true }); fs.mkdirSync(ex, { recursive: true });
      execFileSync('/usr/bin/ditto', ['-x', '-k', final, ex]);
      const a = fs.readdirSync(ex).find((n) => /\.app$/i.test(n));
      if (!a) throw new Error('zip has no .app');
      extracted = path.join(ex, a);
    }
    cfg.ready = { version: rel.version, file: final, kind: pl.kind, sha: hex, target: pl.target || '', manual: !!pl.manual, extracted };
    saveCfg();
    set({ phase: 'ready', progress: { got, total: total || got }, file: final, kind: pl.kind, manual: !!pl.manual });
  }

  /* ---------- install ---------- */
  function cleanupOld() {
    const r = cfg.ready;
    if (r && !core.isNewer(r.version, CURRENT)) {
      if (r.file && !r.manual) { try { fs.rmSync(r.file, { force: true }); } catch (e) {} }
      if (r.extracted) { try { fs.rmSync(path.dirname(r.extracted), { recursive: true, force: true }); } catch (e) {} }
      cfg.ready = null; saveCfg();
    }
  }
  function replaceAppImage(r) {
    fs.chmodSync(r.file, 0o755);
    fs.renameSync(r.file, r.target);      // same directory → atomic; the running process keeps its mounted old image
    cfg.ready = null; saveCfg();
  }
  function moveToDownloads(r) {
    try { const d = path.join(outDir(), path.basename(r.file).replace(/^\./, '').replace(/\.update$|\.new$/, '')); fs.copyFileSync(r.file, d); if (r.kind === 'appimage') fs.chmodSync(d, 0o755); return d; } catch (e) { return ''; }
  }
  async function install() {
    const r = cfg.ready;
    if (!r || !fs.existsSync(r.file)) { set({ phase: 'error', error: 'update file missing' }); return { ok: false }; }
    if (r.manual) { shell.showItemInFolder(r.file); if (r.kind === 'deb') shell.openPath(r.file); return { ok: true, manual: true, file: r.file }; }
    installing = true;
    try {
      if (r.kind === 'appimage') {
        replaceAppImage(r);
        app.relaunch({ execPath: r.target, args: process.argv.slice(1).filter((a) => !/^--updated/.test(a)).concat(['--updated=' + r.version]) });
        app.exit(0);
        return { ok: true };
      }
      if (r.kind === 'portable') {
        const cmd = path.join(os.tmpdir(), 'upoharkhata-update-' + Date.now() + '.cmd');
        const q = (s) => s.replace(/%/g, '%%');
        fs.writeFileSync(cmd, ['@echo off', 'chcp 65001 >nul', 'set N=0', ':wait', 'ping -n 2 127.0.0.1 >nul',
          'move /Y "' + q(r.file) + '" "' + q(r.target) + '" >nul 2>&1', 'if not errorlevel 1 goto ok', 'set /a N+=1', 'if %N% LSS 120 goto wait',
          'start "" "' + q(r.file) + '"', 'goto end', ':ok', 'start "" "' + q(r.target) + '"', ':end', '(goto) 2>nul & del "%~f0"', ''].join('\r\n'), 'utf8');
        spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/c', cmd], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
        cfg.ready = null; saveCfg();
        setTimeout(() => app.quit(), 200);
        return { ok: true };
      }
      if (r.kind === 'mac') {
        const sh = path.join(os.tmpdir(), 'upoharkhata-update-' + Date.now() + '.sh');
        const q = (s) => "'" + String(s).replace(/'/g, "'\\''") + "'";
        fs.writeFileSync(sh, ['#!/bin/sh', 'PID=' + process.pid, 'APP=' + q(r.target), 'NEW=' + q(r.extracted),
          'i=0; while kill -0 $PID 2>/dev/null && [ $i -lt 120 ]; do sleep 0.5; i=$((i+1)); done',
          'rm -rf "$APP.old"', 'if mv "$APP" "$APP.old" && /usr/bin/ditto "$NEW" "$APP"; then rm -rf "$APP.old"; else rm -rf "$APP"; mv "$APP.old" "$APP"; fi',
          '/usr/bin/xattr -dr com.apple.quarantine "$APP" 2>/dev/null', 'rm -rf "$(dirname "$NEW")"', '/usr/bin/open "$APP"', 'rm -f "$0"', ''].join('\n'), { mode: 0o755 });
        spawn('/bin/sh', [sh], { detached: true, stdio: 'ignore' }).unref();
        cfg.ready = null; saveCfg();
        setTimeout(() => app.quit(), 200);
        return { ok: true };
      }
    } catch (e) {
      installing = false;
      diag('update install: ' + (e.stack || e));
      const kept = moveToDownloads(r);
      cfg.ready = Object.assign({}, r, { manual: true, file: kept || r.file }); saveCfg();
      set({ phase: 'ready', manual: true, file: kept || r.file, error: 'replace failed: ' + (e.code || e.message) });
      return { ok: false, manual: true, file: kept || r.file };
    }
    return { ok: false };
  }

  /* AppImage: an update that is ready is applied when the app quits normally (no relaunch). */
  app.on('will-quit', () => {
    const r = cfg.ready;
    if (installing || !r || r.manual || r.kind !== 'appimage' || !core.isNewer(r.version, CURRENT)) return;
    try { if (fs.existsSync(r.file)) replaceAppImage(r); } catch (e) { diag('update on quit: ' + e); }
  });

  async function restore() {
    cleanupOld();
    const r = cfg.ready;
    if (r && core.isNewer(r.version, CURRENT) && r.file && fs.existsSync(r.file)) {
      try {
        if ((await sha256File(r.file)) === r.sha) { set({ phase: 'ready', latest: { version: r.version, notes: '', page: core.RELEASES + '/tag/v' + r.version }, file: r.file, kind: r.kind, manual: !!r.manual }); return true; }
      } catch (e) {}
      cfg.ready = null; saveCfg();
    }
    return false;
  }

  function start() {
    restore().then(() => {
      if (cfg.auto) setTimeout(() => check(false), +process.env.UPOHAR_UPDATE_DELAY_MS || 8000);
      timer = setInterval(() => { if (cfg.auto) check(false); }, INTERVAL);
    });
  }

  return {
    start, check, install, status,
    setAuto(v) { cfg.auto = !!v; saveCfg(); emit(); if (cfg.auto && Date.now() - (cfg.lastCheck || 0) > SIX_H) check(false); return status(); },
    openFile() { const r = cfg.ready; if (r && r.file && fs.existsSync(r.file)) { shell.showItemInFolder(r.file); return true; } return false; },
    openPage() { const u = (st.latest && st.latest.page) || core.WEB_LATEST; if (/^https:\/\/github\.com\//.test(u)) shell.openExternal(u); return true; }
  };
};
