'use strict';
/*
 * Yeni sürüm sorgusu (Mac) ve güncelleme hatalarının okunması.
 * Paketleme sırasında package.json'dan "build" bölümü silinir; depo adı bu yüzden paketlenmiş uygulamada
 * da duran "repository" alanından okunur. (Eskiden "build.publish"ten okunuyordu: kurulu Mac uygulaması
 * repos/undefined/undefined adresini soruyor ve her zaman HTTP 404 alıyordu.)
 */
const DEFAULT_REPO = { owner: 'batu-bootless', repo: 'MolView' };

/** package.json → { owner, repo }; alan okunamazsa bilinen depo. */
function repoOf(pkg) {
  const r = pkg && pkg.repository;
  const text = String((r && typeof r === 'object' ? r.url : r) || '');
  const m = /^(?:github:|(?:git\+)?(?:https?|ssh|git):\/\/(?:[^/@]+@)?github\.com\/|git@github\.com:)?([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec(text);
  return m ? { owner: m[1], repo: m[2] } : { ...DEFAULT_REPO };
}

const pageUrl = (repo) => `https://github.com/${repo.owner}/${repo.repo}/releases/latest`;
const verOf = (tag) => (/^v?(\d+\.\d+\.\d+[\w.-]*)$/.exec(String(tag || '')) || [])[1] || '';
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });

async function getJson(fetch, url, headers) {
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`HTTP ${res.status} (${new URL(url).host})`);
  return res.json();
}

/**
 * Yayımlanmış son sürüm: { version, tag, url, mac } (mac: bu işlemcinin .dmg dosyası sürümde var mı).
 * Önce GitHub API'si; yanıt vermezse (saatlik istek sınırı, geçici hata) sürümler sayfası sorulur.
 */
async function latestRelease({ fetch, repo, arch = process.arch, tries = 2, wait = 3000 }) {
  const base = `https://github.com/${repo.owner}/${repo.repo}/releases`;
  let err = null;
  for (let i = 0; i < tries; i++) {
    if (i) await sleep(wait);
    try {
      const rel = await getJson(fetch, `https://api.github.com/repos/${repo.owner}/${repo.repo}/releases/latest`, { Accept: 'application/vnd.github+json', 'User-Agent': 'MolView' });
      const version = verOf(rel.tag_name);
      if (!version) throw new Error('Sürüm bilgisi okunamadı.');
      const names = (rel.assets || []).map((a) => String(a.name || ''));
      return { version, tag: rel.tag_name, url: `${base}/tag/${rel.tag_name}`, mac: names.some((n) => n.endsWith(`-mac-${arch}.dmg`)) };
    } catch (e) { err = e; }
    try {
      const rel = await getJson(fetch, `${base}/latest`, { Accept: 'application/json', 'User-Agent': 'MolView' });
      const version = verOf(rel.tag_name);
      if (!version) throw new Error('Sürüm bilgisi okunamadı.');
      const probe = await fetch(`${base}/download/${rel.tag_name}/MolView-${version}-mac-${arch}.dmg`, { headers: { Range: 'bytes=0-0', 'User-Agent': 'MolView' } });
      if (probe.body && probe.body.cancel) probe.body.cancel().catch(() => {});
      return { version, tag: rel.tag_name, url: `${base}/tag/${rel.tag_name}`, mac: probe.ok };
    } catch (e) { err = err || e; }
  }
  throw err;
}

// Sürüm yayımlanmış ama güncelleme dosyası (latest.yml ya da kurulum) henüz yok: "biraz sonra deneyin" denir.
// Başka her 404 gerçek bir hatadır ve öyle gösterilir.
function isMissingUpdate(msg) {
  const s = String(msg || '');
  return /Cannot find (channel )?"?latest[\w-]*\.yml/i.test(s) || (/\b404\b/.test(s) && /releases\/download\/|latest[\w-]*\.yml/i.test(s));
}

/** Kitaplığın uzun hata metninden (yığın, başlıklar) kullanıcıya gösterilecek ilk satır. */
const shortError = (msg) => {
  const s = String(msg || '').split('\n').map((x) => x.trim()).find(Boolean) || '';
  return s.length > 180 ? `${s.slice(0, 179)}…` : s;
};

module.exports = { DEFAULT_REPO, repoOf, pageUrl, latestRelease, isMissingUpdate, shortError };
