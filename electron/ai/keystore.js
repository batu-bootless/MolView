'use strict';
/*
 * İnternetli kip erişim anahtarı: işletim sisteminin şifreleme hizmetiyle (Windows: kullanıcı hesabına bağlı)
 * şifrelenip userData/mol-anahtar.bin dosyasında saklanır. Ayarlar dosyasına, günlüğe ya da depoya yazılmaz.
 */
const fs = require('node:fs');

function create({ safeStorage, file }) {
  let cache = null;
  const available = () => { try { return !!safeStorage && safeStorage.isEncryptionAvailable(); } catch { return false; } };
  function get() {
    if (cache !== null) return cache;
    try {
      const buf = fs.readFileSync(file);
      cache = available() ? safeStorage.decryptString(buf) : '';
    } catch { cache = ''; }
    return cache;
  }
  function set(key) {
    const k = String(key || '').trim();
    if (!k) throw new Error('Anahtar boş.');
    if (k.length > 400 || /\s/.test(k)) throw new Error('Anahtar biçimi tanınmadı.');
    if (!available()) throw new Error('Bu bilgisayarda anahtar güvenli biçimde saklanamıyor.');
    fs.writeFileSync(file, safeStorage.encryptString(k), { mode: 0o600 });
    cache = k;
  }
  function clear() {
    cache = '';
    try { fs.rmSync(file, { force: true }); } catch { /* yoksay */ }
  }
  return { get, set, clear, has: () => !!get(), available };
}

module.exports = { create };
