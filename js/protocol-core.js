/*
 * Laboratuvar protokolleri — çekirdek model (arayüzden bağımsız; Node'da da çalışır).
 * Protokol: adımlar; adım: başlık, açıklama ve bloklar (zamanlayıcı, kronometre, yapılacak, not, dikkat,
 * tablo, madde, uygulama bağlantısı). Adımlar isteğe bağlı olarak bölümlere (grup) ayrılır.
 * Hazır protokoller şablondur: ilk açılışta düzenlenebilir protokollere dönüştürülür.
 * Çalıştırma durumu (işaretlenen adımlar, saat, gözlemler, zamanlayıcılar) protokolden ayrı tutulur.
 */
(function (root) {
  'use strict';
  const MIN = 60;

  const CATEGORIES = {
    prep: { tr: 'Hazırlık', en: 'Preparation' },
    analysis: { tr: 'Analiz', en: 'Analysis' },
    separation: { tr: 'Ayırma', en: 'Separation' },
    synthesis: { tr: 'Sentez', en: 'Synthesis' },
    qc: { tr: 'Kalite kontrol', en: 'Quality control' },
    safety: { tr: 'Güvenlik', en: 'Safety' },
    bio: { tr: 'Biyoloji', en: 'Biology' },
    other: { tr: 'Diğer', en: 'Other' },
  };

  // Hazır protokoller (kısa, emir kipinde; eldivenle tek satır okunacak biçimde)
  const TEMPLATES = [
    {
      id: "solution-from-solid",
      name: { tr: "Katıdan çözelti hazırlama", en: "Solution from a solid" },
      category: "prep",
      summary: {
        tr: "Tartılan katıdan belirli derişimde çözelti; balonjojede son hacme tamamlama.",
        en: "A solution of known concentration from a weighed solid, made up to the mark.",
      },
      steps: [
        { text: { tr: "Gereken kütleyi hesapla: m = C × V × M.", en: "Work out the mass needed: m = C × V × M." } },
        { text: { tr: "Terazinin darasını al, katıyı tartım kabında tart.", en: "Tare the balance and weigh the solid in a weighing boat." } },
        {
          text: { tr: "Katıyı behere aktar, son hacmin yarısı kadar saf suda çöz.", en: "Transfer to a beaker and dissolve in about half the final volume of pure water." },
          caution: {
            tr: "NaOH ve H₂SO₄ çözünürken ısı verir; balonjojede değil beherde çöz.",
            en: "NaOH and H₂SO₄ release heat as they dissolve; dissolve in a beaker, never in the volumetric flask.",
          },
        },
        { text: { tr: "Tamamen çözünene kadar karıştır.", en: "Stir until it has completely dissolved." }, seconds: 5 * MIN },
        { text: { tr: "Oda sıcaklığına gelmesini bekle.", en: "Let it come back to room temperature." }, seconds: 10 * MIN },
        { text: { tr: "Balonjojeye aktar, beheri üç kez saf suyla çalkalayıp aktar.", en: "Transfer to the volumetric flask, rinsing the beaker three times into it." } },
        {
          text: { tr: "Çizgiye kadar tamamla; menisküsün altı çizgiye teğet olsun.", en: "Make up to the mark, with the bottom of the meniscus on the line." },
          caution: { tr: "Son damlaları pipetle ekle; çizgiyi geçersen baştan başlamak gerekir.", en: "Add the last drops with a pipette; overshooting means starting again." },
        },
        { text: { tr: "Kapat ve alt üst ederek en az 10 kez karıştır.", en: "Stopper and invert at least ten times to mix." } },
        { text: { tr: "Etiketle: madde, derişim, tarih, hazırlayan.", en: "Label it: substance, concentration, date, who made it." } },
      ],
    },
    {
      id: "dilution",
      name: { tr: "Stoktan seyreltme", en: "Dilution from a stock" },
      category: "prep",
      summary: { tr: "C₁V₁ = C₂V₂ ile derişik çözeltiden çalışma çözeltisi.", en: "A working solution from a concentrate, by C₁V₁ = C₂V₂." },
      steps: [
        { text: { tr: "V₁ = C₂V₂ / C₁ ile alınacak hacmi hesapla.", en: "Work out the volume to take: V₁ = C₂V₂ / C₁." } },
        {
          text: { tr: "Balonjojeye son hacmin yaklaşık yarısı kadar saf su koy.", en: "Put about half the final volume of pure water into the flask first." },
          caution: {
            tr: "Asit seyreltirken suyun üstüne asit eklenir; asla tersi.",
            en: "When diluting acid, acid goes into water - never the other way round.",
          },
        },
        { text: { tr: "Hesaplanan hacmi pipetle al ve suyun içine ekle.", en: "Pipette the calculated volume and add it to the water." } },
        { text: { tr: "Çalkalayarak karıştır, ısındıysa soğumasını bekle.", en: "Swirl to mix; if it warmed up, let it cool." }, seconds: 5 * MIN },
        { text: { tr: "Çizgiye tamamla ve alt üst ederek karıştır.", en: "Make up to the mark and invert to mix." } },
        { text: { tr: "Etiketle ve stok şişesini yerine kaldır.", en: "Label it and put the stock bottle away." } },
      ],
    },
    {
      id: "titration",
      name: { tr: "Asit-baz titrasyonu", en: "Acid-base titration" },
      category: "analysis",
      summary: { tr: "Bilinen derişimli titrantla bilinmeyen derişimin bulunması.", en: "Finding an unknown concentration with a titrant of known concentration." },
      steps: [
        { text: { tr: "Büreti titrantla üç kez çalkala, sonra doldur.", en: "Rinse the burette three times with titrant, then fill it." } },
        { text: { tr: "Ucundaki hava kabarcığını çıkar ve sıfırla.", en: "Clear the air bubble from the tip and set it to zero." } },
        { text: { tr: "Analiti pipetle erlene al, indikatörden 2-3 damla ekle.", en: "Pipette the analyte into a flask and add 2-3 drops of indicator." } },
        { text: { tr: "Sürekli çalkalayarak damla damla titrant ekle.", en: "Add titrant dropwise while swirling continuously." } },
        {
          text: { tr: "Renk 30 saniye kalıcı olduğunda dur; hacmi oku.", en: "Stop when the colour holds for 30 seconds; read the volume." },
          caution: { tr: "Okumayı göz hizasında ve menisküsün altından yap.", en: "Read at eye level, from the bottom of the meniscus." },
        },
        { text: { tr: "En az üç tekrar yap.", en: "Repeat at least three times." } },
        { text: { tr: "Tekrarların ortalamasını ve BSS'sini hesapla.", en: "Work out the mean and RSD of the replicates." } },
      ],
    },
    {
      id: "recrystallisation",
      name: { tr: "Yeniden kristallendirme", en: "Recrystallisation" },
      category: "synthesis",
      summary: { tr: "Katı ürünün sıcak çözücüde çözülüp soğutularak saflaştırılması.", en: "Purifying a solid by dissolving it hot and letting it come back out cold." },
      steps: [
        { text: { tr: "Ürünü erlene al, en az miktarda sıcak çözücü ekle.", en: "Put the product in a flask and add the minimum of hot solvent." } },
        { text: { tr: "Kaynama taşı at ve tamamen çözünene kadar ısıt.", en: "Add a boiling chip and heat until everything dissolves." }, seconds: 10 * MIN },
        { text: { tr: "Çözünmeyen kirlilik varsa sıcakken süz.", en: "If insoluble impurity remains, filter while hot." } },
        { text: { tr: "Yavaşça oda sıcaklığına soğut; sarsma.", en: "Cool slowly to room temperature without disturbing it." }, seconds: 30 * MIN },
        {
          text: { tr: "Buz banyosunda bekleterek kristallenmeyi tamamla.", en: "Finish the crystallisation in an ice bath." },
          seconds: 15 * MIN,
          caution: { tr: "Hızlı soğutma küçük ve kirli kristal verir.", en: "Cooling fast gives small, impure crystals." },
        },
        { text: { tr: "Büchner hunisinde vakumla süz.", en: "Filter under vacuum on a Büchner funnel." } },
        { text: { tr: "Soğuk çözücüyle yıka ve kurut.", en: "Wash with cold solvent and dry." } },
        { text: { tr: "Verimi ve erime noktasını kaydet.", en: "Record the yield and the melting point." } },
      ],
    },
    {
      id: "extraction",
      name: { tr: "Sıvı-sıvı ekstraksiyon", en: "Liquid-liquid extraction" },
      category: "separation",
      summary: { tr: "Ayırma hunisiyle iki faz arasında madde geçişi.", en: "Moving a compound between two phases in a separating funnel." },
      steps: [
        { text: { tr: "Ayırma hunisinin musluğunun kapalı olduğunu kontrol et.", en: "Check that the funnel's tap is closed." } },
        { text: { tr: "Çözeltiyi ve ekstraksiyon çözücüsünü huniye koy.", en: "Add the solution and the extraction solvent to the funnel." } },
        {
          text: { tr: "Tıpayı tak, ters çevir ve musluğu açarak basıncı al.", en: "Stopper, invert and open the tap to vent." },
          caution: {
            tr: "Karbonatlı ekstraksiyonda CO₂ basınç yapar; ilk çalkalamadan önce mutlaka boşalt.",
            en: "A carbonate wash builds CO₂ pressure; vent before the first real shake.",
          },
        },
        { text: { tr: "Kısa kısa çalkala ve her seferinde basıncı al.", en: "Shake in short bursts, venting each time." }, seconds: 2 * MIN },
        { text: { tr: "Sehpaya koy ve fazlar ayrılana kadar bekle.", en: "Stand it in the ring and wait for the phases to separate." }, seconds: 5 * MIN },
        { text: { tr: "Alt fazı musluktan al; hangi fazın hangisi olduğunu yoğunluktan doğrula.", en: "Run off the lower phase; confirm which is which from the densities." } },
        { text: { tr: "Gerekiyorsa ekstraksiyonu iki kez daha tekrarla.", en: "Repeat the extraction twice more if needed." } },
        { text: { tr: "Organik fazı kurutucu tuzla kurut ve süz.", en: "Dry the organic phase over a drying salt and filter." } },
      ],
    },
    {
      id: "tlc",
      name: { tr: "İnce tabaka kromatografisi (TLC)", en: "Thin-layer chromatography (TLC)" },
      category: "analysis",
      summary: { tr: "Tepkimenin ilerleyişini veya karışımın bileşenlerini görmek.", en: "Following a reaction or seeing what is in a mixture." },
      steps: [
        { text: { tr: "Plakanın altından 1 cm yukarıya kurşun kalemle çizgi çek.", en: "Draw a pencil line 1 cm from the bottom of the plate." } },
        { text: { tr: "Kılcal boruyla numuneyi çizgiye küçük bir nokta olarak koy.", en: "Spot the sample on the line with a capillary, keeping it small." } },
        { text: { tr: "Tankı çözücüyle 0,5 cm doldur ve doyur.", en: "Fill the tank with 0.5 cm of solvent and let it saturate." }, seconds: 5 * MIN },
        {
          text: { tr: "Plakayı tanka koy; çözücü seviyesi noktanın altında kalmalı.", en: "Stand the plate in the tank, with the solvent below the spot." },
          caution: { tr: "Nokta çözücünün içinde kalırsa numune tanka yıkanır.", en: "If the spot is under the solvent, the sample just washes off into the tank." },
        },
        { text: { tr: "Çözücü üst çizgiye yaklaşana kadar bekle.", en: "Wait until the solvent front nears the top line." }, seconds: 10 * MIN },
        { text: { tr: "Plakayı çıkar, cephe çizgisini hemen işaretle ve kurut.", en: "Remove the plate, mark the front at once and let it dry." } },
        { text: { tr: "UV lambasında veya boyama banyosunda görüntüle.", en: "Visualise under UV or in a stain bath." } },
        { text: { tr: "R_f = madde mesafesi / cephe mesafesi hesapla.", en: "Work out R_f = distance moved by the spot / distance moved by the front." } },
      ],
    },
    {
      id: "reflux",
      name: { tr: "Geri soğutucuda kaynatma", en: "Heating under reflux" },
      category: "synthesis",
      summary: { tr: "Kaynama sıcaklığında, çözücü kaybetmeden uzun süreli tepkime.", en: "Running a reaction at the boil for a long time without losing solvent." },
      steps: [
        { text: { tr: "Balonu en fazla yarısına kadar doldur, kaynama taşı at.", en: "Fill the flask no more than half full and add a boiling chip." } },
        { text: { tr: "Geri soğutucuyu tak; su alttan girip üstten çıkmalı.", en: "Fit the condenser: water in at the bottom, out at the top." } },
        {
          text: { tr: "Su akışını aç ve hortumların sıkı olduğunu kontrol et.", en: "Start the water and check the hoses are secure." },
          caution: { tr: "Kapalı sistemi asla ısıtma; üst uç açık kalmalı.", en: "Never heat a closed system; the top must stay open." },
        },
        { text: { tr: "Isıtmayı başlat ve kaynama halkasını soğutucunun alt üçte birinde tut.", en: "Start heating and keep the vapour ring in the lower third of the condenser." } },
        { text: { tr: "Belirtilen süre boyunca kaynat.", en: "Reflux for the stated time." }, seconds: 45 * MIN },
        { text: { tr: "Isıtmayı kapat ve balon soğumadan sökme.", en: "Turn off the heat and do not dismantle until the flask has cooled." }, seconds: 15 * MIN },
      ],
    },
    {
      id: "media-autoclave",
      name: { tr: "Besiyeri hazırlama ve otoklav", en: "Preparing medium and autoclaving" },
      category: "bio",
      summary: { tr: "Mikrobiyoloji için steril besiyeri ve dökme plak.", en: "Sterile medium and poured plates for microbiology." },
      steps: [
        { text: { tr: "Tarife göre tozu tart ve saf suda çöz.", en: "Weigh the powder to the recipe and dissolve it in pure water." } },
        { text: { tr: "Agar varsa çözünene kadar karıştırarak ısıt.", en: "If it contains agar, heat with stirring until it dissolves." }, seconds: 10 * MIN },
        { text: { tr: "pH'ı ölç ve gerekirse ayarla.", en: "Measure the pH and adjust it if needed." } },
        { text: { tr: "Şişenin kapağını gevşek bırak ve otoklav bandı yapıştır.", en: "Leave the cap loose and add autoclave tape." } },
        { text: { tr: "121 °C'de, 15 dakika, 1 atm'de otoklavla.", en: "Autoclave at 121 °C for 15 minutes at 1 atm." }, seconds: 15 * MIN },
        {
          text: { tr: "Elle tutulabilecek sıcaklığa (≈50 °C) kadar soğut.", en: "Cool until it is hand-warm (≈50 °C)." },
          seconds: 20 * MIN,
          caution: { tr: "Sıcakken dökersen kapakta yoğuşma olur; ısıya duyarlı katkılar da bozulur.", en: "Pouring hot gives condensation on the lids and destroys heat-sensitive additives." },
        },
        { text: { tr: "Steril kabin veya alev yanında plakalara dök.", en: "Pour the plates in a hood or beside a flame." } },
        { text: { tr: "Donduktan sonra ters çevirerek 4 °C'de sakla.", en: "Once set, invert the plates and store them at 4 °C." } },
      ],
    },
    {
      id: 'ph-calibration',
      name: { tr: 'pH metre kalibrasyonu', en: 'pH meter calibration' },
      category: 'qc',
      summary: { tr: 'Üç noktalı tampon kalibrasyonu ve eğim kontrolü.', en: 'Three-point buffer calibration and slope check.' },
      steps: [
        { text: { tr: 'pH 4, 7 ve 10 tamponlarının son kullanma tarihini kontrol et.', en: 'Check the expiry dates of the pH 4, 7 and 10 buffers.' } },
        { text: { tr: 'Elektrodu saf suyla durula, kâğıt mendille hafifçe kurula.', en: 'Rinse the electrode with pure water and blot it dry.' }, caution: { tr: 'Elektrodun cam ucunu silme; yalnızca hafifçe dokundur.', en: 'Never wipe the glass bulb; only blot it.' } },
        { text: { tr: 'Elektrodu pH 7 tamponuna daldır, değer kararlı olunca kaydet.', en: 'Immerse in pH 7 buffer and accept the reading once it is stable.' }, seconds: 1 * MIN },
        { text: { tr: 'Durula, pH 4 tamponunda aynı işlemi yap.', en: 'Rinse and repeat in pH 4 buffer.' }, seconds: 1 * MIN },
        { text: { tr: 'Durula, pH 10 tamponunda aynı işlemi yap.', en: 'Rinse and repeat in pH 10 buffer.' }, seconds: 1 * MIN },
        { text: { tr: 'Eğimi kontrol et: %95–105 arası kabul edilir.', en: 'Check the slope: 95–105% is acceptable.' }, caution: { tr: 'Eğim aralık dışındaysa elektrodu temizle ya da değiştir; ölçüme başlama.', en: 'If the slope is out of range, clean or replace the electrode; do not start measuring.' } },
        { text: { tr: 'Kalibrasyonu cihaz kayıt defterine işle: tarih, eğim, ofset, yapan.', en: 'Log the calibration: date, slope, offset, operator.' } },
      ],
    },
    {
      id: 'spill-response',
      name: { tr: 'Kimyasal dökülmeye müdahale', en: 'Chemical spill response' },
      category: 'safety',
      summary: { tr: 'Küçük laboratuvar dökülmelerinde güvenli temizlik sırası.', en: 'The safe order of work for a small laboratory spill.' },
      steps: [
        { text: { tr: 'Çevredekileri uyar ve alanı boşalt.', en: 'Warn people nearby and clear the area.' } },
        { text: { tr: 'Maddenin güvenlik bilgi formunu aç; tehlikeleri ve uygun emiciyi kontrol et.', en: 'Open the safety data sheet; check the hazards and the right absorbent.' }, caution: { tr: 'Büyük, bilinmeyen ya da zehirli gaz çıkaran dökülmede müdahale etme; acil durum ekibini ara.', en: 'For a large, unknown or fuming spill, do not intervene; call the emergency team.' } },
        { text: { tr: 'Uygun kişisel koruyucu donanımı giy: eldiven, gözlük, önlük.', en: 'Put on suitable protective equipment: gloves, goggles, coat.' } },
        { text: { tr: 'Ateşleme kaynaklarını kapat, havalandırmayı aç.', en: 'Switch off ignition sources and increase ventilation.' } },
        { text: { tr: 'Dökülmeyi dıştan içe doğru emici malzemeyle çevrele ve kapat.', en: 'Contain the spill with absorbent, working from the outside in.' } },
        { text: { tr: 'Asit ve bazları uygun nötralleştiriciyle nötralleştir.', en: 'Neutralise acids and bases with the appropriate neutraliser.' }, seconds: 5 * MIN },
        { text: { tr: 'Atığı etiketli, kapaklı atık kabına topla.', en: 'Collect the waste in a labelled, closed waste container.' } },
        { text: { tr: 'Alanı temizle ve olayı kayda geçir.', en: 'Clean the area and record the incident.' } },
      ],
    },
  ];

  // Adım renkleri döner: uzun protokol tek duvar değil bantlar hâlinde okunur
  const STEP_COLORS = ['#7c3aed', '#15803d', '#2563eb', '#ea580c', '#db2777', '#0891b2', '#ca8a04', '#0f766e'];
  const stepColor = (i) => STEP_COLORS[((i % STEP_COLORS.length) + STEP_COLORS.length) % STEP_COLORS.length];

  const BLOCK_KINDS = ['timer', 'stopwatch', 'todo', 'note', 'caution', 'table', 'chemical', 'link'];
  const BLOCK_LABELS = {
    timer: { tr: 'Zamanlayıcı', en: 'Timer' },
    stopwatch: { tr: 'Kronometre', en: 'Stopwatch' },
    todo: { tr: 'Yapılacak', en: 'To-do' },
    note: { tr: 'Not', en: 'Note' },
    caution: { tr: 'Dikkat', en: 'Caution' },
    table: { tr: 'Tablo', en: 'Table' },
    chemical: { tr: 'Madde', en: 'Substance' },
    link: { tr: 'Uygulama bağlantısı', en: 'App link' },
  };
  // Bağlantı bloğunun açabileceği yerler (uygulama ekranları ve hesaplayıcılar)
  const LINKS = {
    calc: { tr: 'Laboratuvar hesaplayıcıları', en: 'Laboratory calculators' },
    safety: { tr: 'Güvenlik ve mevzuat kartı', en: 'Safety and regulatory card' },
    mixture: { tr: 'Karışım sınıflandırması', en: 'Mixture classification' },
    table: { tr: 'Tablo ekranı', en: 'Table screen' },
    report: { tr: 'Raporlar', en: 'Reports' },
    draw: { tr: 'Çizim tahtası', en: 'Drawing board' },
  };

  const uid = () => Math.random().toString(36).slice(2, 10);
  const str = (v, n) => (typeof v === 'string' ? v : v == null ? '' : String(v)).slice(0, n);
  const pick = (pair, lang) => (pair ? (lang === 'en' ? pair.en : pair.tr) : '');

  function makeBlock(kind, label = '') {
    const k = BLOCK_KINDS.includes(kind) ? kind : 'note';
    const b = { id: uid(), kind: k, label: str(label, 200) };
    if (k === 'timer') b.seconds = 300;
    if (k === 'stopwatch') b.seconds = 0;
    if (k === 'todo') b.done = false;
    if (k === 'table') b.rows = [['', '', ''], ['', '', '']];
    if (k === 'note' || k === 'caution') b.body = '';
    if (k === 'link') b.target = 'calc';
    if (k === 'chemical') b.query = '';
    return b;
  }
  function makeStep(title = '', description = '') {
    return { id: uid(), title: str(title, 200), description: str(description, 4000), blocks: [], groupId: null };
  }
  function newProtocol(title = '') {
    const now = Date.now();
    return { id: uid(), title: str(title, 200), description: '', category: 'other', materials: [], groups: [], steps: [], template: '', createdAt: now, updatedAt: now };
  }

  // Şablon → düzenlenebilir protokol (seçili dilde; düzenlenen metin kullanıcınındır, sonradan çevrilmez)
  function materialise(t, lang = 'tr') {
    const now = Date.now();
    return {
      id: t.id,
      title: pick(t.name, lang),
      description: pick(t.summary, lang),
      category: CATEGORIES[t.category] ? t.category : 'other',
      materials: [],
      groups: [],
      steps: t.steps.map((s, i) => {
        const blocks = [];
        if (s.seconds) blocks.push({ ...makeBlock('timer', lang === 'en' ? 'Time' : 'Süre'), seconds: s.seconds });
        if (s.caution) blocks.push({ ...makeBlock('caution', lang === 'en' ? 'Caution' : 'Dikkat'), body: pick(s.caution, lang) });
        const text = pick(s.text, lang);
        // Şablon adımı tek cümledir: ilk yan cümlesi başlık, cümlenin tamamı açıklama olur
        return { id: `${t.id}-${i}`, title: text.split(/[,.;:]/)[0].trim().slice(0, 60), description: text, blocks, groupId: null };
      }),
      template: t.id,
      createdAt: now,
      updatedAt: now,
    };
  }
  const templateById = (id) => TEMPLATES.find((t) => t.id === id) || null;

  // Saklanan / içe aktarılan protokolü güvenli biçime getir (bilinmeyen alanlar atılır, sınırlar uygulanır)
  function normalizeBlock(b) {
    if (!b || typeof b !== 'object') return null;
    const kind = BLOCK_KINDS.includes(b.kind) ? b.kind : (b.kind === 'module' ? 'link' : null);
    if (!kind) return null;
    const out = { id: str(b.id, 40) || uid(), kind, label: str(b.label, 200) };
    if (kind === 'timer') out.seconds = Math.max(1, Math.min(7 * 24 * 3600, Math.round(Number(b.seconds) || 300)));
    if (kind === 'stopwatch') out.seconds = 0;
    if (kind === 'todo') out.done = !!b.done;
    if (kind === 'table') {
      const rows = Array.isArray(b.rows) ? b.rows.slice(0, 60).map((r) => (Array.isArray(r) ? r.slice(0, 12).map((c) => str(c, 400)) : [])) : [];
      const w = Math.max(1, ...rows.map((r) => r.length));
      out.rows = (rows.length ? rows : [['']]).map((r) => [...r, ...Array(w - r.length).fill('')]);
    }
    if (kind === 'note' || kind === 'caution') out.body = str(b.body, 4000);
    if (kind === 'link') out.target = LINKS[b.target] ? b.target : 'calc';
    if (kind === 'chemical') out.query = str(b.query || b.label, 200);
    return out;
  }
  function normalize(p) {
    if (!p || typeof p !== 'object') return null;
    const groups = (Array.isArray(p.groups) ? p.groups : []).slice(0, 40).filter((g) => g && typeof g === 'object')
      .map((g) => ({ id: str(g.id, 40) || uid(), name: str(g.name, 200), description: str(g.description, 2000) }));
    const gids = new Set(groups.map((g) => g.id));
    const seen = new Set();
    const steps = (Array.isArray(p.steps) ? p.steps : []).slice(0, 300).filter((s) => s && typeof s === 'object').map((s) => {
      let id = str(s.id, 60) || uid();
      if (seen.has(id)) id = uid();
      seen.add(id);
      return {
        id,
        title: str(s.title, 200),
        description: str(s.description, 4000),
        blocks: (Array.isArray(s.blocks) ? s.blocks : []).slice(0, 40).map(normalizeBlock).filter(Boolean),
        groupId: gids.has(s.groupId) ? s.groupId : null,
      };
    });
    const now = Date.now();
    return {
      id: str(p.id, 60) || uid(),
      title: str(p.title, 200).trim() || 'Protokol',
      description: str(p.description, 4000),
      category: CATEGORIES[p.category] ? p.category : 'other',
      materials: (Array.isArray(p.materials) ? p.materials : []).slice(0, 100).map((m) => str(m, 300).trim()).filter(Boolean),
      groups,
      steps,
      template: str(p.template, 60),
      createdAt: Number(p.createdAt) || now,
      updatedAt: Number(p.updatedAt) || now,
    };
  }

  const stepsOf = (p, gid) => p.steps.filter((s) => s.groupId === gid);
  // Ekrandaki sıra (önce bölümsüz adımlar, sonra her bölümünkiler): çalıştırma bu sırayla ilerler, numaralar bu sırayla sayılır
  const runOrder = (p) => [...stepsOf(p, null), ...p.groups.flatMap((g) => stepsOf(p, g.id))];
  const timedSeconds = (p) => p.steps.reduce((s, st) => s + st.blocks.filter((b) => b.kind === 'timer').reduce((a, b) => a + (b.seconds || 0), 0), 0);

  function clock(sec) {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
  }
  function durationText(sec, lang = 'tr') {
    const minutes = Math.max(0, Math.round(sec / 60));
    if (minutes < 60) return lang === 'en' ? `${minutes} min` : `${minutes} dk`;
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (lang === 'en') return m ? `${h} h ${m} min` : `${h} h`;
    return m ? `${h} sa ${m} dk` : `${h} sa`;
  }

  /* ---------- Çalıştırma ---------- */
  // done: işaretli adım kimlikleri; doneAt: adım → işaret zamanı; notes: adım → [{t, text}]
  // startedAt / activeSince / elapsed: duraklatmayı hesaba katan çalışma saati; finishedAt: son adım işaretlenince
  // timers: blok → {endsAt|null, left (ms, duraklatılmışken), ringing}; watches: blok → {since|null, acc (ms)}
  // todos: yapılacak bloğu → işaretli mi (protokolün kendisi değişmez, işaret bu çalıştırmaya aittir)
  const emptyRun = () => ({ done: [], doneAt: {}, notes: {}, startedAt: null, activeSince: null, elapsed: 0, finishedAt: null, timers: {}, watches: {}, todos: {} });
  function normalizeRun(r) {
    const e = emptyRun();
    if (!r || typeof r !== 'object') return e;
    const num = (v) => (Number.isFinite(Number(v)) && v !== null ? Number(v) : null);
    e.done = Array.isArray(r.done) ? r.done.map((x) => str(x, 60)).slice(0, 300) : [];
    if (r.doneAt && typeof r.doneAt === 'object') for (const [k, v] of Object.entries(r.doneAt)) if (num(v)) e.doneAt[str(k, 60)] = num(v);
    if (r.notes && typeof r.notes === 'object') {
      for (const [k, v] of Object.entries(r.notes)) {
        if (Array.isArray(v)) e.notes[str(k, 60)] = v.slice(0, 50).filter((n) => n && n.text).map((n) => ({ t: num(n.t) || Date.now(), text: str(n.text, 2000) }));
      }
    }
    e.startedAt = num(r.startedAt);
    e.activeSince = num(r.activeSince);
    e.elapsed = Math.max(0, num(r.elapsed) || 0);
    e.finishedAt = num(r.finishedAt);
    if (r.timers && typeof r.timers === 'object') {
      for (const [k, v] of Object.entries(r.timers)) if (v && typeof v === 'object') e.timers[str(k, 40)] = { endsAt: num(v.endsAt), left: num(v.left), ringing: !!v.ringing };
    }
    if (r.watches && typeof r.watches === 'object') {
      for (const [k, v] of Object.entries(r.watches)) if (v && typeof v === 'object') e.watches[str(k, 40)] = { since: num(v.since), acc: Math.max(0, num(v.acc) || 0) };
    }
    if (r.todos && typeof r.todos === 'object') for (const [k, v] of Object.entries(r.todos)) if (v) e.todos[str(k, 40)] = true;
    return e;
  }
  const runElapsed = (run, now) => run.elapsed + (run.activeSince == null ? 0 : Math.max(0, now - run.activeSince));
  function progress(p, run) {
    const order = runOrder(p);
    const done = order.filter((s) => run.done.includes(s.id)).length;
    return { done, total: order.length, running: run.activeSince != null, started: run.startedAt != null || done > 0, finished: order.length > 0 && done === order.length };
  }
  // Sıradaki (işaretlenmemiş ilk) adım
  const currentStep = (p, run) => runOrder(p).find((s) => !run.done.includes(s.id)) || null;
  // Adımı işaretle / geri al; son adım işaretlenince çalıştırma biter
  function toggleStep(p, run, stepId, now = Date.now()) {
    const r = { ...run, done: run.done.slice(), doneAt: { ...run.doneAt } };
    if (r.done.includes(stepId)) {
      r.done = r.done.filter((x) => x !== stepId);
      delete r.doneAt[stepId];
      if (r.finishedAt) { r.finishedAt = null; if (r.startedAt != null && r.activeSince == null) r.activeSince = now; }
      return r;
    }
    r.done.push(stepId);
    r.doneAt[stepId] = now;
    if (r.startedAt == null) { r.startedAt = now; r.activeSince = now; }
    if (progress(p, r).finished) {
      r.finishedAt = now;
      if (r.activeSince != null) { r.elapsed += Math.max(0, now - r.activeSince); r.activeSince = null; }
    }
    return r;
  }
  function timerLeft(block, state, now) {
    if (!state) return (block.seconds || 0) * 1000;
    if (state.endsAt != null) return Math.max(0, state.endsAt - now);
    if (state.left != null) return Math.max(0, state.left);
    return (block.seconds || 0) * 1000;
  }
  const watchMs = (state, now) => (state ? state.acc + (state.since != null ? Math.max(0, now - state.since) : 0) : 0);

  /* ---------- Çıktılar ---------- */
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const nl = (s) => esc(s).replace(/\n/g, '<br>');

  function blocksHtml(step, lang) {
    if (!step.blocks.length) return '';
    const L = (tr, en) => (lang === 'en' ? en : tr);
    const rows = step.blocks.map((b) => {
      const label = esc(b.label || pick(BLOCK_LABELS[b.kind], lang));
      if (b.kind === 'timer') return `<li class="t">⏱ <b>${label}</b> — ${clock(b.seconds || 0)}</li>`;
      if (b.kind === 'stopwatch') return `<li class="t">⏱ <b>${label}</b> — ${L('kronometre', 'stopwatch')}</li>`;
      if (b.kind === 'todo') return `<li class="todo">${b.done ? '☑' : '☐'} ${label}</li>`;
      if (b.kind === 'caution') return `<li class="caution"><b>⚠ ${label}:</b> ${nl(b.body)}</li>`;
      if (b.kind === 'note') return `<li><b>${label}:</b> ${nl(b.body)}</li>`;
      if (b.kind === 'table') return `<li class="tbl">${b.label ? `<b>${label}</b>` : ''}<table>${(b.rows || []).map((r, i) => `<tr>${r.map((c) => (i === 0 ? `<th>${esc(c)}</th>` : `<td>${esc(c)}</td>`)).join('')}</tr>`).join('')}</table></li>`;
      if (b.kind === 'chemical') return `<li>🧪 <b>${label}</b>${b.query && b.query !== b.label ? ` (${esc(b.query)})` : ''}</li>`;
      if (b.kind === 'link') return `<li>↗ ${label || esc(pick(LINKS[b.target], lang))}</li>`;
      return '';
    }).join('');
    return `<ul class="blocks">${rows}</ul>`;
  }
  function stepHtml(step, n, i, lang) {
    return `<div class="step" style="border-left-color:${stepColor(i)}"><h3><span class="num" style="background:${stepColor(i)}">${n}</span>${esc(step.title)}</h3>${step.description && step.description !== step.title ? `<p>${nl(step.description)}</p>` : ''}${blocksHtml(step, lang)}</div>`;
  }
  // Yazdırılabilir, kendi içinde tam sayfa (PDF için)
  function buildHtml(p, { lang = 'tr', company = '', author = '', date = '' } = {}) {
    const L = (tr, en) => (lang === 'en' ? en : tr);
    const order = runOrder(p);
    const num = new Map(order.map((s, i) => [s.id, i + 1]));
    const loose = stepsOf(p, null).map((s) => stepHtml(s, num.get(s.id), num.get(s.id) - 1, lang)).join('');
    const grouped = p.groups.map((g) => `<section class="group"><h2>${esc(g.name)}</h2>${g.description ? `<p class="dim">${nl(g.description)}</p>` : ''}${stepsOf(p, g.id).map((s) => stepHtml(s, num.get(s.id), num.get(s.id) - 1, lang)).join('')}</section>`).join('');
    const mats = p.materials.length ? `<section><h2>${L('Malzemeler', 'Materials')}</h2><ul class="mats">${p.materials.map((m) => `<li>${esc(m)}</li>`).join('')}</ul></section>` : '';
    const total = timedSeconds(p);
    const meta = [pick(CATEGORIES[p.category], lang), `${order.length} ${L('adım', 'steps')}`, total ? `${L('süreli adımlar', 'timed steps')}: ${durationText(total, lang)}` : '', author ? `${L('Hazırlayan', 'Prepared by')}: ${esc(author)}` : '', date].filter(Boolean).join(' · ');
    return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${esc(p.title)}</title><style>
*{box-sizing:border-box}body{margin:0;padding:34px 40px;color:#16202f;font:10.5pt/1.5 'Segoe UI',Arial,sans-serif}
header{border-bottom:2px solid #16202f;padding-bottom:10px;margin-bottom:16px}.co{font-size:9pt;color:#5b687d;text-transform:uppercase;letter-spacing:.06em}
h1{margin:2px 0 4px;font-size:18pt;line-height:1.2}h2{margin:16px 0 6px;font-size:11pt;text-transform:uppercase;letter-spacing:.05em;color:#1d4ed8}
h3{margin:0 0 3px;font-size:11pt;display:flex;align-items:center;gap:8px}.num{display:inline-block;min-width:22px;height:22px;line-height:22px;border-radius:6px;color:#fff;text-align:center;font-size:9.5pt}
.dim{color:#5b687d}.meta{font-size:9pt;color:#5b687d}.step{border:1px solid #d8e0ea;border-left:5px solid #2563eb;border-radius:8px;padding:8px 12px;margin-bottom:8px;page-break-inside:avoid}
.step p{margin:0 0 4px}.blocks{margin:4px 0 0;padding-left:16px;font-size:9.5pt}.blocks li{margin:2px 0}.caution{color:#a16207}.tbl{list-style:none;margin-left:-16px}
table{border-collapse:collapse;margin:4px 0}td,th{border:1px solid #c6d0dc;padding:3px 7px;font-size:9pt;text-align:left}th{background:#f1f5f9}
.group{border-left:3px solid #d8e0ea;padding-left:12px;margin:14px 0}.mats{columns:2;font-size:9.5pt}
.sign{margin-top:22px;display:grid;grid-template-columns:1fr 1fr;gap:24px;font-size:9pt}.sign div{border-top:1px solid #9aa7b8;padding-top:4px}
</style></head><body><header>${company ? `<div class="co">${esc(company)}</div>` : ''}<h1>${esc(p.title)}</h1>${p.description ? `<div class="dim">${nl(p.description)}</div>` : ''}<div class="meta">${meta}</div></header>${mats}${loose}${grouped}
<div class="sign"><div>${L('Uygulayan / tarih', 'Performed by / date')}</div><div>${L('Kontrol eden / tarih', 'Checked by / date')}</div></div></body></html>`;
  }
  function asText(p, lang = 'tr') {
    const L = (tr, en) => (lang === 'en' ? en : tr);
    const lines = [p.title];
    if (p.description) lines.push(p.description);
    if (p.materials.length) { lines.push('', L('Malzemeler:', 'Materials:')); p.materials.forEach((m) => lines.push(`- ${m}`)); }
    lines.push('');
    let lastGroup;
    runOrder(p).forEach((s, i) => {
      if (s.groupId !== lastGroup) { lastGroup = s.groupId; const g = p.groups.find((x) => x.id === s.groupId); if (g) lines.push(`== ${g.name} ==`); }
      lines.push(`${i + 1}. ${s.title}`);
      if (s.description && s.description !== s.title) lines.push(`   ${s.description}`);
      for (const b of s.blocks) {
        const label = b.label || pick(BLOCK_LABELS[b.kind], lang);
        if (b.kind === 'timer') lines.push(`   ⏱ ${label} — ${clock(b.seconds || 0)}`);
        else if (b.kind === 'todo') lines.push(`   ${b.done ? '☑' : '☐'} ${label}`);
        else if (b.kind === 'caution') lines.push(`   ⚠ ${label}: ${b.body || ''}`);
        else if (b.kind === 'note') lines.push(`   • ${label}: ${b.body || ''}`);
        else if (b.kind === 'table') (b.rows || []).forEach((r) => lines.push(`   | ${r.join(' | ')} |`));
        else if (b.kind === 'chemical') lines.push(`   🧪 ${label}`);
        else if (b.kind !== 'stopwatch') lines.push(`   • ${label}`);
      }
    });
    return lines.join('\n');
  }
  // Çalıştırma kaydı: rapor düzenleyicisine girecek HTML parçası (rapor temizleyicisinin izin verdiği etiketler)
  function runLogHtml(p, run, { lang = 'tr', operator = '', now = Date.now(), fmt = (t) => new Date(t).toLocaleString(lang === 'en' ? 'en-GB' : 'tr-TR') } = {}) {
    const L = (tr, en) => (lang === 'en' ? en : tr);
    const order = runOrder(p);
    const pr = progress(p, run);
    const kv = [
      [L('Protokol', 'Protocol'), esc(p.title)],
      [L('Uygulayan', 'Performed by'), esc(operator) || '<br>'],
      [L('Başlangıç', 'Started'), run.startedAt ? esc(fmt(run.startedAt)) : '—'],
      [L('Bitiş', 'Finished'), run.finishedAt ? esc(fmt(run.finishedAt)) : L('tamamlanmadı', 'not finished')],
      [L('Çalışma süresi (duraklamalar hariç)', 'Run time (pauses excluded)'), clock(runElapsed(run, now) / 1000)],
      [L('Tamamlanan adım', 'Steps completed'), `${pr.done} / ${pr.total}`],
    ];
    let html = `<h2>${L('Protokol uygulama kaydı', 'Protocol run record')}: ${esc(p.title)}</h2>`;
    html += `<table class="rp-kv"><tbody>${kv.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('')}</tbody></table>`;
    if (p.materials.length) html += `<h3>${L('Malzemeler', 'Materials')}</h3><ul>${p.materials.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>`;
    html += `<h3>${L('Adımlar', 'Steps')}</h3><table class="rp-grid"><tbody><tr><th>${L('No', 'No')}</th><th>${L('Adım', 'Step')}</th><th>${L('Tamamlandı', 'Completed')}</th><th>${L('Gözlemler', 'Observations')}</th></tr>`;
    order.forEach((s, i) => {
      const notes = (run.notes[s.id] || []).map((n) => `${esc(fmt(n.t).slice(-8, -3) || '')} ${esc(n.text)}`.trim()).join('<br>');
      const at = run.doneAt[s.id] ? esc(fmt(run.doneAt[s.id])) : (run.done.includes(s.id) ? '✓' : '—');
      html += `<tr><td>${i + 1}</td><td>${esc(s.title)}</td><td>${at}</td><td>${notes || '<br>'}</td></tr>`;
    });
    html += '</tbody></table><p><br></p>';
    return html;
  }

  // Paylaşım dosyası (.molprotokol): {format, version, protocols:[…]}
  const FORMAT = 'molview-protocol';
  const exportJson = (list) => JSON.stringify({ format: FORMAT, version: 1, exported: new Date().toISOString(), protocols: list.map(normalize).filter(Boolean) }, null, 2);
  function parseImport(text) {
    let j;
    try { j = typeof text === 'string' ? JSON.parse(text) : text; } catch { throw new Error('Dosya okunamadı (geçerli bir protokol dosyası değil).'); }
    const arr = Array.isArray(j) ? j : j && Array.isArray(j.protocols) ? j.protocols : j && Array.isArray(j.steps) ? [j] : null;
    if (!arr) throw new Error('Dosyada protokol bulunamadı.');
    const out = arr.slice(0, 200).map(normalize).filter((p) => p && p.steps.length);
    if (!out.length) throw new Error('Dosyada adımı olan protokol yok.');
    return out;
  }

  const ProtocolCore = {
    MIN, CATEGORIES, TEMPLATES, STEP_COLORS, BLOCK_KINDS, BLOCK_LABELS, LINKS, FORMAT,
    uid, stepColor, makeBlock, makeStep, newProtocol, materialise, templateById, normalize, normalizeBlock,
    stepsOf, runOrder, timedSeconds, clock, durationText,
    emptyRun, normalizeRun, runElapsed, progress, currentStep, toggleStep, timerLeft, watchMs,
    buildHtml, asText, runLogHtml, exportJson, parseImport,
  };
  root.M3D = root.M3D || {};
  root.M3D.ProtocolCore = ProtocolCore;
  if (typeof module !== 'undefined' && module.exports) module.exports = ProtocolCore;
})(typeof window !== 'undefined' ? window : globalThis);
