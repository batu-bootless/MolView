/*
 * Belgeye bağlı ekler: adlı gruplar, sahne notları, atom renkleri, saklanan konumlar (konformasyon), yollar, sunumlar,
 * etkileşim diyagramları, yerleştirme ve serbest enerji kayıtları.
 * Her molekül sekmesi kendi eklerini taşır; proje dosyasına isteğe bağlı alanlar olarak yazılır, okurken doğrulanır.
 *
 *   clean(ham, atomSayısı)     doğrulanmış ekler (saf)
 *   remap(ekler, eski, yeni)   atom silinip eklenince atom dizinlerini yeni yapıya taşır (saf)
 *   get() / change(fn, ad)     şu anki belgenin ekleri; change geçmişe adıyla yazar
 *   pack() / load(ham)         projeye yazılan ve okunan biçim
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const MAX = { groups: 200, notes: 300, confs: 200, paths: 40, shows: 20, diagrams: 60, docks: 40, fels: 20 };
  const PATH_NUMBERS = 6e6; // yol başına en çok sayı (yaklaşık 2 milyon koordinat üçlüsü)

  const blank = () => ({ groups: [], notes: [], tint: [], confs: [], paths: [], shows: [], active: null, diagrams: [], sheet: null, docks: [], facts: null, fels: [] });
  const str = (s, n) => String(s == null ? '' : s).slice(0, n);
  const hex = (s) => (/^#[0-9a-f]{6}$/i.test(s) ? s.toLowerCase() : null);
  let seq = 0;
  const uid = (p) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;

  function clean(raw, n = Infinity) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const out = blank();
    const list = (x) => (Array.isArray(x) ? x : []);
    const idx = (x) => [...new Set(list(x).filter((i) => Number.isInteger(i) && i >= 0 && i < n))];
    const xyz = (x) => (Array.isArray(x) && (x.length === n * 3 || (n === Infinity && x.length % 3 === 0)) && x.length && x.every(Number.isFinite) ? x : null);
    for (const g of list(r.groups).slice(0, MAX.groups)) { const atoms = idx(g && g.atoms); if (atoms.length) out.groups.push({ id: str(g.id || uid('g'), 40), name: str(g.name, 80), atoms }); }
    for (const m of list(r.notes).slice(0, MAX.notes)) {
      if (!m || !str(m.text, 400).trim()) continue;
      const atoms = idx(m.atoms);
      if (!atoms.length) continue;
      out.notes.push({ id: str(m.id || uid('n'), 40), text: str(m.text, 400), atoms, color: hex(m.color) || '#17806a', hidden: !!m.hidden });
    }
    for (const t of list(r.tint).slice(0, 400)) { const atoms = idx(t && t.atoms); const color = hex(t && t.color); if (atoms.length && color) out.tint.push({ color, atoms }); }
    for (const c of list(r.confs).slice(0, MAX.confs)) { const v = xyz(c && c.xyz); if (v) out.confs.push({ id: str(c.id || uid('k'), 40), name: str(c.name, 80), xyz: v }); }
    for (const p of list(r.paths).slice(0, MAX.paths)) {
      const frames = list(p && p.frames).filter(xyz);
      if (frames.length > 1 && frames.length * frames[0].length <= PATH_NUMBERS) out.paths.push({ id: str(p.id || uid('y'), 40), name: str(p.name, 80), frames });
    }
    if (M3D.Animator) for (const s of list(r.shows).slice(0, MAX.shows)) { const v = M3D.Animator.clean(s, n); if (v) out.shows.push(v); }
    out.active = out.shows.some((s) => s.id === r.active) ? r.active : out.shows.length ? out.shows[0].id : null;
    for (const d of list(r.diagrams).slice(0, MAX.diagrams)) { const v = diagram(d, idx); if (v) out.diagrams.push(v); }
    out.sheet = out.diagrams.some((d) => d.id === r.sheet) ? r.sheet : out.diagrams.length ? out.diagrams[0].id : null;
    for (const d of list(r.docks).slice(0, MAX.docks)) { const v = dockRun(d); if (v) out.docks.push(v); }
    out.facts = factsOf(r.facts);
    for (const d of list(r.fels).slice(0, MAX.fels)) { const v = felRun(d); if (v) out.fels.push(v); }
    return out;
  }

  /**
   * Bileşik kaydından getirilen bilgilerin özeti: ham kayıt değil, rozetler, bölüm başlıkları,
   * spektrum aileleri ve incelenen kayıtlar. Projeyi büyütmemek için kırpılır; kayıt numarası
   * saklandığı için proje yeniden açıldığında bilgiler kaynaktan (ya da önbellekten) tazelenebilir.
   */
  function factsOf(f) {
    if (!f || typeof f !== 'object') return null;
    const cid = Number(f.cid);
    if (!Number.isFinite(cid) || cid <= 0) return null;
    const pairs = (x, n) => list1(x).slice(0, n).map((p) => ({ k: str(p && p.k, 80), v: str(p && p.v, 160) })).filter((p) => p.k && p.v);
    const fams = list1(f.families).slice(0, 30)
      .map((x) => ({ id: str(x && x.id, 40), label: str(x && x.label, 60), count: Math.max(0, Math.min(1e6, Math.round(Number(x && x.count) || 0))) }))
      .filter((x) => x.id);
    const out = {
      cid,
      title: str(f.title, 160),
      at: str(f.at, 40),
      summary: pairs(f.summary, 12),
      sections: list1(f.sections).slice(0, 40).map((x) => str(x, 80)).filter(Boolean),
      families: fams,
      records: list1(f.records).slice(0, 40).map((x) => str(x, 60)).filter(Boolean),
    };
    return out.summary.length || out.sections.length || out.families.length ? out : null;
  }

  /**
   * Yerleştirme kaydı: hazırlık özeti, bölge ve kutu, motor ayarları, poz tablosu ve en iyi pozun yapısı.
   * Atom dizini tutmaz (ligand ayrı bir yapıdır), bu yüzden yeniden eşlemeden etkilenmez.
   * Skor bir tahmindir; kayıt da bunu başlığıyla taşır.
   */
  function dockRun(d) {
    if (!d || typeof d !== 'object') return null;
    const n6 = (v) => (Number.isFinite(+v) ? Math.round(+v * 1e4) / 1e4 : null);
    const obj = (o, keys) => { const m = {}; if (o && typeof o === 'object') for (const k of keys) if (o[k] != null) m[k] = typeof o[k] === 'string' ? str(o[k], 80) : n6(o[k]); return m; };
    const poses = (Array.isArray(d.poses) ? d.poses : []).slice(0, 60).map((x) => ({
      pose: n6(x && x.pose), score: n6(x && x.score), rmsdLb: n6(x && x.rmsdLb), rmsdUb: n6(x && x.rmsdUb),
      cluster: str(x && x.cluster, 4), efficiency: n6(x && x.efficiency),
    })).filter((x) => x.score != null);
    if (!poses.length) return null;
    const contacts = (Array.isArray(d.contacts) ? d.contacts : []).slice(0, 80)
      .map((c) => ({ type: str(c && c.type, 24), label: str(c && c.label, 60), d: n6(c && c.d) }))
      .filter((c) => c.type);
    return {
      id: str(d.id || uid('yl'), 40),
      name: str(d.name, 120),
      date: str(d.date, 40),
      receptor: obj(d.receptor, ['name', 'chains', 'donors', 'hydrogens', 'atoms']),
      ligand: obj(d.ligand, ['name', 'heavy', 'torsions', 'charge', 'mass', 'smiles']),
      site: obj(d.site, ['cx', 'cy', 'cz', 'volume']),
      box: obj(d.box, ['cx', 'cy', 'cz', 'sx', 'sy', 'sz', 'spacing']),
      opts: obj(d.opts, ['scoring', 'mode', 'exhaustiveness', 'numModes', 'energyRange', 'seed', 'flex', 'ms']),
      poses,
      contacts,
      best: str(d.best, 400000) || null,
      rmsd: n6(d.rmsd),
    };
  }

  /**
   * Serbest enerji çözümlemesi: ayarlar, dosya özetleri ve havza tablosu. Yörünge projeye kopyalanmaz; dosyalar yeniden
   * seçilince ayarlar aynen uygulanır ve SHA-256 özetleriyle aynı dosya olduğu denetlenebilir.
   */
  function felRun(d) {
    if (!d || typeof d !== 'object' || !d.cfg || typeof d.cfg !== 'object') return null;
    const n6 = (v) => (v != null && v !== '' && Number.isFinite(+v) ? Math.round(+v * 1e6) / 1e6 : null);
    const flat = (o, max = 30) => { const m = {}; if (o && typeof o === 'object') for (const [k, v] of Object.entries(o).slice(0, max)) { const key = str(k, 30); if (typeof v === 'string') m[key] = str(v, 300); else if (typeof v === 'boolean') m[key] = v; else if (typeof v === 'number') m[key] = n6(v); else if (Array.isArray(v)) m[key] = v.slice(0, 6).map((x) => (Array.isArray(x) ? x.slice(0, 2).map(n6) : typeof x === 'string' ? str(x, 60) : n6(x))); } return m; };
    const cfg = flat(d.cfg); if (d.cfg.weight) cfg.weight = flat(d.cfg.weight, 5);
    const axes = list1(d.axes).slice(0, 2).map((a) => (Number.isInteger(a) && a >= 0 && a < 6 ? a : null));
    return {
      id: str(d.id || uid('fe'), 40), at: str(d.at, 40), name: str(d.name, 120), method: str(d.method, 80), T: n6(d.T) || 300, unit: str(d.unit, 12), length: d.length === 'nm' ? 'nm' : 'Å', axes, cfg, range: flat(d.range, 6),
      defs: list1(d.defs).slice(0, 6).filter((x) => x && typeof x.type === 'string').map((x) => ({ type: str(x.type, 20), ...(x.label ? { label: str(x.label, 80) } : {}), sels: flat(x.sels, 8), params: flat(x.params, 12) })),
      ...(d.sampled && typeof d.sampled === 'object' ? { sampled: { T: n6(d.sampled.T) || 300, seed: Math.max(1, Math.round(Number(d.sampled.seed)) || 1), frames: Math.max(20, Math.min(12000, Math.round(Number(d.sampled.frames)) || 1000)) } } : {}),
      files: list1(d.files).slice(0, 200).map((x) => ({ role: str(x && x.role, 30), name: str(x && x.name, 120), size: Math.max(0, Math.round(Number(x && x.size) || 0)), sha256: /^[0-9a-f]{64}$/.test(x && x.sha256) ? x.sha256 : null })),
      sets: list1(d.sets).slice(0, 12).map((s) => ({ name: str(s && s.name, 80), samples: n6(s && s.samples), axes: list1(s && s.axes).slice(0, 2).map((a) => str(a, 80)), basins: list1(s && s.basins).slice(0, 12).map((b) => ({ name: str(b && b.name, 12), at: list1(b && b.at).slice(0, 2).map(n6), dG: n6(b && b.dG), population: n6(b && b.population) })) })),
    };
  }

  /**
   * Etkileşim diyagramı: ligandın atomları, 2B konumları (at/xy eş uzunlukta), elle taşınan etiket ve simgeler,
   * gizlenen satırlar, açıklama kutusunun yeri, renk ve ölçüt ayarları.
   */
  function diagram(d, idx) {
    if (!d || typeof d !== 'object') return null;
    const pair = (p) => (Array.isArray(p) && p.length === 2 && p.every((v) => Number.isFinite(v) && Math.abs(v) < 1e4) ? [p[0], p[1]] : null);
    const pairs = (o) => { const m = {}; if (o && typeof o === 'object') for (const [k, v] of Object.entries(o).slice(0, 2000)) { const p = pair(v); if (p) m[str(k, 160)] = p; } return m; };
    const atoms = idx(d.atoms).slice(0, 2000);
    if (!atoms.length && !d.blank) return null;
    const on = new Set(atoms);
    const at = [];
    const xy = [];
    if (Array.isArray(d.at) && Array.isArray(d.xy) && d.at.length === d.xy.length) d.at.forEach((i, k) => { const p = pair(d.xy[k]); if (on.has(i) && p && !at.includes(i)) { at.push(i); xy.push(p); } });
    const prefs = d.prefs && typeof d.prefs === 'object' && M3D.IxDesigner ? M3D.IxDesigner.cleanPrefs(d.prefs) : null;
    return {
      id: str(d.id || uid('d'), 40), name: str(d.name, 120), atoms, at, xy, labels: pairs(d.labels), symbols: pairs(d.symbols),
      hidden: list1(d.hidden).filter((h) => typeof h === 'string').slice(0, 40).map((h) => str(h, 20)), legend: pair(d.legend), blank: !!d.blank, ...(prefs ? { prefs } : {}),
    };
  }
  const list1 = (x) => (Array.isArray(x) ? x : []);

  /** Eski atom → yeni atom eşlemesi: sayı ve elementler aynıysa birebir, değilse element ve konuma göre. */
  function mapping(a, b) {
    if (a.length === b.length && a.every((x, i) => (x.el || x.elem) === (b[i].el || b[i].elem))) return (i) => i;
    const key = (x) => `${x.el || x.elem}|${x.x.toFixed(2)}|${x.y.toFixed(2)}|${x.z.toFixed(2)}`;
    const at = new Map(b.map((x, i) => [key(x), i]));
    const m = a.map((x) => at.get(key(x)));
    return (i) => m[i];
  }
  function remap(x, a, b) {
    const f = mapping(a, b);
    const go = (l) => l.map(f).filter((i) => i != null);
    const same = a.length === b.length;
    return {
      ...x,
      groups: x.groups.map((g) => ({ ...g, atoms: go(g.atoms) })).filter((g) => g.atoms.length),
      notes: x.notes.map((m) => ({ ...m, atoms: go(m.atoms) })).filter((m) => m.atoms.length),
      tint: x.tint.map((t) => ({ ...t, atoms: go(t.atoms) })).filter((t) => t.atoms.length),
      confs: same ? x.confs : [], // atom sayısı değişince saklanan konumlar geçersizdir
      paths: same ? x.paths : [],
      shows: M3D.Animator ? x.shows.map((s) => M3D.Animator.remap(s, go, same)) : x.shows,
      diagrams: (x.diagrams || []).map((d) => {
        const at = [];
        const xy = [];
        d.at.forEach((i, k) => { const j = f(i); if (j != null) { at.push(j); xy.push(d.xy[k]); } });
        return { ...d, atoms: go(d.atoms), at, xy };
      }).filter((d) => d.atoms.length || d.blank),
      docks: (x.docks || []).slice(), // yerleştirme kayıtları atom dizini tutmaz
      fels: (x.fels || []).slice(),
    };
  }

  const r3 = (l) => l.map((v) => Math.round(v * 1e4) / 1e4);
  let cur = blank();
  let env = null;
  const subs = [];
  const empty = (x) => !x.groups.length && !x.notes.length && !x.tint.length && !x.confs.length && !x.paths.length && !x.shows.length && !(x.diagrams || []).length && !(x.docks || []).length && !(x.fels || []).length && !x.facts;

  /** Notları ve atom renklerini sahneye işler. */
  function paint() {
    const v = env && env.viewer;
    if (!v) return;
    const tint = new Map();
    for (const t of cur.tint) for (const i of t.atoms) tint.set(i, t.color);
    const was = v.tint && v.tint.size;
    v.tint = tint;
    if (v.model && (tint.size || was)) v.applyStyle();
    const at = v.atoms;
    const labels = cur.notes.filter((m) => !m.hidden).map((m) => {
      const P = m.atoms.map((i) => at[i]).filter(Boolean);
      if (!P.length) return null;
      const c = (k) => P.reduce((s, a) => s + a[k], 0) / P.length;
      return { text: m.text, at: { x: c('x'), y: c('y'), z: c('z') }, color: m.color };
    }).filter(Boolean);
    if (labels.length) v.setExtra('notlar', { draw() {}, labels }); else if (v.extras && v.extras.has('notlar')) v.setExtra('notlar', null);
  }
  function changed(quiet) { paint(); for (const f of subs) f(quiet); }

  M3D.Extras = {
    MAX, blank, clean, remap, mapping, uid, empty,
    init(o) { env = o; },
    get: () => cur,
    /** fn(ekler) içinde değişiklik yapılır; ad verilirse geçmişe yazılır. */
    change(fn, name, kind = 'doc') {
      cur = { ...cur, groups: cur.groups.slice(), notes: cur.notes.slice(), tint: cur.tint.slice(), confs: cur.confs.slice(), paths: cur.paths.slice(), shows: cur.shows.slice(), diagrams: cur.diagrams.slice(), docks: (cur.docks || []).slice(), fels: (cur.fels || []).slice() };
      fn(cur);
      changed();
      if (env && env.touch) env.touch();
      if (name && M3D.History) M3D.History.push(name, kind);
      return cur;
    },
    /** Geçmiş ve sekmeler: aynı nesneyi yerine koyar (değişiklikler hep yeni nesneyle yapılır). */
    put(x) { cur = x || blank(); changed(true); },
    pack() {
      if (empty(cur)) return null;
      return {
        gruplar: cur.groups, notlar3b: cur.notes, renkler: cur.tint, konformasyonlar: cur.confs.map((c) => ({ ...c, xyz: r3(c.xyz) })),
        yollar: cur.paths.map((p) => ({ ...p, frames: p.frames.map(r3) })), sunumlar: cur.shows, etkinSunum: cur.active,
        ...(cur.diagrams.length ? { diyagramlar: cur.diagrams, etkinDiyagram: cur.sheet } : {}),
        ...((cur.docks || []).length ? { yerlestirme: cur.docks } : {}),
        ...((cur.fels || []).length ? { serbestEnerji: cur.fels } : {}),
        ...(cur.facts ? { bilesikBilgi: cur.facts } : {}),
      };
    },
    unpack(p, n) { const r = p && typeof p === 'object' ? p : {}; return clean({ groups: r.gruplar, notes: r.notlar3b, tint: r.renkler, confs: r.konformasyonlar, paths: r.yollar, shows: r.sunumlar, active: r.etkinSunum, diagrams: r.diyagramlar, sheet: r.etkinDiyagram, docks: r.yerlestirme, facts: r.bilesikBilgi, fels: r.serbestEnerji }, n); },
    onChange: (f) => { subs.push(f); },
    paint,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.Extras;
})(typeof window !== 'undefined' ? window : globalThis);
