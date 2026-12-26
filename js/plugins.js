/*
 * Eklentiler (arayüz tarafı): kullanıcı klasöründeki eklentileri listeler, betiğini okur ve
 * ilk çalıştırmada güven onayı ister. Onay betiğin SHA-256 özetine bağlıdır: betik değişirse
 * yeniden sorulur. Eklenti betiği de betik iş parçacığında, aynı sınırlı api ile çalışır.
 *
 *   M3D.Plugins = { available, list, read, trusted, openDir, hash }
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const desktop = root.desktop || null;
  const KEY = 'pluginTrust';

  const available = () => !!(desktop && desktop.plugins);

  async function hash(text) {
    const enc = new TextEncoder().encode(String(text || ''));
    const buf = await root.crypto.subtle.digest('SHA-256', enc);
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  async function store() {
    if (!desktop || !desktop.getSettings) return {};
    try {
      const s = await desktop.getSettings();
      const raw = s && s[KEY];
      const d = raw ? JSON.parse(raw) : {};
      return d && typeof d === 'object' && !Array.isArray(d) ? d : {};
    } catch { return {}; }
  }

  async function setTrust(id, sum) {
    const d = await store();
    d[id] = sum;
    const keys = Object.keys(d);
    if (keys.length > 100) delete d[keys[0]];
    try { await desktop.setSettings({ [KEY]: JSON.stringify(d) }); } catch { /* ayar yazılamadıysa her açılışta sorulur */ }
  }

  const list = async () => (available() ? desktop.plugins.list() : []);
  const read = async (id) => (available() ? desktop.plugins.read(id) : '');
  const openDir = () => (available() ? desktop.plugins.openDir() : null);

  /** Eklenti bu betik içeriğiyle çalıştırılabilir mi? Gerekirse kullanıcıya sorar. */
  async function trusted(id, code, name = '') {
    const sum = await hash(code);
    const d = await store();
    if (d[id] === sum) return true;
    const soru = d[id]
      ? `"${name || id}" eklentisinin betiği değişmiş. Yeni betik çalıştırılsın mı?`
      : `"${name || id}" eklentisi ilk kez çalıştırılıyor. Eklenti betikleri uygulamayı sürebilir (molekül açma, hesap kurma, tabloya yazma). Çalıştırılsın mı?`;
    const ok = M3D.Ask ? await M3D.Ask.confirm(soru, { baslik: 'Eklentiye güven', onay: 'Çalıştır', uyari: true }) : false;
    if (ok) await setTrust(id, sum);
    return ok;
  }

  M3D.Plugins = { available, list, read, trusted, openDir, hash };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.Plugins;
})(typeof window !== 'undefined' ? window : globalThis);
