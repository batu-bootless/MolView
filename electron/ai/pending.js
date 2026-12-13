'use strict';
/*
 * Kurulumda seçilip henüz inmemiş Mol modelleri (userData/mol-bekleyen.json). Kurulum penceresi
 * kapatılırsa ya da bağlantı koparsa MolView açılışta bunları arka planda kaldığı yerden sürdürür.
 */
const fs = require('node:fs');
const path = require('node:path');

const FILE = 'mol-bekleyen.json';
const SETUP_IDS = ['arama', 'cokhizli']; // Belge araması (küçük) önce, sonra Çok hızlı model

function read(userData) {
  try {
    const j = JSON.parse(fs.readFileSync(path.join(userData, FILE), 'utf8'));
    return Array.isArray(j.ids) ? j.ids.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function write(userData, ids) {
  const f = path.join(userData, FILE);
  const list = [...new Set(ids)];
  try {
    if (list.length) {
      fs.mkdirSync(userData, { recursive: true });
      fs.writeFileSync(f, JSON.stringify({ ids: list }));
    } else {
      fs.rmSync(f, { force: true });
    }
  } catch { /* yazılamazsa bekleyen liste olmadan sürer */ }
}

const add = (userData, ids) => write(userData, [...read(userData), ...ids]);
const remove = (userData, id) => write(userData, read(userData).filter((x) => x !== id));

module.exports = { FILE, SETUP_IDS, read, write, add, remove };
