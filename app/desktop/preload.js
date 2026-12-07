/* উপহার খাতা desktop — preload (contextIsolation on, sandboxed). Exposes a small, fixed API as window.upoharDesktop;
   web/js/platform.js turns it into the same bridge the Android app uses. Nothing here reaches the network
   (update checks run in the main process, see updater.js). */
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const os = process.platform === 'win32' ? 'win' : process.platform === 'darwin' ? 'mac' : 'linux';

contextBridge.exposeInMainWorld('upoharDesktop', {
  os: os,
  version: ipcRenderer.sendSync('app:version'),
  // files (saved to Downloads/UpoharKhata, like the Android app)
  saveFile: (name, mime, data, isB64, kind) => ipcRenderer.invoke('file:save', { name, mime, data, isB64, kind }),
  openSaved: (id) => ipcRenderer.invoke('file:open', id),
  reveal: (id) => ipcRenderer.invoke('file:reveal', id),
  copyPath: (id) => ipcRenderer.invoke('file:copyPath', id),
  copyText: (s) => ipcRenderer.invoke('clip:text', String(s || '')),
  copyImage: (b64, text) => ipcRenderer.invoke('clip:image', { b64, text }),
  openExternal: (u) => ipcRenderer.invoke('open:external', String(u || '')),
  // PDF (printToPDF of the paginated A4 report) + page images for the in-app viewer
  makePdf: (html, name) => ipcRenderer.invoke('pdf:make', { html, name }),
  onPdfProgress: (fn) => ipcRenderer.on('pdf:progress', (_e, p) => fn(p)),
  pdfPages: (id) => ipcRenderer.sendSync('pdf:pages', id),
  printSaved: (id) => ipcRenderer.invoke('print:saved', id),
  printHtml: (html) => ipcRenderer.invoke('print:html', html),
  // reminders (system notifications while the app runs)
  syncReminders: (list) => ipcRenderer.invoke('rem:sync', list),
  onOpenReminders: (fn) => ipcRenderer.on('rem:open', () => fn()),
  // updates (main-process updater; status pushed on 'upd:status')
  updState: () => ipcRenderer.sendSync('upd:state'),
  updCheck: () => ipcRenderer.invoke('upd:check'),
  updSetAuto: (v) => ipcRenderer.invoke('upd:setAuto', !!v),
  updInstall: () => ipcRenderer.invoke('upd:install'),
  updOpenFile: () => ipcRenderer.invoke('upd:openFile'),
  updOpenPage: () => ipcRenderer.invoke('upd:openPage'),
  onUpdStatus: (fn) => ipcRenderer.on('upd:status', (_e, s) => fn(s)),
  // crash log
  crashLog: () => ipcRenderer.sendSync('crash:log'),
  crashSeen: () => ipcRenderer.send('crash:seen'),
  crashDelete: () => ipcRenderer.send('crash:delete'),
  // v2.5 encrypted auto backup in Documents/UpoharKhata/AutoBackup
  abSave: (name, content, keep) => ipcRenderer.invoke('ab:save', { name, content, keep }),
  abList: () => ipcRenderer.sendSync('ab:list'),
  abRead: (name) => ipcRenderer.sendSync('ab:read', String(name || '')),
  abFolder: () => ipcRenderer.sendSync('ab:folder')
});
