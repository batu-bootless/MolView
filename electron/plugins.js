/*
 * Eklentiler: userData/eklentiler/<ad>/manifest.json + betik dosyası.
 * Ana süreç yalnız okur; betiği çalıştırmaz. Arayüz, kullanıcı onay verirse betiği
 * betik iş parçacığında koşturur (js/script-worker.js) — eklentinin de dosya ve ağ erişimi yoktur.
 * Güven kaydı ayarlarda tutulur: eklenti kimliği → betiğin SHA-256 özeti (betik değişirse onay yeniden sorulur).
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ID = /^[a-z0-9][a-z0-9._-]{1,63}$/i;
const ENTRY = /^[a-z0-9][a-z0-9._-]{0,63}\.js$/i;
const MAX_SCRIPT = 512 * 1024;
const MAX_MANIFEST = 64 * 1024;

/** Manifest denetimi (saf): geçerliyse { ok, plugin }, değilse { ok:false, error }. */
function validateManifest(raw, id) {
  if (!ID.test(String(id || ''))) return { ok: false, error: 'Eklenti klasörü adı geçersiz.' };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'manifest.json bir nesne olmalı.' };
  const ad = String(raw.ad || raw.name || '').trim();
  const giris = String(raw.giris || raw.entry || '').trim();
  if (!ad || ad.length > 60) return { ok: false, error: 'manifest.json içinde "ad" gerekli (en çok 60 karakter).' };
  if (!ENTRY.test(giris)) return { ok: false, error: 'manifest.json içinde "giris" bir .js dosya adı olmalı (alt klasör olmaz).' };
  const menu = Array.isArray(raw.menu) ? raw.menu.slice(0, 10).map((m) => String((m && (m.ad || m.name)) || '').slice(0, 40)).filter(Boolean) : [];
  return { ok: true,
    plugin: {
      id: String(id),
      ad: ad.slice(0, 60),
      surum: String(raw.surum || raw.version || '').slice(0, 20),
      yazar: String(raw.yazar || raw.author || '').slice(0, 60),
      aciklama: String(raw.aciklama || raw.description || '').slice(0, 200),
      giris,
      menu,
    } };
}

function createPlugins(dir, { log = null, fsx = fs } = {}) {
  const warn = (...a) => { if (log && log.warn) log.warn(...a); };
  const ensure = () => { try { fsx.mkdirSync(dir, { recursive: true }); } catch (e) { warn('Eklenti klasörü açılamadı:', e && e.message); } };

  function list() {
    ensure();
    let names = [];
    try { names = fsx.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); } catch { return []; }
    const out = [];
    for (const name of names.slice(0, 200)) {
      const mf = path.join(dir, name, 'manifest.json');
      let raw = null;
      try {
        const st = fsx.statSync(mf);
        if (st.size > MAX_MANIFEST) { out.push({ id: name, ad: name, hata: 'manifest.json çok büyük.' }); continue; }
        raw = JSON.parse(fsx.readFileSync(mf, 'utf8'));
      } catch (e) {
        out.push({ id: name, ad: name, hata: `manifest.json okunamadı: ${(e && e.message) || ''}`.trim() });
        continue;
      }
      const v = validateManifest(raw, name);
      if (!v.ok) { out.push({ id: name, ad: name, hata: v.error }); continue; }
      const file = path.join(dir, name, v.plugin.giris);
      if (!fsx.existsSync(file)) { out.push({ ...v.plugin, hata: `Betik dosyası yok: ${v.plugin.giris}` }); continue; }
      out.push(v.plugin);
    }
    return out.sort((a, b) => String(a.ad).localeCompare(String(b.ad), 'tr'));
  }

  function read(id) {
    if (!ID.test(String(id || ''))) throw new Error('Eklenti kimliği geçersiz.');
    const base = path.join(dir, String(id));
    const mf = JSON.parse(fsx.readFileSync(path.join(base, 'manifest.json'), 'utf8'));
    const v = validateManifest(mf, id);
    if (!v.ok) throw new Error(v.error);
    const file = path.join(base, v.plugin.giris);
    const real = path.normalize(file);
    if (!real.startsWith(path.normalize(base) + path.sep)) throw new Error('Eklenti dosyası klasörünün dışında.');
    const st = fsx.statSync(real);
    if (st.size > MAX_SCRIPT) throw new Error('Eklenti betiği çok büyük.');
    return fsx.readFileSync(real, 'utf8');
  }

  return { dir, list, read, ensure };
}

function register({ ipcMain, app, log, allowed, shell }) {
  let store = null;
  const of = () => store || (store = createPlugins(path.join(app.getPath('userData'), 'eklentiler'), { log }));
  const on = (ch, fn) => ipcMain.handle(ch, (e, ...a) => { if (!allowed(e)) throw new Error('İzin yok.'); return fn(...a); });
  on('plugins:list', () => of().list());
  on('plugins:read', (id) => of().read(id));
  on('plugins:open-dir', () => { of().ensure(); if (shell) shell.openPath(of().dir); return of().dir; });
  return { of };
}

module.exports = { createPlugins, register, validateManifest, ID };
