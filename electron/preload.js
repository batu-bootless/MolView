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
  takePendingFile: () => ipcRenderer.invoke('file:pending'),
  info: () => ipcRenderer.invoke('app:info'),
  onMenu: (cb) => subscribe('menu', cb),
  onOpenFile: (cb) => subscribe('open-file', cb),
});
