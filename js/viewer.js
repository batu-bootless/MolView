/*
 * MolViewer: 3Dmol.js üzerinde gösterim, renklendirme, yüzey, etiket ve
 * ölçüm mantığını toplayan sınıf. Arayüzden bağımsızdır; app.js kullanır.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const C = M3D.CHEM;

  const POLYMER_REPS = new Set(['cartoon', 'cartoon-sc', 'trace']);
  const BACKBONE = new Set(['N', 'C', 'O', 'OXT']);
  const MAX_LABELS = 800;

  // Anorganik/koordinasyon: merkez metal + ligand/iyon arası etkileşim (kesikli koordinasyon bağı).
  // OCL fragmentleri doğru yere koyar ama fragmentler arası bağ olmaz; bu yüzden tuz/kompleksler
  // 3B'de kopuk görünür. Metal–donor yakınlığına göre kesikli bağ çizilince yapı bütünleşir.
  const COORD_METAL = new Set([
    'Li', 'Na', 'K', 'Rb', 'Cs', 'Be', 'Mg', 'Ca', 'Sr', 'Ba',
    'Sc', 'Ti', 'V', 'Cr', 'Mn', 'Fe', 'Co', 'Ni', 'Cu', 'Zn', 'Y', 'Zr', 'Nb', 'Mo', 'Tc', 'Ru', 'Rh', 'Pd', 'Ag', 'Cd',
    'Hf', 'Ta', 'W', 'Re', 'Os', 'Ir', 'Pt', 'Au', 'Hg', 'Al', 'Ga', 'In', 'Sn', 'Tl', 'Pb', 'Bi',
    'La', 'Ce', 'Pr', 'Nd', 'Sm', 'Eu', 'Gd', 'Tb', 'Dy', 'Ho', 'Er', 'Yb', 'Lu', 'U', 'Th',
  ]);
  const COV_R = { H: 0.31, B: 0.84, C: 0.76, N: 0.71, O: 0.66, F: 0.57, Na: 1.66, Mg: 1.41, Al: 1.21, Si: 1.11, P: 1.07, S: 1.05, Cl: 1.02, K: 2.03, Ca: 1.76, Sc: 1.70, Ti: 1.60, V: 1.53, Cr: 1.39, Mn: 1.39, Fe: 1.32, Co: 1.26, Ni: 1.24, Cu: 1.32, Zn: 1.22, Ga: 1.22, Ge: 1.20, As: 1.19, Se: 1.20, Br: 1.20, Rb: 2.20, Sr: 1.95, Y: 1.90, Zr: 1.75, Mo: 1.54, Ru: 1.46, Rh: 1.42, Pd: 1.39, Ag: 1.45, Cd: 1.44, In: 1.42, Sn: 1.39, Sb: 1.39, Te: 1.38, I: 1.39, Cs: 2.44, Ba: 2.15, Pt: 1.36, Au: 1.36, Hg: 1.32, Tl: 1.45, Pb: 1.46, Bi: 1.48, La: 2.07, Ce: 2.04, U: 1.96, Th: 2.06 };
  const covR = (el) => COV_R[el] || 1.3;

  const DEFAULTS = {
    rep: 'ballstick',
    color: 'element',
    uniformColor: '#7fb2ff',
    surface: 'none',
    surfaceOpacity: 0.7,
    showH: true,
    showWater: false,
    ligands: true,
    pocket: false,
    labels: 'none',
    spin: false,
    axes: false,
    fog: 0, // 0–100: arkadaki atomların zemine karışması
    clip: 0, // 0–100: önden kesilen derinlik (%)
    bg: '#ffffff',
    fx: 'soft', // görünüm kipi: soft (yumuşak gölge), outline (ana çizgi), both; yazılımsal çizicide 'none'
    ortho: false,
    stereo: 'none', // side, cross, anaglyph
    pub: false, // yayın biçemi: kalın kurdele, beyaz karbonlu ligand
  };

  const RAINBOW = ['#3a5bff', '#00b8ff', '#22cf74', '#ffd31a', '#ff3b30'];
  const BFACTOR = ['#3a5bff', '#f4f6fb', '#ff3b30'];
  const HYDRO = ['#1f8fff', '#f4f6fb', '#ff8a1f'];
  const CHARGE = ['#ff3b30', '#f4f6fb', '#3a5bff']; // kısmi yük: negatif (kırmızı) → 0 → pozitif (mavi)

  const toNum = (c) => (typeof c === 'number' ? c : parseInt(String(c).replace('#', ''), 16));
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  function mix(a, b, t) {
    a = toNum(a);
    b = toNum(b);
    const ch = (s) => {
      const x = (a >> s) & 255;
      const y = (b >> s) & 255;
      return Math.round(x + (y - x) * t);
    };
    return (ch(16) << 16) | (ch(8) << 8) | ch(0);
  }
  function ramp(t, stops) {
    t = clamp(Number.isFinite(t) ? t : 0, 0, 1);
    const n = stops.length - 1;
    const i = Math.min(n - 1, Math.floor(t * n));
    return mix(stops[i], stops[i + 1], t * n - i);
  }
  // Geçişli zeminler; `solid` sis ve renk seçimleri içindir
  const BACKDROPS = {
    celik: { top: '#546a81', bottom: '#a6c5e1', solid: '#8dabc7' }, // stüdyo: yukarıda koyu, zemine doğru aydınlanan çelik mavisi
    mavi: { top: '#7486ad', bottom: '#26314f', solid: '#4a5a80' },
    // Sahne: ortada açık, kenarlara doğru koyulaşan yuvarlak geçiş (yayın şekilleri). Yuvarlak geçiş işleme
    // zincirinde çizilir (js/render-fx.js); çizilemezse aynı tonlarla dikey geçiş kullanılır.
    sahne: { top: '#2c2e33', bottom: '#131416', solid: '#202226', radial: ['#3b3d42', '#0e0f11'] },
  };
  const solidBg = (bg) => (BACKDROPS[bg] ? BACKDROPS[bg].solid : bg);

  // Açık zeminde beyaz kıvrımlar kaybolur: kıvrım rengi zeminin parlaklığına göre seçilir
  function coilColor(bg) {
    const n = toNum(solidBg(bg));
    const l = (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
    return l > 0.6 ? '#8a94a6' : '#ffffff';
  }

  function elementColor(elem) {
    const map = (root.$3Dmol && $3Dmol.elementColors && $3Dmol.elementColors.Jmol) || {};
    return map[elem] ?? map[String(elem).toUpperCase()] ?? 0xff1493;
  }
  const resn = (a) => (a.resn || '').trim().toUpperCase();
  const isWater = (a) => C.WATER.has(resn(a));
  const isHydrogen = (a) => a.elem === 'H' || a.elem === 'D';
  const resKey = (a) => `${a.chain}|${a.resi}|${a.inscode || ''}`;

  function percentile(sorted, p) {
    if (!sorted.length) return 0;
    return sorted[Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * p)))];
  }

  /* Yüklenen yapının özeti: polimer mi, zincirler, ligandlar, elementler… */
  function analyze(atoms) {
    const elements = {};
    const chainRanges = new Map();
    const residues = new Set();
    const ligands = new Map();
    const waters = new Set();
    const bvals = [];
    let hasProtein = false;
    let hasNucleic = false;
    let hasH = false;
    let bondEnds = 0;

    for (const a of atoms) {
      const el = C.normElem(a.elem);
      elements[el] = (elements[el] || 0) + 1;
      if (el === 'H' || el === 'D') hasH = true;
      bondEnds += a.bonds ? a.bonds.length : 0;
      const rn = resn(a);
      if (!rn) continue;
      if (C.WATER.has(rn)) {
        waters.add(resKey(a));
        continue;
      }
      if (typeof a.b === 'number') bvals.push(a.b);
      if (a.hetflag) {
        let L = ligands.get(rn);
        if (!L) ligands.set(rn, (L = { resn: rn, instances: new Set(), atoms: 0 }));
        L.instances.add(resKey(a));
        L.atoms++;
      } else {
        if (C.AMINO[rn]) hasProtein = true;
        else if (C.NUCLEIC[rn]) hasNucleic = true;
        residues.add(resKey(a));
        let r = chainRanges.get(a.chain);
        if (!r) chainRanges.set(a.chain, (r = { min: Infinity, max: -Infinity }));
        if (a.resi < r.min) r.min = a.resi;
        if (a.resi > r.max) r.max = a.resi;
      }
    }

    const isMacro = (hasProtein || hasNucleic) && residues.size >= 2;
    const ligandList = [...ligands.values()]
      .map((L) => {
        const per = Math.round(L.atoms / L.instances.size);
        return { resn: L.resn, count: L.instances.size, atoms: per, ion: per === 1 };
      })
      .sort((x, y) => y.atoms - x.atoms);
    bvals.sort((x, y) => x - y);
    const chains = [...chainRanges.keys()];

    return {
      atomCount: atoms.length,
      bondCount: Math.round(bondEnds / 2),
      elements,
      hasH,
      hasProtein,
      hasNucleic,
      isMacro,
      chains,
      chainIndex: new Map(chains.map((c, i) => [c, i])),
      chainRanges,
      residueCount: residues.size,
      ligands: isMacro ? ligandList : [],
      ligandResns: isMacro ? ligandList.map((l) => l.resn) : [],
      ionResns: new Set(ligandList.filter((l) => l.ion).map((l) => l.resn)),
      waterCount: waters.size,
      bRange: bvals.length > 1 && bvals[bvals.length - 1] > bvals[0]
        ? [percentile(bvals, 0.02), percentile(bvals, 0.98)]
        : null,
    };
  }

  /* ---------- Vektör yardımcıları (ölçüm) ---------- */
  const sub = (a, b) => [a.x - b.x, a.y - b.y, a.z - b.z];
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const norm = (u) => Math.hypot(u[0], u[1], u[2]);
  const pt = (a) => ({ x: a.x, y: a.y, z: a.z });

  /** Bir şekle çok parça ekler: çizici her parçada bütün noktaların sınır küresini yeniden hesaplar
      (parça sayısının karesiyle artar); burada hesap sona bırakılır ve bir kez yapılır. */
  function bulk(shape, fill) {
    const G = shape.constructor;
    const real = G.updateBoundingFromPoints;
    if (typeof real !== 'function') { fill(); return; }
    G.updateBoundingFromPoints = () => {};
    try { fill(); } finally { G.updateBoundingFromPoints = real; }
    for (const g of shape.geo.geometryGroups) if (g.vertices) real.call(G, shape.boundingSphere, shape.components, g.vertexArray, g.vertices);
  }
  const mid = (...ps) => ({
    x: ps.reduce((s, p) => s + p.x, 0) / ps.length,
    y: ps.reduce((s, p) => s + p.y, 0) / ps.length,
    z: ps.reduce((s, p) => s + p.z, 0) / ps.length,
  });
  const DEG = 180 / Math.PI;

  function distance(a, b) {
    return norm(sub(a, b));
  }
  function angle(a, b, c) {
    const u = sub(a, b);
    const v = sub(c, b);
    return Math.acos(clamp(dot(u, v) / (norm(u) * norm(v)), -1, 1)) * DEG;
  }
  function dihedral(a, b, c, d) {
    const b0 = sub(a, b);
    const b1 = sub(c, b);
    const b2 = sub(d, c);
    const n1 = norm(b1);
    const e1 = [b1[0] / n1, b1[1] / n1, b1[2] / n1];
    const v = b0.map((x, i) => x - dot(b0, e1) * e1[i]);
    const w = b2.map((x, i) => x - dot(b2, e1) * e1[i]);
    return Math.atan2(dot(cross(e1, v), w), dot(v, w)) * DEG;
  }

  const MEASURE_NEED = { distance: 2, angle: 3, dihedral: 4 };
  const MEASURE_COLOR = '#f59e0b';
  const HIGHLIGHT_COLOR = '#7c3aed'; // yapı araması eşleşmeleri (CPK renkleriyle karışmaz)
  const INTERACTION_COLORS = { hbond: '#0284c7', salt: '#db2777' };
  // Sahnedeki ek yapıların karbon / kurdele renkleri (CPK ile karışmayan tonlar)
  const OVERLAY_COLORS = ['#f97316', '#0ea5e9', '#a855f7', '#14b8a6', '#e11d48', '#ca8a04'];

  function moveAtoms(atoms, T) {
    const R = T.R;
    const t = T.t;
    for (const a of atoms) {
      const { x, y, z } = a;
      a.x = R[0][0] * x + R[0][1] * y + R[0][2] * z + t[0];
      a.y = R[1][0] * x + R[1][1] * y + R[1][2] * z + t[1];
      a.z = R[2][0] * x + R[2][1] * y + R[2][2] * z + t[2];
    }
  }

  class MolViewer {
    constructor(el, callbacks = {}) {
      this.el = el;
      this.cb = callbacks;
      this.state = { ...DEFAULTS };
      // preserveDrawingBuffer: bazı sürücülerde arka tampon derlemeden sonra temizlenir; PDF
      // raporundaki 3B görüntü (pngURI) boş çıkmasın diye tamponu koruyoruz.
      this.v = $3Dmol.createViewer(el, {
        backgroundColor: solidBg(this.state.bg), antialias: true, hoverDuration: 40, preserveDrawingBuffer: true,
        // kıvrım bölüntüsü: kalite planı yükleme anında modele de yazar (js/render-quality.js)
        cartoonQuality: M3D.Quality ? M3D.Quality.plan(M3D.Quality.clean(null)).cartoon : 10,
      });
      // Yakınlaştırma kesme sınırlarını sıfırlar: sis ve kesme yeniden uygulanır
      const zoomTo = this.v.zoomTo.bind(this.v);
      this.v.zoomTo = (...a) => { const r = zoomTo(...a); this.slab0 = this.v.getSlab(); this.applyDepth(); return r; };
      this.slab0 = null;
      // Kitaplık tek dinleyici tutar: yön küpü, ölçek çubuğu ve animatör buradan dağıtılır
      this.viewSubs = [];
      if (this.v.setViewChangeCallback) this.v.setViewChangeCallback((w) => { for (const f of this.viewSubs) f(w); });
      this.tint = new Map(); // atom dizini → '#rrggbb' (kullanıcının verdiği renk; js/doc-extra.js)
      this.axisShapes = [];
      this.applyBackdrop();
      this.fx = M3D.ViewFx ? M3D.ViewFx.attach(this) : null;
      this.rfx = M3D.RenderFx ? M3D.RenderFx.attach(this) : null; // parlama, alan derinliği, zemin ve gölge
      this.quality = M3D.Quality ? M3D.Quality.attach(this) : null; // çizim çözünürlüğü, yüzey ızgarası, netleştirme
      // Yazılımsal çizicide (sanal makine, uzak masaüstü) ortam gölgesi pahalı: sade kipte başlar
      if (this.rfx && this.rfx.software) this.state.fx = 'none';
      if (this.fx && this.fx.mode && this.state.fx !== 'none') this.fx.mode(); // açılışta yumuşak gölge
      this.views = []; // kayıtlı görünümler: { id, name, view, state, thumb }
      this.extras = new Map(); // çözümleme şekilleri: ad → { shapes, labels }
      this.model = null;
      this.info = null;
      this.fn = {};
      this.surf = { id: null, key: null, token: 0, pending: null };
      this.pocketKeys = null;
      this.measure = { mode: null, picks: [], pickShapes: [], items: [], seq: 0 };
      this.highlight = null;
      this.hlShapes = [];
      this.ixShapes = [];
      this.atoms = [];
      this.hiddenAtoms = new Set(); // yapı ağacından gizlenen atomlar (dizin)
      this.prefs = { smallRep: 'ballstick', macroRep: 'cartoon', showH: true }; // Ayarlar'dan
      this.overlays = []; // sahneye eklenen yapılar: { id, entry, model, atoms, isMacro, visible, color }
      this.ovSeq = 0;
      if (typeof ResizeObserver !== 'undefined') {
        new ResizeObserver(() => {
          if (this.quality) this.quality.resize(); // kalite planının piksel oranıyla
          else this.v.resize();
          this.v.render();
        }).observe(el);
      }
    }

    /** Bakış ya da çizim değiştikçe çağrılır. */
    onView(f) { this.viewSubs.push(f); }

    /* ----- Yükleme ----- */
    load(entry) {
      const v = this.v;
      v.removeAllModels();
      v.removeAllSurfaces();
      v.removeAllShapes();
      v.removeAllLabels();
      this.resetSurf();
      this.pocketKeys = null;
      this.measure = { mode: this.measure.mode, picks: [], pickShapes: [], items: [], seq: 0 };
      this.highlight = null;
      this.hlShapes = [];
      this.ixShapes = [];
      this.axisShapes = [];
      this.overlays = [];
      this.tags = null;
      this.sticks = null;
      this.extras.clear();
      this.hiddenAtoms.clear();

      this.model = v.addModel(entry.data, entry.format, { keepH: true });
      const atoms = (this.atoms = this.model.selectedAtoms({}));
      // Çakıştırmayla taşınmış bir yapı yeniden açılırsa (etkin yapılınca) konumu korunur
      if (entry.transform && atoms.length) moveAtoms(atoms, entry.transform);
      if (!atoms.length) {
        v.removeAllModels();
        this.model = null;
        throw new Error('Dosyada okunabilir atom bulunamadı.');
      }
      const I = (this.info = analyze(atoms));
      this.buildColorFns();

      if (!(entry.meta && entry.meta.builder)) { this.state.clip = 0; this.views = []; } // yeni yapı kesilmiş açılmasın
      const big = I.atomCount > 60000;
      Object.assign(
        this.state,
        I.isMacro
          ? { rep: big ? 'trace' : this.prefs.macroRep, color: I.hasProtein ? 'ss' : 'chain', showH: false, showWater: false, ligands: true, pocket: false, surface: 'none', labels: 'none' }
          : { rep: this.prefs.smallRep, color: 'element', showH: this.prefs.showH, pocket: false, surface: 'none', labels: 'none' },
      );

      v.setHoverable({}, true,
        (atom, _viewer, event) => this.cb.onHover && this.cb.onHover(atom, event),
        (atom) => this.cb.onUnhover && this.cb.onUnhover(atom));
      v.setClickable({}, true, (atom, _viewer, event) => this.pick(atom, event));

      // CIF/kristal yapılarda koordinatlar deneyseldir (gerçek hücre); kopuk iyonları toplama.
      // repackInorganic yalnızca PubChem gibi kaynakların serpiştirdiği üretilmiş geometriler içindir.
      if (!(entry.format === 'cif' || (entry.meta && entry.meta.crystal))) this.repackInorganic();
      this.applyStyle();
      this.drawAxes();
      this.applyLabels();
      this.applySurface();
      this.drawCoordination();
      this.fit();
      v.render();
      this.emitMeasure();
      return I;
    }

    /** Sahneyi boşaltır (yeni sekme): zemin ve genel ayarlar kalır. */
    clear() {
      const v = this.v;
      v.removeAllModels();
      v.removeAllSurfaces();
      v.removeAllShapes();
      v.removeAllLabels();
      this.resetSurf();
      this.pocketKeys = null;
      this.measure = { mode: null, picks: [], pickShapes: [], items: [], seq: 0 };
      this.highlight = null;
      this.hlShapes = [];
      this.ixShapes = [];
      this.axisShapes = [];
      this.overlays = [];
      this.tags = null;
      this.sticks = null;
      this.extras.clear();
      this.model = null;
      this.info = null;
      this.atoms = [];
      this.hiddenAtoms.clear();
      this.views = [];
      v.render();
      this.emitMeasure();
    }

    /* ----- Anorganik: kopuk iyon/ligand bileşenlerini merkez yapının çevresine topla -----
       PubChem gibi kaynaklar tuz/kompleksleri (ör. CuSO4: Cu ile SO4 ayrı) 3B'de birbirinden
       10 Å uzağa serper; yapı "kopuk ayrı moleküller" gibi görünür. Bileşenleri katı olarak
       öteleyip iyonik/koordinasyon temas mesafesine getiririz; sonra aradaki bağ çizilir. */
    repackInorganic() {
      const atoms = this.atoms;
      if (!this.model || !atoms || atoms.length < 2 || atoms.length > 2000) return;
      if (this.info && this.info.isMacro) return;
      if (!atoms.some((a) => COORD_METAL.has(a.elem))) return;
      const pos = new Map();
      atoms.forEach((a, i) => pos.set(a.index, i));
      // bağlı bileşenler (union by BFS)
      const comp = new Array(atoms.length).fill(-1);
      let nc = 0;
      for (let i = 0; i < atoms.length; i++) {
        if (comp[i] !== -1) continue;
        const q = [i];
        comp[i] = nc;
        while (q.length) {
          const a = q.pop();
          for (const bIdx of atoms[a].bonds || []) {
            const bp = pos.get(bIdx);
            if (bp != null && comp[bp] === -1) { comp[bp] = nc; q.push(bp); }
          }
        }
        nc++;
      }
      if (nc < 2) return; // tek parça — zaten bütünleşik
      const groups = [];
      for (let c = 0; c < nc; c++) groups.push([]);
      for (let i = 0; i < atoms.length; i++) groups[comp[i]].push(i);
      groups.sort((a, b) => b.length - a.length); // en büyük bileşen çekirdek
      const placed = groups[0].slice();
      for (let g = 1; g < groups.length; g++) {
        const gi = groups[g];
        let best = Infinity, bp = -1, bq = -1;
        for (const qi of gi) {
          const aq = atoms[qi];
          for (const p of placed) {
            const ap = atoms[p];
            const dx = aq.x - ap.x, dy = aq.y - ap.y, dz = aq.z - ap.z;
            const d = dx * dx + dy * dy + dz * dz;
            if (d < best) { best = d; bp = p; bq = qi; }
          }
        }
        if (bp >= 0) {
          const ap = atoms[bp], aq = atoms[bq];
          const dist = Math.sqrt(best) || 1;
          const target = 1.15 * (covR(ap.elem) + covR(aq.elem)); // iyonik/koordinasyon teması
          const ux = (aq.x - ap.x) / dist, uy = (aq.y - ap.y) / dist, uz = (aq.z - ap.z) / dist;
          const shift = target - dist; // negatifse bileşeni içeri çeker
          for (const i of gi) { atoms[i].x += ux * shift; atoms[i].y += uy * shift; atoms[i].z += uz * shift; }
        }
        for (const i of gi) placed.push(i);
      }
    }

    /* ----- Anorganik koordinasyon/iyonik etkileşim (kesikli bağ) ----- */
    drawCoordination() {
      this.coordCount = 0;
      const atoms = this.atoms;
      if (!this.model || !atoms || (this.info && this.info.isMacro)) return;
      if (!atoms.some((a) => COORD_METAL.has(a.elem))) return; // yalnızca metal içeren (anorganik/kompleks) yapılar
      const v = this.v;
      let n = 0;
      for (let i = 0; i < atoms.length && n < 400; i++) {
        const mi = atoms[i];
        if (!COORD_METAL.has(mi.elem)) continue;
        const nbr = new Set(mi.bonds || []); // zaten kovalent bağlı komşular
        const limM = covR(mi.elem);
        for (let j = 0; j < atoms.length; j++) {
          if (i === j) continue;
          const aj = atoms[j];
          if (aj.elem === 'H' || nbr.has(aj.index)) continue;
          const dx = mi.x - aj.x, dy = mi.y - aj.y, dz = mi.z - aj.z;
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (d > 0.5 && d < 1.35 * (limM + covR(aj.elem))) {
            v.addLine({ dashed: true, radius: 0.04, color: '#8aa0c8', start: { x: mi.x, y: mi.y, z: mi.z }, end: { x: aj.x, y: aj.y, z: aj.z } });
            n++;
            if (n >= 400) break;
          }
        }
      }
      this.coordCount = n;
    }

    /* ----- Kuantum hesap sonucu: optimize geometri + kısmi yükler ----- */
    applyQMResult(atoms, charges) {
      if (!this.model || !this.atoms) return;
      if (Array.isArray(atoms)) {
        const n = Math.min(atoms.length, this.atoms.length);
        for (let i = 0; i < n; i++) {
          const s = atoms[i];
          if (!s || !Number.isFinite(s.x)) continue;
          this.atoms[i].x = s.x;
          this.atoms[i].y = s.y;
          this.atoms[i].z = s.z;
        }
      }
      if (Array.isArray(charges)) {
        let mx = 0;
        const n = Math.min(charges.length, this.atoms.length);
        for (let i = 0; i < n; i++) {
          const q = charges[i];
          if (!Number.isFinite(q)) continue;
          this.atoms[i].partialCharge = q;
          if (Math.abs(q) > mx) mx = Math.abs(q);
        }
        this.chargeMax = Math.max(0.3, mx);
      }
      // Optimize geometri gerçek koordinat olduğundan anorganik toplama (repack) uygulanmaz
      this.applyStyle();
      this.applyLabels();
      this.drawCoordination();
      this.v.render();
    }

    /* ----- Durum güncelleme ----- */
    set(patch) {
      const prev = { ...this.state };
      Object.assign(this.state, patch);
      const changed = (k) => k in patch && patch[k] !== prev[k];
      if (changed('bg') && !this.model) this.applyBackdrop();
      if (this.fx) this.fx.apply(this.state, changed);
      if (!this.model) return;

      if (changed('bg')) {
        this.applyBackdrop();
        if (this.state.color === 'ss') this.applyStyle(); // kıvrım rengi zemine bağlı
      }
      if (changed('spin')) {
        this.v.spin(this.state.spin ? 'y' : false, 0.6);
      }
      const styleKeys = ['rep', 'color', 'uniformColor', 'showH', 'showWater', 'ligands', 'pocket', 'pub'];
      if (styleKeys.some(changed)) this.applyStyle();
      if (changed('axes')) this.drawAxes();
      if (['fog', 'clip', 'bg'].some(changed)) this.applyDepth();
      if (['labels', 'showH', 'showWater', 'rep', 'ligands', 'axes'].some(changed)) this.applyLabels();
      if (['surface', 'surfaceOpacity', 'color', 'uniformColor', 'showH'].some(changed)) this.applySurface();
      if (this.highlight && ['rep', 'showH'].some(changed)) this.drawHighlight();
      if (changed('showH')) this.overlays.forEach((ov) => this.styleOverlay(ov));
      this.v.render();
    }

    /** Atom/bağ etiketleri: [{i, j?, text}] (null: kaldır) */
    setTags(tags) {
      this.tags = tags && tags.length ? tags : null;
      this.applyLabels();
    }

    /**
     * Çözümleme araçlarının sahneye eklediği şekiller (simetri öğeleri, sterik küre, düzlem, çokyüzlü…).
     * spec: { draw(v, keep), labels: [{ text, at, color }] }; null: kaldır. Yeni yapı açılınca hepsi silinir.
     */
    setExtra(name, spec) {
      const old = this.extras.get(name);
      if (!old && !spec) return;
      if (old) for (const sh of old.shapes) this.v.removeShape(sh);
      this.extras.delete(name);
      if (spec && this.model) {
        const shapes = [];
        spec.draw(this.v, (sh) => { if (sh) shapes.push(sh); });
        this.extras.set(name, { shapes, labels: spec.labels || [] });
      }
      this.applyLabels();
    }

    /** Kurdele üstünde çubuk olarak görünecek atomlar (dizin kümesi); null: kaldır. */
    setSticks(set) {
      const next = set && set.size ? set : null;
      if (!next && !this.sticks) return;
      this.sticks = next;
      if (this.model && POLYMER_REPS.has(this.effectiveRep())) this.applyStyle();
    }

    /** Büyüyen yapı görüş alanından taştıysa (bakış yönünü koruyarak) sığdırır. */
    keepInView() {
      if (!this.model || !this.atoms.length) return;
      const r = this.v.getCanvas().getBoundingClientRect();
      if (!r.width) return;
      const pts = this.v.modelToScreen(this.atoms.map((a) => ({ x: a.x, y: a.y, z: a.z })));
      const x0 = r.left + root.scrollX;
      const y0 = r.top + root.scrollY;
      const m = 24;
      if (pts.some((p) => p.x < x0 + m || p.x > x0 + r.width - m || p.y < y0 + m || p.y > y0 + r.height - m)) {
        this.v.zoomTo();
        if (r.width < r.height) this.v.zoom(r.width / r.height); // dar alanda kısıt genişliktir
        this.v.render();
      }
    }

    /** Atomları yeni konumlarında gösterir (kurucunun canlı önizlemesi); yapı verisi değişmez. */
    previewCoords(atoms) {
      if (!this.model || atoms.length !== this.atoms.length) return;
      atoms.forEach((a, i) => { const t = this.atoms[i]; t.x = a.x; t.y = a.y; t.z = a.z; });
      this.applyStyle();
      this.drawHighlight();
      this.v.render();
    }

    /* ----- Vurgulama: yapı araması eşleşen atomları yarı saydam mor kabukla gösterir ----- */
    setHighlight(indices) {
      const had = !!this.highlight;
      this.highlight = indices && indices.length ? new Set(indices) : null;
      if ((had || this.highlight) && this.model && POLYMER_REPS.has(this.effectiveRep())) this.applyStyle();
      this.drawHighlight();
      this.v.render();
      return this.highlight ? this.highlight.size : 0;
    }

    /* ----- Sahne: etkin yapının yanında karşılaştırma için ek yapılar ----- */
    addOverlay(entry, { id = null, color: given = null, zoom = true } = {}) {
      if (!this.model) throw new Error('Önce bir yapı açın.');
      const m = this.v.addModel(entry.data, entry.format, { keepH: true });
      const atoms = m.selectedAtoms({});
      if (!atoms.length) {
        this.v.removeModel(m);
        throw new Error('Dosyada okunabilir atom bulunamadı.');
      }
      if (entry.transform) moveAtoms(atoms, entry.transform);
      const used = new Set(this.overlays.map((o) => o.color));
      const color = given || OVERLAY_COLORS.find((c) => !used.has(c)) || OVERLAY_COLORS[this.overlays.length % OVERLAY_COLORS.length];
      const ov = { id: id || ++this.ovSeq, entry, model: m, atoms, isMacro: analyze(atoms).isMacro, visible: true, color };
      this.overlays.push(ov);
      this.styleOverlay(ov);
      if (zoom) this.v.zoomTo();
      this.v.render();
      return ov;
    }

    styleOverlay(ov) {
      if (this.rfx) this.rfx.changed();
      const m = ov.model;
      const c = toNum(ov.color);
      const showH = this.state.showH;
      const colorfunc = (a) => (C.normElem(a.elem) === 'C' ? c : elementColor(C.normElem(a.elem)));
      m.setStyle({}, {});
      if (ov.isMacro) {
        m.setStyle({ predicate: (a) => !a.hetflag && !isWater(a) }, { cartoon: { color: ov.color, opacity: 0.85 } });
        m.setStyle({ predicate: (a) => a.hetflag && !isWater(a) && !isHydrogen(a) }, { stick: { radius: 0.15, colorfunc } }, true);
      } else {
        m.setStyle({ predicate: (a) => showH || !isHydrogen(a) }, { stick: { radius: 0.12, colorfunc }, sphere: { scale: 0.22, colorfunc } });
      }
    }

    setOverlayVisible(id, visible) {
      const ov = this.overlays.find((o) => o.id === id);
      if (!ov) return;
      ov.visible = visible;
      if (this.rfx) this.rfx.changed();
      if (visible) ov.model.show();
      else ov.model.hide();
      this.v.render();
    }

    removeOverlay(id) {
      const i = this.overlays.findIndex((o) => o.id === id);
      if (i < 0) return;
      this.v.removeModel(this.overlays[i].model);
      this.overlays.splice(i, 1);
      if (this.rfx) this.rfx.changed();
      this.v.render();
    }

    /** Ek yapının atomlarını katı dönüşümle taşır (çakıştırma) ve yeniden çizer. */
    transformOverlay(id, T) {
      const ov = this.overlays.find((o) => o.id === id);
      if (!ov) return;
      moveAtoms(ov.atoms, T);
      this.styleOverlay(ov);
      this.v.render();
    }

    /* ----- Etkileşim çizgileri (H-bağı, tuz köprüsü): kesikli silindirler ----- */
    setInteractions(list) {
      const v = this.v;
      for (const sh of this.ixShapes) v.removeShape(sh);
      this.ixShapes = [];
      const many = list && list.length > 400; // çok sayıda kesikli çizgi yazılımsal çizimi yavaşlatır
      for (const it of list || []) {
        this.ixShapes.push(
          v.addCylinder({
            start: pt(it.a), end: pt(it.b), radius: it.type === 'salt' ? 0.07 : 0.05, color: INTERACTION_COLORS[it.type] || MEASURE_COLOR,
            dashed: !many, dashLength: 0.22, gapLength: 0.16, fromCap: 1, toCap: 1,
          }),
        );
      }
      v.render();
    }

    /** Atomları vurgular ve kamerayı onlara çevirir (dizi, Ramachandran, cep tablosu tıklamaları). */
    focusAtoms(atoms, { zoom = true } = {}) {
      const idx = atoms.map((a) => a.index);
      this.setHighlight(idx);
      // Çevresiyle birlikte (8 Å) göster: tek kalıntıya yapışık yakınlaşma yönü kaybettirir
      if (zoom && idx.length) this.v.zoomTo({ model: this.model, within: { distance: 8, sel: { model: this.model, index: idx } } }, 600);
    }

    /** Verilen atomlara (dizin) yakın çevreleriyle birlikte yaklaşır. */
    zoomToAtoms(idx) {
      if (!this.model || !idx.length) return;
      const P = idx.map((i) => this.atoms[i]).filter(Boolean);
      if (!P.length) return;
      // Atomlar ve bağ komşuları kadrajda kalacak uzaklık (kitaplığın zoomTo'su 5 Å'dan yakına inmez)
      const c = ['x', 'y', 'z'].map((k) => (Math.min(...P.map((a) => a[k])) + Math.max(...P.map((a) => a[k]))) / 2);
      const r = Math.max(...P.map((a) => Math.hypot(a.x - c[0], a.y - c[1], a.z - c[2]))) + 2.2;
      const { clientWidth: W, clientHeight: H } = this.el;
      const half = Math.tan((Math.PI / 360) * (this.v.camera.fov || 20)) * Math.min(1, W / Math.max(1, H));
      const w = this.v.getView();
      this.fx.go([-c[0], -c[1], -c[2], 150 - r / half, ...w.slice(4, 8)], 500);
    }

    drawHighlight() {
      const v = this.v;
      for (const sh of this.hlShapes) v.removeShape(sh);
      this.hlShapes = [];
      if (!this.highlight || !this.model) return;
      const atoms = this.model.selectedAtoms({}).filter((a) => this.highlight.has(a.index) && this.isVisible(a));
      const vdw = this.effectiveRep() === 'spacefill';
      const byIndex = new Map(atoms.map((a) => [a.index, a]));
      if (!atoms.length) return;
      // Bütün atomlar tek şekilde: ayrı şekiller binlerce atomda sahneyi yavaşlatır
      const qp = this.quality ? this.quality.now() : null;
      const quality = atoms.length > 600 ? 1 : qp ? Math.min(3, qp.sphere) : 2;
      const all = v.addShape({ color: HIGHLIGHT_COLOR, opacity: 0.5 });
      this.hlShapes.push(all);
      bulk(all, () => {
        for (const a of atoms) {
          const h = isHydrogen(a);
          const big = this.info.isMacro && a.hetflag; // ligandın topları omurga çubuklarından iridir
          const radius = vdw ? (h ? 1.35 : 1.95) : h ? 0.36 : big ? 0.78 : 0.56;
          all.addSphere({ center: pt(a), radius, color: HIGHLIGHT_COLOR, quality });
        }
        if (!vdw) {
          for (const a of atoms) {
            for (const j of a.bonds || []) {
              const b = byIndex.get(j);
              if (!b || j < a.index) continue;
              all.addCylinder({ start: pt(a), end: pt(b), radius: 0.3, color: HIGHLIGHT_COLOR, fromCap: 1, toCap: 1 });
            }
          }
        }
      });
    }

    effectiveRep() {
      const r = this.state.rep;
      return POLYMER_REPS.has(r) && !this.info.isMacro ? 'ballstick' : r;
    }

    isVisible(a) {
      const s = this.state;
      return (s.showH || !isHydrogen(a)) && (s.showWater || !isWater(a)) && !this.hiddenAtoms.has(a.index);
    }

    /** Yapı ağacındaki göz: verilen atomları (dizin) gizler ya da gösterir. Yapı verisi değişmez. */
    setAtomsHidden(idx, hide) {
      if (!this.model) return;
      for (const i of idx) { if (hide) this.hiddenAtoms.add(i); else this.hiddenAtoms.delete(i); }
      this.applyStyle();
      this.applyLabels();
      this.applySurface();
      if (this.highlight) this.drawHighlight();
      this.v.render();
    }

    /* ----- Renklendirme ----- */
    buildColorFns() {
      const I = this.info;
      const el = (a) => elementColor(C.normElem(a.elem));
      this.fn = {
        ss: (a) => {
          if (a.hetflag) return el(a);
          if (a.ss === 'h') return 0xff0080;
          if (a.ss === 's') return 0xffc800;
          return toNum(coilColor(this.state.bg));
        },
        chain: (a) => {
          if (a.hetflag) return el(a);
          const i = I.chainIndex.get(a.chain) ?? 0;
          return toNum(C.CHAIN_PALETTE[i % C.CHAIN_PALETTE.length]);
        },
        polarity: (a) => {
          if (a.hetflag) return el(a);
          const p = C.POLARITY[resn(a)];
          return p ? toNum(C.POLARITY_INFO[p].color) : 0x9aa3b5;
        },
        hydro: (a) => {
          if (a.hetflag) return el(a);
          const k = C.KYTE_DOOLITTLE[resn(a)];
          return k === undefined ? 0x9aa3b5 : ramp((k + 4.5) / 9, HYDRO);
        },
        bfactor: (a) => {
          if (!I.bRange || typeof a.b !== 'number') return el(a);
          const [lo, hi] = I.bRange;
          return ramp((a.b - lo) / (hi - lo || 1), BFACTOR);
        },
        spectrum: (a) => {
          if (!I.isMacro) return ramp(a.index / Math.max(1, I.atomCount - 1), RAINBOW);
          if (a.hetflag) return el(a);
          const r = I.chainRanges.get(a.chain);
          return ramp(r && r.max > r.min ? (a.resi - r.min) / (r.max - r.min) : 0, RAINBOW);
        },
        charge: (a) => {
          // Kuantum hesaptan gelen kısmi yük (xtb); yoksa element rengi
          if (typeof a.partialCharge !== 'number') return el(a);
          const m = this.chargeMax || 0.5;
          return ramp((a.partialCharge + m) / (2 * m || 1), CHARGE);
        },
      };
    }

    /** Renk düzeni; kullanıcının tek tek renklendirdiği atomlar düzenin üstüne yazar. */
    colorSpec(target) {
      const spec = this.schemeSpec(target);
      if (!this.tint.size) return spec;
      const t = this.tint;
      const el = (a) => elementColor(C.normElem(a.elem));
      const amino = root.$3Dmol && root.$3Dmol.elementColors && root.$3Dmol.elementColors.amino;
      const base = spec.colorfunc || (spec.color ? () => toNum(spec.color) : spec.colorscheme === 'amino' && amino ? () => null : el);
      return { colorfunc: (a) => { const c = t.get(a.index); return c ? toNum(c) : base(a) ?? el(a); } };
    }

    schemeSpec(target) {
      const s = this.state;
      switch (s.color) {
        case 'element':
          return target === 'cartoon' ? { colorfunc: this.fn.chain } : { colorscheme: 'Jmol' };
        case 'ss': return { colorfunc: this.fn.ss };
        case 'chain': return { colorfunc: this.fn.chain };
        case 'residue': return { colorscheme: 'amino' };
        case 'polarity': return { colorfunc: this.fn.polarity };
        case 'hydro': return { colorfunc: this.fn.hydro };
        case 'bfactor': return { colorfunc: this.fn.bfactor };
        case 'spectrum': return { colorfunc: this.fn.spectrum };
        case 'charge': return { colorfunc: this.fn.charge };
        case 'uniform': return { color: s.uniformColor };
        default: return { colorscheme: 'Jmol' };
      }
    }

    /* ----- Gösterim ----- */
    applyStyle() {
      if (!this.model) return;
      if (this.quality) this.quality.apply({ quiet: true }); // kıvrım/küre bölüntüsü ve çözünürlük
      if (this.rfx) this.rfx.changed();
      const v = this.v;
      const s = this.state;
      const I = this.info;
      const vis = (a) => this.isVisible(a);
      const rep = this.effectiveRep();
      // Yalnızca birincil (etkin) model: sahnedeki ek yapıların kendi biçimi var
      const M = this.model;
      const set = (sel, style) => M.setStyle(sel, style);
      const add = (sel, style) => M.setStyle(sel, style, true);
      set({}, {});

      if (POLYMER_REPS.has(rep)) {
        const cartoon = { ...this.colorSpec('cartoon') };
        if (rep === 'trace') {
          cartoon.style = 'trace';
          cartoon.thickness = 0.4;
        } else if (s.pub) cartoon.thickness = 0.7; // yayın biçemi: kalın, hacimli şerit (varsayılan 0,4)
        set({ predicate: (a) => !a.hetflag && !isWater(a) && !this.hiddenAtoms.has(a.index) }, { cartoon });

        if (rep === 'cartoon-sc') {
          add(
            { predicate: (a) => !a.hetflag && vis(a) && C.AMINO[resn(a)] && !BACKBONE.has(a.atom) },
            { stick: { radius: 0.16, ...this.colorSpec('atom') } },
          );
        }
        if (s.ligands && I.ligands.length) {
          add(
            { predicate: (a) => a.hetflag && !isWater(a) && vis(a) && !I.ionResns.has(resn(a)) },
            s.pub // yayın biçemi: beyaz karbonlu, ince top-çubuk ligand
              ? { stick: { radius: 0.15, colorscheme: 'whiteCarbon' }, sphere: { scale: 0.28, colorscheme: 'whiteCarbon' } }
              : { stick: { radius: 0.17, colorscheme: 'greenCarbon' }, sphere: { scale: 0.3, colorscheme: 'greenCarbon' } },
          );
          add({ predicate: (a) => a.hetflag && I.ionResns.has(resn(a)) && vis(a) }, { sphere: { scale: 0.7, colorscheme: 'Jmol' } });
        }
        if (s.pocket && I.ligandResns.length) {
          const keys = this.getPocketKeys();
          add(
            { predicate: (a) => !a.hetflag && vis(a) && keys.has(resKey(a)) },
            { stick: { radius: 0.15, colorscheme: 'Jmol' } },
          );
        }
        if (s.showWater) {
          add({ predicate: (a) => isWater(a) && !isHydrogen(a) && vis(a) }, { sphere: { radius: 0.24, color: '#ff6b6b' } });
        }
        // Etkileşim diyagramındaki kalıntılar (js/ix-designer.js)
        if (this.sticks) {
          const on = this.sticks;
          const seen = (a) => on.has(a.index) && !this.hiddenAtoms.has(a.index) && !isHydrogen(a);
          add({ predicate: (a) => seen(a) && !isWater(a) && !a.hetflag }, { stick: { radius: 0.13, colorscheme: 'Jmol' } });
          add({ predicate: (a) => seen(a) && isWater(a) }, { sphere: { radius: 0.24, color: '#ff6b6b' } });
        }
        // Vurgulanan kalıntılar (dizi, cep tablosu…) kurdele üzerinde çubuk olarak görünür
        if (this.highlight) {
          const hl = this.highlight;
          add({ predicate: (a) => hl.has(a.index) && vis(a) && !isWater(a) }, { stick: { radius: 0.18, colorscheme: 'Jmol' } });
        }
      } else {
        const cs = this.colorSpec('atom');
        let style;
        if (rep === 'stick') style = { stick: { radius: 0.2, ...cs } };
        else if (rep === 'line') style = { line: { ...cs } };
        else if (rep === 'spacefill') style = { sphere: { scale: 1, ...cs } };
        else style = { stick: { radius: 0.13, ...cs }, sphere: { scale: 0.26, ...cs } };
        set({ predicate: vis }, style);
        // Su moleküllerinde bağ olmadığı için çizgi/çubukta görünmezler; küreyle göster
        if (I.isMacro && s.showWater && rep !== 'spacefill') {
          add({ predicate: (a) => isWater(a) && !isHydrogen(a) && vis(a) }, { sphere: { radius: 0.24, color: '#ff6b6b' } });
        }
      }
      v.render();
    }

    getPocketKeys() {
      if (this.pocketKeys) return this.pocketKeys;
      const I = this.info;
      const near = this.model.selectedAtoms({
        hetflag: false,
        within: { distance: 5, sel: { resn: I.ligandResns, hetflag: true } },
      });
      this.pocketKeys = new Set(near.filter((a) => !isWater(a)).map(resKey));
      return this.pocketKeys;
    }

    /* ----- Yüzey ----- */
    /** Yüzey kaydını sıfırlar; hesabı süren yüzeyin bekleme göstergesi de kapanır (yeni yükleme, temizleme). */
    resetSurf() {
      const pending = this.surf.pending != null;
      this.surf = { id: null, key: null, token: this.surf.token + 1, pending: null };
      if (pending) this.cb.onBusy && this.cb.onBusy(false);
    }

    applySurface() {
      const v = this.v;
      const s = this.state;
      if (!this.model) return Promise.resolve();
      const glass = s.surface === 'GLASS';
      const key = s.surface === 'none' ? 'none' : `${s.surface}|${s.showH}|${s.color}|${s.uniformColor}|${glass ? s.surfaceOpacity : ''}|${this.hiddenAtoms.size ? [...this.hiddenAtoms].join(',') : ''}`;
      const style = { opacity: s.surfaceOpacity, ...this.colorSpec('surface') };

      if (key === this.surf.key && this.surf.id !== null) {
        if (!Array.isArray(this.surf.id)) v.setSurfaceMaterialStyle(this.surf.id, style);
        v.render();
        return Promise.resolve();
      }
      this.dropSurf(this.surf.id);
      this.surf.id = null;
      this.surf.key = key;
      const token = ++this.surf.token;
      if (s.surface === 'none') {
        // Hesabı süren yüzey vardıysa bekleme göstergesi burada kapanır: eski hesabın sonu artık
        // geçerli jeton olmadığı için göstergeye dokunmaz
        if (this.surf.pending != null) { this.surf.pending = null; this.cb.onBusy && this.cb.onBusy(false); }
        v.render();
        return Promise.resolve();
      }

      const sel = this.info.isMacro
        ? { model: this.model, predicate: (a) => !a.hetflag && !isWater(a) && (s.showH || !isHydrogen(a)) && !this.hiddenAtoms.has(a.index) }
        : { model: this.model, predicate: (a) => (s.showH || !isHydrogen(a)) && !this.hiddenAtoms.has(a.index) };
      this.cb.onBusy && this.cb.onBusy(true, 'Yüzey hesaplanıyor…');
      this.surf.pending = token;
      if (glass) return this.glassSurface(token);
      // Kalite planı ızgarayı sıklaştırdıysa hesap ana iş parçacığında yapılır (js/render-quality.js)
      const mk = () => v.addSurface($3Dmol.SurfaceType[s.surface], style, sel, sel);
      const p = this.quality ? this.quality.withSurface(mk) : mk();
      const sid = p.surfid;
      return Promise.resolve(p)
        .then(() => {
          if (token !== this.surf.token) {
            v.removeSurface(sid);
            return;
          }
          this.surf.id = sid;
          v.render();
        })
        .catch(() => {
          if (token === this.surf.token) this.cb.onNotice && this.cb.onNotice('Yüzey hesaplanamadı.', 'error');
        })
        .finally(() => {
          if (this.surf.pending === token) this.surf.pending = null;
          if (token === this.surf.token) this.cb.onBusy && this.cb.onBusy(false);
        });
    }

    /** Kitaplığın yüzeyi (kimlik) ya da cam yüzeyin şekilleri (dizi) kaldırılır. */
    dropSurf(id) {
      if (id == null) return;
      if (Array.isArray(id)) for (const sh of id) this.v.removeShape(sh);
      else this.v.removeSurface(id);
    }

    /**
     * Cam yüzey (js/glass-surface.js): her zincire yumuşak bir zarf; kitaplığın eş yüzey çizicisiyle
     * çizilir, rengi zincir rengidir (tek renk seçiliyse o renk). Ortadaki opaklık yüzey opaklığının
     * üçte biri kadardır (0,36 katı); kenardaki örtücülük ve açık ton malzemeden gelir (js/render-material.js, cam).
     */
    glassSurface(token) {
      const v = this.v;
      const s = this.state;
      const G = M3D.GlassSurface;
      const done = () => {
        if (this.surf.pending === token) this.surf.pending = null;
        if (token === this.surf.token) this.cb.onBusy && this.cb.onBusy(false);
      };
      return new Promise((resolve) => setTimeout(resolve, 0)) // bekleme göstergesi önce çizilsin
        .then(() => {
          if (token !== this.surf.token || !G) return;
          const keep = (a) => (s.showH || !isHydrogen(a)) && !this.hiddenAtoms.has(a.index);
          const sets = G.groups(this.atoms, !!this.info.isMacro, keep);
          const uni = s.color === 'uniform';
          const op = Math.max(0.04, Math.min(0.6, s.surfaceOpacity * 0.36));
          const shapes = [];
          for (const g of sets) {
            const d = G.grid(g.atoms);
            if (!d) continue;
            const vd = new $3Dmol.VolumeData('', 'cube');
            vd.origin = new $3Dmol.Vector3(...d.origin);
            vd.unit = new $3Dmol.Vector3(d.spacing, d.spacing, d.spacing);
            vd.size = { x: d.n[0], y: d.n[1], z: d.n[2] };
            vd.data = d.data;
            const base = uni ? s.uniformColor : this.info.isMacro ? `#${this.fn.chain(g.atoms[0]).toString(16).padStart(6, '0')}` : '#9fb7d9';
            shapes.push(v.addIsosurface(vd, { isoval: 1, color: G.tint(base, 0.08), opacity: op, smoothness: 4 }));
          }
          if (token !== this.surf.token) { this.dropSurf(shapes); return; }
          this.surf.id = shapes;
          v.render();
        })
        .catch((e) => {
          if (root.console) root.console.warn('Cam yüzey çizilemedi:', e);
          if (token === this.surf.token) this.cb.onNotice && this.cb.onNotice('Yüzey hesaplanamadı.', 'error');
        })
        .finally(done);
    }

    /* ----- Etiketler ----- */
    // addLabel'ın 4. parametresi (noshow) çizimi erteler: etiketlerin hepsi eklenince sahne bir kez
    // çizilir (600 etiket: ~30 sn → ~60 ms). Koyu kutu + beyaz yazı her arka planda okunur,
    // bu yüzden arka plan değişince etiketleri yeniden oluşturmak gerekmez.
    labelStyle() {
      return {
        fontSize: 12,
        fontColor: '#ffffff',
        backgroundColor: '#1e293b',
        backgroundOpacity: 0.62,
        borderThickness: 0,
        inFront: true,
        showBackground: true,
        alignment: 'center',
      };
    }

    applyLabels() {
      const v = this.v;
      const s = this.state;
      const I = this.info;
      v.removeAllLabels();
      if (!this.model) return;
      const base = this.labelStyle();
      let truncated = false;

      if (s.labels === 'element' || s.labels === 'number') {
        let atoms = this.model.selectedAtoms({ predicate: (a) => this.isVisible(a) });
        if (I.isMacro && POLYMER_REPS.has(this.effectiveRep())) {
          atoms = atoms.filter((a) => a.hetflag && !isWater(a));
        }
        if (atoms.length > MAX_LABELS) {
          atoms = atoms.slice(0, MAX_LABELS);
          truncated = true;
        }
        for (const a of atoms) {
          const el = C.normElem(a.elem);
          let text = el;
          if (s.labels === 'number') text = I.isMacro ? a.atom : `${el}${a.index + 1}`;
          v.addLabel(text, { ...base, position: pt(a) }, undefined, true);
        }
      } else if (s.labels === 'residue' && I.isMacro) {
        const seen = new Map();
        for (const a of this.model.selectedAtoms({ predicate: (x) => !isWater(x) && x.resn && !this.hiddenAtoms.has(x.index) })) {
          const k = resKey(a);
          const prev = seen.get(k);
          // Kalıntı başına bir etiket: Cα (protein), C1' (nükleik asit) ya da ilk atom
          if (!prev || a.atom === 'CA' || (a.atom === "C1'" && prev.atom !== 'CA')) seen.set(k, a);
        }
        let list = [...seen.values()];
        if (list.length > MAX_LABELS) {
          list = list.slice(0, MAX_LABELS);
          truncated = true;
        }
        const multiChain = I.chains.length > 1;
        for (const a of list) {
          const text = `${resn(a)}${a.resi}${multiChain && a.chain ? ':' + a.chain : ''}`;
          v.addLabel(text, { ...base, fontSize: 11, position: pt(a) }, undefined, true);
        }
      }
      if (truncated && this.cb.onNotice) {
        this.cb.onNotice(`Okunabilirlik için yalnızca ilk ${MAX_LABELS} etiket gösteriliyor.`);
      }

      // Kurucu etiketleri (R/S, E/Z): atom dizinine bağlı, düzenleme sonrası yeniden verilir
      for (const t of this.tags || []) {
        const a = this.atoms[t.i];
        const b = t.j != null ? this.atoms[t.j] : null;
        if (!a) continue;
        const pos = b ? mid(pt(a), pt(b)) : pt(a);
        v.addLabel(t.text, { ...base, fontSize: 12, backgroundColor: '#7c3aed', backgroundOpacity: 0.88, position: pos }, undefined, true);
      }

      if (this.axisShapes.length) for (const x of this.axisEnds) v.addLabel(x.name, { ...base, fontSize: 13, backgroundColor: x.color, backgroundOpacity: 0.9, position: x.at }, undefined, true);

      // image: harf kutusu yerine hazır resim (diyagram simgeleri)
      for (const ex of this.extras.values()) for (const l of ex.labels) if (l.image) v.addLabel('', { position: l.at, backgroundImage: l.image, showBackground: false, backgroundColor: '#ffffff', backgroundOpacity: 0, inFront: true, alignment: 'center' }, undefined, true);
      for (const ex of this.extras.values()) for (const l of ex.labels) if (!l.image) v.addLabel(l.text, { ...base, fontSize: 13, backgroundColor: l.color || '#334155', backgroundOpacity: 0.88, position: l.at }, undefined, true);

      for (const m of this.measure.items) {
        v.addLabel(m.text, {
          fontSize: 13,
          fontColor: '#1f1300',
          backgroundColor: MEASURE_COLOR,
          backgroundOpacity: 0.95,
          borderThickness: 0,
          inFront: true,
          alignment: 'center',
          position: m.pos,
        }, undefined, true);
      }
      v.render();
    }

    /* ----- Ölçüm ----- */
    setMeasureMode(mode) {
      this.clearPicks();
      this.measure.mode = mode || null;
      this.emitMeasure();
    }

    clearPicks() {
      for (const sh of this.measure.pickShapes) this.v.removeShape(sh);
      this.measure.picks = [];
      this.measure.pickShapes = [];
      this.v.render();
    }

    describeAtom(a) {
      const el = C.normElem(a.elem);
      if (this.info.isMacro && a.resn) return `${resn(a)}${a.resi}${a.chain ? ':' + a.chain : ''} ${a.atom}`;
      return `${el}${a.index + 1}`;
    }

    pick(atom, event) {
      const M = this.measure;
      if (!M.mode) {
        this.cb.onPick && this.cb.onPick(atom, event);
        return;
      }
      if (M.picks.some((p) => p.index === atom.index)) return;
      M.picks.push(atom);
      M.pickShapes.push(this.v.addSphere({ center: pt(atom), radius: 0.42, color: MEASURE_COLOR, opacity: 0.6 }));
      if (M.picks.length === MEASURE_NEED[M.mode]) this.completeMeasurement();
      this.v.render();
      this.emitMeasure();
    }

    completeMeasurement() {
      const M = this.measure;
      const A = M.picks;
      const P = A.map(pt);
      let value;
      let text;
      let pos;
      let segs;
      if (M.mode === 'distance') {
        value = distance(P[0], P[1]);
        text = `${fmt(value, 2)} Å`;
        pos = mid(P[0], P[1]);
        segs = [[0, 1]];
      } else if (M.mode === 'angle') {
        value = angle(P[0], P[1], P[2]);
        text = `${fmt(value, 1)}°`;
        pos = mid(P[1], mid(P[0], P[2]));
        segs = [[0, 1], [1, 2]];
      } else {
        value = dihedral(P[0], P[1], P[2], P[3]);
        text = `${fmt(value, 1)}°`;
        pos = mid(P[1], P[2]);
        segs = [[0, 1], [1, 2], [2, 3]];
      }
      const shapes = segs.map(([i, j]) =>
        this.v.addCylinder({
          start: P[i], end: P[j], radius: 0.05, color: MEASURE_COLOR, dashed: true,
          dashLength: 0.25, gapLength: 0.18, fromCap: 1, toCap: 1,
        }),
      );
      shapes.push(...M.pickShapes);
      M.items.push({
        id: ++M.seq,
        type: M.mode,
        value,
        text,
        pos,
        shapes,
        atoms: A.map((a) => this.describeAtom(a)),
        idx: A.map((a) => a.index), // proje dosyasında geri yüklemek için
      });
      M.picks = [];
      M.pickShapes = [];
      this.applyLabels();
    }

    /** Proje dosyasından ölçüm geri yükler: tür ve birincil modeldeki atom sıraları. */
    restoreMeasurement(type, indices) {
      if (!MEASURE_NEED[type] || !Array.isArray(indices) || indices.length !== MEASURE_NEED[type]) return false;
      const A = indices.map((i) => this.atoms[i]);
      if (A.some((a) => !a)) return false;
      const M = this.measure;
      const mode = M.mode;
      M.mode = type;
      M.picks = A;
      M.pickShapes = [];
      this.completeMeasurement();
      M.mode = mode;
      this.v.render();
      this.emitMeasure();
      return true;
    }

    measurementsForSave() {
      return this.measure.items.map((m) => ({ type: m.type, idx: m.idx }));
    }

    removeMeasurement(id) {
      const M = this.measure;
      const i = M.items.findIndex((m) => m.id === id);
      if (i < 0) return;
      for (const sh of M.items[i].shapes) this.v.removeShape(sh);
      M.items.splice(i, 1);
      this.applyLabels();
      this.emitMeasure();
    }

    clearMeasurements() {
      for (const m of this.measure.items) for (const sh of m.shapes) this.v.removeShape(sh);
      this.measure.items = [];
      this.clearPicks();
      this.applyLabels();
      this.emitMeasure();
    }

    emitMeasure() {
      const M = this.measure;
      this.cb.onMeasure && this.cb.onMeasure({
        mode: M.mode,
        picked: M.picks.length,
        need: M.mode ? MEASURE_NEED[M.mode] : 0,
        items: M.items.map(({ id, type, text, atoms, idx }) => ({ id, type, text, atoms, idx })),
      });
    }

    /* ----- Eksenler, derinlik ve bakış yönü ----- */
    /** Koordinat eksenleri: başlangıç noktası yapının içindeyse oradan, değilse yapının köşesinden. */
    drawAxes() {
      for (const sh of this.axisShapes) this.v.removeShape(sh);
      this.axisShapes = [];
      this.axisEnds = [];
      if (!this.state.axes || !this.atoms.length) return;
      const lo = { x: Infinity, y: Infinity, z: Infinity };
      const hi = { x: -Infinity, y: -Infinity, z: -Infinity };
      for (const a of this.atoms) for (const k of ['x', 'y', 'z']) { lo[k] = Math.min(lo[k], a[k]); hi[k] = Math.max(hi[k], a[k]); }
      const size = Math.max(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z);
      const inside = ['x', 'y', 'z'].every((k) => lo[k] - 1 <= 0 && hi[k] + 1 >= 0);
      const o = inside ? { x: 0, y: 0, z: 0 } : { x: lo.x - 1, y: lo.y - 1, z: lo.z - 1 };
      const L = Math.max(1.8, Math.min(0.6 * size, 30));
      for (const [k, color] of [['x', '#d1242f'], ['y', '#1a7f37'], ['z', '#1d4ed8']]) {
        const end = { ...o, [k]: o[k] + L };
        this.axisShapes.push(this.v.addArrow({ start: o, end, radius: Math.max(0.04, L * 0.012), radiusRatio: 2.6, mid: 0.9, color }));
        this.axisEnds.push({ name: k, color, at: { ...o, [k]: o[k] + L * 1.08 } });
      }
    }

    /** Derinlik sisi ve önden kesme: yapının bakış yönündeki kalınlığına göre. */
    applyDepth() {
      const v = this.v;
      const { fog, clip } = this.state;
      if (!(fog > 0 || clip > 0) || !this.atoms.length) {
        if (this.depthOn) { this.depthOn = false; if (this.slab0) v.setSlab(this.slab0.near, this.slab0.far); v.enableFog(true); v.render(); }
        return;
      }
      this.depthOn = true;
      const w = v.getView(); // ilk üç sayı: − sahne merkezi
      let r2 = 0;
      for (const a of this.atoms) r2 = Math.max(r2, (a.x + w[0]) ** 2 + (a.y + w[1]) ** 2 + (a.z + w[2]) ** 2);
      const r = Math.sqrt(r2) + 1.8;
      v.setSlab(-r + (2 * r * Math.min(clip, 98)) / 100, r);
      const f = Math.min(fog, 100) / 100;
      // f = 1: en öndeki atomdan başlar, en arkadaki zemine tümüyle karışır
      v.enableFog(f > 0 ? { fogStart: 0.55 * (1 - f), fogEnd: 1 + 1.6 * (1 - f) } : { fogStart: 1, fogEnd: 2 });
      v.render();
    }

    /** a'dan b'ye doğru bakar (a önde); up: ekranda yukarı gösterilecek yön. */
    lookAlong(a, b, up) {
      const len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      if (!(len > 1e-6)) return;
      const back = [(a.x - b.x) / len, (a.y - b.y) / len, (a.z - b.z) / len]; // ekrandan izleyiciye
      const right = [up[1] * back[2] - up[2] * back[1], up[2] * back[0] - up[0] * back[2], up[0] * back[1] - up[1] * back[0]];
      const q = quaternion([right, up, back]);
      const w = this.v.getView();
      this.v.setView([-(a.x + b.x) / 2, -(a.y + b.y) / 2, -(a.z + b.z) / 2, w[3], ...q]);
      this.v.render();
    }

    /** Yön küpü: back ekrandan izleyiciye, up yukarı bakan model yönü. Konum ve yakınlık korunur. */
    orient(back, up, ms = 420) {
      const right = [up[1] * back[2] - up[2] * back[1], up[2] * back[0] - up[0] * back[2], up[0] * back[1] - up[1] * back[0]];
      const w = this.v.getView();
      const to = [w[0], w[1], w[2], w[3], ...quaternion([right, up, back])];
      if (this.fx) return this.fx.go(to, ms);
      this.v.setView(to);
      this.v.render();
      return Promise.resolve(true);
    }

    /** Atomların sayfa koordinatları; gizli atomlar ve kesilen bölümdekiler null. */
    screenPoints() {
      const pts = this.v.modelToScreen(this.atoms.map((a) => ({ x: a.x, y: a.y, z: a.z })));
      return this.atoms.map((a, i) => (this.isVisible(a) ? pts[i] : null));
    }

    /* ----- Kamera ve dışa aktarma ----- */
    /** Bütün sahneyi sığdırır; alttaki gezinme çubuğunun arkasında kalan varsa gerektiği kadar uzaklaşır. */
    fit(ms = 0) {
      const v = this.v;
      const from = v.getView();
      v.zoomTo();
      const r = v.getCanvas().getBoundingClientRect();
      const pad = r.height && this.padBottom ? this.padBottom() : 0;
      if (pad > 0 && this.atoms.length) {
        const step = Math.ceil(this.atoms.length / 2000);
        const at = this.atoms.filter((a, i) => i % step === 0 && this.isVisible(a)).map(pt);
        const mid = r.top + root.scrollY + r.height / 2;
        const low = at.length ? Math.max(...v.modelToScreen(at).map((p) => p.y - mid)) + 16 : 0;
        const room = r.height / 2 - pad;
        if (low > room && room > 0) v.zoom(Math.max(0.6, room / low));
      }
      if (!ms || !this.fx) return;
      const to = v.getView();
      v.setView(from);
      this.fx.go(to, ms);
    }

    reset() {
      this.fit(500);
      this.v.render();
    }

    focusLigand(rn) {
      if (!this.state.ligands) this.set({ ligands: true });
      this.v.zoomTo({ model: this.model, resn: rn, hetflag: true }, 700);
    }

    /** Zemin: düz renk ya da geçiş; clear: şeffaf (yakalama sırasında). */
    applyBackdrop(clear = false) {
      this.bands = (!clear && !this.animBg && BACKDROPS[this.state.bg]) || null;
      this.hookClear();
      this.v.setBackgroundColor((!clear && this.animBg) || solidBg(this.state.bg), clear ? 0 : 1);
    }

    /**
     * Geçiş, tuval temizlendikten hemen sonra yatay şeritlerle boyanır (renk farkı kadar şerit: göze sürekli görünür).
     * Böylece zemin gerçek ve opaktır; yarı saydam yüzeyler, etiketler ve PNG kaydı düz zemindeki gibi çalışır.
     */
    hookClear() {
      const r = this.v.renderer;
      if (!r || r.mvBands || typeof r.clear !== 'function') return;
      r.mvBands = true;
      const clear = r.clear.bind(r);
      r.clear = (color, ...rest) => {
        clear(color, ...rest);
        if (r.mvPlain) return; // gölge dokusu: zemin çizilmez
        this.paintBands(r, color);
        if (color && this.rfx) this.rfx.floor();
      };
    }

    paintBands(r, color) {
      {
        const g = this.bands;
        const gl = r._gl;
        const w = r._viewportWidth;
        const h = r._viewportHeight;
        if (!g || !color || !gl || !w || !h) return;
        if (g.radial && this.rfx && this.rfx.available && !this.rfx.plain && this.rfx.vignette(g.radial)) return;
        const a = toNum(g.bottom);
        const b = toNum(g.top);
        const N = Math.min(96, h);
        const on = gl.isEnabled(gl.SCISSOR_TEST);
        gl.enable(gl.SCISSOR_TEST);
        for (let i = 0; i < N; i++) {
          const c = mix(a, b, (i + 0.5) / N);
          const y = Math.round((i * h) / N);
          gl.scissor(0, y, w, Math.round(((i + 1) * h) / N) - y);
          gl.clearColor(((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255, 1);
          gl.clear(gl.COLOR_BUFFER_BIT);
        }
        gl.scissor(0, 0, w, h);
        if (!on) gl.disable(gl.SCISSOR_TEST);
      }
    }

    bgNumber() { return toNum(this.animBg || solidBg(this.state.bg)); }

    /** Animatör: geçici düz zemin rengi; null ayarlardaki zemine döner. */
    animBackground(hex) {
      this.animBg = hex || null;
      this.applyBackdrop();
    }

    /** Yapının merkezinde 1 Å'nın ekrandaki uzunluğu (px). */
    pxPerA() {
      const w = this.v.getView();
      const H = this.el.clientHeight || 1;
      const d = Math.max(1, 150 - w[3]);
      return H / (2 * d * Math.tan((Math.PI / 360) * (this.v.camera.fov || 20)));
    }

    /** paper: geçişli zemin yerine beyaz (rapor, küçük önizleme) */
    screenshot({ paper = false } = {}) {
      return this.capture({ paper }).url;
    }

    /**
     * Yüksek çözünürlüklü ve/veya şeffaf arka planlı PNG. scale: ekrandaki çizim çözünürlüğünün katı
     * (kenar en çok 8192 piksel). Çizici geçici olarak daha yüksek piksel oranıyla yeniden boyutlanır.
     */
    capture({ scale = 1, transparent = false, paper = false, copy = false } = {}) {
      const v = this.v;
      const canvas = v.getCanvas();
      const seen = () => (this.fx && this.fx.stereo.canvas) || canvas; // stereo açıkken birleşik görüntü
      const cur = (v.renderer && v.renderer.devicePixelRatio) || window.devicePixelRatio || 1;
      const k = Math.max(1, Math.min(scale, 8192 / Math.max(canvas.width, canvas.height, 1)));
      // Chromium'da devicePixelRatio pencerenin kendi (yeniden tanımlanabilir) özelliğidir: özgün tanım saklanır
      const orig = Object.getOwnPropertyDescriptor(window, 'devicePixelRatio');
      const bg = this.state.bg;
      const white = paper && !!BACKDROPS[bg]; // geçişli zemin kâğıda basılmaz
      try {
        if (k > 1) {
          if (this.quality) this.quality.exporting = true;
          Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => cur * k });
          v.resize();
        }
        if (white) { this.state.bg = '#ffffff'; if (this.state.color === 'ss') this.applyStyle(); }
        if (this.rfx) this.rfx.plain = transparent || paper;
        if (transparent || white) this.applyBackdrop(transparent);
        v.render();
        if (copy) { // PNG'ye çevirmeden, piksellerin kopyası
          const c = document.createElement('canvas');
          c.width = canvas.width;
          c.height = canvas.height;
          c.getContext('2d').drawImage(seen(), 0, 0);
          return { canvas: c, width: c.width, height: c.height };
        }
        return { url: seen() === canvas ? v.pngURI() : seen().toDataURL('image/png'), width: canvas.width, height: canvas.height };
      } finally {
        if (this.rfx) this.rfx.plain = false;
        if (white) { this.state.bg = bg; if (this.state.color === 'ss') this.applyStyle(); }
        if (transparent || white) this.applyBackdrop();
        if (k > 1) {
          if (orig) Object.defineProperty(window, 'devicePixelRatio', orig);
          else delete window.devicePixelRatio;
          if (this.quality) this.quality.exporting = false;
          v.resize();
        }
        v.render();
      }
    }
  }

  /** Satırları ekran eksenleri olan dönme matrisinden kuaterniyon [x, y, z, w]. */
  function quaternion(m) {
    const t = m[0][0] + m[1][1] + m[2][2];
    if (t > 0) { const s = 2 * Math.sqrt(t + 1); return [(m[2][1] - m[1][2]) / s, (m[0][2] - m[2][0]) / s, (m[1][0] - m[0][1]) / s, s / 4]; }
    const i = m[0][0] > m[1][1] && m[0][0] > m[2][2] ? 0 : m[1][1] > m[2][2] ? 1 : 2;
    const j = (i + 1) % 3;
    const k = (i + 2) % 3;
    const s = 2 * Math.sqrt(1 + m[i][i] - m[j][j] - m[k][k]);
    const q = [0, 0, 0, (m[k][j] - m[j][k]) / s];
    q[i] = s / 4;
    q[j] = (m[j][i] + m[i][j]) / s;
    q[k] = (m[k][i] + m[i][k]) / s;
    return q;
  }

  function fmt(x, d) {
    return Number(x).toLocaleString((window.M3D && window.M3D.I18N ? window.M3D.I18N.locale : 'tr-TR'), { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  MolViewer.DEFAULTS = DEFAULTS;
  MolViewer.coilColor = coilColor;
  MolViewer.analyze = analyze;
  MolViewer.BACKDROPS = BACKDROPS;
  MolViewer.POLYMER_REPS = POLYMER_REPS;
  MolViewer.GRADIENTS = { RAINBOW, BFACTOR, HYDRO };
  M3D.MolViewer = MolViewer;
  M3D.elementColorHex = (el) => '#' + elementColor(el).toString(16).padStart(6, '0');
})(typeof window !== 'undefined' ? window : globalThis);
