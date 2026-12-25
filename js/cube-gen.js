/*
 * Dalga fonksiyonundan hacim verisi (orbital, elektron yoğunluğu, spin yoğunluğu): içe aktarılan biçimlendirilmiş
 * ara dosya, orbital dosyası ya da ilkel açılımlı dosya için hesap motoru gerekmeden. Izgara, öğe adları, etiketler
 * ve sonuç kayıtları hesap sürücüsünün küp üreticisiyle aynıdır (props/cubes.py); böylece Yüzeyler sekmesi bu
 * küpleri motorun küpleri gibi kullanır ve ikisi aritmetikte birleşebilir.
 *
 * fromWavefunction(wf) / fromWfnFile(parsed) → kaynak;  generate(src, items, {quality, spacing, title}) →
 * Promise<{cubes: [kayıt], texts: Map(ad → .cube metni)}>;  cancel() sürmekte olanı durdurur (E_CANCEL).
 * Tarayıcıda iş parçacıklarına bölünür (js/cube-worker.js); iş parçacığı yoksa (birim testleri) aynı iş yerinde yapılır.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const GTO = () => M3D.GTO || require('./gto.js');
  const CUBE = () => M3D.Cube || require('./cube.js');
  const WFN = () => M3D.Wfn || require('./qm-io/wfn.js');
  const B = 0.529177210903;
  const EL = ('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr '
    + 'Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta '
    + 'W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn').split(' ');
  const zOf = (s) => (typeof s === 'number' ? s : EL.indexOf(String(s)) + 1);
  const ITEM_RE = /^(?:(a|b):)?(homo|lumo)([+-]\d{1,3})?$|^(?:(a|b):)?mo:(\d{1,5})$|^(density|density_a|density_b|spin|esp|esp_mapped|lap|elf|rdg|signl2|cavity|shield:\d{1,4})$/;
  const MAX_ITEMS = 24;
  const WHATS = {
    density: 'Elektron yogunlugu (e/bohr^3)',
    spin: 'Spin yogunlugu (e/bohr^3)',
    density_a: 'Alfa yogunlugu (e/bohr^3)',
    density_b: 'Beta yogunlugu (e/bohr^3)',
  };

  /** wf: {atoms [sym, x, y, z] Å, shells, order, mos {alpha[,beta]}} (ara dosya / orbital dosyası okuyucuları). */
  function fromWavefunction(wf) {
    const basis = GTO().makeBasis(wf.shells, wf.order || 'gaussian');
    return { basis, atoms: wf.atoms.map((a) => a.slice(0, 4)), alpha: (wf.mos && wf.mos.alpha) || [], beta: (wf.mos && wf.mos.beta) || [] };
  }

  /** İlkel açılımlı dosya: yalnız dolu orbitaller bulunur (LUMO ve üstü üretilemez). */
  function fromWfnFile(p) {
    return {
      basis: WFN().toBasis(p), atoms: p.atoms.map((a) => a.slice(0, 4)),
      alpha: p.mos.filter((m) => m.spin !== 'beta'), beta: p.mos.filter((m) => m.spin === 'beta'), occupiedOnly: true,
    };
  }

  const unrestricted = (src) => src.beta.length > 0;

  /** 'homo', 'lumo+1', 'a:homo-2', 'b:mo:7' → {set, idx, label, spin}. Sürücüdeki resolve_orbital ile aynı kurallar. */
  function resolve(src, item) {
    const m = ITEM_RE.exec(item);
    if (!m || m[6]) throw new Error(`Geçersiz orbital: ${item}`);
    const sp = m[2] ? m[1] : m[4];
    const un = unrestricted(src);
    const k = un ? (sp === 'b' ? 'beta' : 'alpha') : null;
    const set = k === 'beta' ? src.beta : src.alpha;
    let idx;
    if (m[2]) {
      let homo = -1;
      set.forEach((o, i) => { if (o.occ > 1e-6) homo = i; });
      const off = Number(m[3] || 0);
      idx = m[2] === 'homo' ? homo + off : homo + 1 + off;
    } else idx = Number(m[5]);
    if (!(idx >= 0 && idx < set.length)) {
      throw new Error(src.occupiedOnly && m[2] === 'lumo' ? 'Bu dosyada yalnız dolu orbitaller var; boş orbital üretilemez' : `Orbital aralık dışında: ${item}`);
    }
    const pre = k == null ? '' : k === 'alpha' ? 'α ' : 'β ';
    return { set, idx, label: `${pre}MO ${idx + 1}`, spin: k == null ? null : k === 'alpha' ? 'a' : 'b' };
  }

  /** Öğeleri ızgara değerlendirme isteklerine çevirir. */
  function plan(src, items) {
    const list = [...new Set((items || []).map((x) => String(x).trim()).filter(Boolean))];
    if (!list.length) throw new Error('Üretilecek küp seçilmedi');
    if (list.length > MAX_ITEMS) throw new Error(`Bir seferde en çok ${MAX_ITEMS} küp üretilir`);
    const un = unrestricted(src);
    const all = un ? [...src.alpha, ...src.beta] : src.alpha;
    return list.map((it) => {
      if (!ITEM_RE.test(it)) throw new Error(`Geçersiz küp isteği: ${it}`);
      if (it === 'esp' || it === 'esp_mapped') throw new Error('Elektrostatik potansiyel bu dalga fonksiyonundan burada üretilemez; hesap motoruyla hesaplayın');
      if (it === 'density') return { it, kind: 'density', label: it, what: { moSet: all.filter((o) => o.occ > 0).map((o) => ({ c: o.c, occ: o.occ })) } };
      if (it === 'density_a' || it === 'density_b') {
        const b = it === 'density_b';
        // Kısıtlıda α doluluğu min(n, 1), β doluluğu n − 1 (doğal orbitallerde n/2'şer paylaşılır)
        const part = (n) => (Math.abs(n - Math.round(n)) > 1e-6 ? n / 2 : b ? Math.max(0, n - 1) : Math.min(n, 1));
        const moSet = un ? (b ? src.beta : src.alpha).filter((o) => o.occ > 0).map((o) => ({ c: o.c, occ: o.occ })) : src.alpha.map((o) => ({ c: o.c, occ: part(o.occ) })).filter((o) => o.occ > 0);
        return { it, kind: 'density', label: it, what: { moSet } };
      }
      if (/^(lap|elf|rdg|signl2|cavity|shield:)/.test(it)) throw new Error('Bu yüzey içe aktarılan dalga fonksiyonundan burada üretilemez; hesap motoruyla hesaplayın');
      if (it === 'spin') {
        // α − β: kısıtlıda doluluk 1 olan orbitaller (tek dolu), kısıtsızda β ağırlıkları eksi
        const moSet = un
          ? [...src.alpha.filter((o) => o.occ > 0).map((o) => ({ c: o.c, occ: o.occ })), ...src.beta.filter((o) => o.occ > 0).map((o) => ({ c: o.c, occ: -o.occ }))]
          : src.alpha.map((o) => ({ c: o.c, occ: Math.min(o.occ, 1) - Math.max(0, Math.min(o.occ - 1, 1)) })).filter((o) => o.occ !== 0);
        return { it, kind: 'spin', label: it, what: { moSet } };
      }
      const r = resolve(src, it);
      const o = r.set[r.idx];
      return { it, kind: 'orbital', label: r.label, what: { mo: o.c }, meta: { index: r.idx, spin: r.spin, eps_Eh: o.E, occ: o.occ } };
    });
  }

  let current = null; // {workers, reject}

  function cancel() {
    if (!current) return false;
    const c = current;
    current = null;
    for (const w of c.workers) w.terminate();
    c.reject(Object.assign(new Error('İptal edildi'), { code: 'E_CANCEL' }));
    return true;
  }

  /** Izgarayı x yönünde dilimlere ayırıp iş parçacıklarında çözer; dilimler sırayla birleştirilir. */
  function runWorkers(basis, grid, whats, onProgress, workerUrl) {
    const hc = (root.navigator && root.navigator.hardwareConcurrency) || 2;
    const nw = Math.max(1, Math.min(4, hc - 1, grid.n[0]));
    const parts = [];
    const per = Math.ceil(grid.n[0] / nw);
    for (let i0 = 0; i0 < grid.n[0]; i0 += per) parts.push([i0, Math.min(grid.n[0], i0 + per)]);
    return new Promise((resolve, reject) => {
      const workers = parts.map(() => new root.Worker(workerUrl));
      const done = new Array(parts.length);
      const prog = new Array(parts.length).fill(0);
      let left = parts.length;
      current = { workers, reject };
      workers.forEach((w, p) => {
        const [i0, i1] = parts[p];
        const sub = {
          origin: [0, 1, 2].map((k) => grid.origin[k] + i0 * grid.axes[0][k]),
          axes: grid.axes, n: [i1 - i0, grid.n[1], grid.n[2]],
        };
        w.onmessage = (ev) => {
          const d = ev.data || {};
          if (d.error) { cancel(); reject(new Error(d.error)); return; }
          if (d.progress != null) {
            prog[p] = d.progress * (i1 - i0);
            if (onProgress) onProgress(prog.reduce((a, b) => a + b, 0) / grid.n[0]);
            return;
          }
          if (d.done) {
            done[p] = d.outs;
            w.terminate();
            if (--left === 0) {
              current = null;
              const size = grid.n[1] * grid.n[2];
              resolve(whats.map((_, k) => {
                const out = new Float32Array(grid.n[0] * size);
                parts.forEach(([a], q) => out.set(done[q][k], a * size));
                return out;
              }));
            }
          }
        };
        w.onerror = (e) => { cancel(); reject(new Error((e && e.message) || 'Hacim verisi iş parçacığı çalışmadı')); };
        w.postMessage({ id: p, basis, grid: sub, whats });
      });
    });
  }

  /**
   * @param {{basis, atoms, alpha, beta}} src
   * @param {string[]} items
   * @param {{quality?: string, spacing?: number, title?: string, onProgress?: Function, worker?: boolean, workerUrl?: string}} o
   */
  async function generate(src, items, o = {}) {
    if (current) throw new Error('Hacim verisi zaten hazırlanıyor');
    const G = GTO();
    const jobs = plan(src, items);
    const atomsB = src.atoms.map((a) => [a[0], a[1] / B, a[2] / B, a[3] / B]);
    const custom = o.quality && typeof o.quality === 'object' ? o.quality : null;
    const grid = G.gridQuality(atomsB, custom ? 'custom' : o.quality || 'medium', custom || (o.spacing ? { spacing: o.spacing } : {}));
    const whats = jobs.map((j) => j.what);
    const canWorker = o.worker !== false && typeof root.Worker === 'function';
    const outs = canWorker
      ? await runWorkers(src.basis, grid, whats, o.onProgress, o.workerUrl || 'js/cube-worker.js')
      : G.evalGridMany(src.basis, grid, whats, o.onProgress);
    const C = CUBE();
    const texts = new Map();
    const cubes = jobs.map((j, k) => {
      const name = C.nameFromItem(j.it);
      const what = WHATS[j.it] || `Molekul orbitali ${j.label}`;
      const cube = G.toCube(grid, outs[k], src.atoms, zOf, { title: String(o.title || 'MolView').slice(0, 70), comment: what });
      texts.set(name, C.write(cube));
      let mn = Infinity;
      let mx = -Infinity;
      for (const v of outs[k]) { if (v < mn) mn = v; if (v > mx) mx = v; }
      const ent = {
        name, item: j.it, kind: j.kind, label: j.label, min: mn, max: mx,
        grid: { origin_bohr: grid.origin.slice(), spacing_bohr: grid.spacing, n: grid.n.slice() }, local: true,
      };
      if (j.meta) Object.assign(ent, j.meta);
      return ent;
    });
    return { cubes, texts };
  }

  const api = { fromWavefunction, fromWfnFile, resolve, plan, generate, cancel, ITEM_RE };
  M3D.CubeGen = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : typeof window !== 'undefined' ? window : globalThis);
