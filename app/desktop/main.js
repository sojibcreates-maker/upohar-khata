/* উপহার খাতা (Upohar Khata) v2.5 — desktop shell (Electron).
   Loads the same web app as Android (web/). The app window is offline: every http(s)/ws request from it is cancelled.
   The only network use is the updater (updater.js, main process, own session limited to GitHub release hosts).
   No telemetry. Data = localStorage of the file:// origin inside userData. */
'use strict';
const { app, BrowserWindow, ipcMain, shell, clipboard, nativeImage, Menu, dialog, Notification, session } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const APP_ID = 'com.upohar.khata';
const VERSION = app.getVersion();
const WEB = path.join(__dirname, 'web');
const WEB_URL = pathToFileURL(WEB).href + '/';

// ASCII, stable data folder on every OS (Windows %APPDATA%\UpoharKhata, macOS ~/Library/Application Support/UpoharKhata, Linux ~/.config/UpoharKhata)
app.setPath('userData', path.join(app.getPath('appData'), 'UpoharKhata'));
const UD = app.getPath('userData');
const CACHE = path.join(UD, 'cache');
const createUpdater = require('./updater.js');
let updater = null;
const REG_FILE = path.join(UD, 'saved_files.json');
const CRASH = path.join(UD, 'crash_log.txt'), CRASH_LAST = path.join(UD, 'crash_log_last.txt'), DIAG = path.join(UD, 'diag_log.txt');
if (process.platform === 'win32') app.setAppUserModelId(APP_ID);

/* ---------- crash / diagnostics log ---------- */
function header() { return 'Upohar Khata ' + VERSION + ' (desktop)\nOS: ' + process.platform + ' ' + process.getSystemVersion() + ' ' + process.arch + '\nElectron: ' + process.versions.electron + '\nTime: ' + new Date().toISOString() + '\n'; }
function writeCrash(what) { try { fs.mkdirSync(UD, { recursive: true }); fs.writeFileSync(CRASH, header() + what + '\n'); } catch (e) {} }
function diag(line) { try { fs.appendFileSync(DIAG, new Date().toISOString() + ' ' + line + '\n'); } catch (e) {} }
process.on('uncaughtException', (e) => { writeCrash('Main process: ' + (e && e.stack || e)); });

/* ---------- single instance ---------- */
if (!app.requestSingleInstanceLock()) { app.quit(); }
let win = null;
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });

/* ---------- saved files registry ---------- */
let REG = {};
try { REG = JSON.parse(fs.readFileSync(REG_FILE, 'utf8')) || {}; } catch (e) { REG = {}; }
function saveReg() { try { fs.writeFileSync(REG_FILE, JSON.stringify(REG)); } catch (e) { diag('registry: ' + e); } }
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function outDir() {
  let dl = app.getPath('downloads');
  if (path.resolve(dl) === path.resolve(app.getPath('home'))) dl = path.join(dl, 'Downloads');   // Linux without XDG user dirs
  const d = path.join(dl, 'UpoharKhata'); fs.mkdirSync(d, { recursive: true }); return d; }
function safeName(n, ext) {
  let s = String(n || 'file').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 120) || 'file';
  if (ext && !s.toLowerCase().endsWith(ext)) s += ext;
  return s;
}
function unique(dir, name) {
  let p = path.join(dir, name); if (!fs.existsSync(p)) return p;
  const ext = path.extname(name), base = name.slice(0, name.length - ext.length);
  for (let i = 1; i < 1000; i++) { p = path.join(dir, base + ' (' + i + ')' + ext); if (!fs.existsSync(p)) return p; }
  return path.join(dir, base + '_' + Date.now() + ext);
}
function pruneCache() {
  try {
    fs.mkdirSync(CACHE, { recursive: true });
    const old = Date.now() - 3 * 864e5;
    for (const f of fs.readdirSync(CACHE)) { const p = path.join(CACHE, f); try { if (fs.statSync(p).mtimeMs < old) fs.rmSync(p, { recursive: true, force: true }); } catch (e) {} }
  } catch (e) {}
}

/* ---------- window ---------- */
function createWindow() {
  win = new BrowserWindow({
    width: 1200, height: 820, minWidth: 380, minHeight: 640, show: false, backgroundColor: '#FBF7F7',
    title: 'উপহার খাতা', icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, webSecurity: true }
  });
  win.once('ready-to-show', () => win.show());
  win.loadFile(path.join(WEB, 'index.html'));
  win.webContents.on('render-process-gone', (_e, d) => {
    writeCrash('Renderer process gone: reason=' + d.reason + ' exitCode=' + d.exitCode);
    if (d.reason !== 'clean-exit' && win && !win.isDestroyed()) setTimeout(() => win.loadFile(path.join(WEB, 'index.html')), 500);
  });
  win.on('closed', () => { win = null; });
}

/* ---------- menu (Bangla, minimal) ---------- */
function buildMenu() {
  const about = () => dialog.showMessageBox(win, { type: 'info', title: 'উপহার খাতা', message: 'উপহার খাতা ' + VERSION,
    detail: 'অফলাইন উপহার ও চাঁদার হিসাব। সব তথ্য শুধু এই কম্পিউটারে থাকে — কোনো সার্ভার নেই, কোনো সিঙ্ক নেই।\nMade with ❤ in Doha by Sojib', buttons: ['ঠিক আছে'] });
  const tpl = [];
  if (process.platform === 'darwin') tpl.push({ label: 'উপহার খাতা', submenu: [{ label: 'উপহার খাতা সম্পর্কে', click: about }, { type: 'separator' }, { role: 'hide', label: 'লুকান' }, { role: 'unhide', label: 'সব দেখান' }, { type: 'separator' }, { role: 'quit', label: 'বন্ধ করুন' }] });
  tpl.push({ label: 'ফাইল', submenu: [{ label: 'সেভ করা ফাইলের ফোল্ডার', click: () => shell.openPath(outDir()) }, { type: 'separator' }, process.platform === 'darwin' ? { role: 'close', label: 'উইন্ডো বন্ধ' } : { role: 'quit', label: 'বন্ধ করুন' }] });
  tpl.push({ label: 'সম্পাদনা', submenu: [{ role: 'undo', label: 'আগের অবস্থা' }, { role: 'redo', label: 'আবার করুন' }, { type: 'separator' }, { role: 'cut', label: 'কাট' }, { role: 'copy', label: 'কপি' }, { role: 'paste', label: 'পেস্ট' }, { role: 'selectAll', label: 'সব নির্বাচন' }] });
  tpl.push({ label: 'দেখুন', submenu: [{ role: 'zoomIn', label: 'বড় করুন' }, { role: 'zoomOut', label: 'ছোট করুন' }, { role: 'resetZoom', label: 'আসল আকার' }, { type: 'separator' }, { role: 'togglefullscreen', label: 'পূর্ণ পর্দা' }] });
  tpl.push({ label: 'সাহায্য', submenu: [{ label: 'উপহার খাতা সম্পর্কে', click: about }] });
  Menu.setApplicationMenu(Menu.buildFromTemplate(tpl));
}

/* ---------- report rendering (hidden windows) ---------- */
function writeReport(id, html, zoom) {
  fs.mkdirSync(CACHE, { recursive: true });
  const head = '<head><base href="' + WEB_URL + '">' + (zoom ? '<style>html{zoom:' + zoom + '}</style>' : '');
  const p = path.join(CACHE, 'report_' + id + (zoom ? '_z' : '') + '.html');
  fs.writeFileSync(p, String(html).replace('<head>', head));
  return p;
}
function hiddenWin(w, h, offscreen) {
  return new BrowserWindow({ show: false, width: w, height: h, useContentSize: true, paintWhenInitiallyHidden: true, enableLargerThanScreen: true,
    webPreferences: { offscreen: !!offscreen, sandbox: true, contextIsolation: true, nodeIntegration: false, javascript: true, spellcheck: false } });
}
async function waitPages(w, ms) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const r = await w.webContents.executeJavaScript('window.__pageErr ? -1 : (window.__pages || 0)', true).catch(() => 0);
    if (r === -1) throw Object.assign(new Error(await w.webContents.executeJavaScript('String(window.__pageErr)')), { code: 'render' });
    if (r > 0) return r;
    await new Promise((res) => setTimeout(res, 100));
  }
  throw Object.assign(new Error('layout timeout'), { code: 'timeout' });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const withTimeout = (p, ms, msg) => Promise.race([p, new Promise((_r, rej) => setTimeout(() => rej(new Error(msg)), ms))]);

async function makePdf(sender, html, name) {
  const id = uid();
  const prog = (p) => { try { sender.send('pdf:progress', p); } catch (e) {} };
  prog({ stage: 'layout' });
  const src = writeReport(id, html, 0);
  let w = hiddenWin(794, 1123, true), n = 0, pdf;
  try {
    await w.loadFile(src);
    n = await waitPages(w, 30000);
    await w.webContents.executeJavaScript('__showPage(-1)');
    prog({ stage: 'page', page: n, pages: n });
    pdf = await withTimeout(w.webContents.printToPDF({ pageSize: 'A4', printBackground: true, preferCSSPageSize: true, margins: { marginType: 'none' }, landscape: false, generateDocumentOutline: false }), 45000, 'printToPDF timeout');
  } catch (e) { if (!w.isDestroyed()) w.destroy(); throw e; }
  prog({ stage: 'save', page: n, pages: n });
  let file;
  try { file = unique(outDir(), safeName(name, '.pdf')); fs.writeFileSync(file, pdf); }
  catch (e) { if (!w.isDestroyed()) w.destroy(); throw Object.assign(e, { code: 'write' }); }
  // page images for the in-app viewer: same window/layout as the PDF, each page captured at 2x through the DevTools protocol
  // (Emulation device scale factor 2 + captureBeyondViewport, so the screen size never clips a page)
  const pagesDir = path.join(CACHE, 'pv_' + id), pages = [];
  try {
    fs.mkdirSync(pagesDir, { recursive: true });
    const dbg = w.webContents.debugger;
    dbg.attach('1.3');
    await dbg.sendCommand('Emulation.setDeviceMetricsOverride', { width: 794, height: 1123, deviceScaleFactor: 2, mobile: false });
    for (let i = 0; i < n; i++) {
      await w.webContents.executeJavaScript('__showPage(' + i + ')');
      await sleep(60);
      const shot = await withTimeout(dbg.sendCommand('Page.captureScreenshot', { format: 'jpeg', quality: 88, captureBeyondViewport: true, fromSurface: true,
        clip: { x: 0, y: 0, width: 793.7, height: 1122.5, scale: 1 } }), 15000, 'capture timeout');
      const pf = path.join(pagesDir, 'p' + (i + 1) + '.jpg');
      fs.writeFileSync(pf, Buffer.from(shot.data, 'base64')); pages.push(pathToFileURL(pf).href);
    }
    try { dbg.detach(); } catch (e) {}
  } catch (e) { diag('viewer pages: ' + e); pages.length = 0; }
  finally { if (!w.isDestroyed()) w.destroy(); }
  REG[id] = { path: file, name: path.basename(file), mime: 'application/pdf', kind: 'pdf', html: src, pages: pages, t: Date.now() };
  saveReg();
  return { ok: true, id, name: path.basename(file), path: file, saved: true, pages: n, size: pdf.length };
}

async function printHtmlFile(src) {
  const w = hiddenWin(794, 1123, false);
  try {
    await w.loadFile(src);
    await waitPages(w, 30000);
    await w.webContents.executeJavaScript('__showPage(-1)');
    return await new Promise((res) => {
      w.webContents.print({ printBackground: true, pageSize: 'A4', margins: { marginType: 'none' } }, (ok, why) => { res({ ok: ok || why === 'cancelled', why }); });
    });
  } finally { setTimeout(() => { if (!w.isDestroyed()) w.destroy(); }, 1000); }
}

/* ---------- reminders: system notifications while the app runs ---------- */
let REM = [], fired = new Set();
function checkReminders() {
  const now = Date.now();
  for (const r of REM) {
    if (r.at <= now && now - r.at < 6 * 3600e3 && !fired.has(r.id + ':' + r.at)) {
      fired.add(r.id + ':' + r.at);
      if (!Notification.isSupported()) continue;
      const n = new Notification({ title: r.title || 'উপহার খাতা', body: r.body || '', icon: path.join(__dirname, 'icon.png') });
      n.on('click', () => { if (win) { win.show(); win.focus(); win.webContents.send('rem:open'); } });
      n.show();
    }
  }
}

/* ---------- IPC ---------- */
function regId(id) { const r = REG[id]; if (!r || !fs.existsSync(r.path)) return null; return r; }
ipcMain.on('app:version', (e) => { e.returnValue = VERSION; });
ipcMain.handle('file:save', async (_e, o) => {
  try {
    const ext = path.extname(String(o.name || '')) || (o.mime === 'image/png' ? '.png' : '');
    const file = unique(outDir(), safeName(o.name, ext));
    const buf = o.isB64 ? Buffer.from(String(o.data || ''), 'base64') : Buffer.from(String(o.data || ''), 'utf8');
    fs.writeFileSync(file, buf);
    const id = uid(); REG[id] = { path: file, name: path.basename(file), mime: o.mime, kind: o.kind || 'file', t: Date.now() }; saveReg();
    return { ok: true, id, name: path.basename(file), path: file, saved: true, size: buf.length };
  } catch (e) { diag('save: ' + e); return { ok: false, code: 'save', error: String(e.message || e) }; }
});
ipcMain.handle('file:open', async (_e, id) => { const r = regId(id); if (!r) return { ok: false }; const err = await shell.openPath(r.path); return { ok: !err, error: err }; });
ipcMain.handle('file:reveal', async (_e, id) => { const r = regId(id); if (r) shell.showItemInFolder(r.path); return { ok: !!r }; });
ipcMain.handle('file:copyPath', async (_e, id) => { const r = regId(id); if (r) clipboard.writeText(r.path); return { ok: !!r }; });
ipcMain.handle('clip:text', async (_e, s) => { clipboard.writeText(s); return true; });
ipcMain.handle('clip:image', async (_e, o) => {
  const img = nativeImage.createFromBuffer(Buffer.from(String(o.b64 || ''), 'base64'));
  if (o.text) clipboard.write({ image: img, text: o.text }); else clipboard.writeImage(img);
  return true;
});
ipcMain.handle('open:external', async (_e, u) => {
  if (!/^(https?:|mailto:|tel:)/i.test(u)) return false;
  try { await shell.openExternal(u); return true; } catch (e) { return false; }
});
ipcMain.handle('pdf:make', async (e, o) => {
  try { return await makePdf(e.sender, o.html, o.name); }
  catch (err) { diag('pdf: ' + (err.stack || err)); return { ok: false, code: err.code || 'render', error: String(err.message || err) }; }
});
ipcMain.on('pdf:pages', (e, id) => {
  const r = REG[id];
  const ok = !!(r && r.pages && r.pages.length && r.pages.every((u) => { try { return fs.existsSync(new URL(u)); } catch (x) { return false; } }));
  e.returnValue = JSON.stringify(ok ? { ok: true, name: r.name, pages: r.pages } : { ok: false });
});
ipcMain.handle('print:saved', async (_e, id) => {
  const r = REG[id]; if (!r || !r.html || !fs.existsSync(r.html)) return { ok: false };
  try { return await printHtmlFile(r.html); } catch (e) { diag('print: ' + e); return { ok: false }; }
});
ipcMain.handle('print:html', async (_e, html) => {
  try { return await printHtmlFile(writeReport(uid(), html, 0)); } catch (e) { diag('print: ' + e); return { ok: false }; }
});
ipcMain.handle('rem:sync', async (_e, list) => { REM = Array.isArray(list) ? list.filter((x) => x && x.at) : []; checkReminders(); return true; });
ipcMain.on('crash:log', (e) => {
  const rd = (p) => { try { return fs.readFileSync(p, 'utf8'); } catch (x) { return ''; } };
  const text = rd(CRASH);
  e.returnValue = JSON.stringify({ pending: !!text, text: text, last: rd(CRASH_LAST), diag: rd(DIAG).slice(-4000) });
});
ipcMain.on('crash:seen', () => { try { if (fs.existsSync(CRASH)) fs.renameSync(CRASH, CRASH_LAST); } catch (e) {} });
ipcMain.on('crash:delete', () => { for (const p of [CRASH, CRASH_LAST, DIAG]) { try { fs.rmSync(p, { force: true }); } catch (e) {} } });

/* ---------- updates (GitHub Releases; see updater.js) ---------- */
/* v2.5: encrypted auto backups (the page encrypts; this only writes, lists, prunes) */
function abDir() { return path.join(app.getPath('documents'), 'UpoharKhata', 'AutoBackup'); }
function abItems() {
  try { return fs.readdirSync(abDir()).filter((n) => /^UpoharKhata_auto_.*\.ukb$/.test(n)).map((n) => { const st = fs.statSync(path.join(abDir(), n)); return { name: n, time: st.mtimeMs, size: st.size }; }).sort((a, b) => (a.name < b.name ? 1 : -1)); }
  catch (e) { return []; }
}
ipcMain.handle('ab:save', async (_e, o) => {
  try {
    fs.mkdirSync(abDir(), { recursive: true });
    const name = safeName(String(o.name || 'UpoharKhata_auto.ukb'), '.ukb');
    fs.writeFileSync(path.join(abDir(), name), String(o.content || ''), 'utf8');
    let removed = 0; abItems().slice(Math.max(1, +o.keep || 5)).forEach((it) => { try { fs.rmSync(path.join(abDir(), it.name)); removed++; } catch (e) {} });
    return { ok: true, name, path: path.join(abDir(), name), removed };
  } catch (e) { diag('autobackup: ' + e); return { ok: false, error: String(e.message || e) }; }
});
ipcMain.on('ab:list', (e) => { e.returnValue = JSON.stringify(abItems()); });
ipcMain.on('ab:read', (e, n) => { try { e.returnValue = abItems().some((x) => x.name === n) ? fs.readFileSync(path.join(abDir(), n), 'utf8') : ''; } catch (err) { e.returnValue = ''; } });
ipcMain.on('ab:folder', (e) => { e.returnValue = abDir(); });
ipcMain.on('upd:state', (e) => { e.returnValue = JSON.stringify(updater ? updater.status() : {}); });
ipcMain.handle('upd:check', async () => (updater ? updater.check(true) : {}));
ipcMain.handle('upd:setAuto', async (_e, v) => (updater ? updater.setAuto(v) : {}));
ipcMain.handle('upd:install', async () => (updater ? updater.install() : { ok: false }));
ipcMain.handle('upd:openFile', async () => (updater ? updater.openFile() : false));
ipcMain.handle('upd:openPage', async () => (updater ? updater.openPage() : false));

/* ---------- security: offline only, no new windows, no navigation away ---------- */
app.on('web-contents-created', (_e, wc) => {
  wc.setWindowOpenHandler(({ url }) => { if (/^(https?:|mailto:|tel:)/i.test(url)) shell.openExternal(url).catch(() => {}); return { action: 'deny' }; });
  wc.on('will-navigate', (ev, url) => { if (!url.startsWith('file://')) { ev.preventDefault(); if (/^(https?:|mailto:|tel:)/i.test(url)) shell.openExternal(url).catch(() => {}); } });
  wc.on('will-attach-webview', (ev) => ev.preventDefault());
});

app.whenReady().then(() => {
  const ses = session.defaultSession;
  ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*', 'ftp://*/*'] }, (_d, cb) => cb({ cancel: true }));
  ses.setPermissionRequestHandler((_wc, perm, cb) => cb(perm === 'notifications' || perm === 'clipboard-sanitized-write'));
  ses.setPermissionCheckHandler((_wc, perm) => perm === 'notifications' || perm === 'clipboard-sanitized-write');
  pruneCache();
  buildMenu();
  createWindow();
  setInterval(checkReminders, 20000);
  if (process.env.UPOHAR_NO_UPDATE !== '1') {
    updater = createUpdater({ app, session, shell, getWin: () => win, outDir, diag, userData: UD });
    updater.start();
  }
  app.on('activate', () => { if (!win) createWindow(); else win.show(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
