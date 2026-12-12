/*
 * Harici kuantum programı girdisi (.gjf/.com) okuma ve yazma.
 *
 * Biçim: Link0 satırları (%chk, %mem, %nproc…) · anahtar kelime satırları (# ile başlar, boş satıra kadar) ·
 * boş satır · başlık (boş satıra kadar) · boş satır · "yük çokluk" (ONIOM'da birden çok çift) · molekül
 * (Kartezyen ya da Z-matris, isteğe bağlı değişken bölümleri) · boş satır · ek bölümler (bağlantı, kısıtlar,
 * temel set, çekirdek potansiyeli, çözücü seçenekleri…). Birden çok iş "--Link1--" ile ayrılır.
 *
 * parse(text)  → { jobs: [job], warnings }   job: {link0, route, routeText, title, charge, mult, atoms, zmatrix,
 *                  connectivity, modredundant, sections, model: {patch, notes, unsupported, jobs}}
 * write({model, atoms, title, charge, mult, link0}) → { text, notes, unsupported }
 *
 * Anahtar kelime eşlemesi js/qm-io/route-map.js'tedir. DOM kullanmaz; birim testleri doğrudan sınar.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const RM = () => M3D.RouteMap || require('./route-map.js');
  const ZM = () => M3D.ZMat || require('./zmat.js');
  const CD = () => M3D.CalcData || (typeof require === 'function' ? require('../calc-data.js') : null);

  const SYMS = () => (CD() ? CD().SYMBOLS : null);

  const VAR_LINE = /^\s*[A-Za-z_][\w.]*\s*(=\s*|\s+)[-+.\d]/;
  const VAR_HEAD = /^\s*(variables|constants)\s*:?\s*$/i;
  const isVarBlock = (b) => !!(b && b.length && b.every((l) => VAR_LINE.test(l) || VAR_HEAD.test(l)));

  /** Satırları boş satırlarla bloklara ayırır (boşluk içeren satırlar da boş sayılır). */
  function blocks(lines) {
    const out = [];
    let cur = [];
    for (const l of lines) {
      if (!l.trim()) { out.push(cur); cur = []; } else cur.push(l);
    }
    out.push(cur);
    return out;
  }

  function parseOne(text, warnings) {
    const lines = text.replace(/\r/g, '').split('\n').map((l) => l.replace(/\t/g, ' '));
    let i = 0;
    while (i < lines.length && !lines[i].trim()) i++;
    const link0 = {};
    while (i < lines.length && /^\s*%/.test(lines[i])) {
      const m = /^\s*%\s*([\w-]+)\s*(?:=\s*(.*))?$/.exec(lines[i]);
      if (m) link0[m[1].toLowerCase()] = m[2] != null ? m[2].trim() : true;
      i++;
    }
    while (i < lines.length && !lines[i].trim()) i++;
    const routeLines = [];
    while (i < lines.length && lines[i].trim()) { routeLines.push(lines[i].trim()); i++; }
    if (!routeLines.length || !/^#/.test(routeLines[0])) throw new Error('Girdi dosyasında anahtar kelime satırı (# ile başlayan) bulunamadı');
    const routeText = routeLines.join(' ');
    const route = RM().parseRoute(routeText);
    const kwNames = new Set(route.keywords.map((k) => k.name));
    const kwOpt = (n) => (route.keywords.find((k) => k.name === n) || { options: {} }).options;
    const geomCheck = ['geom', 'geometry'].some((n) => { const o = kwOpt(n); return o.check || o.allcheck || o.allchk || o.checkpoint; });
    const allCheck = ['geom', 'geometry'].some((n) => { const o = kwOpt(n); return o.allcheck || o.allchk; });
    const rest = lines.slice(i + 1);
    const bl = blocks(rest);
    let bi = 0;
    while (bi < bl.length && !bl[bi].length) bi++;
    let title = '';
    if (!allCheck) {
      title = (bl[bi] || []).map((l) => l.trim()).join(' ');
      bi++;
    }
    let charge = 0;
    let mult = 1;
    let atoms = [];
    let zmatrix = false;
    let variables = null;
    let fragments = null;
    if (!allCheck) {
      const mol = bl[bi] || [];
      bi++;
      if (!mol.length) throw new Error('Girdi dosyasında yük ve çokluk satırı bulunamadı');
      const cm = mol[0].trim().split(/[\s,]+/).map(Number);
      if (cm.length < 2 || cm.some((x) => !Number.isFinite(x))) throw new Error(`Yük ve çokluk satırı okunamadı: "${mol[0].trim()}"`);
      charge = cm[0]; mult = cm[1];
      if (cm.length > 2) fragments = cm;
      const molLines = mol.slice(1);
      if (!geomCheck) {
        // Değişken bölümü: molekül bloğunun içinde "Variables:" ile ya da ayrı (sonraki) blokta
        let atomLines = molLines;
        let varLines = [];
        const vi = molLines.findIndex((l) => VAR_HEAD.test(l));
        if (vi >= 0) { atomLines = molLines.slice(0, vi); varLines = molLines.slice(vi); }
        const usesVars = atomLines.slice(1).some((l) => l.trim().split(/[\s,]+/).slice(1).some((t) => /^[-+]?[A-Za-z_]/.test(t) && !/^[HML]$/.test(t)));
        if (usesVars && !varLines.length && isVarBlock(bl[bi])) {
          varLines = bl[bi];
          bi++;
          // "Constants:" ikinci bir blokta olabilir
          if (isVarBlock(bl[bi])) { varLines = varLines.concat(bl[bi]); bi++; }
        }
        // Parça/izotop etiketleri (C(Fragment=1), C(Iso=13)) ve ONIOM katman sütunları (… x y z H) atılır
        const clean = atomLines.map((l) => {
          const t = l.replace(/\((?:fragment|iso|spin|zeff|qmom|nmagm|znuc|radnuclear)=[^)]*\)/ig, '');
          const m = /^\s*(\S+)\s+(?:(?:0|-1)\s+)?([-+\d.eEdD]+)\s+([-+\d.eEdD]+)\s+([-+\d.eEdD]+)\s+[HML](?:\s.*)?$/.exec(t);
          return m ? `${m[1]} ${m[2]} ${m[3]} ${m[4]}` : t;
        });
        const z = ZM().parse([...clean, '', ...varLines], { symbols: SYMS() });
        atoms = z.atoms;
        zmatrix = !z.cartesian;
        variables = Object.keys(z.variables).length ? z.variables : null;
        for (const w of z.warnings) warnings.push(w);
      }
    }
    // Ek bölümler
    const extra = bl.slice(bi).filter((b) => b.length);
    let connectivity = null;
    let modredundant = null;
    const sections = [];
    for (const b of extra) {
      const connLike = !connectivity && b.every((l) => /^\s*\d+(\s+\d+\s+[\d.]+)*\s*$/.test(l))
        && b.every((l, k) => Number(l.trim().split(/\s+/)[0]) === k + 1);
      if (connLike) {
        connectivity = b.map((l) => {
          const t = l.trim().split(/\s+/).map(Number);
          const bonds = [];
          for (let k = 1; k + 1 < t.length; k += 2) bonds.push([t[k] - 1, t[k + 1]]);
          return { atom: t[0] - 1, bonds };
        });
        if (!(kwNames.has('geom') && kwOpt('geom').connectivity)) warnings.push('Bağlantı bölümü anahtar kelimesiz (Geom=Connectivity) bulundu; bağlar okundu');
        continue;
      }
      if (!modredundant && b.every((l) => /^\s*([BADLXOFS]\s+)?[\d*]+(\s+[\d*]+){0,3}\s+[FSABRKDH](\s+[-\d.]+)*\s*$/i.test(l) || /^\s*[BADLX]\s+\d+(\s+\d+){0,3}\s+[FSABRKDH]?(\s+[-\d.]+)*\s*$/i.test(l))) {
        modredundant = b.map((l) => parseModRedundant(l)).filter(Boolean);
        continue;
      }
      sections.push(b.join('\n'));
    }
    const model = RM().routeToModel(route);
    // Kısıtlar/tarama satırları
    if (modredundant && modredundant.length) model.notes.push(`${modredundant.length} kısıt/tarama satırı okundu; henüz uygulanmıyor`);
    if (link0.nproc || link0.nprocshared) model.notes.push('İşlemci sayısı (%nproc) yok sayıldı; Ayarlar › Hesap motorları geçerlidir');
    if (link0.mem) model.notes.push('Bellek (%mem) yok sayıldı; Ayarlar › Hesap motorları geçerlidir');
    if (fragments) model.unsupported.push({ key: 'yük/çokluk', msg: 'Birden çok yük/çokluk çifti (parçalar ya da ONIOM katmanları) yalnız ilk çiftle okundu' });
    model.patch.charge = charge;
    model.patch.mult = mult;
    if (geomCheck && !atoms.length) model.notes.push('Molekül girdide yok (denetim dosyasından okunur); açık molekül kullanılacak');
    return {
      link0, route, routeText, title, charge, mult, atoms, zmatrix, variables, connectivity, modredundant, sections, model,
      geomCheck,
    };
  }

  /** "B 1 2 F", "D 1 2 3 4 S 10 15.0", "1 2 3 F" → {kind, atoms, action, steps?, step?} */
  function parseModRedundant(line) {
    const t = line.trim().split(/\s+/);
    let kind = null;
    if (/^[BADLXO]$/i.test(t[0])) kind = t.shift().toUpperCase();
    const at = [];
    while (t.length && /^(\d+|\*)$/.test(t[0])) at.push(t.shift());
    if (!kind) kind = ({ 1: 'X', 2: 'B', 3: 'A', 4: 'D' })[at.length] || null;
    const action = (t.shift() || '').toUpperCase();
    const nums = t.map(Number);
    const out = { kind, atoms: at.map((a) => (a === '*' ? null : Number(a) - 1)), action };
    if (action === 'S') { out.steps = nums[0]; out.step = nums[1]; }
    return out;
  }

  /**
   * Bir girdi dosyasını okur (birden çok iş "--Link1--" ile ayrılmış olabilir).
   * @returns {{jobs: object[], warnings: string[]}}
   */
  function parse(text) {
    const warnings = [];
    const parts = String(text || '').replace(/\r/g, '').split(/^\s*-+\s*link1\s*-+\s*$/im);
    const jobs = [];
    for (const p of parts) {
      if (!p.trim()) continue;
      jobs.push(parseOne(p, warnings));
    }
    if (!jobs.length) throw new Error('Girdi dosyası boş');
    // Sonraki işlerde Geom=Check: önceki işin molekülü kullanılır
    for (let k = 1; k < jobs.length; k++) if (!jobs[k].atoms.length && jobs[k - 1].atoms.length) {
      jobs[k].atoms = jobs[k - 1].atoms.map((a) => a.slice());
      if (jobs[k].geomCheck) { jobs[k].charge = jobs[k].charge || jobs[k - 1].charge; }
    }
    return { jobs, warnings };
  }

  const fmtC = (v) => {
    const s = Number(v).toFixed(8);
    return (s === '-0.00000000' ? '0.00000000' : s).padStart(14);
  };

  /**
   * Kurulum modelinden girdi dosyası.
   * @param {{model: object, atoms: Array, title?: string, charge?: number, mult?: number, chk?: string, nproc?: number, memMB?: number, zmatrix?: boolean}} o
   */
  function write(o) {
    const model = o.model || {};
    const r = RM().modelToRoute(model);
    const out = [];
    if (o.chk) out.push(`%chk=${o.chk}`);
    if (o.memMB) out.push(`%mem=${Math.max(100, Math.round(o.memMB))}MB`);
    if (o.nproc) out.push(`%nprocshared=${Math.max(1, Math.round(o.nproc))}`);
    out.push(r.route);
    out.push('');
    out.push(String(o.title || 'MolView').replace(/[\r\n]+/g, ' ').trim() || 'MolView');
    out.push('');
    const charge = o.charge != null ? o.charge : model.charge || 0;
    const mult = o.mult != null ? o.mult : model.mult || 1;
    out.push(`${charge} ${mult}`);
    const atoms = o.atoms || [];
    if (o.zmatrix) out.push(ZM().write(atoms.map((a) => [a[0], +a[1], +a[2], +a[3]]), { variables: true }));
    else for (const a of atoms) out.push(` ${String(a[0]).padEnd(2)} ${fmtC(a[1])} ${fmtC(a[2])} ${fmtC(a[3])}`);
    out.push('');
    for (const s of r.sections) { out.push(s); out.push(''); }
    out.push('');
    return { text: out.join('\n'), notes: r.notes, unsupported: r.unsupported, route: r.route };
  }

  /** İlk işin okunur özeti (girdi denetimi penceresi için). */
  function summarize(parsed) {
    const j = parsed.jobs[0];
    return {
      jobs: parsed.jobs.length,
      title: j.title,
      natoms: j.atoms.length,
      charge: j.charge,
      mult: j.mult,
      zmatrix: j.zmatrix,
      route: j.routeText,
      patch: j.model.patch,
      notes: j.model.notes.concat(parsed.warnings),
      unsupported: j.model.unsupported,
    };
  }

  const api = { parse, write, summarize, parseModRedundant };
  M3D.Gjf = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
