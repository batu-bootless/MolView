/*
 * Betik arayüzünün tanımı (saf): hangi komutlar var, hangi uygulama işlevine bağlanıyor,
 * hangi argümanları alıyor. Hem betik iş parçacığı (yüzeyi buradan kurar) hem de arayüz
 * (çağrıları buna göre denetler) aynı listeyi kullanır; yardım metni de buradan üretilir.
 *
 * Bir komut ya bir "tool" adı taşır (js/app.js içindeki M3D.assistTools işlevi) ya da
 * "local" olarak işaretlidir (arayüz tarafında js/script-host.js karşılar).
 * Listede olmayan hiçbir şeye betikten ulaşılamaz.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  const S = 'string'; const N = 'number'; const O = 'object'; const A = 'array'; const B = 'boolean';

  /** [yol, tool|null, argümanlar, açıklama] — yol "a.b" ise api.a.b() olur. */
  const SPEC = [
    ['yapi', 'acik_yapi', [], 'Açık moleküller: ad, formül, kütle, atom sayısı, yük'],
    ['ac', 'molekul_ac', [['sorgu', S, true]], 'Adı, formülü ya da SMILES verilen molekülü açar'],
    ['ara', 'molekul_ara', [['sorgu', S, true]], 'Kütüphanede ada göre arar'],
    ['benzer', 'benzer_ara', [['sorgu', S, false]], 'Benzer molekülleri listeler'],
    ['altYapi', 'alt_yapi_ara', [['desen', S, true]], 'Alt yapı (SMARTS/SMILES) içeren molekülleri listeler'],
    ['ozellikAra', 'ozellige_gore_ara', [['olcut', O, true]], 'Sayısal ölçütlerle kütüphanede arar'],
    ['ozellik', 'ozellik_hesapla', [['sorgu', S, false]], 'Molekül kütlesi, logP, TPSA, Lipinski ve benzeri'],
    ['admet', 'admet_tahmin', [['sorgu', S, false]], 'ADMET kestirimleri'],
    ['guvenlik', 'guvenlik_bilgisi', [['sorgu', S, false]], 'GHS işaretleri ve uyarı ifadeleri'],
    ['kutleSpektrumu', 'kutle_spektrumu', [['sorgu', S, false]], 'İzotop deseni ve addüktler'],
    ['karsilastir', 'molekul_karsilastir', [['maddeler', A, true]], 'Birkaç molekülün özelliklerini yan yana getirir'],
    ['kristal', 'kristal_yapi', [], 'Açık kristalin hücresi ve bakışım bilgisi'],
    ['protein', 'protein_analiz', [['ligand', S, false]], 'Açık proteinin zincirleri, cepleri ve ligandı'],
    ['tablo.ekle', 'tabloya_ekle', [['maddeler', A, true]], 'Tabloya satır ekler'],
    ['tablo.satirlar', null, [], 'Tablodaki görünen satırlar (başlık ve değerler)'],
    ['tablo.sayfa', null, [['sayfa', O, true]], 'Yeni tablo sayfası yazar: { ad, baslik: [], satirlar: [[]] }'],
    ['hesap.kur', 'hesap_kur', [['ayarlar', O, true]], 'Hesap ekranında iş kurar (yöntem, temel set, iş türü…)'],
    ['hesap.baslat', 'hesap_baslat', [['secenek', O, false]], 'Kurulu hesabı başlatır'],
    ['hesap.durum', 'hesap_durumu', [], 'Süren ve biten hesapların durumu'],
    ['hesap.sonuc', 'hesap_sonucu', [['secenek', O, false]], 'Biten bir hesabın sonucu'],
    ['hesap.rehber', 'hesap_rehberi', [['amac', S, false]], 'Amaca uygun yöntem önerisi'],
    ['admetCalisma', 'admet_calisma', [['secenek', O, false]], 'ADMET çalışma ekranında bütün uç noktaları hesaplar'],
    ['admetToplu', 'admet_toplu', [['secenek', O, true]], 'Birden çok yapı için ADMET taraması'],
    ['yerlestirme.kur', 'yerlestirme_kur', [['secenek', O, false]], 'Yerleştirme ekranını kurar: protein, ligand, cep ve kutu'],
    ['yerlestirme.baslat', 'yerlestirme_baslat', [['secenek', O, false]], 'Yerleştirme aramasını başlatır'],
    ['yerlestirme.sonuc', 'yerlestirme_sonuc', [['secenek', O, false]], 'Pozlar, skorlar ve temaslar'],
    ['serbestEnerji.ornekle', 'serbest_enerji_ornekle', [['secenek', O, false]], 'Açık molekülü örnekler ve serbest enerji yüzeyini hesaplar'],
    ['serbestEnerji.sonuc', 'serbest_enerji_sonuc', [['secenek', O, false]], 'Havzalar, engeller ve güvenilirlik denetimleri'],
    ['diyagram.olustur', 'diyagram_olustur', [['secenek', O, false]], 'Etkileşim diyagramını kurar'],
    ['diyagram.oku', 'diyagram_oku', [], 'Diyagramdaki temasların listesi'],
    ['gorunum', 'gorunum_ayarla', [['ayarlar', O, true]], 'Üç boyutlu görünümü ayarlar (gösterim, renk, etiket…)'],
    ['ekran', 'ekran_degistir', [['ekran', S, true]], 'Ekranı değiştirir (3B, tablo, rapor…)'],
    ['disaAktar', 'disa_aktar', [['bicim', S, true]], 'Görüntüyü ya da yapıyı dışa aktarır (kullanıcı dosya yerini seçer)'],
    ['yaz', null, [['metin', S, false]], 'Konsola yazar'],
    ['bekle', null, [['ms', N, true]], 'Verilen süre kadar bekler (en çok 60 s)'],
    ['grafik', null, [['veri', O, true]], 'Konsolda grafik çizer: { baslik, x: [], y: [], etiket }'],
    ['onay', null, [['soru', S, true]], 'Kullanıcıya evet/hayır sorar'],
    ['sayfa', null, [['ad', S, false]], 'Etkin tablo sayfasının adı ve satır sayısı'],
  ];

  /** Betikte kapatılan küreseller (iş parçacığında silinir, birim testinde denetlenir). */
  const BLOCKED = ['importScripts', 'fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'Worker',
    'SharedWorker', 'BroadcastChannel', 'indexedDB', 'caches', 'navigator', 'Notification', 'open'];

  const LIMITS = Object.freeze({
    code: 200 * 1024,        // betik metni
    calls: 4000,             // bir koşuda en çok API çağrısı
    timeoutMs: 120000,       // varsayılan zaman aşımı
    maxTimeoutMs: 1800000,
    waitMs: 60000,           // api.bekle üst sınırı
    out: 2000,               // çıktı satırı
    line: 4000,              // çıktı satırı uzunluğu
    arg: 2 * 1024 * 1024,    // bir argümanın JSON uzunluğu
  });

  const byPath = new Map(SPEC.map((s) => [s[0], { path: s[0], tool: s[1], args: s[2], desc: s[3] }]));

  /** Yüzey ağacı: { yapi: [], tablo: { ekle: [...] } } — iş parçacığı buna göre nesneyi kurar. */
  function surface() {
    const tree = {};
    for (const [path, , args] of SPEC) {
      const parts = path.split('.');
      let node = tree;
      for (let i = 0; i < parts.length - 1; i += 1) node = (node[parts[i]] = node[parts[i]] || {});
      node[parts[parts.length - 1]] = args.map((a) => a[0]);
    }
    return tree;
  }

  /** Çağrıyı denetler: bilinmeyen komut, eksik ya da yanlış türde argüman, aşırı büyük argüman. */
  function check(path, args) {
    const def = byPath.get(path);
    if (!def) return { ok: false, error: `Bilinmeyen komut: ${path}` };
    const list = Array.isArray(args) ? args : [];
    if (list.length > def.args.length) return { ok: false, error: `${path}: en çok ${def.args.length} argüman alır` };
    for (let i = 0; i < def.args.length; i += 1) {
      const [name, type, need] = def.args[i];
      const v = list[i];
      if (v === undefined || v === null) {
        if (need) return { ok: false, error: `${path}: "${name}" gerekli` };
        continue;
      }
      const t = Array.isArray(v) ? A : typeof v;
      if (type === A ? t !== A : type === O ? t !== O || Array.isArray(v) : t !== type) {
        return { ok: false, error: `${path}: "${name}" ${({ string: 'metin', number: 'sayı', object: 'nesne', array: 'dizi', boolean: 'evet/hayır' })[type]} olmalı` };
      }
      if (type === N && !Number.isFinite(v)) return { ok: false, error: `${path}: "${name}" sayı olmalı` };
      let size = 0;
      try { size = JSON.stringify(v).length; } catch { return { ok: false, error: `${path}: "${name}" aktarılamıyor` }; }
      if (size > LIMITS.arg) return { ok: false, error: `${path}: "${name}" çok büyük` };
    }
    return { ok: true, def };
  }

  /** Yardım metni (konsolda gösterilir). */
  function help() {
    return SPEC.map(([path, , args, desc]) => `api.${path}(${args.map((a) => a[0]).join(', ')}) — ${desc}`);
  }

  const api = Object.freeze({ SPEC: Object.freeze(SPEC.map((s) => Object.freeze([...s]))), BLOCKED: Object.freeze([...BLOCKED]), LIMITS, surface, check, help, get: (p) => byPath.get(p) || null });
  M3D.ScriptAPI = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
