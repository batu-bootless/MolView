/*
 * Arayüze yalnızca gereken masaüstü işlevlerini açan güvenli köprü.
 * Arayüz bu nesneyi window.desktop olarak görür; tarayıcıda yoktur.
 */
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, cb) {
  const handler = (_e, payload) => cb(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld('desktop', {
  isDesktop: true,
  openFile: () => ipcRenderer.invoke('file:open'),
  saveFile: (opts) => ipcRenderer.invoke('file:save', opts),
  writeFile: (filePath, text) => ipcRenderer.invoke('file:write', { filePath, text }),
  exportPDF: (html, defaultName) => ipcRenderer.invoke('pdf:export', { html, defaultName }),
  setDirty: (value) => ipcRenderer.invoke('app:set-dirty', !!value),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (patch) => ipcRenderer.invoke('settings:set', patch),
  logError: (entry) => ipcRenderer.send('log:renderer', entry),
  logPath: () => ipcRenderer.invoke('log:path'),
  onUpdater: (cb) => subscribe('updater', cb),
  closeWindow: () => ipcRenderer.invoke('app:close'),
  takePendingFile: () => ipcRenderer.invoke('file:pending'),
  info: () => ipcRenderer.invoke('app:info'),
  xtbInfo: () => ipcRenderer.invoke('xtb:info'),
  runXtb: (opts) => ipcRenderer.invoke('xtb:run', opts),
  onMenu: (cb) => subscribe('menu', cb),
  onOpenFile: (cb) => subscribe('open-file', cb),
});
