/*
 * Yerleştirme çalışma alanı: on adımlık iş akışı.
 *   1 hazırlanmış protein → 2 ligand → 3 3B yapı → 4 protonasyon → 5 aktif bölge → 6 arama kutusu
 *   → 7 motor → 8 pozlar ve skorlar → 9 3B inceleme → 10 etkileşim raporu
 *
 * Hazırlık kimya iş parçacığında (js/prep-protein.js, js/prep-ligand.js, js/dock-prep.js),
 * cep taraması js/pocket.js, kutu js/dock-box.js, motor js/dock-engine.js, çözümleme
 * js/dock-results.js ve js/ix-detect.js.
 *
 * SKOR BİR TAHMİNDİR: deneysel bağlanma afinitesi ya da biyolojik etkinlik değildir; farklı
 * ligandların skorları ancak kaba bir sıralama verir. Arayüzde ve raporda bu not hep görünür.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const doc = root.document;

  // Atom türü → element (poz PDBQT'sini sahneye almak için)
  const AD2EL = { A: 'C', C: 'C', N: 'N', NA: 'N', NS: 'N', O: 'O', OA: 'O', OS: 'O', S: 'S', SA: 'S', H: 'H', HD: 'H', HS: 'H', P: 'P', F: 'F', CL: 'Cl', BR: 'Br', I: 'I', MG: 'Mg', ZN: 'Zn', CA: 'Ca', FE: 'Fe', MN: 'Mn', CU: 'Cu', K: 'K' };
  const adElement = (type) => {
    const t = String(type || '').toUpperCase();
    return AD2EL[t] || (type ? type.charAt(0).toUpperCase() + (type.length > 1 ? type.slice(1, 2).toLowerCase() : '') : 'C');
  };
  /** Poz PDBQT bloğu → geçerli PDB (element sütunu 77-78) */
  function pdbqtToPdb(block) {
    const out = [];
    for (const l of String(block).split('\n')) {
      if (!/^(ATOM|HETATM)/.test(l)) continue;
      out.push(l.slice(0, 66).padEnd(76) + adElement(l.slice(77).trim()).padStart(2));
    }
    return `${out.join('\n')}\nEND\n`;
  }

  const TIP = 'Skor bir tahmindir; deneysel bağlanma afinitesi değildir.';
  const SCORINGS = [['vina', 'Öntanımlı'], ['vinardo', 'Yüzey uyumlu (alternatif)']];
  const MODES = [['dock', 'Tam arama'], ['local', 'Yerel iyileştirme'], ['score', 'Yalnız skor']];

  function create(ctx) {
    const { els, engine, dockEngine, toast, setBusy, num, esc, getCurrent, company, exportPDF, saveOutput } = ctx;
    const Prep = () => M3D.PrepProtein;
    const Lig = () => M3D.PrepLigand;
    const DockPrep = () => M3D.DockPrep;
    const Pocket = () => M3D.Pocket;
    const Box = () => M3D.DockBox;
    const Results = () => M3D.DockResults;

    let v = null;           // MolViewer örneği (bu ekranın sahnesi)
    let abort = null;       // çalışan arama için AbortController
    const state = {
      protein: null,        // { pdb, name, inspect, prepared, opts }
      ligand: null,         // { name, input, molblock, pdbqt, torsions, atomMap, summary, charge, changes, sites }
      pockets: [],
      crystal: null,        // kristal ligandı (varsa) ve karşılaştırma
      site: null,           // seçilen bölge
      box: null,
      flex: [],
      opts: { pH: 7.4, chain: '*', waters: 'drop', hetero: 'drop', keepMetals: true, conformers: 1, scoring: 'vina', mode: 'dock', exhaustiveness: 8, numModes: 9, energyRange: 3, seed: 42, spacing: 0.375 },
      result: null, rows: [], selected: 0, contacts: null, running: false, progress: 0, phase: '',
    };

    /* ---------------- küçük yardımcılar ---------------- */
    const $ = (sel, scope) => (scope || els.side).querySelector(sel);
    const fmt = (n, d = 2) => (n == null || !Number.isFinite(+n) ? '—' : num(+n, d));
    const html = (el, s) => { el.innerHTML = s; };
    const on = (sel, ev, fn, scope) => { const n = $(sel, scope); if (n) n.addEventListener(ev, fn); };
    const sel = (id, list, cur) => `<select id="${id}" class="table-select">${list.map(([v2, t]) => `<option value="${v2}"${v2 === cur ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;

    /* ---------------- sahne ---------------- */
    function ensureViewer() {
      if (v) return v;
      v = new M3D.MolViewer(els.viewer, {});
      if (Box()) Box().attach({ viewer: v, host: els.viewer });
      if (Box()) Box().onChange((b, phase) => { state.box = b; renderBox(); if (phase === 'set') drawScene(false); });
      return v;
    }
    function loadReceptorScene() {
      const p = state.protein;
      if (!p) return;
      ensureViewer();
      v.load({ data: p.prepared ? p.prepared.pdb : p.pdb, format: 'pdb', meta: {} });
      v.set({ rep: 'cartoon', color: 'ss', ligands: true, showWater: false });
      v.v.zoomTo();
      v.v.render();
    }
    /** Cep noktaları: seyreltilmiş küçük küreler (yalnız seçili bölge). */
    function drawPocket() {
      if (!v) return;
      const s = state.site;
      if (!s || !s.points || !s.points.length) { v.setExtra('dockpocket', null); return; }
      const step = Math.max(1, Math.round(s.points.length / 400));
      const pts = s.points.filter((_p, i) => i % step === 0);
      v.setExtra('dockpocket', {
        draw: (vw, keep) => pts.forEach((q) => keep(vw.addSphere({ center: { x: q.x, y: q.y, z: q.z }, radius: 0.35, color: '#e0a526', opacity: 0.45 }))),
      });
    }
    /** Seçili pozu sahneye ek yapı olarak koyar ve temasları çizer. */
    /** Sahneyi bağlanma bölgesine getirir: poz varsa pozun çevresine, yoksa kutuya/yapıya. */
    function zoomSite() {
      if (!v || !v.model) return;
      const last = v.overlays.length ? v.overlays[v.overlays.length - 1] : null;
      try {
        if (last) { v.v.zoomTo({ model: last.model }); v.v.zoom(0.5, 250); } // çevredeki kalıntılar da görünsün
        else if (state.box) v.v.center({ x: state.box.cx, y: state.box.cy, z: state.box.cz }, 250);
        else v.v.zoomTo();
      } catch { /* görüntüleyici seçimi desteklemiyorsa olduğu gibi kalır */ }
    }
    function drawPose(zoom) {
      if (!v || !v.model) return;
      for (const ov of [...v.overlays]) v.removeOverlay(ov.id);
      const pose = currentPose();
      if (!pose) { v.setInteractions([]); return; }
      try {
        v.addOverlay({ data: pdbqtToPdb(pose.pdbqt), format: 'pdb', meta: {} }, { color: '#2aa66b', zoom: false });
      } catch (e) { toast(`Poz sahneye alınamadı: ${e.message}`, 'error'); return; }
      drawContacts();
      if (zoom) zoomSite();
      v.v.render();
    }
    function drawScene(zoom = true) {
      if (!state.protein) return;
      ensureViewer();
      if (!v.model) loadReceptorScene();
      drawPocket();
      if (state.box && Box()) { Box().set(state.box, null); Box().show(true); }
      drawPose(zoom);
    }

    /* ---------------- 1. protein ---------------- */
    async function setReceptor(pdb, name) {
      if (!pdb || !/^(ATOM|HETATM)/m.test(pdb)) { toast('Geçerli bir protein (PDB) bulunamadı.', 'error'); return; }
      setBusy(true, 'Protein okunuyor…');
      try {
        const inspect = await engine().inspectReceptor(pdb);
        state.protein = { pdb, name: name || 'Protein', inspect, prepared: null, opts: {} };
        state.crystal = crystalLigand();
        state.opts.chain = inspect.chains.length > 1 ? inspect.chains[0].id : '*';
        state.pockets = [];
        state.site = null;
        state.result = null;
        render();
        loadReceptorScene();
      } catch (e) {
        toast(`Protein okunamadı: ${e.message}`, 'error');
      } finally { setBusy(false); }
    }
    async function prepareProtein() {
      if (!state.protein) { toast('Önce bir protein seçin.', 'error'); return; }
      const o = state.opts;
      setBusy(true, 'Protein hazırlanıyor…');
      try {
        const r = await engine().prepareReceptor(state.protein.pdb, {
          chain: o.chain, altloc: 'highest', waters: o.waters, hetero: o.hetero,
          keepMetals: o.keepMetals, pH: o.pH, addH: true,
        });
        state.protein.prepared = r;
        state.pockets = [];
        state.site = null;
        toast(`Protein hazır: ${r.donors} hidrojen bağı vericisi, ${r.hydrogens} polar hidrojen.`);
        render();
        loadReceptorScene();
        drawScene(true);
      } catch (e) {
        toast(`Hazırlanamadı: ${e.message}`, 'error');
      } finally { setBusy(false); }
    }

    /* ---------------- 2-4. ligand ---------------- */
    async function setLigandText(text, name) {
      const input = String(text || '').trim();
      if (!input) return;
      setBusy(true, 'Ligand hazırlanıyor…');
      try {
        const r = await engine().prepareLigand(input, { title: name || 'LIG', pH: state.opts.pH, confs: state.opts.conformers });
        state.ligand = { name: name || input.slice(0, 40), input, ...r };
        state.result = null;
        toast(`Ligand hazır: ${r.summary.heavy} ağır atom, ${r.torsions} dönebilen bağ, net yük ${r.charge}.`);
        render();
      } catch (e) {
        toast(`Ligand hazırlanamadı: ${e.message}`, 'error');
      } finally { setBusy(false); }
    }
    function useOpenReceptor() {
      const cur = getCurrent();
      if (!cur || !cur.entry) { toast('Önce bir protein açın.', 'error'); return; }
      if (cur.entry.format !== 'pdb') { toast('Protein PDB biçiminde olmalı.', 'error'); return; }
      setReceptor(cur.entry.data, cur.entry.name || 'Protein');
    }
    function useOpenLigand() {
      const cur = getCurrent();
      if (!cur || !cur.entry) { toast('Önce bir molekül açın.', 'error'); return; }
      if (cur.info && cur.info.isMacro) { toast('Açık yapı bir makromolekül; ligand olarak küçük molekül seçin.', 'error'); return; }
      setLigandText(cur.entry.data, cur.entry.name || 'Ligand');
    }

    /* ---------------- 5. aktif bölge ---------------- */
    const proteinAtoms = () => {
      const p = state.protein;
      if (!p) return [];
      const text = p.prepared ? p.prepared.pdb : p.pdb;
      return Prep().parse(text).atoms.map((a, i) => ({ ...a, elem: a.el, hetflag: a.het, index: i }));
    };
    async function findPockets() {
      if (!state.protein) { toast('Önce bir protein seçin.', 'error'); return; }
      const atoms = proteinAtoms().filter((a) => !a.het && a.resn !== 'HOH');
      setBusy(true, 'Cepler taranıyor…');
      try {
        state.pockets = await engine().findPockets(atoms, { max: 8 });
        if (!state.pockets.length) toast('Gömülü cep bulunamadı; bölgeyi elle seçebilirsiniz.', 'warn');
        else chooseSite(0);
        render();
      } catch (e) {
        toast(`Cep taraması başarısız: ${e.message}`, 'error');
      } finally { setBusy(false); }
    }
    function chooseSite(i) {
      const s = state.pockets[i];
      if (!s) return;
      state.site = s;
      state.box = Box().fit(s.points, { pad: 4 });
      render();
      drawScene(true);
    }
    /** Kristal ligandından bölge (motorun autobox kuralı: ligand + 4 Å). Özgün yapıdan okunur. */
    function siteFromCrystal() {
      const p = state.protein;
      if (!p) { toast('Önce bir protein seçin.', 'error'); return; }
      const all = Prep().parse(p.pdb).atoms.map((a, i) => ({ ...a, elem: a.el, hetflag: a.het, index: i }));
      const ref = state.crystal || crystalLigand();
      if (!ref) { toast('Yapıda kristal ligandı yok; cep taramasını kullanın.', 'error'); return; }
      const key = (a) => `${a.chain}|${a.resi}|${a.resn}|${a.name}|${a.x}`;
      const want = new Set(ref.atoms.map(key));
      const idx = all.filter((a) => want.has(key(a))).map((a) => a.index);
      if (!idx.length) { toast('Kristal ligandı eşlenemedi.', 'error'); return; }
      state.site = Pocket().fromLigand(all, idx);
      state.box = Box().fit(state.site.points, { pad: 4 });
      render();
      drawScene(true);
    }

    /* ---------------- kristal ligandı ve yeniden yerleştirme doğruluğu ---------------- */
    const SKIP_HET = new Set(['HOH', 'DOD', 'SO4', 'PO4', 'GOL', 'EDO', 'PEG', 'MPD', 'ACT', 'DMS', 'TRS', 'EPE', 'ZN', 'MG', 'CA', 'NA', 'K', 'CL', 'MN', 'FE', 'CU', 'CO', 'NI', 'CD', 'HG']);
    /** Yapıdaki kristal ligandının ağır atomları (en çok atomlu yabancı grup). */
    function crystalLigand() {
      const p = state.protein;
      if (!p) return null;
      const het = Prep().parse(p.pdb).atoms.filter((a) => a.het && !SKIP_HET.has(a.resn) && a.el !== 'H');
      if (!het.length) return null;
      const byRes = new Map();
      for (const a of het) {
        const k = `${a.chain}|${a.resi}|${a.resn}`;
        if (!byRes.has(k)) byRes.set(k, []);
        byRes.get(k).push(a);
      }
      let best = null;
      for (const [k, list] of byRes) if (!best || list.length > best.list.length) best = { key: k, list };
      return best ? { resn: best.list[0].resn, atoms: best.list } : null;
    }
    /**
     * Yeniden yerleştirme doğruluğu: poz ile kristal ligandı arasında simetri düzeltmeli RMSD
     * (her atom aynı elementten en yakın atomla eşlenir). Atom sayıları tutmazsa karşılaştırılmaz.
     */
    function redockRmsd() {
      const pose = currentPose();
      const ref = state.crystal;
      if (!pose || !ref) return null;
      const A = Results().poseHeavy(pose.pdbqt).map((a) => ({ x: a.x, y: a.y, z: a.z, el: adElement(a.type) }));
      const B = ref.atoms.map((a) => ({ x: a.x, y: a.y, z: a.z, el: a.el }));
      if (A.length !== B.length) return { n: A.length, ref: B.length, rmsd: null };
      try {
        return { n: A.length, ref: B.length, rmsd: Results().rmsd(A, B, { match: 'element', elements: A.map((a) => a.el) }) };
      } catch { return { n: A.length, ref: B.length, rmsd: null }; }
    }
    /** Kristal ligandını sahneye sarı ek yapı olarak bindirir. */
    function showCrystal() {
      if (!v || !state.crystal) return;
      const lines = state.crystal.atoms.map((a, i) => `HETATM${String(i + 1).padStart(5)} ${a.name.padEnd(4)}${a.resn.padEnd(3)} A${String(a.resi).padStart(4)}    ${a.x.toFixed(3).padStart(8)}${a.y.toFixed(3).padStart(8)}${a.z.toFixed(3).padStart(8)}  1.00  0.00${a.el.padStart(12)}`);
      try { v.addOverlay({ data: `${lines.join('\n')}\nEND\n`, format: 'pdb', meta: {} }, { color: '#d99a16', zoom: false }); } catch (e) { toast(e.message, 'error'); }
    }

    /* ---------------- 7. çalıştırma ---------------- */
    function jobFromState() {
      const p = state.protein;
      const l = state.ligand;
      if (!p || !p.prepared) throw new Error('Önce proteini hazırlayın.');
      if (!l) throw new Error('Önce ligandı hazırlayın.');
      if (state.opts.mode !== 'score' && !state.box) throw new Error('Önce aktif bölgeyi ve kutuyu belirleyin.');
      const o = state.opts;
      let receptorPdbqt = p.prepared.pdbqt;
      let ligandPdbqt = l.pdbqt;
      let flexPdbqt = null;
      if (o.mode === 'score' || o.mode === 'local') {
        // Bu iki kip ligandı bulunduğu yerde değerlendirir: kurulmuş konformer kutunun dışındadır.
        const pose = currentPose();
        if (!pose) {
          throw new Error(o.mode === 'score'
            ? 'Yalnız skor için konumlanmış bir poz gerekir: önce arama yapın, sonra bir pozu seçin.'
            : 'Yerel iyileştirme için konumlanmış bir poz gerekir: önce arama yapın, sonra bir pozu seçin.');
        }
        ligandPdbqt = pose.pdbqt;
      }
      if (state.flex.length) {
        const f = DockPrep().flexPDBQT(p.prepared.pdb, state.flex, { max: 6 });
        flexPdbqt = f.pdbqt;
        receptorPdbqt = DockPrep().receptorPDBQT(p.prepared.pdb, {
          keepMetals: o.keepMetals, keepWaters: o.waters !== 'drop', flexResidues: state.flex,
        }).pdbqt;
      }
      return {
        receptorPdbqt, ligandPdbqt, flexPdbqt, box: state.box, spacing: o.spacing,
        scoring: o.scoring, mode: o.mode, exhaustiveness: o.exhaustiveness, numModes: o.numModes,
        energyRange: o.energyRange, seed: o.seed,
      };
    }
    async function run() {
      if (state.running) return;
      let job;
      try { job = jobFromState(); } catch (e) { toast(e.message, 'error'); return; }
      state.running = true;
      state.progress = 0;
      state.phase = 'hazırlanıyor';
      abort = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const t0 = Date.now();
      render();
      try {
        const r = await dockEngine.run({
          ...job,
          signal: abort ? abort.signal : null,
          onProgress: (f) => { state.progress = f; state.phase = `aranıyor %${Math.round(f * 100)}`; renderRun(); },
          onLog: () => { const s = Math.round((Date.now() - t0) / 1000); state.phase = `aranıyor (${s} sn)`; renderRun(); },
        });
        state.result = r;
        state.selected = 0;
        rebuildRows();
        if (r.cancelled) toast('Arama iptal edildi; o ana kadarki pozlar listelendi.', 'warn');
        else toast(`${r.poses.length} poz bulundu (${(r.ms / 1000).toFixed(1)} sn). ${TIP}`);
        analyzeContacts();
        drawScene(true);
      } catch (e) {
        toast(`Yerleştirme başarısız: ${e.message}`, 'error');
      } finally {
        state.running = false;
        abort = null;
        render();
      }
    }
    function cancel() {
      if (!state.running) return;
      if (abort) abort.abort();
      else dockEngine.cancel();
      state.phase = 'iptal ediliyor';
      renderRun();
    }

    /* ---------------- 8. pozlar ---------------- */
    const currentPose = () => (state.result && state.result.poses[state.selected]) || null;
    function rebuildRows() {
      const r = state.result;
      if (!r) { state.rows = []; return; }
      const l = state.ligand;
      const mol = l ? Lig().parse(l.molblock) : null;
      state.rows = Results().summarize(r.poses, {
        heavy: l ? l.summary.heavy : 0,
        box: state.box,
        elements: mol ? mol.atoms.filter((a) => a.el !== 'H').map((a) => a.el) : null,
        bonds: null, match: 'element',
      });
    }
    function selectPose(i) {
      state.selected = Math.max(0, Math.min((state.result ? state.result.poses.length : 1) - 1, i));
      analyzeContacts();
      renderResults();
      drawPose(false);
    }

    /* ---------------- 9-10. temaslar ---------------- */
    /** Seçili poz + hazırlanmış protein → etkileşim listesi (0.54.0'daki tanıma). */
    function analyzeContacts() {
      state.contacts = null;
      state.contactError = null;
      const pose = currentPose();
      if (!pose || !state.protein || !state.protein.prepared || !M3D.IxDetect) return;
      try {
        const prot = Prep().parse(state.protein.prepared.pdb).atoms.map((a, i) => ({
          x: a.x, y: a.y, z: a.z, elem: a.el, atom: a.name, resn: a.resn, resi: a.resi,
          chain: a.chain, hetflag: !!a.het, index: i,
        }));
        const base = prot.length;
        const lig = Results().poseAtoms(pose.pdbqt).map((a, i) => ({
          x: a.x, y: a.y, z: a.z, elem: adElement(a.type), atom: a.name || `A${i}`, resn: 'LIG', resi: 1,
          chain: 'Z', hetflag: true, index: base + i,
        }));
        const all = [...prot, ...lig];
        state.contacts = M3D.IxDetect.analyze(all, lig.map((a) => a.index), {});
      } catch (e) {
        state.contacts = null;
        state.contactError = e && e.message ? e.message : 'bilinmeyen hata';
      }
    }
    function drawContacts() {
      if (!v) return;
      const c = state.contacts;
      if (!c || !c.contacts) { v.setInteractions([]); return; }
      v.setInteractions(c.contacts.map((it) => ({ a: it.a || it.from, b: it.b || it.to, type: it.type })).filter((x) => x.a && x.b));
    }

    /* ---------------- çizim: sol sütun ---------------- */
    function cardProtein() {
      const p = state.protein;
      const ins = p && p.inspect;
      const chains = ins ? [['*', 'Hepsi'], ...ins.chains.map((c) => [c.id, `${c.id} (${c.residues} kalıntı)`])] : [['*', 'Hepsi']];
      const prepared = p && p.prepared;
      return `<div class="dock-group" data-step="1">
        <h3>1 · Hazırlanmış protein</h3>
        <div class="dock-row">
          <button type="button" class="btn ghost small" id="dk-use-rec">Açık proteini kullan</button>
          <button type="button" class="btn ghost small" id="dk-open-rec">PDB aç…</button>
        </div>
        ${p ? `<p class="dock-status"><b>${esc(p.name)}</b> · ${ins.chains.length} zincir · ${ins.waters} su · ${ins.hetero.length} yabancı grup${ins.gaps && ins.gaps.length ? ` · ${ins.gaps.length} kopukluk` : ''}</p>
        <div class="dock-box-grid">
          <label>Zincir${sel('dk-chain', chains, state.opts.chain)}</label>
          <label>Su${sel('dk-water', [['drop', 'At'], ['pocket', 'Cepte kalanlar'], ['keep', 'Koru']], state.opts.waters)}</label>
          <label>Yabancı grup${sel('dk-het', [['drop', 'At'], ['keep', 'Koru']], state.opts.hetero)}</label>
          <label>pH<input type="number" id="dk-ph" min="0" max="14" step="0.1" value="${state.opts.pH}"></label>
        </div>
        <label class="dock-inline"><input type="checkbox" id="dk-metals"${state.opts.keepMetals ? ' checked' : ''}> Metalleri koru</label>
        <div class="dock-row" style="margin-top:6px"><button type="button" class="btn primary small" id="dk-prep">Hazırla</button></div>
        ${prepared ? `<p class="dock-status">Hazır: <b>${prepared.donors}</b> hidrojen bağı vericisi, ${prepared.hydrogens} polar hidrojen, ${prepared.atomCount} atom</p>
          <details class="dock-det"><summary>Hazırlık günlüğü (${prepared.log.length})</summary><ul class="dock-log">${prepared.log.slice(0, 40).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>` : '<p class="dock-note muted">Polar hidrojen eklenmeden hidrojen bağı vericileri sayılmaz.</p>'}`
        : '<p class="dock-status muted">Seçilmedi</p>'}
      </div>`;
    }
    function cardLigand() {
      const l = state.ligand;
      const s = l && l.summary;
      const changed = l && l.changes ? l.changes.filter((c) => c.kind) : [];
      // pKa'sı pH'a çok yakın merkezler nötr bırakılır; kullanıcı bunu bilsin
      const edge = l && l.sites ? l.sites.filter((c) => c.borderline) : [];
      return `<div class="dock-group" data-step="2">
        <h3>2-4 · Ligand, 3B yapı ve protonasyon</h3>
        <div class="dock-row">
          <button type="button" class="btn ghost small" id="dk-use-lig">Açık molekülü kullan</button>
          <button type="button" class="btn ghost small" id="dk-lig-text">SMILES / ad…</button>
          <button type="button" class="btn ghost small" id="dk-lig-draw">Çizimden al</button>
        </div>
        <div class="dock-box-grid">
          <label>Halka konformeri${sel('dk-confs', [[1, '1 (hızlı)'], [2, '2'], [4, '4'], [8, '8 (geniş)']].map(([a, b]) => [String(a), b]), String(state.opts.conformers))}</label>
        </div>
        ${l ? `<p class="dock-status"><b>${esc(l.name)}</b> · ${s.heavy} ağır atom · ${l.torsions} dönebilen bağ · ${fmt(s.mass, 2)} g/mol · net yük ${l.charge}</p>
          ${l.conformers && l.conformers.length ? `<p class="dock-status muted">${l.conformers.length} halka konformeri hazır.</p>` : ''}
          ${changed.length ? `<p class="dock-status">pH ${state.opts.pH}: ${changed.map((c) => `${esc(c.group || '')} ${c.kind === 'asit' ? '−1' : '+1'}`).join(', ')}</p>` : '<p class="dock-status muted">Bu pH’ta iyonlaşan merkez yok.</p>'}
          ${edge.length ? `<p class="dock-status warn-soft">pH’a çok yakın merkez (${edge.map((c) => `${esc(c.group || '')} pKa ${fmt(c.pka, 1)}`).join(', ')}): nötr tür kullanıldı.</p>` : ''}
          ${l.torsions > 10 ? '<p class="dock-warn">10’dan çok dönebilen bağ: arama uzun sürer, titizliği artırın.</p>' : ''}`
        : '<p class="dock-status muted">Seçilmedi</p>'}
      </div>`;
    }
    function cardSite() {
      const list = state.pockets;
      const s = state.site;
      return `<div class="dock-group" data-step="5">
        <h3>5 · Aktif bölge</h3>
        <div class="dock-row">
          <button type="button" class="btn ghost small" id="dk-pockets">Cepleri bul</button>
          <button type="button" class="btn ghost small" id="dk-site-crystal">Kristal liganddan</button>
        </div>
        ${list.length ? `<table class="dock-pockets"><thead><tr><th>#</th><th>Hacim (Å³)</th><th title="Cep noktalarının ortalama gömülülüğü: yedi doğrultudan kaçı proteinle kapalı">Gömülülük (7&apos;de)</th><th>Kalıntı</th></tr></thead><tbody>
          ${list.map((p, i) => `<tr data-pocket="${i}"${s === p ? ' class="sel"' : ''}><td>${p.rank}</td><td class="num">${fmt(p.volume, 0)}</td><td class="num">${fmt(p.buried, 1)}</td><td>${p.residues.length}</td></tr>`).join('')}
        </tbody></table>` : '<p class="dock-status muted">Henüz taranmadı</p>'}
        ${s ? `<p class="dock-status">Seçili bölge: merkez ${fmt(s.center.x, 1)} / ${fmt(s.center.y, 1)} / ${fmt(s.center.z, 1)}${s.volume ? ` · ${fmt(s.volume, 0)} Å³` : ''}
          <br><span class="muted">Çeper: ${s.residues.slice(0, 8).map((r) => esc(`${r.resn}${r.resi}`)).join(', ')}${s.residues.length > 8 ? '…' : ''}</span></p>` : ''}
      </div>`;
    }
    function cardBox() {
      const b = state.box;
      if (!b) return '<div class="dock-group" data-step="6"><h3>6 · Arama kutusu</h3><p class="dock-status muted">Önce bir bölge seçin</p></div>';
      const B = Box();
      const vox = B.voxels(b, state.opts.spacing);
      const lig = state.ligand ? span(state.ligand.molblock) : 0;
      const fitVol = state.site && state.site.points && state.site.points.length ? B.volume(B.fit(state.site.points, { pad: 4 })) : 0;
      const warns = B.warnings(b, { spacing: state.opts.spacing, ligandSpan: lig, outside: outsideCount(b), fitVolume: fitVol });
      return `<div class="dock-group" data-step="6">
        <h3>6 · Arama kutusu (Å)</h3>
        <div class="dock-box-grid">
          <label>Merkez X<input type="number" id="dk-cx" step="0.5" value="${b.cx}"></label>
          <label>Kenar X<input type="number" id="dk-sx" step="0.5" min="${B.MIN_SIZE}" max="${B.MAX_SIZE}" value="${b.sx}"></label>
          <label>Merkez Y<input type="number" id="dk-cy" step="0.5" value="${b.cy}"></label>
          <label>Kenar Y<input type="number" id="dk-sy" step="0.5" min="${B.MIN_SIZE}" max="${B.MAX_SIZE}" value="${b.sy}"></label>
          <label>Merkez Z<input type="number" id="dk-cz" step="0.5" value="${b.cz}"></label>
          <label>Kenar Z<input type="number" id="dk-sz" step="0.5" min="${B.MIN_SIZE}" max="${B.MAX_SIZE}" value="${b.sz}"></label>
        </div>
        <div class="dock-row">
          <button type="button" class="btn ghost small" id="dk-fit-site">Cebe sığdır</button>
          <button type="button" class="btn ghost small" id="dk-fit-prot">Proteine ortala</button>
        </div>
        <p class="dock-status">Hacim ${fmt(B.volume(b), 0)} Å³ · ızgara ${vox.nx}×${vox.ny}×${vox.nz} (${fmt(vox.points / 1000, 0)} bin nokta)</p>
        <p class="dock-note muted">Kutu kenarındaki tutamakları sahnede sürükleyin: karşı yüz yerinde kalır, Alt ile iki yüz birden.</p>
        ${warns.map((w) => `<p class="${w.level === 'note' ? 'dock-note muted' : 'dock-warn'}">${esc(w.text)}</p>`).join('')}
      </div>`;
    }
    /** Ligandın başlangıç konumunda kutu dışında kalan ağır atom sayısı. */
    function outsideCount(b) {
      const l = state.ligand;
      if (!l) return 0;
      try { return Box().outside(b, Lig().parse(l.molblock).atoms.filter((a) => a.el !== 'H')); } catch { return 0; }
    }
    function span(molblock) {
      try {
        const a = Lig().parse(molblock).atoms.filter((x) => x.el !== 'H');
        let m = 0;
        for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) {
          const d = Math.hypot(a[i].x - a[j].x, a[i].y - a[j].y, a[i].z - a[j].z);
          if (d > m) m = d;
        }
        return m;
      } catch { return 0; }
    }
    function cardOptions() {
      const o = state.opts;
      const res = state.site ? state.site.residues.slice(0, 20) : [];
      return `<div class="dock-group" data-step="7">
        <h3>7 · Motor ayarları</h3>
        <div class="dock-box-grid">
          <label>Skorlama${sel('dk-scoring', SCORINGS, o.scoring)}</label>
          <label>Kip${sel('dk-mode', MODES, o.mode)}</label>
          <label>Titizlik${sel('dk-exh', [[1, 'Hızlı (1)'], [4, 'Dengeli (4)'], [8, 'İyi (8)'], [16, 'Hassas (16)'], [32, 'Çok hassas (32)']].map(([a, b]) => [String(a), b]), String(o.exhaustiveness))}</label>
          <label>Poz sayısı<input type="number" id="dk-modes" min="1" max="50" step="1" value="${o.numModes}"></label>
          <label>Enerji aralığı<input type="number" id="dk-erange" min="1" max="10" step="0.5" value="${o.energyRange}"></label>
          <label>Tohum<input type="number" id="dk-seed" step="1" value="${o.seed}"></label>
        </div>
        <details class="dock-det"><summary>Esnek yan zincirler (${state.flex.length}/6)</summary>
          ${res.length ? `<div class="dock-flex">${res.map((r) => `<label class="dock-inline"><input type="checkbox" data-flex="${esc(r.key)}"${state.flex.includes(r.key) ? ' checked' : ''}> ${esc(`${r.resn}${r.resi}`)}${r.chain ? ` ${esc(r.chain)}` : ''}</label>`).join('')}</div>
          <p class="dock-note muted">Her esnek kalıntı aramayı yavaşlatır; en çok 6 kalıntı.</p>` : '<p class="dock-note muted">Önce bir bölge seçin.</p>'}
        </details>
      </div>`;
    }
    function cardRun() {
      return `<div class="dock-run" data-step="7b">
        ${state.running
    ? `<button type="button" class="btn ghost" id="dk-cancel">İptal</button>
           <progress id="dk-progress" max="1" value="${state.progress}"></progress>`
    : '<button type="button" class="btn primary" id="dk-run">Yerleştir</button>'}
        <span class="dock-progress-text" role="status" aria-live="polite">${esc(state.phase)}</span>
        <p class="dock-note muted">${TIP}</p>
      </div>`;
    }
    function render() {
      if (!els.side) return;
      const warn = dockEngine.isolated() ? '' : '<p class="dock-warn" id="dock-warn">Yerleştirme için çok iş parçacıklı WebAssembly gerekir; masaüstü uygulamasında çalışır.</p>';
      html(els.side, [warn, cardProtein(), cardLigand(), cardSite(), cardBox(), cardOptions(), cardRun()].join(''));
      bindSide();
      renderResults();
    }
    function renderRun() {
      const pr = $('#dk-progress');
      if (pr) pr.value = state.progress;
      const t = $('.dock-progress-text');
      if (t) t.textContent = state.phase;
    }
    function renderBox() {
      const b = state.box;
      if (!b) return;
      for (const k of ['cx', 'cy', 'cz', 'sx', 'sy', 'sz']) {
        const n = $(`#dk-${k}`);
        if (n && doc.activeElement !== n) n.value = b[k];
      }
    }
    function bindSide() {
      on('#dk-use-rec', 'click', useOpenReceptor);
      on('#dk-open-rec', 'click', () => { if (els.file) els.file.click(); });
      on('#dk-prep', 'click', prepareProtein);
      on('#dk-chain', 'change', (e) => { state.opts.chain = e.target.value; });
      on('#dk-water', 'change', (e) => { state.opts.waters = e.target.value; });
      on('#dk-het', 'change', (e) => { state.opts.hetero = e.target.value; });
      on('#dk-ph', 'change', (e) => { state.opts.pH = Math.max(0, Math.min(14, Number(e.target.value) || 7.4)); });
      on('#dk-metals', 'change', (e) => { state.opts.keepMetals = e.target.checked; });
      on('#dk-use-lig', 'click', useOpenLigand);
      on('#dk-lig-text', 'click', () => ctx.askLigand && ctx.askLigand());
      on('#dk-lig-draw', 'click', () => ctx.fromDrawing && ctx.fromDrawing());
      on('#dk-confs', 'change', (e) => { state.opts.conformers = Number(e.target.value) || 1; });
      on('#dk-pockets', 'click', findPockets);
      on('#dk-site-crystal', 'click', siteFromCrystal);
      els.side.querySelectorAll('tr[data-pocket]').forEach((tr) => tr.addEventListener('click', () => chooseSite(Number(tr.dataset.pocket))));
      for (const k of ['cx', 'cy', 'cz', 'sx', 'sy', 'sz']) {
        on(`#dk-${k}`, 'change', () => {
          const b = { ...state.box };
          for (const kk of ['cx', 'cy', 'cz', 'sx', 'sy', 'sz']) {
            const n = $(`#dk-${kk}`);
            if (n) b[kk] = Number(n.value) || 0;
          }
          state.box = Box().make(b);
          render();
          drawScene(false);
        });
      }
      on('#dk-fit-site', 'click', () => { if (state.site) { state.box = Box().fit(state.site.points, { pad: 4 }); render(); drawScene(false); } });
      on('#dk-fit-prot', 'click', () => {
        const atoms = proteinAtoms();
        if (!atoms.length) return;
        state.box = Box().fit(atoms, { pad: 2, max: Box().MAX_SIZE });
        render();
        drawScene(false);
      });
      on('#dk-scoring', 'change', (e) => { state.opts.scoring = e.target.value; });
      on('#dk-mode', 'change', (e) => { state.opts.mode = e.target.value; });
      on('#dk-exh', 'change', (e) => { state.opts.exhaustiveness = Number(e.target.value) || 8; });
      on('#dk-modes', 'change', (e) => { state.opts.numModes = Number(e.target.value) || 9; });
      on('#dk-erange', 'change', (e) => { state.opts.energyRange = Number(e.target.value) || 3; });
      on('#dk-seed', 'change', (e) => { state.opts.seed = Number(e.target.value) || 0; });
      els.side.querySelectorAll('[data-flex]').forEach((cb) => cb.addEventListener('change', () => {
        const key = cb.dataset.flex;
        if (cb.checked) { if (state.flex.length >= 6) { cb.checked = false; toast('En çok 6 esnek kalıntı seçilebilir.', 'warn'); return; } state.flex.push(key); }
        else state.flex = state.flex.filter((k) => k !== key);
        const sum = $('details[class="dock-det"] summary');
        if (sum) sum.textContent = `Esnek yan zincirler (${state.flex.length}/6)`;
      }));
      on('#dk-run', 'click', run);
      on('#dk-cancel', 'click', cancel);
    }

    /* ---------------- çizim: sağ pano ---------------- */
    function renderResults() {
      if (!els.results) return;
      const r = state.result;
      if (!r) {
        html(els.results, `<div class="dock-pose-head"><h3>Pozlar</h3></div><p class="dock-note muted">Arama yapılmadı. ${esc(TIP)}</p>`);
        return;
      }
      if (r.score && !r.poses.length) {
        html(els.results, `<div class="dock-pose-head"><h3>Yalnız skor</h3></div>
          <table class="dock-terms"><tbody>
            <tr><td>Tahmini bağlanma skoru</td><td class="num">${fmt(r.score.total, 3)} kcal/mol</td></tr>
            <tr><td>Moleküller arası</td><td class="num">${fmt(r.score.intermolecular, 3)}</td></tr>
            <tr><td>Molekül içi</td><td class="num">${fmt(r.score.internal, 3)}</td></tr>
            <tr><td>Burulma cezası</td><td class="num">${fmt(r.score.torsional, 3)}</td></tr>
            <tr><td>Bağlanmamış durum</td><td class="num">${fmt(r.score.unbound, 3)}</td></tr>
          </tbody></table><p class="dock-note muted">${esc(TIP)}</p>`);
        return;
      }
      const rows = state.rows;
      const c = state.contacts;
      const pose = currentPose();
      const row = rows[state.selected] || {};
      const rd = redockRmsd();
      html(els.results, `
        <div class="dock-pose-head"><h3>Pozlar</h3><span class="muted">${r.poses.length} poz · ${(r.ms / 1000).toFixed(1)} sn${r.cancelled ? ' · iptal' : ''}</span></div>
        <table class="dock-poses"><thead><tr><th>#</th><th title="${esc(TIP)}">Skor*</th><th>a.s.</th><th>ü.s.</th><th>Küme</th><th title="Skor / ağır atom">Verim</th></tr></thead><tbody>
          ${rows.map((x, i) => `<tr data-pose="${i}"${i === state.selected ? ' class="sel"' : ''}>
            <td>${x.pose}</td><td class="num">${fmt(x.score, 2)}</td><td class="num">${fmt(x.rmsdLb, 2)}</td>
            <td class="num">${fmt(x.rmsdUb, 2)}</td><td>${esc(x.cluster)}</td><td class="num">${fmt(x.efficiency, 3)}</td></tr>`).join('')}
        </tbody></table>
        <p class="dock-note muted">*${esc(TIP)}</p>
        ${pose ? `<div class="dock-pose-head"><h3>Seçili poz ${row.pose}</h3></div>
          <table class="dock-terms"><tbody>
            <tr><td>Moleküller arası</td><td class="num">${fmt(pose.inter, 3)}</td></tr>
            <tr><td>Molekül içi</td><td class="num">${fmt(pose.intra, 3)}</td></tr>
            <tr><td>Burulma cezası</td><td class="num">${fmt(row.torsional, 3)}</td></tr>
            <tr><td>Kutu kenarına uzaklık</td><td class="num">${fmt(row.edge, 1)} Å</td></tr>
          </tbody></table>
          ${(row.warnings || []).map((w) => `<p class="dock-warn">${esc(w)}</p>`).join('')}` : ''}
        ${rd ? `<p class="dock-status">Kristal poza göre RMSD: <b>${rd.rmsd != null ? `${fmt(rd.rmsd, 2)} Å` : '—'}</b>${rd.rmsd == null ? ` <span class="muted">(ligand ${rd.n} atom, kristal ${rd.ref} atom: karşılaştırılamaz)</span>` : `${rd.rmsd <= 2 ? ' <span class="muted">— kristal pozu yeniden bulundu</span>' : ''}`}</p>` : ''}
        ${c ? `<div class="dock-pose-head"><h3>Etkileşimler (${c.contacts.length})</h3></div>
          <ul class="dock-contacts">${c.contacts.slice(0, 24).map((x) => `<li><b>${esc(typeName(x.type))}</b> ${esc(contactLabel(x, c))}${x.d != null ? ` · ${fmt(x.d, 2)} Å` : ''}</li>`).join('')}</ul>` : ''}
        <div class="dock-row">
          <button type="button" class="btn ghost small" id="dk-scene">Sahneye al</button>
          <button type="button" class="btn ghost small" id="dk-save">Yapı olarak kaydet</button>
          ${state.crystal ? '<button type="button" class="btn ghost small" id="dk-crystal">Kristal pozu göster</button>' : ''}
          <button type="button" class="btn ghost small" id="dk-diagram">2B diyagram</button>
          <button type="button" class="btn ghost small" id="dk-csv">CSV</button>
          <button type="button" class="btn ghost small" id="dk-report">Rapor</button>
          <button type="button" class="btn ghost small" id="dk-project">Projeye kaydet</button>
          <button type="button" class="btn ghost small" id="dk-calc">Hesaba al</button>
          <button type="button" class="btn ghost small" id="dk-export">Dışa aktar…</button>
        </div>`);
      els.results.querySelectorAll('tr[data-pose]').forEach((tr) => tr.addEventListener('click', () => selectPose(Number(tr.dataset.pose))));
      const tb = els.results.querySelector('.dock-poses tbody');
      if (tb) {
        tb.tabIndex = 0;
        tb.addEventListener('keydown', (e) => {
          if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
          e.preventDefault();
          selectPose(state.selected + (e.key === 'ArrowDown' ? 1 : -1));
          const t2 = els.results.querySelector('.dock-poses tbody');
          if (t2) t2.focus();
        });
      }
      const b = (id, fn) => { const n = els.results.querySelector(id); if (n) n.addEventListener('click', fn); };
      b('#dk-scene', toMainScene);
      b('#dk-save', () => exportPose('sdf'));
      b('#dk-crystal', showCrystal);
      b('#dk-diagram', toDiagram);
      b('#dk-csv', exportCsv);
      b('#dk-report', exportReport);
      b('#dk-project', saveToProject);
      b('#dk-calc', poseToCalc);
      b('#dk-export', () => ctx.askExport && ctx.askExport());
    }
    // Tür adları 2B diyagramla aynı sözlükten gelir (çeviri ve renkler tek yerde)
    const typeName = (t) => (M3D.IxDraw && M3D.IxDraw.STYLE[t] ? M3D.IxDraw.STYLE[t].name : t);
    function contactLabel(x, res) {
      const g = res.groups && res.groups.find((q) => q.key === x.group);
      return g ? g.label : (x.resn ? `${x.resn}${x.resi || ''}` : '');
    }

    /* ---------------- dışa aktarma ---------------- */
    function poseMolblock() {
      const pose = currentPose();
      if (!pose || !state.ligand) return null;
      return Results().poseToMolblock(state.ligand.molblock, pose.pdbqt, state.ligand.atomMap).molblock;
    }
    function toMainScene() {
      const mb = poseMolblock();
      if (!mb) { toast('Önce bir poz seçin.', 'error'); return; }
      if (!ctx.toScene) { toast('Sahneye alma bu ekranda yok.', 'error'); return; }
      ctx.toScene({
        receptor: state.protein && state.protein.prepared ? state.protein.prepared.pdb : null,
        pose: mb, name: `${state.ligand.name} pozu`,
      });
    }
    function toDiagram() {
      const mb = poseMolblock();
      if (!mb || !ctx.toDiagram) { toast('2B diyagram bu ekranda yok.', 'error'); return; }
      ctx.toDiagram({ receptor: state.protein.prepared.pdb, pose: mb, name: state.ligand.name });
    }
    // Dosya adı: SMILES gibi girdiler yol/dosya için geçersiz imler taşıyabilir
    function fileBase(fallback) {
      const raw = String((state.ligand && state.ligand.name) || '').trim();
      const safe = raw.replace(/[\\/:*?"<>|#%&{}$!'`;=@+\u0000-\u001f]/g, '_').replace(/\s+/g, ' ').replace(/^[._ ]+|[._ ]+$/g, '').slice(0, 40);
      return safe || fallback;
    }
    function exportCsv() {
      if (!state.rows.length) return;
      const csv = Results().toCsv(state.rows);
      saveOutput({ name: `${fileBase('yerlestirme')}-pozlar.csv`, text: csv, filterName: 'CSV tablosu', ext: 'csv' });
    }
    function exportPose(kind) {
      const pose = currentPose();
      if (!pose) { toast('Önce bir poz seçin.', 'error'); return; }
      const name = `${fileBase('poz')}-${state.selected + 1}`;
      if (kind === 'pdbqt') saveOutput({ name: `${name}.pdbqt`, text: pose.pdbqt, filterName: 'Yerleştirme yapısı', ext: 'pdbqt' });
      else if (kind === 'sdf' || kind === 'mol') {
        const mb = poseMolblock();
        if (mb) saveOutput({ name: `${name}.${kind}`, text: kind === 'sdf' ? `${mb}$$$$\n` : mb, filterName: 'Molekül dosyası', ext: kind });
      } else saveOutput({ name: `${name}.pdb`, text: pdbqtToPdb(pose.pdbqt), filterName: 'PDB yapısı', ext: 'pdb' });
    }
    function poseToCalc() {
      const mb = poseMolblock();
      if (!mb) { toast('Önce bir poz seçin.', 'error'); return; }
      if (!M3D.CalcLayers || !ctx.toCalc) { toast('Hesap ekranı bu sürümde yok.', 'error'); return; }
      try {
        const prot = Prep().parse(state.protein.prepared.pdb).atoms.map((a, i) => ({
          x: a.x, y: a.y, z: a.z, elem: a.el, atom: a.name, resn: a.resn, resi: a.resi, chain: a.chain, hetflag: !!a.het, index: i,
        }));
        const cluster = M3D.CalcLayers.dockedCluster(prot, mb, { radius: 6 });
        ctx.toCalc(cluster, `${state.ligand.name} pozu`);
      } catch (e) { toast(`Hesaba alınamadı: ${e.message}`, 'error'); }
    }
    /** Koşuyu projeye yazar: hazırlık özeti, kutu, ayarlar, poz tablosu, temaslar ve en iyi pozun yapısı. */
    function saveToProject() {
      const r = state.result;
      if (!r || !state.rows.length) { toast('Önce bir arama çalıştırın.', 'error'); return; }
      if (!ctx.saveRun) { toast('Proje kaydı bu ekranda yok.', 'error'); return; }
      const p = state.protein;
      const l = state.ligand;
      const c = state.contacts;
      const rd = redockRmsd();
      const rec = {
        name: `${l.name} · ${p.name}`,
        date: new Date().toISOString(),
        receptor: { name: p.name, chains: p.inspect.chains.length, donors: p.prepared.donors, hydrogens: p.prepared.hydrogens, atoms: p.prepared.atomCount },
        ligand: { name: l.name, heavy: l.summary.heavy, torsions: l.torsions, charge: l.charge, mass: l.summary.mass },
        site: state.site ? { cx: state.site.center.x, cy: state.site.center.y, cz: state.site.center.z, volume: state.site.volume || 0 } : {},
        box: state.box ? { ...state.box, spacing: state.opts.spacing } : {},
        opts: { scoring: state.opts.scoring, mode: state.opts.mode, exhaustiveness: state.opts.exhaustiveness, numModes: state.opts.numModes, energyRange: state.opts.energyRange, seed: state.opts.seed, flex: state.flex.length, ms: r.ms },
        poses: state.rows.map((x) => ({ pose: x.pose, score: x.score, rmsdLb: x.rmsdLb, rmsdUb: x.rmsdUb, cluster: x.cluster, efficiency: x.efficiency })),
        contacts: c ? c.contacts.slice(0, 80).map((x) => ({ type: x.type, label: contactLabel(x, c), d: x.d })) : [],
        best: poseMolblock(),
        rmsd: rd && rd.rmsd != null ? rd.rmsd : null,
      };
      const n = ctx.saveRun(rec);
      toast(n ? `Projeye kaydedildi (${n} yerleştirme kaydı).` : 'Projeye kaydedildi.');
    }

    /** PDF rapor: hazırlık, bölge, kutu, ayarlar, poz tablosu, temaslar ve tahmin uyarısı. */
    async function exportReport() {
      const r = state.result;
      if (!r) { toast('Önce bir arama çalıştırın.', 'error'); return; }
      const p = state.protein;
      const l = state.ligand;
      const rows = state.rows;
      const c = state.contacts;
      const tbl = (head, body) => `<table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>`;
      const doc2 = `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Yerleştirme raporu</title>
        <style>body{font:12px/1.5 system-ui,sans-serif;color:#15202e;margin:28px}h1{font-size:19px;margin:0 0 4px}
        h2{font-size:14px;margin:18px 0 6px;border-bottom:1px solid #d7dde6;padding-bottom:3px}
        table{border-collapse:collapse;width:100%;font-size:11.5px;margin:6px 0}th,td{border:1px solid #d7dde6;padding:4px 6px;text-align:left}
        th{background:#f2f5f9}.num{text-align:right}.warn{background:#fff6e5;border:1px solid #e8c37a;padding:8px;border-radius:4px}
        .muted{color:#5b6775}</style></head><body>
        <h1>Yerleştirme raporu</h1>
        <p class="muted">${esc(company ? company() : '')} · ${new Date().toLocaleString('tr-TR')}</p>
        <p class="warn"><b>Sonuçlar tahmindir.</b> Skor deneysel bağlanma afinitesi ya da biyolojik etkinlik değildir;
        farklı ligandların skorları ancak kaba bir sıralama verir. Deneysel doğrulama gerekir.</p>
        <h2>1 · Protein hazırlığı</h2>
        <p>${esc(p.name)} · ${p.inspect.chains.length} zincir · zincir seçimi: ${esc(state.opts.chain)} · su: ${esc(state.opts.waters)} ·
        yabancı grup: ${esc(state.opts.hetero)} · pH ${state.opts.pH}</p>
        <p>Hazırlıktan sonra: ${p.prepared.donors} hidrojen bağı vericisi, ${p.prepared.hydrogens} polar hidrojen, ${p.prepared.atomCount} atom.</p>
        <h2>2 · Ligand</h2>
        <p>${esc(l.name)} · ${l.summary.heavy} ağır atom · ${l.torsions} dönebilen bağ · ${fmt(l.summary.mass, 2)} g/mol · net yük ${l.charge}</p>
        <h2>3 · Aktif bölge ve kutu</h2>
        <p>${state.site ? `Bölge merkezi ${fmt(state.site.center.x, 2)} / ${fmt(state.site.center.y, 2)} / ${fmt(state.site.center.z, 2)}${state.site.volume ? ` · hacim ${fmt(state.site.volume, 0)} Å³` : ''}` : 'Bölge elle verildi'}</p>
        <p>Kutu: merkez ${fmt(state.box.cx, 2)} / ${fmt(state.box.cy, 2)} / ${fmt(state.box.cz, 2)} · kenar ${state.box.sx} × ${state.box.sy} × ${state.box.sz} Å · ızgara aralığı ${state.opts.spacing} Å</p>
        <h2>4 · Motor ayarları</h2>
        <p>Skorlama: ${esc(SCORINGS.find((s) => s[0] === state.opts.scoring)[1])} · kip: ${esc(MODES.find((m) => m[0] === state.opts.mode)[1])} ·
        titizlik ${state.opts.exhaustiveness} · poz sayısı ${state.opts.numModes} · enerji aralığı ${state.opts.energyRange} kcal/mol · tohum ${state.opts.seed}
        ${state.flex.length ? ` · esnek yan zincir: ${state.flex.length}` : ''} · süre ${(r.ms / 1000).toFixed(1)} sn</p>
        <h2>5 · Pozlar</h2>
        ${tbl(['Poz', 'Skor* (kcal/mol)', 'RMSD a.s.', 'RMSD ü.s.', 'Küme', 'Ligand verimi'],
    rows.map((x) => `<tr><td>${x.pose}</td><td class="num">${fmt(x.score, 2)}</td><td class="num">${fmt(x.rmsdLb, 2)}</td><td class="num">${fmt(x.rmsdUb, 2)}</td><td>${esc(x.cluster)}</td><td class="num">${fmt(x.efficiency, 3)}</td></tr>`).join(''))}
        <p class="muted">*Tahmini skor.</p>
        <h2>6 · En iyi pozun etkileşimleri</h2>
        ${c ? tbl(['Tür', 'Kalıntı', 'Uzaklık (Å)'], c.contacts.slice(0, 40).map((x) => `<tr><td>${esc(typeName(x.type))}</td><td>${esc(contactLabel(x, c))}</td><td class="num">${fmt(x.d, 2)}</td></tr>`).join('')) : '<p class="muted">Etkileşim çözümlemesi yok.</p>'}
        </body></html>`;
      const name = `${fileBase('yerlestirme')}-rapor`;
      const r2 = await exportPDF(doc2, `${name}.pdf`);
      if (r2 === null) saveOutput({ name: `${name}.html`, text: doc2, filterName: 'HTML rapor', ext: 'html' });
    }

    // Ekran açıkken yan paneller gizlenir: 3B sahneye yer kalır. Çıkışta geri gelir.
    let panelsBack = null;
    let panelsMine = false;
    function focusPanels(on) {
      const P = M3D.Panels;
      if (!P || !P.focus) return;
      if (on) {
        if (!P.focusing()) { P.focus(true, panelsBack); panelsMine = true; }
      } else if (panelsMine && P.focusing()) { panelsBack = P.focus(false); panelsMine = false; }
    }
    function activate() {
      ensureViewer();
      focusPanels(true);
      render();
      if (state.protein) drawScene(false);
      if (v) { v.v.resize(); v.v.render(); }
      // Paneller gizlendikten sonra sahne genişler: bir kare sonra yeniden ölçülür
      root.requestAnimationFrame(() => { if (v) { v.v.resize(); v.v.render(); } });
    }
    function deactivate() {
      focusPanels(false);
    }

    render();
    return {
      activate, deactivate, setReceptor, setLigandText, useOpenReceptor, useOpenLigand, run, cancel,
      exportPose, exportReport, exportCsv, poseToCalc, selectPose, findPockets, prepareProtein,
      _state: state, _viewer: () => v,
    };
  }

  M3D.Dock = { create, pdbqtToPdb, adElement };
})(typeof window !== 'undefined' ? window : globalThis);
