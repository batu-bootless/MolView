/*
 * Bileşik kaydının "İlaç ve tıbbi bilgiler" (7) ve "Spektral bilgi" (4) bölümlerini okur.
 *
 * Saf ayrıştırıcı: DOM yok, ağ yok (veriyi js/facts-net.js / electron/facts.js getirir).
 *
 *   Facts.drug(json, {textLimit})     → { cid, title, summary:[{k,v}], sections:[bölüm], refs:[…], empty }
 *   Facts.spectra(json, {limit})      → { cid, title, families:[{id,label,count,records:[…]}], total, refs }
 *   Facts.refs(json)                  → { <no>: { name, source, url, license } }
 *
 *   bölüm = { id, title, note, items:[{text,links,source,url}], fields:[{k,v}], tables:[{label,rows,url}],
 *             children:[bölüm] }
 *   kayıt  = { id, family, ref, fields:[{k,v,url}], peaks:[{x,y,yRaw}], peaks2d:[{x,y,i}], axis,
 *             image:{url,mime}, page, copyright, license, text }
 *
 * Tepe listeleri kayıtların kendi alanlarından ("Shifts [ppm]", "Top 5 Peaks", küçük görselin adresindeki
 * peaks= listesi, UV metnindeki λmax) çıkarılır; şiddetler en yükseği 100 olacak şekilde ölçeklenir
 * (ham değer yRaw'da kalır). Metinler düz metindir: HTML hiç üretilmez, bağlantılar yalnız
 * {start,len,url,cid} olarak taşınır ve https dışındaki adresler atılır.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  const HEADINGS = { drug: 'Drug and Medication Information', spectra: 'Spectral Information' };
  const TEXT_LIMIT = 20000;          // tek bir metin kaydının üst sınırı
  const RECORD_LIMIT = 200;          // aile başına gösterilen kayıt sayısı
  const HOSTS = [
    'pubchem.ncbi.nlm.nih.gov', 'spectrabase.com', 'mona.fiehnlab.ucdavis.edu', 'massbank.eu',
    'www.rruff.net', 'rruff.net', 'www.nist.gov', 'nist.gov', 'clinicaltrials.gov',
    'www.clinicaltrials.gov', 'go.drugbank.com', 'www.ebi.ac.uk', 'www.dailymed.nlm.nih.gov',
    'dailymed.nlm.nih.gov', 'www.accessdata.fda.gov', 'www.ema.europa.eu', 'www.deadiversion.usdoj.gov',
    'www.ncbi.nlm.nih.gov', 'platform.opentargets.org', 'markerdb.ca',
  ];
  const IMG_HOST = 'pubchem.ncbi.nlm.nih.gov';

  /* ------------------------------------------------------------------ yardımcılar */

  const str = (v) => (v == null ? '' : String(v));
  const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
  const num = (v) => { const x = Number(v); return Number.isFinite(x) ? x : null; };

  /** Yalnız https ve bilinen host; başka her şey (javascript:, data:, http:) atılır. */
  function safeUrl(u, hostOnly) {
    const s = str(u).trim();
    if (!/^https:\/\//i.test(s)) return null;
    let host = '';
    try { host = new URL(s).hostname.toLowerCase(); } catch { return null; }
    if (hostOnly) return host === hostOnly ? s : null;
    return HOSTS.includes(host) ? s : null;
  }

  const slug = (s) => str(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'bolum';

  /** PUG-View değeri → { text, number, table, rows, img, mime } (hepsi isteğe bağlı). */
  function valueOf(inf) {
    const v = (inf && inf.Value) || {};
    const out = {};
    if (Array.isArray(v.StringWithMarkup) && v.StringWithMarkup.length) {
      const parts = [];
      const links = [];
      for (const x of v.StringWithMarkup) {
        const base = parts.join(' | ').length + (parts.length ? 3 : 0);
        const text = str(x && x.String).replace(/\s+\n/g, '\n').trim();
        for (const m of (x && x.Markup) || []) {
          const url = safeUrl(m && m.URL);
          const start = num(m && m.Start);
          const len = num(m && m.Length);
          if (!url || start == null || !len) continue;
          const cid = /^CID-(\d+)$/.exec(str(m.Extra));
          links.push({ start: base + start, len, url, cid: cid ? Number(cid[1]) : null });
        }
        parts.push(text);
      }
      out.text = cut(parts.join(' | '), TEXT_LIMIT);
      if (links.length) out.links = links.filter((l) => l.start + l.len <= out.text.length);
    }
    if (Array.isArray(v.Number) && v.Number.length) out.number = v.Number.map(num).filter((x) => x != null);
    if (v.ExternalTableName) {
      out.table = str(v.ExternalTableName);
      const rows = num(v.ExternalTableNumRows);
      if (rows != null) out.rows = rows;
    }
    if (Array.isArray(v.ExternalDataURL) && v.ExternalDataURL.length) {
      const img = safeUrl(v.ExternalDataURL[0], IMG_HOST);
      if (img) { out.img = img; out.mime = str(v.MimeType || '').toLowerCase() || 'image/png'; }
    }
    return out;
  }

  /** Değerin gösterilecek metni (sayılar da metne çevrilir). */
  function valueText(val) {
    if (val.text) return val.text;
    if (val.number) return val.number.map((n) => String(n)).join(', ');
    return '';
  }

  function refMap(json) {
    const rec = (json && json.Record) || {};
    const out = {};
    for (const r of rec.Reference || []) {
      const n = num(r.ReferenceNumber);
      if (n == null) continue;
      out[n] = {
        name: str(r.Name) || null,
        source: str(r.SourceName) || null,
        url: safeUrl(r.URL),
        license: str(r.LicenseNote) || null,
        licenseUrl: safeUrl(r.LicenseURL),
        description: str(r.Description) || null,
      };
    }
    return out;
  }

  /** Ağaçta verilen başlığı bulur. */
  function findSection(json, heading) {
    const rec = (json && json.Record) || {};
    const walk = (list) => {
      for (const s of list || []) {
        if (str(s.TOCHeading) === heading) return s;
        const got = walk(s.Section);
        if (got) return got;
      }
      return null;
    };
    return walk(rec.Section);
  }

  const titleOf = (json) => str(((json || {}).Record || {}).RecordTitle) || null;
  const cidOf = (json) => num(((json || {}).Record || {}).RecordNumber);

  /* ------------------------------------------------------------------ 7 · ilaç ve tıbbi bilgiler */

  // Kaynaktaki başlık → (bizim başlığımız, kısa açıklama). Listede olmayan başlık olduğu gibi geçer.
  const DRUG_TITLES = {
    'Drug Indication': ['Endikasyon', 'Bu etken maddenin hangi durumlarda kullanıldığı.'],
    'LiverTox Summary': ['Karaciğer etkileri özeti', 'Karaciğer üzerindeki bilinen etkiler.'],
    'Drug Classes': ['İlaç sınıfları', ''],
    'FDA Approved Drugs': ['Onaylı ilaç kayıtları', ''],
    'FDA Orange Book': ['Eşdeğerlik kayıtları', ''],
    'FDA National Drug Code Directory': ['Ulusal ilaç kodu kayıtları', ''],
    'Drug Labels': ['Ürün bilgisi kayıtları', ''],
    'Clinical Trials': ['Klinik çalışmalar', 'Kayıt defterlerindeki çalışma sayıları.'],
    'ClinicalTrials.gov': ['Uluslararası kayıt defteri', ''],
    'EU Clinical Trials Register': ['Avrupa kayıt defteri', ''],
    'NIPH Clinical Trials Search of Japan': ['Japonya kayıt defteri', ''],
    'DEA Drug and Chemical Information': ['Denetime tabi madde bilgisi', ''],
    'EMA Drug Information': ['Avrupa ilaç bilgisi', ''],
    'Therapeutic Uses': ['Tedavideki kullanımı', ''],
    'Drug Development Summary': ['Geliştirme özeti', 'Geliştirmede ulaşılan aşama ve kullanım biçimi.'],
    'Max Phase': ['En ileri aşama', ''],
    'First Approval': ['İlk onay', ''],
    'Availability Type': ['Temin biçimi', ''],
    'Route of Administration': ['Uygulama yolu', ''],
    'Drug Warnings': ['Uyarılar', 'Kullanımda dikkat edilmesi bildirilen durumlar.'],
    'Reported Fatal Dose': ['Bildirilen ölümcül doz', 'Yayımlanmış olgu bildirimleridir.'],
    'Drug Tolerance': ['Tolerans', ''],
    'Drug Idiosyncrasies': ['Kişiye özgü tepkiler', ''],
    'Biomarker Information': ['Biyobelirteç kayıtları', ''],
    'Drug Targets': ['Etki hedefleri', ''],
    'Drug-Drug Interactions': ['İlaç–ilaç etkileşimleri', ''],
    'Drug-Food Interactions': ['İlaç–besin etkileşimleri', ''],
    'Drug Induced Liver Injury': ['İlaca bağlı karaciğer hasarı', ''],
    'Drug Products': ['Ürünler', ''],
    'Pregnancy and Lactation': ['Gebelik ve emzirme', ''],
    'Medication Information': ['Kullanım bilgisi', ''],
    'Drug Transformations': ['Dönüşümler', ''],
    'Minimum/Potential Fatal Human Dose': ['Olası ölümcül doz', ''],
    'Maximum Drug Dose': ['En yüksek doz', ''],
  };
  // Üstteki özet rozetleri (sıra önemlidir)
  const SUMMARY_KEYS = ['Max Phase', 'First Approval', 'Availability Type', 'Route of Administration'];

  // Sayılı değerlerin Türkçesi (yalnız bu dört alanın sınırlı değer kümesi çevrilir; serbest metinler olduğu gibi kalır)
  const DRUG_VALUES = {
    Approved: 'Onaylı', 'Phase 1': 'Faz 1', 'Phase 2': 'Faz 2', 'Phase 3': 'Faz 3', 'Phase 4': 'Faz 4',
    Preclinical: 'Klinik öncesi', 'Over the Counter': 'Reçetesiz', Prescription: 'Reçeteli',
    Discontinued: 'Bırakılmış', Withdrawn: 'Geri çekilmiş', Oral: 'Ağızdan', Parenteral: 'Parenteral',
    Topical: 'Haricen', Inhalation: 'Solunum yoluyla', Ophthalmic: 'Göze', Nasal: 'Buruna',
    Rectal: 'Rektal', Vaginal: 'Vajinal', Transdermal: 'Deriden', Sublingual: 'Dil altı',
    Intravenous: 'Damardan', Intramuscular: 'Kas içine', Subcutaneous: 'Deri altına', Unknown: 'Bilinmiyor',
  };
  /** "Oral; Parenteral; Topical" → "Ağızdan; Parenteral; Haricen" (bilinmeyen değer olduğu gibi kalır). */
  function drugValue(v) {
    const s = str(v).trim();
    if (!s || s.length > 120) return s;
    const parts = s.split(/\s*;\s*/);
    if (!parts.every((p) => DRUG_VALUES[p])) return s;
    return parts.map((p) => DRUG_VALUES[p]).join('; ');
  }

  const drugTitle = (h) => (DRUG_TITLES[h] ? DRUG_TITLES[h][0] : str(h));
  const drugNote = (h) => (DRUG_TITLES[h] && DRUG_TITLES[h][1] ? DRUG_TITLES[h][1] : '');

  function sectionOf(sec, refs) {
    const heading = str(sec.TOCHeading);
    const out = {
      id: slug(heading), heading, title: drugTitle(heading), note: drugNote(heading),
      items: [], fields: [], tables: [], children: [],
    };
    for (const inf of sec.Information || []) {
      const val = valueOf(inf);
      const name = str(inf.Name);
      const ref = refs[num(inf.ReferenceNumber)] || null;
      const source = ref ? (ref.source || ref.name) : null;
      const url = safeUrl(inf.URL) || (ref ? ref.url : null);
      if (val.table) {
        out.tables.push({ label: name && name !== 'None' ? name : out.title, raw: name && name !== 'None' ? name : out.heading, rows: val.rows != null ? val.rows : null, url, source });
        continue;
      }
      const text = valueText(val);
      if (!text) continue;
      if (name && name !== 'None') out.fields.push({ k: name, v: text, raw: name, url, source });
      else out.items.push({ text, links: val.links || [], source, url });
    }
    for (const sub of sec.Section || []) {
      const child = sectionOf(sub, refs);
      // Tek değerli alt başlık (örn. "En ileri aşama") alan satırına dönüşür
      if (!child.children.length && !child.tables.length && child.items.length === 1 && !child.fields.length) {
        out.fields.push({ k: child.title, v: child.items[0].text, raw: child.heading, url: child.items[0].url, source: child.items[0].source });
      } else if (!isEmpty(child)) {
        out.children.push(child);
      }
    }
    return out;
  }

  function isEmpty(sec) {
    if (!sec) return true;
    if (sec.items.length || sec.fields.length || sec.tables.length) return false;
    return (sec.children || []).every(isEmpty);
  }

  function drug(json, opts) {
    const refs = refMap(json);
    const root0 = findSection(json, HEADINGS.drug);
    const out = { cid: cidOf(json), title: titleOf(json), summary: [], sections: [], refs, empty: true };
    if (!root0) return out;
    for (const sec of root0.Section || []) {
      const s = sectionOf(sec, refs);
      if (!isEmpty(s)) out.sections.push(s);
    }
    // Özet rozetleri: geliştirme özeti alanlarından
    const find = (heading) => {
      for (const s of out.sections) {
        for (const f of s.fields) if (f.k === drugTitle(heading) || f.k === heading) return f.v;
        for (const c of s.children || []) for (const f of c.fields) if (f.k === drugTitle(heading) || f.k === heading) return f.v;
      }
      return null;
    };
    for (const key of SUMMARY_KEYS) {
      const v = find(key);
      if (v) out.summary.push({ k: drugTitle(key), v: drugValue(v), raw: v });
    }
    out.empty = !out.sections.length;
    if (opts && opts.textLimit) {
      for (const s of out.sections) for (const it of s.items) it.text = cut(it.text, opts.textLimit);
    }
    return out;
  }

  /* ------------------------------------------------------------------ 4 · spektral bilgi */

  const SUP = { 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', 0: '⁰' };
  const supNuc = (s) => str(s).replace(/^(\d+)/, (m) => m.split('').map((d) => SUP[d] || d).join(''));

  // Kaynaktaki yaprak başlık → { id, label, axis }
  const FAMILIES = {
    '1H NMR Spectra': { id: 'nmr-1h', label: '¹H NMR', axis: 'ppm' },
    '13C NMR Spectra': { id: 'nmr-13c', label: '¹³C NMR', axis: 'ppm' },
    '15N NMR Spectra': { id: 'nmr-15n', label: '¹⁵N NMR', axis: 'ppm' },
    '19F NMR Spectra': { id: 'nmr-19f', label: '¹⁹F NMR', axis: 'ppm' },
    '31P NMR Spectra': { id: 'nmr-31p', label: '³¹P NMR', axis: 'ppm' },
    '1H-1H NMR Spectra': { id: 'nmr-2d-hh', label: '2B ¹H–¹H', en: '2D ¹H–¹H', axis: 'ppm', two: true },
    '1H-13C NMR Spectra': { id: 'nmr-2d-hc', label: '2B ¹H–¹³C', en: '2D ¹H–¹³C', axis: 'ppm', two: true },
    '1D NMR Spectra': { id: 'nmr-1d', label: '1B NMR (katalog)', en: '1D NMR (catalogue)', axis: 'ppm' },
    '2D NMR Spectra': { id: 'nmr-2d', label: '2B NMR (katalog)', en: '2D NMR (catalogue)', axis: 'ppm', two: true },
    'GC-MS': { id: 'gc-ms', label: 'GC-MS', axis: 'mz' },
    'MS-MS': { id: 'ms-ms', label: 'MS-MS', axis: 'mz' },
    'LC-MS': { id: 'lc-ms', label: 'LC-MS', axis: 'mz' },
    MALDI: { id: 'maldi', label: 'MALDI', axis: 'mz' },
    'Other MS': { id: 'ms-other', label: 'Diğer kütle', en: 'Other MS', axis: 'mz' },
    'Mass Spectrometry': { id: 'ms', label: 'Kütle (katalog)', en: 'MS (catalogue)', axis: 'mz' },
    'UV Spectra': { id: 'uv', label: 'UV', axis: 'nm' },
    'FTIR Spectra': { id: 'ftir', label: 'FTIR', axis: 'cm-1' },
    'ATR-IR Spectra': { id: 'atr-ir', label: 'ATR-IR', axis: 'cm-1' },
    'Vapor Phase IR Spectra': { id: 'ir-vapor', label: 'Buhar fazı IR', en: 'Vapour phase IR', axis: 'cm-1' },
    'IR Spectra': { id: 'ir', label: 'IR (katalog)', en: 'IR (catalogue)', axis: 'cm-1' },
    'Raman Spectra': { id: 'raman', label: 'Raman', axis: 'cm-1' },
    'Other Spectra': { id: 'other', label: 'Diğer', en: 'Other', axis: null },
  };
  const FAMILY_ORDER = [
    'nmr-1h', 'nmr-13c', 'nmr-15n', 'nmr-19f', 'nmr-31p', 'nmr-1d', 'nmr-2d-hh', 'nmr-2d-hc', 'nmr-2d',
    'gc-ms', 'ms-ms', 'lc-ms', 'maldi', 'ms-other', 'ms', 'ftir', 'atr-ir', 'ir-vapor', 'ir', 'raman', 'uv', 'other',
  ];

  // Alan adları (kaynak → bizim). Listede olmayan ad olduğu gibi gösterilir.
  const FIELDS = {
    'Spectra ID': 'Kayıt no', 'Accession ID': 'Kayıt no', 'MoNA ID': 'Kayıt no', 'NIST Number': 'Kayıt no',
    'RRUFF ID': 'Kayıt no', 'Catalog Number': 'Katalog no', 'Lot Number': 'Parti no',
    Frequency: 'Frekans', Solvent: 'Çözücü', Instrument: 'Cihaz', 'Instrument Name': 'Cihaz',
    'Instrument Type': 'Cihaz türü', Technique: 'Teknik', 'Wave Length': 'Dalga boyu', Sample: 'Örnek',
    'Source of Sample': 'Örneğin kaynağı', 'Source of Spectrum': 'Spektrumun kaynağı', Authors: 'Yazarlar',
    'MS Level': 'MS düzeyi', 'MS Category': 'MS kategorisi', 'MS Type': 'MS türü',
    'Ionization Mode': 'İyonlaşma kutbu', Ionization: 'İyonlaşma', 'Fragmentation Mode': 'Parçalanma kipi',
    'Collision Energy': 'Çarpışma enerjisi', 'Precursor Type': 'Öncül türü', 'Precursor Adduct': 'Öncül katılımı',
    'Precursor m/z': 'Öncül m/z', 'Spectrum Type': 'Spektrum türü', 'Total Peaks': 'Tepe sayısı',
    'm/z Top Peak': 'En yüksek m/z', 'm/z 2nd Highest': 'İkinci m/z', 'm/z 3rd Highest': 'Üçüncü m/z',
    'Top 5 Peaks': 'En yüksek beş tepe', 'Retention Time': 'Alıkonma süresi', 'Column Name': 'Kolon',
    'Shifts [ppm]': 'Kaymalar (ppm)', 'Shifts [ppm]:Intensity': 'Kayma:şiddet (ppm)',
    'Shifts [ppm] (F2:F1)': 'Kaymalar (F2:F1, ppm)', 'Shifts [ppm] (F2:F1):Intensity': 'Kayma (F2:F1):şiddet',
    '2D NMR Spectra Type': 'Deney', pH: 'pH', Temperature: 'Sıcaklık', Copyright: 'Telif', License: 'Lisans',
    SPLASH: 'SPLASH', Notes: 'Notlar', Type: 'Tür', Mineral: 'Örnek adı', 'Raman Data': 'Veri işleme',
    Thumbnail: 'Görsel', 'Chemical Shifts': 'Kaymalar',
  };
  const fieldLabel = (k) => FIELDS[k] || supNuc(k);

  /* --- tepe ayrıştırma --- */

  /** "3.41, 7.50" · "33.57:680.00, …" · "194.0 1 | 109.0 0.99" · "163.039072 100" → [{x,y}] */
  function parsePeaks(text) {
    const s = str(text).trim();
    if (!s) return [];
    const out = [];
    for (const piece of s.split(/[|;,]+/)) {
      const t = piece.trim();
      if (!t) continue;
      const m = /^(-?\d+(?:\.\d+)?)(?:\s*[:\s]\s*(-?\d+(?:\.\d+)?))?$/.exec(t);
      if (!m) continue;
      const x = num(m[1]);
      if (x == null) continue;
      out.push({ x, yRaw: m[2] != null ? num(m[2]) : 1 });
    }
    return scale(out);
  }

  /** "3.88:7.88, …" (F2:F1) · "3.42:28.00:1.00, …" (F2:F1:şiddet) → [{x,y,i}] */
  function parsePeaks2d(text) {
    const out = [];
    for (const piece of str(text).split(/[|;,]+/)) {
      const p = piece.trim().split(':').map((v) => num(v));
      if (p.length < 2 || p[0] == null || p[1] == null) continue;
      out.push({ x: p[0], y: p[1], i: p.length > 2 && p[2] != null ? p[2] : 1 });
    }
    return out;
  }

  /** Adresteki peaks= listesini düz metne çevirir. */
  function urlPeaks(url) {
    const m = /[?&]peaks=([^&]+)/.exec(str(url));
    if (!m) return '';
    let raw = m[1];
    try { raw = decodeURIComponent(raw); } catch { /* olduğu gibi */ }
    return raw.replace(/\+/g, ' ');
  }

  /** Küçük görselin adresindeki peaks= listesi (tam tepe listesi buradan gelir). */
  const peaksFromUrl = (url) => parsePeaks(urlPeaks(url));

  /** "MAX ABSORPTION (ALCOHOL): 227 NM (LOG E= 4.3); 235 NM (LOG E= 4.3)" → [{x:nm, y}] */
  function parseUv(text) {
    const out = [];
    const re = /(\d+(?:\.\d+)?)\s*NM(?:\s*\(\s*LOG\s*E\s*=?\s*(-?\d+(?:\.\d+)?)\s*\))?/gi;
    let m = re.exec(str(text));
    while (m) {
      const x = num(m[1]);
      if (x != null) out.push({ x, yRaw: m[2] != null ? num(m[2]) : 1 });
      m = re.exec(str(text));
    }
    return scale(out);
  }

  /** Şiddetleri en yüksek 100 olacak şekilde ölçekler; ham değer yRaw'da kalır. */
  function scale(peaks) {
    const max = peaks.reduce((a, p) => Math.max(a, Math.abs(p.yRaw || 0)), 0);
    return peaks.map((p) => ({ x: p.x, y: max > 0 ? (100 * (p.yRaw || 0)) / max : 0, yRaw: p.yRaw }));
  }

  /* --- kayıtlar --- */

  /** Yaprak bölümün satırlarını kayıtlara böler: alan adı yinelendiğinde ya da kaynak değiştiğinde yeni kayıt. */
  function splitRecords(sec) {
    const recs = [];
    let cur = null;
    for (const inf of sec.Information || []) {
      const name = str(inf.Name);
      const ref = num(inf.ReferenceNumber);
      const named = name && name !== 'None';
      if (!named) { recs.push({ ref, rows: [inf], loose: true }); cur = null; continue; }
      const seen = cur && cur.rows.some((r) => str(r.Name) === name);
      if (!cur || seen || cur.ref !== ref) { cur = { ref, rows: [] }; recs.push(cur); }
      cur.rows.push(inf);
    }
    return recs;
  }

  function recordOf(group, fam, refs, index) {
    const out = {
      id: `${fam.id}-${index + 1}`, family: fam.id, familyLabel: fam.label, familyLabelEn: fam.en || fam.label, axis: fam.axis,
      fields: [], peaks: [], peaks2d: [], image: null, page: null, copyright: null, license: null,
      text: null, source: null, sourceUrl: null, ref: group.ref != null ? group.ref : null,
    };
    const ref = refs[group.ref] || null;
    if (ref) { out.source = ref.source || ref.name || null; out.sourceUrl = ref.url || null; }
    for (const inf of group.rows) {
      const name = str(inf.Name);
      const val = valueOf(inf);
      const url = safeUrl(inf.URL);
      if (val.img) {
        out.image = { url: val.img, mime: val.mime };
        out.page = url || out.page;
        if (fam.two) {
          if (!out.peaks2d.length) out.peaks2d = parsePeaks2d(urlPeaks(val.img));
        } else if (!out.peaks.length) out.peaks = peaksFromUrl(val.img);
        continue;
      }
      const text = valueText(val);
      if (!text) continue;
      if (!name || name === 'None') { out.text = out.text ? `${out.text} ${text}` : text; continue; }
      if (name === 'Copyright') { out.copyright = text; continue; }
      if (name === 'License') { out.license = text; continue; }
      out.fields.push({ k: fieldLabel(name), v: text, url, raw: name });
      if (/^Shifts \[ppm\] \(F2:F1\)/.test(name)) out.peaks2d = parsePeaks2d(text);
      else if (/^(Shifts \[ppm\]|Chemical Shifts)/.test(name) || /^Top 5 Peaks$/.test(name)) {
        const p = parsePeaks(text);
        if (p.length > out.peaks.length) out.peaks = p;
      }
    }
    if (!out.peaks.length && fam.axis === 'nm' && out.text) out.peaks = parseUv(out.text);
    if (!out.peaks.length && out.text) {
      // "Intense mass spectral peaks: 194 m/z (100%), 109 m/z (88%)" gibi serbest metinler
      const mz = [];
      const re = /(\d+(?:\.\d+)?)\s*m\/z(?:\s*\((\d+(?:\.\d+)?)%\))?/gi;
      let m = re.exec(out.text);
      while (m) { mz.push({ x: num(m[1]), yRaw: m[2] != null ? num(m[2]) : 1 }); m = re.exec(out.text); }
      if (mz.length > 1) { out.peaks = scale(mz); out.axis = 'mz'; }
    }
    return out;
  }

  function spectra(json, opts) {
    const limit = (opts && opts.limit) || RECORD_LIMIT;
    const refs = refMap(json);
    const out = { cid: cidOf(json), title: titleOf(json), families: [], total: 0, refs };
    const root0 = findSection(json, HEADINGS.spectra);
    if (!root0) return out;
    const byId = new Map();
    const visit = (sec) => {
      const heading = str(sec.TOCHeading);
      const fam = FAMILIES[heading] || (/NMR/i.test(heading) ? { id: slug(heading), label: supNuc(heading.replace(/ Spectra$/, '')), axis: 'ppm' } : { id: slug(heading), label: heading, axis: null });
      const groups = splitRecords(sec);
      if (groups.length) {
        if (!byId.has(fam.id)) byId.set(fam.id, { id: fam.id, label: fam.label, labelEn: fam.en || fam.label, heading, axis: fam.axis, two: !!fam.two, count: 0, records: [] });
        const f = byId.get(fam.id);
        for (const g of groups) {
          f.count += 1;
          if (f.records.length >= limit) continue;
          const rec = recordOf(g, fam, refs, f.records.length);
          if (!rec.fields.length && !rec.peaks.length && !rec.image && !rec.text) { f.count -= 1; continue; }
          f.records.push(rec);
        }
      }
      for (const sub of sec.Section || []) visit(sub);
    };
    visit(root0);
    const rank = (id) => { const i = FAMILY_ORDER.indexOf(id); return i < 0 ? FAMILY_ORDER.length : i; };
    out.families = [...byId.values()].filter((f) => f.count > 0).sort((a, b) => rank(a.id) - rank(b.id));
    out.total = out.families.reduce((a, f) => a + f.count, 0);
    return out;
  }

  M3D.Facts = {
    HEADINGS, drug, spectra, refs: refMap, findSection,
    parsePeaks, parsePeaks2d, peaksFromUrl, urlPeaks, parseUv, safeUrl, fieldLabel, drugValue, valueOf, FAMILY_ORDER,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.Facts;
})(typeof window !== 'undefined' ? window : globalThis);
