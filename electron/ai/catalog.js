/*
 * Yerel yapay zekâ asistanı — model kataloğu ve donanıma göre seviye önerisi (saf, birim testli).
 *
 * Bütün modeller açık ağırlıklı ve Apache 2.0 lisanslıdır (Lisanslar ekranında listelenir).
 * Arayüzde marka adı geçmez: kullanıcı yalnızca "Hafif / Dengeli / Güçlü" seviyelerini görür.
 * Dosyalar bir kez indirilir (ya da bilgi işlem birimince kopyalanıp içe aktarılır) ve
 * SHA-256 ile doğrulanır; sonrasında asistan tamamen internetsiz çalışır.
 */
'use strict';

const HF = 'https://huggingface.co';

// Sohbet modelleri: dört seviye
const TIERS = {
  cokhizli: {
    id: 'cokhizli',
    file: 'Qwen3.5-2B-Q4_K_M.gguf',
    url: `${HF}/unsloth/Qwen3.5-2B-GGUF/resolve/main/Qwen3.5-2B-Q4_K_M.gguf`,
    size: 1280835840,
    sha256: 'aaf42c8b7c3cab2bf3d69c355048d4a0ee9973d48f16c731c0520ee914699223',
    params: '2B',
    minRamGB: 6,
    ctx: 8192,
  },
  hafif: {
    id: 'hafif',
    file: 'Qwen3.5-4B-Q4_K_M.gguf',
    url: `${HF}/unsloth/Qwen3.5-4B-GGUF/resolve/main/Qwen3.5-4B-Q4_K_M.gguf`,
    size: 2740937888,
    sha256: '00fe7986ff5f6b463e62455821146049db6f9313603938a70800d1fb69ef11a4',
    params: '4B',
    minRamGB: 8,
    ctx: 8192,
  },
  dengeli: {
    id: 'dengeli',
    file: 'Qwen3.5-9B-Q4_K_M.gguf',
    url: `${HF}/unsloth/Qwen3.5-9B-GGUF/resolve/main/Qwen3.5-9B-Q4_K_M.gguf`,
    size: 5680522464,
    sha256: '03b74727a860a56338e042c4420bb3f04b2fec5734175f4cb9fa853daf52b7e8',
    params: '9B',
    minRamGB: 14,
    ctx: 12288,
  },
  guclu: {
    id: 'guclu',
    file: 'Qwen3.6-35B-A3B-UD-Q4_K_M.gguf',
    url: `${HF}/unsloth/Qwen3.6-35B-A3B-GGUF/resolve/main/Qwen3.6-35B-A3B-UD-Q4_K_M.gguf`,
    size: 22134528992,
    sha256: 'ac0e2c1189e055faa36eff361580e79c5bd6f8e76bffb4ce547f167d53e31a61',
    params: '35B (3B etkin)',
    minRamGB: 30,
    ctx: 16384,
  },
};
const TIER_ORDER = ['cokhizli', 'hafif', 'dengeli', 'guclu'];

// Çalışma alanında anlamca arama için küçük, çok dilli metin gömme modeli
const EMBED = {
  id: 'arama',
  file: 'Qwen3-Embedding-0.6B-Q8_0.gguf',
  url: `${HF}/Qwen/Qwen3-Embedding-0.6B-GGUF/resolve/main/Qwen3-Embedding-0.6B-Q8_0.gguf`,
  size: 639150592,
  sha256: '06507c7b42688469c4e7298b0a1e16deff06caf291cf0a5b278c308249c3e439',
};

const ALL = [...TIER_ORDER.map((k) => TIERS[k]), EMBED];

const GB = 1024 ** 3;

/**
 * Donanıma göre önerilen seviye.
 * totalRam: bayt; vram: ekran kartı belleği (bayt, yoksa 0); gpu: 'cuda'|'vulkan'|'metal'|false
 * Windows'ta 16 GB bellek ≈15,7 GB görünür; eşikler buna göre biraz aşağıda tutulur.
 */
// Öncelik yanıt hızıdır: ekran kartı yoksa işlemcide saniyeler içinde yanıt veren küçük model önerilir.
function recommend({ totalRam = 0, vram = 0, gpu = false } = {}) {
  const ram = totalRam / GB;
  const v = gpu ? vram / GB : 0;
  if (v >= 23 || (ram >= 30 && v >= 12)) return 'guclu';
  if (v >= 7.5) return 'dengeli';
  if (v >= 3.5) return 'hafif';
  return 'cokhizli';
}

// Seçilen seviye bu bilgisayarda yavaş / sığmayabilir mi? (uyarı metni için)
function fits(tierId, { totalRam = 0, vram = 0, gpu = false } = {}) {
  const t = TIERS[tierId];
  if (!t) return false;
  const ram = totalRam / GB;
  const v = gpu ? vram / GB : 0;
  return ram >= t.minRamGB || v * 1.15 >= t.size / GB;
}

const byFile = (name) => ALL.find((m) => m.file.toLowerCase() === String(name || '').toLowerCase()) || null;
const bySha = (hex) => ALL.find((m) => m.sha256 === String(hex || '').toLowerCase()) || null;
const bySize = (n) => ALL.filter((m) => m.size === n);

module.exports = { TIERS, TIER_ORDER, EMBED, ALL, recommend, fits, byFile, bySha, bySize, GB };
