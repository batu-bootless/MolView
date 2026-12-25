/*
 * Hesap sonuçları paneli: Özet · Adımlar · Orbitaller · Yüzeyler · Yükler ve bağlar · Elektrik · Titreşimler · Termokimya · Günlük.
 *
 * Veri: qm.get(id) kaydı {state, job, result, events, files}; süren işte canlı olaylar event() ile eklenir.
 * Veri yoksa sekme görünmez (örn. tek nokta hesabında iyileştirme grafiği yerine SCF grafiği çıkar).
 * Saf veri işlevleri (extract*) DOM kullanmaz; birim testleri doğrudan sınar.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const U = () => M3D.QMUnits;
  const D = () => M3D.CalcData;
  const V = () => M3D.CalcVib || (typeof require === 'function' ? require('./calc-vib.js') : null);
  const E = () => M3D.CalcElec || (typeof require === 'function' ? require('./calc-elec.js') : null);
  const PA = () => M3D.CalcPaths || (typeof require === 'function' ? require('./calc-paths.js') : null);
  const XE = () => M3D.CalcExcited || (typeof require === 'function' ? require('./calc-excited.js') : null);

  const AN = () => M3D.CalcAnharm || (typeof require === 'function' ? require('./calc-anharm.js') : null);
  const MG = () => M3D.CalcMagnetic || (typeof require === 'function' ? require('./calc-magnetic.js') : null);
  const CR = () => M3D.CalcCorr || (typeof require === 'function' ? require('./calc-corr.js') : null);
  const LY = () => M3D.CalcLayers || (typeof require === 'function' ? require('./calc-layers.js') : null);
  const PB = () => M3D.CalcPeriodic || (typeof require === 'function' ? require('./calc-periodic.js') : null);
  const CF = () => M3D.CalcConformers || (typeof require === 'function' ? require('./calc-conformers.js') : null);

  const STATUS = {
    queued: { label: 'Sırada', cls: 'wait' },
    preparing: { label: 'Hazırlanıyor', cls: 'run' },
    running: { label: 'Sürüyor', cls: 'run' },
    done: { label: 'Bitti', cls: 'good' },
    error: { label: 'Hata', cls: 'bad' },
    cancelled: { label: 'İptal edildi', cls: 'muted' },
    interrupted: { label: 'Yarıda kaldı', cls: 'warn' },
  };
  const JOB_LABEL = { vpt2: 'Anharmonik titreşim', vibronic: 'Vibronik spektrum', pbc: 'Kristal (bant yapısı, DOS)', sp: 'Tek nokta enerji', opt: 'Geometri iyileştirme', optfreq: 'İyileştirme + frekans', freq: 'Frekans', polar: 'Kutuplanabilirlik', stable: 'Kararlılık analizi', scan: 'Tarama', ts: 'Geçiş durumu', neb: 'İki uçtan geçiş durumu', irc: 'Tepkime yolu (IRC)', md: 'Moleküler dinamik', td: 'Uyarılmış durumlar', nmr: 'NMR', epr: 'EPR', conformers: 'Konformer araması', ipea: 'İyonlaşma ve elektron ilgisi', casscf: 'CASSCF / NEVPT2', composite: 'Bileşik enerji (CBS)', bsse: 'Etkileşim enerjisi (BSSE)', bs: 'Kırık simetri (J)' };
  // Önceden biçimlenmiş metinler (<pre>) sözlükle çevrilmez: dil burada seçilir
  const T = (tr, en) => (M3D.I18N && M3D.I18N.lang === 'en' ? en : tr);
  const JOB_LABEL_EN = { vpt2: 'Anharmonic vibrations', vibronic: 'Vibronic spectrum', pbc: 'Crystal (band structure, DOS)', sp: 'Single-point energy', opt: 'Geometry optimization', optfreq: 'Optimization + frequencies', freq: 'Frequencies', polar: 'Polarizability', stable: 'Stability analysis', scan: 'Scan', ts: 'Transition state', neb: 'Two-ended transition state', irc: 'Reaction path (IRC)', md: 'Molecular dynamics', td: 'Excited states', nmr: 'NMR', epr: 'EPR', conformers: 'Conformer search', ipea: 'Ionization and electron affinity', casscf: 'CASSCF / NEVPT2', composite: 'Composite energy (CBS)', bsse: 'Interaction energy (BSSE)', bs: 'Broken symmetry (J)' };
  // İçe aktarılan ve harici hesaplarda adım türleri "+" ile birleşir (ör. opt+freq)
  const STEP_LABEL = { vpt2: 'Anharmonik', vibronic: 'Vibronik', pbc: 'Kristal', sp: 'Tek nokta', opt: 'İyileştirme', freq: 'Frekans', td: 'Uyarılmış durumlar', nmr: 'NMR', epr: 'EPR', conformers: 'Konformer araması', ipea: 'İyonlaşma', casscf: 'CASSCF', composite: 'Bileşik enerji', bsse: 'Etkileşim enerjisi', bs: 'Kırık simetri', scan: 'Tarama', irc: 'Tepkime yolu', ts: 'Geçiş durumu', neb: 'Bant', md: 'Dinamik', polar: 'Kutuplanabilirlik', stable: 'Kararlılık', external: 'Harici program', cubes: 'Hacim verisi' };
  const STEP_LABEL_EN = { vpt2: 'Anharmonic', vibronic: 'Vibronic', pbc: 'Crystal', sp: 'Single point', opt: 'Optimization', freq: 'Frequencies', td: 'Excited states', nmr: 'NMR', epr: 'EPR', conformers: 'Conformer search', ipea: 'Ionization', casscf: 'CASSCF', composite: 'Composite energy', bsse: 'Interaction energy', bs: 'Broken symmetry', scan: 'Scan', irc: 'Reaction path', ts: 'Transition state', neb: 'Band', md: 'Dynamics', polar: 'Polarizability', stable: 'Stability', external: 'External program', cubes: 'Volume data' };
  const isEn = () => !!(M3D.I18N && M3D.I18N.lang === 'en');
  const PART_LABEL = {
    hess: ['ikinci türevler', 'second derivatives'], raman: ['Raman', 'Raman'], vpt2: ['anharmonik katkılar', 'anharmonic terms'], ht: ['geçiş dipolü türevleri', 'transition dipole derivatives'],
    scan: ['nokta', 'point'], irc: ['nokta', 'point'], neb: ['yineleme', 'iteration'], md: ['dinamik', 'dynamics'],
  };
  /** Süren işin tek satırlık durumu: "adım 2/2 · ikinci türevler %40". E: enerji ve SCF adımı da yazılsın. */
  function liveText(live, { E = false } = {}) {
    const l = live || {};
    const p = l.part && PART_LABEL[l.part.k] ? l.part : null;
    const at = [];
    if (l.conf) at.push(`${T(CF().STAGE[l.conf.stage] || l.conf.stage, M3D.I18N ? M3D.I18N.t(CF().STAGE[l.conf.stage] || l.conf.stage) : '')} ${l.conf.done}/${l.conf.total}`);
    else if (p) {
      const pct = p.total ? Math.floor((100 * p.done) / p.total) : 0;
      at.push(`${T(...PART_LABEL[p.k])} ${!p.total ? p.done : p.total > 1 && p.k !== 'md' ? `${p.done}/${p.total}` : T(`%${pct}`, `${pct}%`)}`);
    } else if (l.cycle) at.push(T(`döngü ${l.cycle}`, `cycle ${l.cycle}`));
    if (E && Number.isFinite(l.E)) at.push(`E = ${U().fmt(l.E, 6)} Eₕ`);
    if (l.scf && (E || !at.length)) at.push(`SCF ${l.scf}`);
    if (l.nsteps > 1) at.unshift(T(`adım ${l.step + 1}/${l.nsteps}`, `step ${l.step + 1}/${l.nsteps}`));
    return at.join(' · ');
  }
  /** İş türü etiketi; birleşik türler ("opt+freq") adım adlarından kurulur. */
  const jobLabel = (jt) => {
    if (!jt) return '';
    const en = isEn();
    const one = (en ? JOB_LABEL_EN : JOB_LABEL)[jt];
    if (one) return one;
    const L = en ? STEP_LABEL_EN : STEP_LABEL;
    return String(jt).split('+').map((x) => L[x] || x).join(' + ');
  };
  const IMPORT_KIND = {
    'external-log': 'Harici kuantum programı çıktısı', 'external-out': 'Diğer kuantum programı çıktısı', 'external-fchk': 'Biçimlendirilmiş ara dosya',
    molden: 'Orbital dosyası', wfn: 'Dalga fonksiyonu dosyası', cube: 'Hacim verisi', xyz: 'Çok çerçeveli koordinat dosyası',
  };
  const IMPORT_KIND_EN = {
    'external-log': 'External quantum chemistry program output', 'external-out': 'Other quantum chemistry program output', 'external-fchk': 'Formatted checkpoint file',
    molden: 'Orbital file', wfn: 'Wavefunction file', cube: 'Volume data', xyz: 'Multi-frame coordinate file',
  };
  /** İçe aktarılan kayıt: {kind, label, source} ya da null. */
  function importedOf(rec) {
    if (!rec || (rec.job && rec.job.external)) return null; // harici programla bu bilgisayarda çalıştırılan iş
    const r = rec.result || {};
    const s = rec.state || {};
    if (r.driver !== 'import' && !s.imported && !(rec.job && rec.job.imported)) return null;
    const im = r.imported || (rec.job && rec.job.imported) || {};
    const kind = im.kind || (typeof s.imported === 'string' ? s.imported : '');
    return { kind, label: (isEn() ? IMPORT_KIND_EN : IMPORT_KIND)[kind] || '', source: im.source || s.source || '' };
  }
  const KCAL = 627.5094740631;

  /* ---------- Saf veri işlevleri ---------- */

  /** Son adımın sonucu (çok adımlı işte en son başarılı adım). */
  function lastStep(result) {
    const steps = (result && result.steps) || [];
    for (let i = steps.length - 1; i >= 0; i--) if (steps[i] && steps[i].ok !== false) return steps[i];
    return steps[steps.length - 1] || null;
  }

  /** Belirli türdeki son adım. */
  /** Frekans ve termokimya taşıyan son adım (frekans ya da bileşik enerji). */
  const freqStep = (result) => stepOf(result, 'freq') || stepOf(result, 'composite') || stepOf(result, 'vpt2') || stepOf(result, 'vibronic');
  function stepOf(result, type) {
    const steps = (result && result.steps) || [];
    for (let i = steps.length - 1; i >= 0; i--) if (steps[i] && steps[i].type === type) return steps[i];
    return null;
  }

  /** Çözücü etiketi: "SMD · Su" ya da "IEF-PCM · ε = 20". */
  function solventText(sv) {
    if (!sv) return '';
    const S = M3D.SOLVENTS;
    const name = sv.name ? ((S && S.byKey && S.byKey[sv.name] && S.byKey[sv.name].tr) || sv.name) : '';
    return [sv.label || String(sv.model || '').toUpperCase(), name || (Number.isFinite(sv.eps) ? `ε = ${fmtS(sv.eps, 2)}` : '')].filter(Boolean).join(' · ');
  }

  /** İyileştirme döngüleri: olaylardan (canlı ya da kayıtlı); yoksa sonuçtaki enerji listesinden. */
  function extractOpt(events, result, job) {
    const syms = ((job && job.molecule && job.molecule.atoms) || []).map((a) => a[0]);
    const cyc = [];
    for (const ev of events || []) {
      if (ev.ev !== 'opt' || !Number.isFinite(ev.E)) continue;
      // Sürdürme ya da yeniden başlayan iyileştirici aynı döngü numarasını yollarsa sonuncusu geçerli
      const row = {
        cycle: Number(ev.cycle) || cyc.length + 1, E: ev.E,
        grms: num(ev.grms), gmax: num(ev.gmax), drms: num(ev.drms), dmax: num(ev.dmax), dE: num(ev.dE),
        converged: ev.converged || null,
        atoms: Array.isArray(ev.xyz) && ev.xyz.length === syms.length ? ev.xyz.map((p, k) => [syms[k], p[0], p[1], p[2]]) : null,
      };
      const at = cyc.findIndex((c) => c.cycle === row.cycle);
      if (at >= 0) cyc.splice(at, cyc.length - at, row);
      else cyc.push(row);
    }
    if (!cyc.length) {
      const st = stepOf(result, 'opt') || lastStep(result);
      const es = st && Array.isArray(st.opt_energies_Eh) ? st.opt_energies_Eh : [];
      es.forEach((E, i) => cyc.push({ cycle: i + 1, E, grms: null, gmax: null, drms: null, dmax: null, dE: null, converged: null, atoms: null }));
    }
    if (!cyc.length) return null;
    const ref = cyc[cyc.length - 1].E;
    return {
      cycles: cyc,
      x: cyc.map((c) => c.cycle),
      dEkcal: cyc.map((c) => (c.E - ref) * KCAL),
      Eh: cyc.map((c) => c.E),
      hasFrames: cyc.some((c) => c.atoms),
    };
  }

  /** SCF yinelemeleri: son hesap için |ΔE| (Eh) ve yoğunluk değişimi. */
  function extractScf(events) {
    const by = new Map();
    for (const ev of events || []) {
      if (ev.ev !== 'scf' || !Number.isFinite(ev.E)) continue;
      const k = ev.calc == null ? 0 : ev.calc;
      if (!by.has(k)) by.set(k, []);
      by.get(k).push(ev);
    }
    if (!by.size) return null;
    const keys = [...by.keys()];
    const last = by.get(keys[keys.length - 1]);
    const it = last.map((e, i) => Number(e.iter) || i + 1);
    const dE = last.map((e, i) => {
      const d = Number.isFinite(e.dE) ? e.dE : i > 0 ? e.E - last[i - 1].E : null;
      return d == null ? null : Math.abs(d);
    });
    return { calcs: keys.length, iter: it, dE, ddm: last.map((e) => (Number.isFinite(e.ddm) ? e.ddm : null)), E: last.map((e) => e.E) };
  }

  /** Son döngünün yakınsama ölçütleri: değer, eşik, karşılandı mı. Eşikler atom birimlerinde. */
  function extractCriteria(opt, convergence) {
    if (!opt || !opt.cycles.length) return null;
    const thr = D().OPT_CRITERIA[convergence || 'normal'] || D().OPT_CRITERIA.normal;
    const c = opt.cycles[opt.cycles.length - 1];
    const rows = [
      { key: 'grms', label: 'Kuvvet (rms)', value: c.grms, thr: thr.grms },
      { key: 'gmax', label: 'Kuvvet (en büyük)', value: c.gmax, thr: thr.gmax },
      { key: 'drms', label: 'Yer değiştirme (rms)', value: c.drms, thr: thr.drms },
      { key: 'dmax', label: 'Yer değiştirme (en büyük)', value: c.dmax, thr: thr.dmax },
    ];
    for (const r of rows) {
      const flag = c.converged && typeof c.converged[r.key] === 'boolean' ? c.converged[r.key] : null;
      r.ok = flag != null ? flag : r.value != null ? r.value <= r.thr : null;
    }
    if (rows.every((r) => r.value == null)) return null;
    return { cycle: c.cycle, rows, energyChange: c.dE };
  }

  /** Özet satırları: [{key, label, value, unit, kind}] — kind: energy (birim seçilebilir) | plain. */
  function extractSummary(rec) {
    const st = lastStep(rec && rec.result);
    const out = [];
    if (!st) return out;
    const e = st.energy || {};
    if (Number.isFinite(e.hof_kcal)) out.push({ key: 'hof', label: 'Oluşum ısısı (ΔHf, 298 K)', value: e.hof_kcal, unit: 'kcal/mol', kind: 'plain', digits: 3 });
    if (Number.isFinite(e.total_Eh)) out.push({ key: 'total', label: 'Toplam enerji', value: e.total_Eh, kind: 'energy' });
    if (Number.isFinite(e.scf_Eh) && Number.isFinite(e.disp_Eh) && Math.abs(e.disp_Eh) > 0) {
      out.push({ key: 'scf', label: 'Elektronik enerji (dispersiyonsuz)', value: e.scf_Eh, kind: 'energy' });
      out.push({ key: 'disp', label: 'Dispersiyon düzeltmesi', value: e.disp_Eh, kind: 'energy' });
    }
    const o = st.orbitals || {};
    if (Number.isFinite(o.homo_eV)) out.push({ key: 'homo', label: 'HOMO', value: o.homo_eV, unit: 'eV', kind: 'plain', digits: 3 });
    if (Number.isFinite(o.lumo_eV)) out.push({ key: 'lumo', label: 'LUMO', value: o.lumo_eV, unit: 'eV', kind: 'plain', digits: 3 });
    if (Number.isFinite(o.gap_eV)) out.push({ key: 'gap', label: 'HOMO–LUMO aralığı', value: o.gap_eV, unit: 'eV', kind: 'plain', digits: 3 });
    if (Array.isArray(st.dipole_D) && st.dipole_D.length === 3 && st.dipole_D.every(Number.isFinite)) {
      const [x, y, z] = st.dipole_D;
      out.push({ key: 'dipole', label: 'Dipol momenti', value: Math.hypot(x, y, z), unit: 'D', kind: 'plain', digits: 3, detail: `x ${fmtS(x, 3)} · y ${fmtS(y, 3)} · z ${fmtS(z, 3)}` });
    }
    const s2 = st.s2 != null && typeof st.s2 === 'object' ? st.s2 : st.s2 != null ? { value: st.s2 } : null;
    if (s2 && Number.isFinite(s2.value)) {
      const dev = Number.isFinite(s2.exact) ? s2.value - s2.exact : null;
      out.push({ key: 's2', label: '⟨S²⟩', value: s2.value, kind: 'plain', digits: 4, detail: Number.isFinite(s2.exact) ? `beklenen ${fmtS(s2.exact, 4)}` : null, warn: dev != null && Math.abs(dev) > 0.1 });
    }
    const stabStep = [...((rec.result && rec.result.steps) || [])].reverse().find((x) => x && x.stability);
    const stab = stabStep && E() ? E().stabilityText(stabStep.stability) : null;
    if (stab) out.push({ key: 'stab', label: 'SCF kararlılığı', value: stab.switched ? 'kararlı çözüme geçildi' : stab.ok ? 'kararlı' : 'kararsız', kind: 'text', detail: stab.msg, warn: !stab.ok });
    const pz = [...((rec.result && rec.result.steps) || [])].reverse().find((x) => x && x.polarizability && x.polarizability.alpha);
    if (pz) out.push({ key: 'alpha', label: 'Ortalama kutuplanabilirlik ⟨α⟩', value: pz.polarizability.alpha.iso_au, unit: 'au', kind: 'plain', digits: 3, detail: `${fmtS(pz.polarizability.alpha.iso_ang3, 4)} Å³` });
    const orl = pz && pz.polarizability.optrot ? E().optrotLines(pz.polarizability.optrot) : [];
    const orD = orl.find((r) => Math.abs(r.wavelength_nm - 589.3) < 1) || orl[0];
    if (orD) out.push({ key: 'optrot', label: `Optik dönme [α] (${fmtS(orD.wavelength_nm, 1)} nm)`, value: orD.specific, unit: '° cm³ dm⁻¹ g⁻¹', kind: 'plain', digits: 1 });
    if (CR()) out.push(...CR().summaryRows(rec));
    if (LY()) out.push(...LY().summaryRows(rec));
    if (PB()) out.push(...PB().summaryRows(rec));
    const fq = freqStep(rec.result);
    if (fq && fq.ok !== false && Array.isArray(fq.freqs_cm)) {
      const th = fq.thermo || null;
      const nim = Number.isFinite(fq.imaginary) ? fq.imaginary : fq.freqs_cm.filter((f) => f < 0).length;
      const im = fq.freqs_cm.filter((f) => f < 0).map((f) => `${fmtS(-f, 1)}i`);
      out.push({ key: 'imag', label: 'Sanal frekans', value: nim, kind: 'plain', digits: 0, unit: '', detail: nim ? `${im.join(', ')} cm⁻¹` : 'yok: yapı bir enerji minimumu', warn: nim > 0 });
      const real = fq.freqs_cm.filter((f) => f > 0);
      if (real.length) out.push({ key: 'lowfreq', label: 'En düşük frekans', value: Math.min(...real), unit: 'cm⁻¹', kind: 'plain', digits: 1 });
      if (th) {
        out.push({ key: 'zpe', label: 'Sıfır nokta enerjisi (ZPE)', value: th.ZPE, kind: 'energy' });
        out.push({ key: 'H', label: `Entalpi (H, ${fmtS(th.T, 2)} K)`, value: th.H, kind: 'energy' });
        out.push({ key: 'G', label: `Gibbs serbest enerjisi (G, ${fmtS(th.T, 2)} K)`, value: th.G, kind: 'energy' });
        if (th.corr && Number.isFinite(th.corr.G)) out.push({ key: 'Gcorr', label: 'G düzeltmesi (G − E₀)', value: th.corr.G, kind: 'energy' });
      }
    }
    const sv = (fq && fq.solvation) || st.solvation;
    if (sv && Number.isFinite(sv.dG_kcal)) {
      out.push({ key: 'solv', label: sv.kind === 'total' ? 'Çözme serbest enerjisi' : 'Çözme enerjisi (elektrostatik)', value: sv.dG_kcal, unit: 'kcal/mol', kind: 'plain', digits: 2, detail: solventText((fq && fq.solvent) || st.solvent) });
    }
    return out;
  }

  /** Hesap bilgileri: yöntem, iş türü, elektronlar, temel fonksiyonlar, döngüler, süre. */
  function extractInfo(rec) {
    const st = lastStep(rec && rec.result);
    const s = (rec && rec.state) || {};
    const job = (rec && rec.job) || {};
    const rows = [];
    const label = (st && st.method_label) || s.label;
    if (label) rows.push(['Yöntem', label]);
    rows.push(['İş türü', jobLabel(s.jobType) || '—']);
    const imp = importedOf(rec);
    if (imp) {
      if (imp.label) rows.push(['Biçim', imp.label]);
      if (imp.source) rows.push(['Kaynak dosya', imp.source]);
    } else if (job.external) rows.push(['Çalıştırma', 'Harici kuantum programı (bu bilgisayarda)']);
    const crystal = s.jobType === 'pbc' || !!(st && st.type === 'pbc');
    if (job.molecule) rows.push(crystal ? ['Yük', String(job.molecule.charge || 0)] : ['Yük · çokluk', `${job.molecule.charge || 0} · ${job.molecule.mult || 1}`]);
    if (s.formula) rows.push(['Formül', `${s.formula} (${s.natoms} atom)`]);
    if (st && Number.isFinite(st.nelectron)) rows.push(['Elektron sayısı', String(st.nelectron)]);
    if (st && Number.isFinite(st.nbasis)) rows.push(['Temel fonksiyon', String(st.nbasis)]);
    if (st && st.reference) rows.push(['Referans', { R: 'Kısıtlı (R)', U: 'Kısıtsız (U)', RO: 'Kısıtlı açık kabuk (RO)' }[st.reference] || st.reference]);
    if (st && Number.isFinite(st.scf_cycles)) rows.push(['SCF döngüsü', String(st.scf_cycles)]);
    const os = stepOf(rec && rec.result, 'opt');
    if (os) {
      const conv = (D().OPT_CONV.find((c) => c.key === os.convergence) || {}).label;
      rows.push(['İyileştirme', `${os.converged ? 'Yakınsadı' : 'Yakınsamadı'} · ${os.cycles} döngü${conv ? ` · ${conv.toLocaleLowerCase('tr')} ölçüt` : ''}`]);
    }
    const fq = freqStep(rec && rec.result);
    if (fq && Array.isArray(fq.freqs_cm)) {
      const th = fq.thermo || {};
      const hs = { analytic: 'analitik Hessian', numeric: 'sayısal Hessian' }[fq.hessian] || '';
      rows.push(['Frekans', [`${fq.freqs_cm.length} mod`, hs, th.point_group ? `nokta grubu ${th.point_group} (σ = ${th.sym_number})` : '', fq.raman_activity ? 'Raman' : '', fq.vcd_rot ? 'VCD' : '', fq.roa_invariants ? 'ROA' : ''].filter(Boolean).join(' · ')]);
      const o = fq.thermo_options || {};
      const tp = [`T = ${fmtS(th.T ?? o.temperature, 2)} K`, `P = ${fmtS(th.P_atm ?? o.pressure_atm, 4)} atm`];
      if (o.qrrho) tp.push(`yarı-RRHO (${fmtS(o.freq0, 0)} cm⁻¹)`);
      if (o.freq_scale && o.freq_scale !== 1) tp.push(`ölçek ${fmtS(o.freq_scale, 4)}`);
      rows.push(['Termokimya', tp.join(' · ')]);
      if (fq.isotopes && Object.keys(fq.isotopes).length) rows.push(['İzotoplar', Object.entries(fq.isotopes).map(([k, v]) => `${Number(k) + 1}:${v}`).join(', ')]);
    }
    const sv = (fq && fq.solvent) || (st && st.solvent);
    if (!crystal) rows.push(['Ortam', sv ? solventText(sv) : 'Gaz fazı']);
    const t0 = s.startedAt ? Date.parse(s.startedAt) : NaN;
    const t1 = s.finishedAt ? Date.parse(s.finishedAt) : NaN;
    if (Number.isFinite(t0) && Number.isFinite(t1)) rows.push(['Süre', U().duration((t1 - t0) / 1000)]);
    else if (rec && rec.result && Number.isFinite(rec.result.timing_s)) rows.push(['Süre', U().duration(rec.result.timing_s)]);
    if (job.resources) rows.push(['Kaynak', `${job.resources.threads} iş parçacığı · ${U().fmt(job.resources.memMB / 1024, 1)} GB bellek`]);
    if (s.createdAt) rows.push([imp ? 'İçe aktarıldı' : 'Gönderildi', fmtDate(s.createdAt) + (s.createdBy ? ` · ${s.createdBy}` : '')]);
    const notes = imp && rec.result && rec.result.imported && Array.isArray(rec.result.imported.notes) ? rec.result.imported.notes : [];
    for (const n of notes.slice(0, 10)) rows.push(['Not', String(n)]);
    if (s.resumedFrom) rows.push(['Sürdürülen hesap', s.resumedFrom]);
    return rows;
  }

  /** Uyarılar: sürücünün warn olayları (aynı kod bir kez). */
  function extractWarnings(events) {
    const seen = new Set();
    const out = [];
    for (const ev of events || []) {
      if (ev.ev !== 'warn' || !ev.msg) continue;
      const k = `${ev.code}|${ev.msg}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({ code: ev.code || '', msg: ev.msg, detail: ev.detail || '' });
    }
    return out;
  }

  /** Hata kartı: kod, başlık, ileti, öneriler. */
  function extractError(rec) {
    const s = (rec && rec.state) || {};
    if (s.status !== 'error' && s.status !== 'interrupted') return null;
    const err = s.error || {};
    let evErr = null;
    for (const ev of (rec && rec.events) || []) if (ev.ev === 'error') evErr = ev;
    const code = err.code || (evErr && evErr.code) || (s.status === 'interrupted' ? 'E_INTERRUPTED' : 'E_INTERNAL');
    const info = D().ERRORS[code] || (code === 'E_INTERRUPTED'
      ? { title: 'Hesap yarıda kaldı', fix: ['Uygulama hesap sürerken kapandı. "Sürdür" ile son geometriden devam edebilirsiniz.'] }
      : D().ERRORS.E_INTERNAL);
    const msg = err.msg || (evErr && evErr.msg) || '';
    const hint = err.hint || (evErr && evErr.hint) || '';
    return { code, title: info.title, msg: msg && msg !== info.title ? msg : '', hint, fix: info.fix || [], detail: err.detail || (evErr && evErr.detail) || '' };
  }

  /** Sürdürülebilir mi: bitmemiş ve iyileştirme ise son geometriden. */
  function canResume(rec) {
    const s = (rec && rec.state) || {};
    if (!['error', 'cancelled', 'interrupted'].includes(s.status)) return false;
    const code = s.error && s.error.code;
    if (['E_INPUT', 'E_UNSUP', 'E_BASIS', 'E_MULT'].includes(code)) return false;
    return true;
  }

  /** Son geometri: sonuçtan, yoksa son iyileştirme olayından. */
  function finalAtoms(rec) {
    const st = lastStep(rec && rec.result);
    if (st && Array.isArray(st.atoms) && st.atoms.length) return st.atoms;
    const opt = extractOpt(rec && rec.events, null, rec && rec.job);
    if (opt) for (let i = opt.cycles.length - 1; i >= 0; i--) if (opt.cycles[i].atoms) return opt.cycles[i].atoms;
    return null;
  }

  function toXYZ(atoms, comment = '') {
    const lines = [String(atoms.length), comment.replace(/\s+/g, ' ').slice(0, 200)];
    for (const a of atoms) lines.push(`${a[0].padEnd(2)} ${a[1].toFixed(6).padStart(12)} ${a[2].toFixed(6).padStart(12)} ${a[3].toFixed(6).padStart(12)}`);
    return lines.join('\n') + '\n';
  }

  function num(v) { return Number.isFinite(v) ? v : null; }
  function fmtS(v, d) { return U().fmt(v, d); }
  function fmtDate(iso) {
    try {
      const loc = (M3D.I18N && M3D.I18N.locale) || 'tr-TR';
      return new Date(iso).toLocaleString(loc, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch { return String(iso || ''); }
  }

  /* ---------- Panel ---------- */
  function create(el, ctx = {}) {
    const doc = el.ownerDocument;
    const h = (tag, attrs = {}, ...kids) => {
      const n = doc.createElement(tag);
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'class') n.className = v;
        else if (k === 'text') n.textContent = v;
        else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
        else n.setAttribute(k, v === true ? '' : v);
      }
      for (const c of kids.flat()) if (c != null && c !== false) n.append(c.nodeType ? c : doc.createTextNode(String(c)));
      return n;
    };

    // "Tabloya kaydet": CSV düğmesinin çıktısı istenirse dosya yerine tablo sayfasına gider
    let grab = null;
    const saveFile = ctx.saveOutput;
    if (saveFile) ctx.saveOutput = (data, name, kind) => { if (grab && /\.csv$/i.test(name)) { const g = grab; grab = null; return g(data, name); } return saveFile(data, name, kind); };

    let rec = null;
    let tab = 'summary';
    let unit = ctx.unit || 'kcal/mol';
    let optPlot = null;
    let scfPlot = null;
    let frame = null; // seçili iyileştirme döngüsü (dizin)
    let critEl = null;
    let optData = null;
    let logTimer = null;
    let logText = '';
    let finder = null; // günlük arama çubuğu
    const logFind = { q: '', i: 0 };
    let pending = false;

    const head = h('div', { class: 'calc-res-head' });
    const tabs = h('div', { class: 'calc-tabs', role: 'tablist', 'aria-label': 'Sonuç bölümleri' });
    const body = h('div', { class: 'calc-res-body' });
    const empty = h('div', { class: 'calc-empty' },
      h('p', { text: 'Henüz seçili bir hesap yok.' }),
      h('p', { class: 'muted', text: 'Soldan yöntemi seçip Başlat\'a basın ya da alttaki listeden bir hesabı açın.' }));
    el.append(head, tabs, body);
    body.append(empty);

    const TABS = [
      { key: 'summary', label: 'Özet' },
      { key: 'steps', label: 'Adımlar' },
      { key: 'orb', label: 'Orbitaller' },
      { key: 'surf', label: 'Yüzeyler' },
      { key: 'charges', label: 'Yükler ve bağlar' },
      { key: 'elec', label: 'Elektrik' },
      { key: 'pbc', label: 'Bantlar' },
      { key: 'layers', label: 'Katmanlar' },
      { key: 'corr', label: 'Korelasyon' },
      { key: 'path', label: 'Yol' },
      { key: 'td', label: 'Uyarılmış durumlar' },
      { key: 'mag', label: 'NMR ve EPR' },
      { key: 'conf', label: 'Konformerler' },
      { key: 'anharm', label: 'Anharmonik' },
      { key: 'vibronic', label: 'Vibronik' },
      { key: 'vib', label: 'Titreşimler' },
      { key: 'thermo', label: 'Termokimya' },
      { key: 'log', label: 'Günlük' },
    ];
    // Titreşim ve termokimya sekmelerinin durumu hesap başına saklanır (seçili mod, spektrum ayarları, T/P…)
    const tabState = new Map();
    let extraPlots = [];
    let fdCache = null;
    let edCache = null;

    function hasSteps() {
      return !!(rec && (extractOpt(rec.events, rec.result, rec.job) || extractScf(rec.events)));
    }
    function freqData() {
      if (!rec || !rec.result || !V()) return null;
      const id = rec.state && rec.state.id;
      if (fdCache && fdCache.id === id && fdCache.result === rec.result) return fdCache.fd;
      const fd = V().extractFreq(rec);
      fdCache = { id, result: rec.result, fd };
      return fd;
    }
    function elecData() {
      if (!rec || !rec.result || !E()) return null;
      const id = rec.state && rec.state.id;
      if (edCache && edCache.id === id && edCache.result === rec.result) return edCache.ed;
      const ed = E().extractElec(rec);
      edCache = { id, result: rec.result, ed };
      return ed;
    }
    function available(t) {
      if (t.key === 'steps') return hasSteps();
      if (t.key === 'orb') { const ed = elecData(); return !!(ed && ed.hasOrbitals); }
      if (t.key === 'surf') { const ed = elecData(); return !!(ed && ed.abinit && (ed.wavefunction || ed.cubes.length)); }
      if (t.key === 'charges') { const ed = elecData(); return !!(ed && ed.hasCharges); }
      if (t.key === 'elec') { const ed = elecData(); return !!(ed && ed.hasElectric); }
      if (t.key === 'vib' || t.key === 'thermo') return !!freqData();
      if (t.key === 'path') return !!pathData();
      if (t.key === 'td') return !!tdData();
      if (t.key === 'mag') return !!magData();
      if (t.key === 'anharm') return !!(rec && AN() && AN().extractAnharm(rec));
      if (t.key === 'vibronic') return !!(rec && AN() && AN().extractVibronic(rec));
      if (t.key === 'conf') return !!confData();
      if (t.key === 'corr') return !!corrData();
      if (t.key === 'pbc') return !!(rec && PB() && PB().extract(rec));
      if (t.key === 'layers') return !!(rec && LY() && LY().extract(rec));
      return true;
    }

    let crCache = null;
    function corrData() {
      if (!rec || !rec.result || !CR()) return null;
      if (crCache && crCache.result === rec.result) return crCache.xd;
      crCache = { result: rec.result, xd: CR().extract(rec) };
      return crCache.xd;
    }

    let cfCache = null;
    function confData() {
      if (!rec || !rec.result || !CF()) return null;
      if (cfCache && cfCache.result === rec.result) return cfCache.xd;
      cfCache = { result: rec.result, xd: CF().extract(rec) };
      return cfCache.xd;
    }
    let mgCache = null;
    function magData() {
      if (!rec || !rec.result || !MG()) return null;
      if (mgCache && mgCache.result === rec.result) return mgCache.xd;
      mgCache = { result: rec.result, xd: MG().extract(rec) };
      return mgCache.xd;
    }
    let tdCache = null;
    function tdData() {
      if (!rec || !XE()) return null;
      const key = `${rec.state && rec.state.id}|${(rec.events || []).length}|${rec.result ? 1 : 0}`;
      if (tdCache && tdCache.key === key && tdCache.result === rec.result) return tdCache.xd;
      const xd = XE().extract(rec);
      tdCache = { key, result: rec.result, xd };
      return xd;
    }
    let pdCache = null;
    function pathData() {
      if (!rec || !PA()) return null;
      const key = `${rec.state && rec.state.id}|${(rec.events || []).length}|${rec.result ? 1 : 0}`;
      if (pdCache && pdCache.key === key && pdCache.result === rec.result) return pdCache.pd;
      const pd = PA().extractPath(rec);
      pdCache = { key, result: rec.result, pd };
      return pd;
    }
    const tabLabel = (t) => (t.key === 'path' && pathData() ? PA().PATH_LABEL[pathData().kind] : t.key === 'corr' && corrData() ? CR().TAB_LABEL[corrData().kind] : t.label);

    function renderTabs() {
      tabs.textContent = '';
      if (!rec) return;
      const avail = TABS.filter(available);
      if (!avail.some((t) => t.key === tab)) tab = 'summary';
      for (const t of avail) {
        const b = h('button', {
          type: 'button', role: 'tab', id: `calc-tab-${t.key}`, 'aria-selected': String(t.key === tab), 'aria-controls': 'calc-res-body',
          tabindex: t.key === tab ? '0' : '-1', class: t.key === tab ? 'on' : '', text: tabLabel(t),
          onclick: () => { tab = t.key; render(); },
        });
        b.dataset.tab = t.key;
        tabs.append(b);
      }
      body.id = 'calc-res-body';
      body.setAttribute('role', 'tabpanel');
      body.setAttribute('aria-labelledby', `calc-tab-${tab}`);
    }
    tabs.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const bs = [...tabs.querySelectorAll('[role=tab]')];
      const i = bs.findIndex((b) => b.dataset.tab === tab);
      const j = (i + (e.key === 'ArrowRight' ? 1 : -1) + bs.length) % bs.length;
      tab = bs[j].dataset.tab;
      render();
      const nb = tabs.querySelector(`[data-tab="${tab}"]`);
      if (nb) nb.focus();
    });

    function renderHead() {
      head.textContent = '';
      if (!rec) return;
      const s = rec.state || {};
      const st = STATUS[s.status] || { label: s.status, cls: 'muted' };
      const badge = h('span', { class: `calc-badge ${st.cls}`, text: st.label });
      const imp = importedOf(rec);
      const title = h('div', { class: 'calc-res-title' }, h('b', { text: s.title || s.formula || 'Hesap' }), badge,
        imp ? h('span', { class: 'calc-badge info calc-imp-badge', text: 'İçe aktarıldı', title: imp.source ? T(`Kaynak dosya: ${imp.source}`, `Source file: ${imp.source}`) : null }) : null,
        rec.job && rec.job.external ? h('span', { class: 'calc-badge info calc-imp-badge', text: 'Harici program' }) : null);
      const sub = h('div', { class: 'calc-res-sub muted', text: [s.label, jobLabel(s.jobType)].filter(Boolean).join(' · ') });
      head.append(title, sub);
      if (imp && imp.source) head.append(h('div', { class: 'calc-res-src muted', text: `${imp.label || T('Kaynak', 'Source')}: ${imp.source}` }));
      if (s.status === 'running' || s.status === 'preparing') {
        head.append(h('div', { class: 'calc-live', role: 'status', 'aria-live': 'polite', text: liveText(s.live, { E: true }) || 'Hesap sürüyor…' }));
      }
      if (s.status === 'queued') head.append(h('div', { class: 'calc-live muted', text: s.queuePos > 0 ? `Sırada ${s.queuePos + 1}. iş` : 'Sırada; birazdan başlar' }));
      const act = h('div', { class: 'calc-res-actions' });
      const btn = (label, kind, attrs = {}) => h('button', { type: 'button', class: `btn ${attrs.primary ? 'primary' : 'ghost'} small`, title: attrs.title, text: label, onclick: () => ctx.onAction && ctx.onAction(kind, rec) });
      if (['queued', 'preparing', 'running'].includes(s.status)) act.append(btn('İptal', 'cancel', { title: 'Hesabı durdur (dosyalar korunur)' }));
      if (s.status === 'done' && finalAtoms(rec)) {
        act.append(btn('Sahneye al', 'scene', { primary: true, title: 'Bu geometriyi ana 3B sahneye yeni model olarak yükle' }));
      }
      if (s.status === 'done') act.append(btn('Projeye kaydet', 'project', { title: 'Hesap özetini açık projeye ekle' }));
      if (s.status === 'done') act.append(btn('Hesap raporu', 'fullReport', { title: 'Kapak, yöntem, sonuçlar, grafikler, kaynakça ve imza alanıyla tam rapor belgesi oluştur' }));
      if (s.status === 'done') act.append(btn('Rapora ekle', 'report', { title: 'Hesap özetini rapora blok olarak ekle' }));
      if (canResume(rec) && !imp) act.append(btn('Sürdür', 'resume', { title: rec.job && rec.job.external ? 'Aynı girdiyle harici programı yeniden çalıştır' : 'Son geometriden yeni bir hesap olarak devam et' }));
      if (s.status === 'done' || (imp && finalAtoms(rec))) act.append(btn('Dışa aktar…', 'export', { title: 'Geometri, harici program girdisi, orbital, ara dosya ya da hacim verisi olarak kaydet' }));
      act.append(btn('Kurulumu yükle', 'setup', { title: 'Bu hesabın ayarlarını soldaki kuruluma yükle' }));
      if (ctx.desktop) act.append(btn('Klasörü aç', 'folder', { title: 'Hesap dosyalarının klasörünü aç' }));
      head.append(act);
    }

    function energyCell(v) {
      return U().fmt(U().fromEh(v, unit), unit === 'Eh' ? 8 : unit === 'cm⁻¹' ? 1 : 4);
    }

    function renderSummary() {
      const box = h('div', { class: 'calc-summary' });
      const er = extractError(rec);
      if (er) {
        const card = h('div', { class: 'calc-error', role: 'alert' },
          h('b', { text: er.title }),
          er.msg ? h('p', { text: er.msg }) : null,
          er.hint ? h('p', { class: 'muted', text: er.hint }) : null,
          er.fix.length ? h('ul', {}, er.fix.map((f) => h('li', { text: f }))) : null,
          h('span', { class: 'calc-code muted', text: er.code }));
        box.append(card);
      }
      if (rec.state && rec.state.status === 'cancelled') box.append(h('p', { class: 'muted', text: 'Hesap iptal edildi. Dosyaları Günlük sekmesinde duruyor.' }));
      const rows = extractSummary(rec);
      const im = rows.find((r) => r.key === 'imag');
      if (im && im.value > 0) {
        box.append(h('div', { class: 'calc-imag', role: 'alert' },
          h('b', { text: im.value > 1 ? `${im.value} sanal frekans` : '1 sanal frekans' }),
          h('p', { text: `${im.detail}. Yapı bir minimum değil; ayrıntı ve düzeltme için Titreşimler sekmesine bakın.` }),
          h('button', { type: 'button', class: 'btn ghost small', text: 'Titreşimlere git', onclick: () => { tab = 'vib'; render(); } })));
      }
      const xdS = tdData();
      if (xdS && xdS.done && XE().summaryLine(xdS)) {
        box.append(h('p', { class: 'calc-note calc-td-sum' }, h('b', { text: 'Uyarılmış durumlar: ' }), XE().summaryLine(xdS), ' ',
          h('button', { type: 'button', class: 'btn ghost small', text: 'Spektruma git', onclick: () => { tab = 'td'; render(); } })));
      }
      const xc = confData();
      if (xc) {
        box.append(h('p', { class: 'calc-note calc-td-sum' }, h('b', { text: 'Konformerler: ' }), CF().summaryLine(xc, unit), ' ',
          h('button', { type: 'button', class: 'btn ghost small', text: 'Konformerlere git', onclick: () => { tab = 'conf'; render(); } })));
      }
      const xr = corrData();
      if (xr) {
        box.append(h('p', { class: 'calc-note calc-td-sum' }, h('b', { text: `${CR().TAB_LABEL[xr.kind]}: ` }), CR().summaryLine(xr, unit), ' ',
          h('button', { type: 'button', class: 'btn ghost small', text: 'Ayrıntılara git', onclick: () => { tab = 'corr'; render(); } })));
      }
      const xb = PB() && PB().extract(rec);
      if (xb) {
        box.append(h('p', { class: 'calc-note calc-td-sum' }, h('b', { text: 'Elektronik yapı: ' }), h('span', { text: PB().summaryLine(xb) }), ' ',
          h('button', { type: 'button', class: 'btn ghost small', text: 'Bantlara git', onclick: () => { tab = 'pbc'; render(); } })));
      }
      const an = AN() && AN().summaryLine(rec);
      if (an) {
        const which = AN().extractAnharm(rec) ? 'anharm' : 'vibronic';
        box.append(h('p', { class: 'calc-note calc-td-sum' }, h('b', { text: which === 'anharm' ? 'Anharmonik titreşim: ' : 'Vibronik spektrum: ' }), an, ' ',
          h('button', { type: 'button', class: 'btn ghost small', text: 'Ayrıntılara git', onclick: () => { tab = which; render(); } })));
      }
      const xm = magData();
      if (xm) {
        box.append(h('p', { class: 'calc-note calc-td-sum' }, h('b', { text: xm.kind === 'nmr' ? 'NMR: ' : 'EPR: ' }), MG().summaryLine(xm), ' ',
          h('button', { type: 'button', class: 'btn ghost small', text: 'Spektruma git', onclick: () => { tab = 'mag'; render(); } })));
      }
      if (rows.length) {
        const unitSel = h('select', { class: 'table-select', 'aria-label': 'Enerji birimi', onchange: (e) => { unit = e.target.value; if (ctx.onUnit) ctx.onUnit(unit); render(); } },
          U().UNITS.map((u) => h('option', { value: u, selected: u === unit, text: u === 'Eh' ? 'Eₕ (Hartree)' : u })));
        const t = h('table', { class: 'calc-table' });
        const tb = h('tbody');
        for (const r of rows) {
          const val = r.kind === 'energy' ? energyCell(r.value) : r.kind === 'text' ? String(r.value) : U().fmt(r.value, r.digits ?? 4);
          const u = r.kind === 'energy' ? (unit === 'Eh' ? 'Eₕ' : unit) : r.unit || '';
          tb.append(h('tr', { 'data-key': r.key, class: r.warn ? 'warn' : null }, h('th', { text: r.label }), h('td', { class: 'num' }, val, ' ', h('span', { class: 'unit', text: u }), r.detail ? h('div', { class: 'calc-detail muted', text: r.detail }) : null)));
        }
        t.append(tb);
        t.dataset.noTable = '';
        box.append(h('div', { class: 'calc-sec-head' }, h('h4', { text: 'Sonuçlar' }), h('span', { class: 'calc-sec-tools' },
          ctx.table ? h('button', { type: 'button', class: 'btn ghost small', id: 'calc-to-table', text: 'Tabloya kaydet', title: 'Bu hesabın bütün özet değerlerini “Kaydedilen veriler” sayfasına satır olarak ekler', onclick: () => ctx.table.job(rec) }) : null,
          h('label', { class: 'calc-unit' }, 'Birim ', unitSel))), t);
        if (rows.some((r) => r.key === 'total') && rows.some((r) => r.key === 'hof')) {
          box.append(h('p', { class: 'calc-note muted', text: 'Yarı-ampirik yöntemlerde toplam enerji oluşum ısısından türetilir; başka yöntemlerin enerjileriyle karşılaştırılamaz.' }));
        } else if (rows.some((r) => r.key === 'total') && /^GFN/.test((rec.state && rec.state.label) || '')) {
          box.append(h('p', { class: 'calc-note muted', text: 'GFN enerjileri yalnızca aynı yöntemle hesaplanmış enerjilerle karşılaştırılmalıdır.' }));
        }
      }
      const warns = extractWarnings(rec.events);
      if (warns.length) {
        box.append(h('h4', { text: 'Uyarılar' }), h('ul', { class: 'calc-warns' }, warns.map((w) => h('li', { title: w.detail || null, text: w.msg }))));
      }
      const info = extractInfo(rec);
      const it = h('table', { class: 'calc-table calc-info' }, h('tbody', {}, info.map(([k, v]) => h('tr', {}, h('th', { text: k }), h('td', { text: v })))));
      box.append(h('h4', { text: 'Hesap bilgileri' }), it);
      if (rec.result && rec.result.engine && rec.result.engine.pack) {
        box.append(h('p', { class: 'calc-note muted', text: `Hesap motoru paketi ${rec.result.engine.pack.packVersion || '?'} · uygulama ${rec.job && rec.job.app ? rec.job.app : ''}`.trim() }));
      }
      return box;
    }

    function renderSteps() {
      const box = h('div', { class: 'calc-steps' });
      const opt = extractOpt(rec.events, rec.result, rec.job);
      if (optPlot) { optPlot.destroy(); optPlot = null; }
      if (scfPlot) { scfPlot.destroy(); scfPlot = null; }
      if (opt) {
        box.append(h('div', { class: 'calc-sec-head' }, h('h4', { text: 'İyileştirme' }), h('span', { class: 'muted', text: `${opt.cycles.length} döngü` })));
        const holder = h('div', { class: 'calc-plot' });
        box.append(holder);
        const sel = frame != null && frame < opt.cycles.length ? frame : opt.cycles.length - 1;
        optPlot = M3D.Plot.create(holder, {
          xLabel: 'Döngü', yLabel: 'ΔE (kcal/mol)', integerX: true,
          series: [{ name: 'Enerji', x: opt.x, y: opt.dEkcal }],
          highlight: { s: 0, i: sel },
          ariaLabel: 'İyileştirme boyunca enerji (son geometriye göre, kcal/mol)',
          tipY: (v, i) => `ΔE ${U().fmt(v, 3)} kcal/mol · E ${U().fmt(opt.Eh[i], 8)} Eₕ`,
          onPick: (_s, i) => { frame = i; showFrame(opt, i); renderCriteria(crit, opt, i); },
        });
        const crit = h('div', { class: 'calc-crit' });
        box.append(crit);
        renderCriteria(crit, opt, sel);
        critEl = crit;
        optData = opt;
        if (opt.hasFrames) {
          box.append(h('p', { class: 'calc-note muted', text: 'Grafikte bir noktaya tıklayın (ya da ←/→): o döngünün geometrisi görüntüleyicide gösterilir.' }));
        }
        box.append(exportRow(() => optPlot, 'iyilestirme'));
        const pickCycle = (i) => { frame = i; optPlot.setHighlight(0, i); showFrame(opt, i); renderCriteria(crit, opt, i); };
        if (opt.cycles.length > 1 && opt.cycles.some((c) => c.grms != null)) {
          const gh = h('div', { class: 'calc-plot small calc-grad-plot' });
          box.append(h('h4', { text: 'Gradyan' }), gh);
          const col = (k) => opt.cycles.map((c) => (c[k] == null ? NaN : c[k]));
          const gp = M3D.Plot.create(gh, {
            xLabel: 'Döngü', yLabel: 'Gradyan (Eₕ/Bohr)', yLog: true, integerX: true, ariaLabel: 'İyileştirme boyunca gradyan (logaritmik)',
            series: [{ name: 'rms', x: opt.x, y: col('grms') }, { name: 'en büyük', x: opt.x, y: col('gmax') }], onPick: (_s, i) => pickCycle(i),
          });
          extraPlots.push(gp);
          box.append(exportRow(() => gp, 'iyilestirme-gradyan'));
        }
        box.append(convergePanel(opt, pickCycle));
        if (opt.hasFrames && opt.cycles.length > 1 && M3D.CalcTrack) {
          const id = rec.state.id;
          if (!tabState.has(id)) tabState.set(id, {});
          M3D.CalcTrack.card(box, { h, st: tabState.get(id), addPlot: (p) => { if (!extraPlots.includes(p)) extraPlots.push(p); }, saveOutput: ctx.saveOutput, selection: ctx.selection || null }, {
            x: opt.x, xLabel: 'Döngü', integerX: true, base: 'iyilestirme', symbols: rec.job.molecule.atoms.map((a) => a[0]), frames: async () => opt.cycles.map((c) => c.atoms), onPick: pickCycle, sel: () => frame,
          });
        }
      }
      const scf = extractScf(rec.events);
      if (scf && (!opt || scf.iter.length > 1)) {
        box.append(h('div', { class: 'calc-sec-head' }, h('h4', { text: 'SCF yakınsaması' }), h('span', { class: 'muted', text: scf.calcs > 1 ? `son hesap · ${scf.iter.length} yineleme` : `${scf.iter.length} yineleme` })));
        const holder = h('div', { class: 'calc-plot small' });
        box.append(holder);
        scfPlot = M3D.Plot.create(holder, {
          xLabel: 'Yineleme', yLabel: '|ΔE| (Eₕ)', yLog: true, integerX: true,
          series: [{ name: '|ΔE|', x: scf.iter, y: scf.dE }],
          ariaLabel: 'SCF yinelemelerinde enerji değişimi (logaritmik)',
        });
        box.append(scfPanel());
      }
      return box;
    }

    /** İyileştirmede her ölçütün eşiğe oranı, hedefe uzaklık ve tanı. */
    function convergePanel(opt, pickCycle) {
      const box = h('div', { class: 'calc-conv' });
      const G = M3D.Converge;
      if (!G) return box;
      const s = G.series(opt.cycles, thrOf());
      if (!s.rows.some((r) => r.worst != null)) return box;
      const live = ['running', 'preparing'].includes(rec.state.status);
      const d = G.diagnose(opt.cycles, thrOf(), { maxcycles: maxCyclesOf(), running: live });
      box.append(h('div', { class: 'calc-sec-head' }, h('h4', { text: 'Yakınsama panosu' }),
        h('span', { class: `conv-state ${d.state}`, text: d.title })));
      const ph = h('div', { class: 'calc-plot small' });
      box.append(ph);
      const one = s.x.map(() => 1);
      const p = M3D.Plot.create(ph, {
        xLabel: 'Döngü', yLabel: 'ölçüt ÷ eşik', yLog: true, integerX: true,
        ariaLabel: 'Her yakınsama ölçütünün eşiğine oranı (logaritmik); 1 çizgisinin altı karşılandı demektir',
        series: [
          { name: 'Kuvvet (rms)', x: s.x, y: s.grms }, { name: 'Kuvvet (en büyük)', x: s.x, y: s.gmax },
          { name: 'Yer değiştirme (rms)', x: s.x, y: s.drms }, { name: 'Yer değiştirme (en büyük)', x: s.x, y: s.dmax },
          { name: 'Eşik', x: s.x, y: one, color: '#64748b', dash: [6, 4], markers: false, pickable: false },
        ],
        onPick: (_s, i) => pickCycle(i),
      });
      extraPlots.push(p);
      const dh = h('div', { class: 'calc-plot small' });
      box.append(dh);
      const dp = M3D.Plot.create(dh, {
        xLabel: 'Döngü', yLabel: 'hedefe uzaklık (basamak)', integerX: true,
        ariaLabel: 'Eşiği aşan ölçütlerin kaç basamak uzakta olduğu; sıfır yakınsama demektir',
        series: [{ name: 'Hedefe uzaklık', x: s.x, y: s.distance }],
        onPick: (_s, i) => pickCycle(i),
      });
      extraPlots.push(dp);
      box.append(adviceBox(d, 'iyileştirme'));
      box.append(exportRow(() => p, 'yakinsama'));
      return box;
    }

    /** SCF: geometri başına yineleme sayısı ve yakınsama tanısı. */
    function scfPanel() {
      const box = h('div', { class: 'calc-conv' });
      const G = M3D.Converge;
      if (!G) return box;
      const runs = G.scfRuns(rec.events);
      if (!runs.length) return box;
      const thr = SCF_THR[scfConvOf()] || SCF_THR.normal;
      const st = G.scfStats(runs[runs.length - 1], thr);
      if (runs.length > 2) {
        const ph = h('div', { class: 'calc-plot small' });
        box.append(h('h4', { text: 'Geometri başına SCF döngüsü' }), ph);
        const p = M3D.Plot.create(ph, {
          xLabel: 'Hesap', yLabel: 'SCF yinelemesi', integerX: true, ariaLabel: 'Her geometri adımında kaç SCF yinelemesi gerektiği',
          series: [{ name: 'Yineleme', x: runs.map((r, i) => i + 1), y: runs.map((r) => r.iters) }],
        });
        extraPlots.push(p);
        const n = runs.map((r) => r.iters);
        box.append(h('p', { class: 'calc-note muted', text: `Ortalama ${U().fmt(n.reduce((a, b) => a + b, 0) / n.length, 1)} yineleme · en çok ${Math.max(...n)} · toplam ${n.reduce((a, b) => a + b, 0)}` }));
      }
      if (st) {
        const txt = st.oscillating ? 'Son SCF salınıyor: yoğunluk bir ileri bir geri gidiyor.'
          : st.stalled ? 'Son SCF yavaş yakınsıyor; yineleme başına kazanç küçük.'
            : `Son SCF düzenli yakınsıyor (yineleme başına ${U().fmt(-st.rate, 2)} basamak).`;
        box.append(adviceBox({ state: st.oscillating ? 'oscillating' : st.stalled ? 'stalled' : 'converging', title: st.oscillating ? 'Salınıyor' : st.stalled ? 'Yavaş' : 'Düzenli', msg: txt, advice: st.advice }, 'SCF'));
      }
      return box;
    }

    /** Tanı yazısı ve kuruluma uygulanabilen öneriler. */
    function adviceBox(d, what) {
      const box = h('div', { class: `calc-advice ${d.state}` });
      box.append(h('p', {}, h('b', { text: `${what === 'SCF' ? 'SCF' : 'İyileştirme'}: ${d.title}. ` }), h('span', { text: d.msg })));
      if (d.advice && d.advice.length) {
        box.append(h('div', { class: 'calc-advice-row' },
          h('span', { class: 'muted', text: 'Kuruluma uygula:' }),
          d.advice.map((a) => h('button', {
            type: 'button', class: 'btn ghost small', 'data-advice': a.key, title: a.why, text: a.label,
            onclick: () => ctx.onAction && ctx.onAction('advice', rec, a),
          }))));
      }
      return box;
    }

    const SCF_THR = { loose: 1e-6, normal: 1e-8, tight: 1e-10, verytight: 1e-11 };
    const optStep = () => (rec.job && rec.job.steps ? rec.job.steps.find((x) => x.type === 'opt' || x.type === 'ts') : null);
    const thrOf = () => D().OPT_CRITERIA[convOf()] || D().OPT_CRITERIA.normal;
    function convOf() {
      const s = optStep();
      return (s && s.options && s.options.convergence) || 'normal';
    }
    function maxCyclesOf() {
      const s = optStep();
      return (s && s.options && Number(s.options.maxcycles)) || 200;
    }
    function scfConvOf() {
      const s = (rec.job && rec.job.steps && rec.job.steps[0]) || null;
      return (s && s.level && s.level.scf && s.level.scf.conv) || 'normal';
    }

    function renderCriteria(holder, opt, i) {
      holder.textContent = '';
      const sub = { ...opt, cycles: opt.cycles.slice(0, i + 1) };
      const c = extractCriteria(sub, convOf());
      if (!c) return;
      const t = h('table', { class: 'calc-table calc-crit-table' },
        h('thead', {}, h('tr', {}, h('th', { text: `Döngü ${c.cycle}` }), h('th', { class: 'num', text: 'Değer' }), h('th', { class: 'num', text: 'Eşik' }), h('th', { text: '' }))),
        h('tbody', {}, c.rows.map((r) => h('tr', {},
          h('th', { text: r.label }),
          h('td', { class: 'num', text: U().sci(r.value, 2) }),
          h('td', { class: 'num muted', text: U().sci(r.thr, 1) }),
          h('td', { class: r.ok ? 'ok' : r.ok === false ? 'no' : 'muted', 'aria-label': r.ok ? 'karşılandı' : r.ok === false ? 'karşılanmadı' : 'bilinmiyor', text: r.ok ? '✓' : r.ok === false ? '✗' : '–' })))));
      holder.append(t, h('p', { class: 'calc-note muted', text: 'Kuvvetler Eₕ/Bohr, yer değiştirmeler Bohr cinsinden.' }));
    }

    function showFrame(opt, i) {
      const c = opt.cycles[i];
      if (c && c.atoms && ctx.onFrame) ctx.onFrame(c.atoms, `Döngü ${c.cycle} · ΔE ${U().fmt(opt.dEkcal[i], 3)} kcal/mol`);
    }

    function exportRow(getPlot, base) {
      const save = async (kind) => {
        const p = getPlot();
        if (!p || !ctx.saveOutput) return;
        if (kind === 'png') await ctx.saveOutput(p.toPNG(2), `${base}.png`, 'dataurl');
        if (kind === 'svg') await ctx.saveOutput(p.toSVG(), `${base}.svg`, 'text');
        if (kind === 'csv') await ctx.saveOutput(p.toCSV(), `${base}.csv`, 'text');
      };
      return h('div', { class: 'calc-export' },
        h('span', { class: 'muted', text: 'Grafiği kaydet:' }),
        ['png', 'svg', 'csv'].map((k) => h('button', { type: 'button', class: 'btn ghost small', text: k.toUpperCase(), onclick: () => save(k) })));
    }

    function renderLog() {
      const box = h('div', { class: 'calc-log' });
      const pre = h('pre', { class: 'calc-log-text', tabindex: '0', 'aria-label': T('Hesap günlüğü', 'Calculation log') });
      pre.textContent = logText || T('Günlük yükleniyor…', 'Loading the log…');
      finder = M3D.TextFind ? M3D.TextFind.bar({ h, target: pre, state: logFind, label: 'Günlükte ara' }) : null;
      box.append(h('div', { class: 'calc-sec-head' }, h('h4', { text: 'Günlük' }), finder ? finder.el : null,
        h('button', { type: 'button', class: 'btn ghost small', text: 'Yenile', onclick: () => loadLog(true) })), pre);
      const files = (rec.files || []).filter((f) => !['state.json', 'progress.jsonl'].includes(f));
      if (files.length) {
        const ul = h('ul', { class: 'calc-files' });
        for (const f of files) {
          ul.append(h('li', {}, h('span', { class: 'mono', text: f }), h('span', { class: 'muted', text: fileKind(f) }),
            ctx.desktop ? h('button', { type: 'button', class: 'btn ghost small', text: 'Kaydet…', onclick: () => ctx.onAction && ctx.onAction('saveFile', rec, f) }) : null));
        }
        box.append(h('h4', { text: 'Dosyalar' }), ul);
      }
      if (rec.job) {
        const summary = h('pre', { class: 'calc-job mono' });
        summary.textContent = jobText(rec.job);
        box.append(h('h4', { text: 'İş tanımı' }), summary);
      }
      setTimeout(() => { if (finder && logFind.q) finder.refresh(true); else pre.scrollTop = pre.scrollHeight; }, 0);
      return box;
    }

    function fileKind(f) {
      if (f === 'job.json') return 'iş tanımı';
      if (f === 'result.json') return 'sonuçlar';
      if (f === 'log.txt') return 'günlük';
      if (f === 'final.xyz') return 'son geometri';
      if (f === 'input.xyz') return 'başlangıç geometrisi';
      if (f === 'traj.xyz') return 'iyileştirme yörüngesi';
      if (f.endsWith('.molden')) return 'orbitaller';
      if (f.endsWith('.h5')) return 'yeniden başlatma verisi';
      if (f.endsWith('.cube')) return 'hacim verisi';
      if (f === 'modes.json') return 'normal modlar';
      if (f === 'hessian.npy') return 'Hessian matrisi';
      if (f === 'apt.npy') return 'dipol türevleri';
      return '';
    }

    function jobText(job) {
      const lines = [];
      const en = T(false, true);
      const jl = en ? JOB_LABEL_EN : JOB_LABEL;
      lines.push(`${T('Kimlik', 'ID')}: ${job.id}`);
      lines.push(`${T('Başlık', 'Title')}: ${job.title || ''}`);
      lines.push(`${T('Yük', 'Charge')}: ${job.molecule.charge}  ${T('Çokluk', 'Multiplicity')}: ${job.molecule.mult}  ${T('Atom', 'Atoms')}: ${job.molecule.atoms.length}`);
      job.steps.forEach((s, i) => {
        const lv = s.level === '@prev' ? T('önceki adımın düzeyi', 'level of the previous step') : M3D.CalcSetup ? M3D.CalcSetup.methodLabel({ ...M3D.CalcSetup.defaultModel(), ...s.level, scf: undefined }) : JSON.stringify(s.level);
        lines.push(`${T('Adım', 'Step')} ${i + 1}: ${jl[s.type] || s.type} · ${lv}`);
        const o = s.options || {};
        const opts = Object.entries(o).map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : v}`).join(', ');
        if (opts) lines.push(`  ${T('Ayarlar', 'Options')}: ${opts}`);
        if (s.level && s.level.scf) lines.push(`  SCF: ${Object.entries(s.level.scf).map(([k, v]) => `${k}=${v}`).join(', ')}`);
        if (s.solvent) lines.push(`  ${T('Çözücü', 'Solvent')}: ${solventText(s.solvent)}`);
      });
      if (job.resources) lines.push(`${T('Kaynak', 'Resources')}: ${job.resources.threads} ${T('iş parçacığı', 'threads')}, ${job.resources.memMB} MB`);
      lines.push(`${T('Uygulama', 'Application')}: ${job.app || ''}  ${T('Gönderen', 'Submitted by')}: ${job.createdBy || ''}  ${job.createdAt || ''}`);
      lines.push('');
      lines.push(T('Başlangıç geometrisi (Å):', 'Initial geometry (Å):'));
      for (const a of job.molecule.atoms.slice(0, 500)) lines.push(`${a[0].padEnd(3)}${Number(a[1]).toFixed(6).padStart(13)}${Number(a[2]).toFixed(6).padStart(13)}${Number(a[3]).toFixed(6).padStart(13)}`);
      if (job.molecule.atoms.length > 500) lines.push(`… ${job.molecule.atoms.length - 500} ${T('atom daha', 'more atoms')}`);
      return lines.join('\n');
    }

    async function loadLog(force) {
      if (!rec || !ctx.qm) { logText = ctx.qm ? '' : T('Günlük masaüstü uygulamasında görüntülenir.', 'The log is shown in the desktop application.'); return; }
      const id = rec.state.id;
      try {
        const live = ['running', 'preparing'].includes(rec.state.status);
        const t = await ctx.qm.readFile(id, 'log.txt', { maxBytes: (live ? 400 : 4096) * 1024 }); // sürerken 1,5 s'de bir okunur
        if (!rec || rec.state.id !== id) return;
        logText = typeof t === 'string' ? t : (t && t.error) ? '' : '';
      } catch { logText = ''; }
      if (!logText) logText = T('(günlük boş)', '(log is empty)');
      if (tab === 'log' && (force || true)) {
        const pre = body.querySelector('.calc-log-text');
        if (pre) {
          const atEnd = pre.scrollTop + pre.clientHeight >= pre.scrollHeight - 20;
          const top = pre.scrollTop;
          if (pre.textContent !== logText) pre.textContent = logText; // değişmediyse seçim ve kaydırma bozulmaz
          const searching = finder && logFind.q;
          if (searching) { pre.scrollTop = top; finder.refresh(force); } else if (atEnd || force) pre.scrollTop = pre.scrollHeight;
        }
      }
    }

    function syncLogTimer() {
      const live = rec && ['running', 'preparing'].includes(rec.state.status);
      if (live && tab === 'log' && !logTimer) logTimer = setInterval(() => loadLog(false), 1500);
      if ((!live || tab !== 'log') && logTimer) { clearInterval(logTimer); logTimer = null; }
    }

    /** Çoklu spektrum penceresi, bu hesabın verilen türüyle açılır. */
    const openMix = (kind) => { if (ctx.onAction) ctx.onAction('specMix', rec, { kind }); };
    function vibEnv() {
      const fd = freqData();
      const id = rec.state.id;
      if (!tabState.has(id)) tabState.set(id, {});
      const base = String(rec.state.title || rec.state.formula || 'hesap').replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'hesap';
      return {
        h, rec, fd, st: tabState.get(id), unit, base,
        vib: ctx.vib || null, toast: ctx.toast || null,
        saveOutput: ctx.saveOutput, saveBytes: ctx.saveBytes,
        onAction: ctx.onAction, rerender: render, openMix,
        onModeSelected: ctx.onModeSelected || null,
        addPlot: (p) => { if (!extraPlots.includes(p)) extraPlots.push(p); },
        loadModes: ctx.qm ? async () => JSON.parse(await ctx.qm.readFile(id, 'modes.json', { maxBytes: 200 * 1024 * 1024 })).modes : null,
        loadBinary: ctx.qm ? (name) => ctx.qm.readFile(id, name, { encoding: 'base64', maxBytes: 400 * 1024 * 1024 }) : null,
      };
    }

    function elecEnv() {
      const id = rec.state.id;
      if (!tabState.has(id)) tabState.set(id, {});
      const st = tabState.get(id);
      st.auxCubes = st.auxCubes || [];
      st.cubeCache = st.cubeCache || new Map();
      // Hacim verisi önbelleği yalnız gösterilen hesapta tutulur (bellek)
      for (const [k, v] of tabState) if (k !== id && v.cubeCache && v.cubeCache.size) v.cubeCache.clear();
      const base = String(rec.state.title || rec.state.formula || 'hesap').replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'hesap';
      return {
        h, rec, ed: elecData(), st, unit, base, auxCubes: st.auxCubes, cache: st.cubeCache,
        scene: ctx.scene || null, toast: ctx.toast || null,
        saveOutput: ctx.saveOutput, onAction: ctx.onAction, rerender: render, openMix,
        svgToPNG: ctx.svgToPNG || null,
        reportOrbital: ctx.reportOrbital ? (item, iso) => ctx.reportOrbital(rec, item, iso) : null,
        cubes: ctx.qm && ctx.qm.cubes ? (req) => ctx.qm.cubes(id, req) : null,
        cancelCubes: ctx.qm && ctx.qm.cancelCubes ? () => ctx.qm.cancelCubes(id) : null,
        readCube: ctx.qm ? (name) => ctx.qm.readFile(id, name, { maxBytes: 400 * 1024 * 1024 }) : null,
      };
    }
    function renderElecTab(kind) {
      const box = h('div', { class: `calc-elec-tab calc-${kind}-tab` });
      const env = elecEnv();
      if (kind === 'orb') E().renderOrbitals(box, env);
      else if (kind === 'surf') E().renderSurfaces(box, env);
      else if (kind === 'charges') E().renderCharges(box, env);
      else E().renderElectric(box, env);
      return box;
    }

    function renderPathTab() {
      const box = h('div', { class: 'calc-path-tab' });
      const id = rec.state.id;
      if (!tabState.has(id)) tabState.set(id, {});
      PA().renderPath(box, {
        h, rec, path: pathData(), st: tabState.get(id), unit,
        onFrame: (atoms, label) => { if (ctx.onFrame) ctx.onFrame(atoms, label); },
        setFrames: (list, index) => { if (ctx.setFrames) ctx.setFrames(list, index); },
        addPlot: (p) => { if (!extraPlots.includes(p)) extraPlots.push(p); },
        saveOutput: ctx.saveOutput, toast: ctx.toast || (() => {}), selection: ctx.selection || null,
        onAction: (kind, extra) => ctx.onAction && ctx.onAction(kind, rec, extra),
        readFile: ctx.qm ? (name) => ctx.qm.readFile(id, name, { maxBytes: 400 * 1024 * 1024 }) : null,
        rerender: render,
      });
      return box;
    }

    function renderTdTab() {
      const box = h('div', { class: 'calc-td-tab' });
      const env = elecEnv();
      const xd = tdData();
      const orb = xd && xd.step && xd.step.orbitals;
      const homo = xd && xd.reference === 'R' && orb && Number.isInteger(orb.homo) ? orb.homo + 1 : null;
      XE().renderExcited(box, { ...env, data: xd, homo, addPlot: (p) => { if (!extraPlots.includes(p)) extraPlots.push(p); } });
      return box;
    }

    function renderConfTab() {
      const box = h('div', { class: 'calc-td-tab calc-mag-tab calc-conf-tab' });
      CF().render(box, {
        ...elecEnv(), data: confData(), addPlot: (p) => { if (!extraPlots.includes(p)) extraPlots.push(p); },
        onAction: (kind, extra) => ctx.onAction && ctx.onAction(kind, rec, extra),
        onFrame: (atoms, label) => { if (ctx.onFrame) ctx.onFrame(atoms, label); },
        setFrames: (list, index) => { if (ctx.setFrames) ctx.setFrames(list, index); },
      });
      return box;
    }
    async function showOrbital(item) {
      const ed = elecData();
      if (!ed || !ed.hasOrbitals) return { ok: false, reason: 'no-orbitals' };
      const at = E().indexOfItem(ed.sets, item);
      if (!at) return { ok: false, reason: 'unknown-orbital' };
      tab = 'orb';
      render();
      const env = elecEnv();
      await E().selectOrbital(env, item);
      const es = E().elecState(env);
      return { ok: true, surface: !!(es.surf.shown.get(M3D.Cube.nameFromItem(item)) || {}).visible, error: es.surf.error || null, eV: at.set.eps[at.i], occ: at.set.occ[at.i] };
    }
    function renderCorrTab() {
      const box = h('div', { class: 'calc-td-tab calc-mag-tab calc-corr-tab' });
      const ed = elecData();
      CR().render(box, {
        ...elecEnv(), data: corrData(), addPlot: (p) => { if (!extraPlots.includes(p)) extraPlots.push(p); },
        openOrbital: ed && ed.abinit && ed.wavefunction ? (n) => showOrbital(`mo:${n}`) : null,
      });
      return box;
    }
    function renderMagTab() {
      const box = h('div', { class: 'calc-td-tab calc-mag-tab' });
      MG().render(box, { ...elecEnv(), data: magData(), addPlot: (p) => { if (!extraPlots.includes(p)) extraPlots.push(p); } });
      return box;
    }

    function renderAnTab(kind) {
      const box = h('div', { class: `calc-td-tab calc-mag-tab calc-${kind}-tab` });
      const ev = vibEnv();
      const env = {
        ...ev, data: kind === 'anharm' ? AN().extractAnharm(rec) : AN().extractVibronic(rec),
        loadFdModes: ev.loadModes ? async () => { const fd = ev.fd; if (fd && !fd.modes) fd.modes = V().normModes(await ev.loadModes(), fd.n); return fd && fd.modes; } : null,
        readText: ctx.qm ? (name) => ctx.qm.readFile(rec.state.id, name, { maxBytes: 200 * 1024 * 1024 }) : null,
      };
      if (kind === 'anharm') AN().renderAnharm(box, env);
      else AN().renderVibronic(box, env);
      return box;
    }
    function renderVibTab() {
      const box = h('div', { class: 'calc-vib-tab' });
      V().renderVib(box, vibEnv());
      return box;
    }
    function renderThermoTab() {
      const box = h('div', { class: 'calc-thermo-tab' });
      V().renderThermo(box, vibEnv());
      return box;
    }

    const VIB_TABS = new Set(['vib', 'anharm', 'vibronic']); // titreşim oynatan sekmeler
    let lastTab = null;
    function render() {
      renderHead();
      renderTabs();
      for (const p of extraPlots) { try { p.destroy(); } catch { /* çizilmemiş */ } }
      extraPlots = [];
      if (VIB_TABS.has(lastTab) && lastTab !== tab && ctx.vib) ctx.vib.stop();
      lastTab = tab;
      body.textContent = '';
      if (!rec) { body.append(empty); return; }
      if (tab === 'summary') body.append(renderSummary());
      else if (tab === 'steps') body.append(renderSteps());
      else if (tab === 'orb' || tab === 'surf' || tab === 'charges' || tab === 'elec') body.append(renderElecTab(tab));
      else if (tab === 'path') body.append(renderPathTab());
      else if (tab === 'td') body.append(renderTdTab());
      else if (tab === 'mag') body.append(renderMagTab());
      else if (tab === 'conf') body.append(renderConfTab());
      else if (tab === 'layers') { const box = h('div', { class: 'calc-td-tab calc-mag-tab calc-layers-tab' }); LY().render(box, { h }, LY().extract(rec)); body.append(box); }
      else if (tab === 'pbc') { const box = h('div', { class: 'calc-td-tab calc-mag-tab calc-pbc-tab' }); body.append(box); PB().render(box, { ...elecEnv(), addPlot: (p) => { if (!extraPlots.includes(p)) extraPlots.push(p); } }, PB().extract(rec)); }
      else if (tab === 'corr') body.append(renderCorrTab());
      else if (tab === 'vib') body.append(renderVibTab());
      else if (tab === 'anharm' || tab === 'vibronic') body.append(renderAnTab(tab));
      else if (tab === 'thermo') body.append(renderThermoTab());
      else if (tab === 'log') { body.append(renderLog()); loadLog(false); }
      syncLogTimer();
    }

    // Canlı olaylar sık gelir: yeniden çizim bir kareye toplanır
    function schedule() {
      if (pending) return;
      pending = true;
      // Zamanlayıcı ana pencerenindir: gizli hesap penceresinde kare üretilmez
      setTimeout(() => {
        pending = false;
        if (!rec) return;
        if (tab === 'steps' && optPlot) {
          const opt = extractOpt(rec.events, rec.result, rec.job);
          if (opt) {
            frame = null;
            optPlot.update({ series: [{ name: 'Enerji', x: opt.x, y: opt.dEkcal }], highlight: { s: 0, i: opt.cycles.length - 1 } });
            const crit = body.querySelector('.calc-crit');
            if (crit) renderCriteria(crit, opt, opt.cycles.length - 1);
            return;
          }
        }
        if (tab === 'steps' && scfPlot) {
          const scf = extractScf(rec.events);
          if (scf) { scfPlot.update({ series: [{ name: '|ΔE|', x: scf.iter, y: scf.dE }] }); return; }
        }
        render();
      }, 16);
    }

    // Bütün sonuç tablolarının ve CSV verilerinin yanına "Tabloya kaydet" konur (js/table-save.js)
    if (ctx.table && M3D.TableSave) {
      M3D.TableSave.watch(body, {
        save: (g) => { if (rec) ctx.table.sheet(rec, tab, g); },
        csv: (btn, done) => { grab = done; btn.click(); setTimeout(() => { if (grab === done) grab = null; }, 1500); },
      });
    }

    return {
      /** Bir hesabın tamamını göster. */
      show(r, { keepTab = false } = {}) {
        const same = rec && r && rec.state && r.state && rec.state.id === r.state.id;
        rec = r || null;
        if (!same) {
          frame = null; logText = ''; fdCache = null; edCache = null;
          if (ctx.vib) ctx.vib.stop();
          if (ctx.scene) ctx.scene.clear();
          // Bu hesabın daha önce açık bırakılmış katmanları (yüzeyler, yük etiketleri) geri getirilir
          const st0 = r && r.state ? tabState.get(r.state.id) : null;
          if (st0 && st0.elec && E() && r.result) E().syncScene(elecEnv());
          if (!keepTab) tab = r && r.state && r.state.status === 'error' ? 'summary' : tab;
        }
        render();
      },
      /** Gösterilen hesaba canlı olay. */
      event(id, ev) {
        if (!rec || rec.state.id !== id) return;
        rec.events = rec.events || [];
        rec.events.push(ev);
        if (rec.events.length > 20000) rec.events.splice(0, rec.events.length - 20000);
        const hadSteps = tabs.querySelector('[data-tab="steps"]');
        if (!hadSteps && (ev.ev === 'opt' || ev.ev === 'scf')) { renderTabs(); }
        if (tab === 'steps' || (ev.ev === 'warn' && tab === 'summary')) schedule();
      },
      /** Yardımcı işin (küp üretimi) ilerlemesi. */
      auxEvent(id, ev) {
        if (!rec || rec.state.id !== id || !ev) return;
        const st = tabState.get(id);
        const es = st && st.elec;
        if (!es) return;
        if (ev.ev === 'cube' && ev.total) es.surf.progress = T(`Hacim verisi hesaplanıyor: ${Math.round((100 * ev.done) / ev.total)} %`, `Computing volume data: ${Math.round((100 * ev.done) / ev.total)} %`);
        else if (ev.ev === 'status' && ev.msg) es.surf.progress = ev.msg;
        else if (ev.ev === 'file' && ev.name) es.surf.progress = T(`Yazıldı: ${ev.name}`, `Written: ${ev.name}`);
        const el0 = body.querySelector('.calc-aux-progress');
        if (el0) el0.textContent = es.surf.progress;
      },
      /** Elektronik yapı sekmesi durumu (testler ve Mol için). */
      elecState: () => (rec && rec.state && tabState.get(rec.state.id) ? tabState.get(rec.state.id).elec || null : null),
      elecData: () => elecData(),
      /** Orbitaller sekmesini açıp bir orbitali seçer (Mol: orbital_goster). */
      showOrbital,
      /** Durum satırı değişti (kuyruk olayı). */
      state(row) {
        if (!rec || !row || rec.state.id !== row.id) return;
        const prev = rec.state.status;
        rec.state = { ...rec.state, ...row };
        if (prev !== row.status) render();
        else renderHead();
      },
      current: () => rec,
      currentId: () => (rec && rec.state ? rec.state.id : null),
      setTab(t) { tab = t; render(); },
      /** Sekme bu hesapta yoksa özet görünür. */
      openTab(t) { tab = t; render(); return tab === t; },
      /** Titreşimler sekmesini aç ve spektrum türünü seç (Mol: spektrum_goster). */
      showVib(kind) {
        if (!freqData()) return false;
        tab = 'vib';
        render();
        const st = rec && rec.state ? tabState.get(rec.state.id) : null;
        if (st && st.vib && ['ir', 'raman', 'vcd', 'roa'].includes(kind) && st.vib.kind !== kind) { st.vib.kind = kind; render(); }
        return true;
      },
      /** Titreşim/termokimya sekme durumu (testler ve Mol için). */
      vibState: () => (rec && rec.state ? tabState.get(rec.state.id) || null : null),
      freqData: () => freqData(),
      /** Oynatıcıdan seçilen iyileştirme döngüsünü grafikte ve ölçüt tablosunda gösterir. */
      highlight(i) {
        frame = i;
        if (optPlot && optPlot.setHighlight) optPlot.setHighlight(0, i);
        if (tab === 'steps' && critEl && critEl.isConnected && optData && optData.cycles[i]) renderCriteria(critEl, optData, i);
      },
      unit: () => unit,
      getTab: () => tab,
      /** Günlük sekmesi açıksa arama alanına gider (Ctrl+F). */
      find() { if (!rec || tab !== 'log' || !finder || !finder.el.isConnected) return false; finder.focus(); return true; },
      findState: () => (finder ? finder.state() : null),
      clear() { rec = null; render(); },
      destroy() { if (logTimer) clearInterval(logTimer); if (optPlot) optPlot.destroy(); if (scfPlot) scfPlot.destroy(); for (const p of extraPlots) p.destroy(); },
    };
  }

  const api = {
    create, extractOpt, extractScf, extractCriteria, extractSummary, extractInfo, extractWarnings, extractError,
    canResume, finalAtoms, toXYZ, lastStep, stepOf, solventText, STATUS, JOB_LABEL, JOB_LABEL_EN,
    jobLabel, liveText, importedOf, IMPORT_KIND,
  };
  M3D.CalcResults = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
