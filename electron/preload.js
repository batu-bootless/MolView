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
  protocols: {
    load: () => ipcRenderer.invoke('protocols:load'),
    save: (data) => ipcRenderer.invoke('protocols:save', data),
    import: () => ipcRenderer.invoke('protocols:import'),
  },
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
  ai: {
    info: () => ipcRenderer.invoke('ai:info'),
    probe: () => ipcRenderer.invoke('ai:probe'),
    download: (id) => ipcRenderer.invoke('ai:download', id),
    cancel: (id) => ipcRenderer.invoke('ai:cancel', id),
    importModel: () => ipcRenderer.invoke('ai:import'),
    chooseModelsDir: (opts) => ipcRenderer.invoke('ai:models-dir', opts || {}),
    historyList: (query) => ipcRenderer.invoke('ai:history-list', query || ''),
    historyGet: (id) => ipcRenderer.invoke('ai:history-get', id),
    historySave: (conv) => ipcRenderer.invoke('ai:history-save', conv),
    historyDelete: (id) => ipcRenderer.invoke('ai:history-delete', id),
    historyClear: () => ipcRenderer.invoke('ai:history-clear'),
    historyExport: (id) => ipcRenderer.invoke('ai:history-export', id),
    remove: (id) => ipcRenderer.invoke('ai:delete', id),
    warm: () => ipcRenderer.invoke('ai:warm'),
    idle: () => ipcRenderer.invoke('ai:idle'),
    unload: () => ipcRenderer.invoke('ai:unload'),
    chat: (opts) => ipcRenderer.invoke('ai:chat', opts),
    abort: (id) => ipcRenderer.invoke('ai:abort', id),
    reset: () => ipcRenderer.invoke('ai:reset'),
    toolResult: (callId, result) => ipcRenderer.invoke('ai:tool-result', { callId, result }),
    keyStatus: () => ipcRenderer.invoke('ai:key-status'),
    setKey: (key) => ipcRenderer.invoke('ai:key-set', key),
    clearKey: () => ipcRenderer.invoke('ai:key-clear'),
    openKeyPage: () => ipcRenderer.invoke('ai:key-page'),
    index: () => ipcRenderer.invoke('ai:index'),
    search: (query, limit) => ipcRenderer.invoke('ai:search', { query, limit }),
    onEvent: (cb) => subscribe('ai:event', cb),
    onProgress: (cb) => subscribe('ai:progress', cb),
  },
});
