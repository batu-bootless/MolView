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
  exportPDF: (html, defaultName, footer, opts = {}) => ipcRenderer.invoke('pdf:export', { html, defaultName, footer, page: opts.page, wsId: opts.wsId, direct: !!opts.direct }),
  paste: () => ipcRenderer.invoke('edit:paste'),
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
  workspace: {
    info: () => ipcRenderer.invoke('workspace:info'),
    list: () => ipcRenderer.invoke('workspace:list'),
    tree: () => ipcRenderer.invoke('workspace:tree'),
    templates: (lang) => ipcRenderer.invoke('workspace:templates', lang),
    read: (id) => ipcRenderer.invoke('workspace:read', id),
    thumb: (id) => ipcRenderer.invoke('workspace:thumb', id),
    save: (opts) => ipcRenderer.invoke('workspace:save', opts),
    rename: (opts) => ipcRenderer.invoke('workspace:rename', opts),
    updateMeta: (opts) => ipcRenderer.invoke('workspace:updateMeta', opts),
    duplicate: (id) => ipcRenderer.invoke('workspace:duplicate', id),
    delete: (id) => ipcRenderer.invoke('workspace:delete', id),
    moveProjects: (opts) => ipcRenderer.invoke('workspace:moveProjects', opts),
    createFolder: (opts) => ipcRenderer.invoke('workspace:createFolder', opts),
    renameFolder: (opts) => ipcRenderer.invoke('workspace:renameFolder', opts),
    moveFolder: (opts) => ipcRenderer.invoke('workspace:moveFolder', opts),
    deleteFolder: (folder) => ipcRenderer.invoke('workspace:deleteFolder', folder),
    applyTemplate: (opts) => ipcRenderer.invoke('workspace:applyTemplate', opts),
    reveal: (id) => ipcRenderer.invoke('workspace:reveal', id),
    openFolder: (folder) => ipcRenderer.invoke('workspace:openFolder', folder),
    openDir: () => ipcRenderer.invoke('workspace:openDir'),
    setDir: () => ipcRenderer.invoke('workspace:setDir'),
    import: (folder) => ipcRenderer.invoke('workspace:import', folder),
  },
});
