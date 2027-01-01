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

// Arayüz deposunun (localStorage: son açılanlar, rapor şablonları, kullanıcı parçaları, yerleşim…) yedeği.
// Depo silinir ya da bozulursa (ör. güncelleme sırasında zorla kapanma) eksik kayıtlar açılışta userData'daki
// yedekten geri yazılır; var olan kayıtlara dokunulmaz. Değişiklikler birkaç saniyede bir ve kapanışta yedeklenir.
(() => {
  const PREFIX = 'molview.';
  if (/\/(hesap|rapor)\.html$/.test(window.location.pathname)) return; // depoyu ana pencere yedekler
  let ls = null;
  try { ls = window.localStorage; } catch { return; }
  if (!ls) return;
  try {
    const saved = ipcRenderer.sendSync('store:backup-read');
    if (saved && typeof saved === 'object') {
      for (const k of Object.keys(saved)) {
        if (!k.startsWith(PREFIX) || typeof saved[k] !== 'string') continue;
        try { if (ls.getItem(k) == null) ls.setItem(k, saved[k]); } catch { /* depo dolu */ }
      }
    }
  } catch { /* yedek yok */ }
  let last = '';
  const push = () => {
    try {
      const o = {};
      for (let i = 0; i < ls.length; i++) {
        const k = ls.key(i);
        if (k && k.startsWith(PREFIX)) o[k] = ls.getItem(k);
      }
      const text = JSON.stringify(o);
      if (text === last || text === '{}') return;
      last = text;
      ipcRenderer.send('store:backup-write', o);
    } catch { /* yoksay */ }
  };
  setTimeout(push, Number(process.env.MOLVIEW_STORE_BACKUP_MS) || 4000);
  setInterval(push, Number(process.env.MOLVIEW_STORE_BACKUP_MS) || 15000);
  window.addEventListener('pagehide', push);
})();

contextBridge.exposeInMainWorld('desktop', {
  isDesktop: true,
  noTour: !!process.env.MOLVIEW_TEST && !process.env.MOLVIEW_TOUR, // uçtan uca testlerde tanıtım turu kendiliğinden açılmaz
  openFile: () => ipcRenderer.invoke('file:open'),
  saveFile: (opts) => ipcRenderer.invoke('file:save', opts),
  writeFile: (filePath, text) => ipcRenderer.invoke('file:write', { filePath, text }),
  exportPDF: (html, defaultName, footer, opts = {}) => ipcRenderer.invoke('pdf:export', { html, defaultName, footer, page: opts.page, wsId: opts.wsId, direct: !!opts.direct }),
  paste: (kind) => ipcRenderer.invoke('edit:paste', kind),
  // Açık sekmeler ('tabs') ve tablo sayfaları ('tables'): belge başına dosya (electron/docstore.js)
  docs: (kind) => ({
    index: () => ipcRenderer.invoke('docs:index', kind),
    setIndex: (d) => ipcRenderer.invoke('docs:set-index', kind, d),
    read: (id) => ipcRenderer.invoke('docs:read', kind, id),
    write: (id, text) => ipcRenderer.invoke('docs:write', kind, id, text),
    remove: (id) => ipcRenderer.invoke('docs:remove', kind, id),
    flushSync: (list, idx) => { try { return ipcRenderer.sendSync('docs:flush', kind, list, idx); } catch { return false; } },
  }),
  // Genişletilmiş kütüphane (electron/xl-db.js): işlem adı + bilgi → sonuç
  xl: (op, args) => ipcRenderer.invoke('xl:call', op, args),
  plugins: {
    list: () => ipcRenderer.invoke('plugins:list'),
    read: (id) => ipcRenderer.invoke('plugins:read', id),
    openDir: () => ipcRenderer.invoke('plugins:open-dir'),
  },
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
  engines: {
    status: () => ipcRenderer.invoke('engines:status'),
    capabilities: (opts) => ipcRenderer.invoke('engines:capabilities', opts || {}),
    install: (opts) => ipcRenderer.invoke('engines:install', opts || {}),
    cancel: () => ipcRenderer.invoke('engines:cancel'),
    uninstall: () => ipcRenderer.invoke('engines:uninstall'),
    openDir: () => ipcRenderer.invoke('engines:open-dir'),
    chooseTemp: () => ipcRenderer.invoke('engines:choose-temp'),
    chooseModel: () => ipcRenderer.invoke('engines:choose-model'),
    onProgress: (cb) => subscribe('engines:progress', cb),
  },
  qm: {
    submit: (spec) => ipcRenderer.invoke('qm:submit', spec),
    cancel: (id) => ipcRenderer.invoke('qm:cancel', id),
    resume: (id) => ipcRenderer.invoke('qm:resume', id),
    list: () => ipcRenderer.invoke('qm:list'),
    get: (id, opts) => ipcRenderer.invoke('qm:get', id, opts || {}),
    remove: (id) => ipcRenderer.invoke('qm:delete', id),
    move: (id, dir) => ipcRenderer.invoke('qm:move', id, dir),
    readFile: (id, name, opts) => ipcRenderer.invoke('qm:readFile', id, name, opts || {}),
    cubes: (id, req) => ipcRenderer.invoke('qm:cubes', id, req),
    cancelCubes: (id) => ipcRenderer.invoke('qm:cancelCubes', id),
    saveFile: (id, name) => ipcRenderer.invoke('qm:saveFile', id, name),
    openFolder: (id) => ipcRenderer.invoke('qm:openFolder', id),
    status: () => ipcRenderer.invoke('qm:status'),
    templates: () => ipcRenderer.invoke('qm:templates'),
    saveTemplates: (list) => ipcRenderer.invoke('qm:saveTemplates', list),
    importRecord: (rec) => ipcRenderer.invoke('qm:import', rec),
    importFile: () => ipcRenderer.invoke('qm:importFile'),
    writeFile: (id, name, text) => ipcRenderer.invoke('qm:writeFile', id, name, text),
    chooseProgram: () => ipcRenderer.invoke('qm:chooseProgram'),
    exportText: (name, text, filters, meta) => ipcRenderer.invoke('qm:exportText', name, text, filters || null, meta || null),
    onProgress: (cb) => subscribe('qm-progress', cb),
  },
  // Hesap ve Rapor ayrı pencerede açılır; uçtan uca testlerin çoğu ekranları ana pencerede sürer
  paneWindows: {
    embed: !!process.env.MOLVIEW_EMBED_PANES,
    show: (kind) => ipcRenderer.invoke('panewin:show', kind),
    hide: (kind) => ipcRenderer.invoke('panewin:hide', kind),
    destroy: (kind) => ipcRenderer.invoke('panewin:destroy', kind),
    focusMain: () => ipcRenderer.invoke('panewin:main'),
    onState: (cb) => subscribe('panewin', cb),
  },
  onMenu: (cb) => subscribe('menu', cb),
  menuBar: {
    get: () => ipcRenderer.invoke('menu:bar'),
    popup: (index, x, y) => ipcRenderer.invoke('menu:popup', { index, x, y }),
    onChange: (cb) => subscribe('menu-bar', cb),
  },
  onOpenFile: (cb) => subscribe('open-file', cb),
  activity: {
    log: (ev) => ipcRenderer.invoke('activity:log', ev),
    list: (opts) => ipcRenderer.invoke('activity:list', opts),
    counts: (year) => ipcRenderer.invoke('activity:counts', year),
    years: () => ipcRenderer.invoke('activity:years'),
    onChange: (cb) => subscribe('activity', cb),
  },
  facts: {
    get: (cid, kind, refresh) => ipcRenderer.invoke('facts:get', { cid, kind, refresh: !!refresh }),
    image: (url) => ipcRenderer.invoke('facts:image', { url }),
    clear: () => ipcRenderer.invoke('facts:clear'),
    size: () => ipcRenderer.invoke('facts:size'),
  },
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
