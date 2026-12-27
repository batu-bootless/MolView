/*
 * Kenetlenme çalışma alanı: reseptör + ligand seçimi, arama kutusu, Vina çalıştırma,
 * poz tablosu ve 3B gösterim. Kendi 3Dmol görüntüleyicisini yönetir (ana sahneden bağımsız).
 * Hazırlık (PDBQT) kimya iş parçacığında, kenetlenme motoru js/dock-engine.js'de.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  // AutoDock atom türü → element (poz PDBQT'sini 3Dmol için PDB'ye çevirirken)
  const AD2EL = { A: 'C', C: 'C', N: 'N', NA: 'N', NS: 'N', O: 'O', OA: 'O', OS: 'O', S: 'S', SA: 'S', H: 'H', HD: 'H', HS: 'H', P: 'P', F: 'F', CL: 'Cl', BR: 'Br', I: 'I', MG: 'Mg', ZN: 'Zn', CA: 'Ca', FE: 'Fe', MN: 'Mn', CU: 'Cu', K: 'K', NA_: 'Na' };
  function adElement(type) {
    const t = (type || '').toUpperCase();
    return AD2EL[t] || type.charAt(0).toUpperCase() + (type.length > 1 ? type.slice(1, 2).toLowerCase() : '');
  }
  // Poz PDBQT bloğu → geçerli PDB (element 77-78'e yazılır) ki 3Dmol doğru okusun
  function pdbqtToPdb(block) {
    const out = [];
    for (const l of block.split('\n')) {
      if (/^(ATOM|HETATM)/.test(l)) {
        const type = l.slice(77).trim();
        const el = adElement(type).padStart(2);
        out.push(l.slice(0, 66).padEnd(76) + el);
      }
    }
    return out.join('\n') + '\nEND\n';
  }

  function create(ctx) {
    const { els, engine, dockEngine, toast, setBusy, num, esc, getCurrent, company, exportPDF, saveOutput } = ctx;
    let v = null; // 3Dmol görüntüleyici
    let recModel = null;
    let poseModel = null;
    const state = {
      receptor: null, // { pdb, name, atomCount }
      ligand: null, // { input, name }
      box: { cx: 0, cy: 0, cz: 0, sx: 22, sy: 22, sz: 22 },
      exhaustiveness: 8,
      result: null, // { poses, log }
      selected: 0,
      running: false,
    };

    function ensureViewer() {
      if (v) return v;
      v = root.$3Dmol.createViewer(els.viewer, { backgroundColor: '#4a5a80', backgroundAlpha: 0, antialias: true });
      return v;
    }

    function fmt(n) { return num(n, 3); }

    // ---- Reseptör ----
    async function setReceptor(pdb, name) {
      if (!pdb || !/^(ATOM|HETATM)/m.test(pdb)) { toast('Geçerli bir protein (PDB) bulunamadı.', 'error'); return; }
      setBusy(true, 'Reseptör hazırlanıyor…');
      try {
        const r = await engine().receptorPdbqt(pdb, {});
        state.receptor = { pdb, name: name || 'Reseptör', atomCount: r.atomCount, pdbqt: r.pdbqt };
        // kutuyu reseptör merkezine al
        centerBoxOnReceptor();
        drawScene(true);
        renderStatus();
      } catch (e) {
        toast('Reseptör hazırlanamadı: ' + e.message, 'error');
      } finally { setBusy(false); }
    }
    function useOpenReceptor() {
      const c = getCurrent();
      if (!c || !c.info || !c.info.isMacro) { toast('Önce bir protein/makromolekül açın.', 'error'); return; }
      setReceptor(c.entry.data, c.entry.meta.label || c.entry.meta.title || c.entry.meta.pdbId || 'Protein');
    }

    // ---- Ligand ----
    function useOpenLigand() {
      const c = getCurrent();
      if (!c || !c.info || c.info.isMacro) { toast('Önce küçük bir molekül açın.', 'error'); return; }
      const m = c.entry.meta || {};
      const smiles = (m.props && m.props.SMILES) || null;
      state.ligand = { input: smiles || c.entry.data, name: m.label || m.title || 'Ligand' };
      renderStatus();
    }
    function setLigandText(text, name) {
      const t = (text || '').trim();
      if (!t) return;
      state.ligand = { input: t, name: name || t.slice(0, 40) };
      renderStatus();
    }

    // ---- Kutu ----
    function centerBoxOnReceptor() {
      if (!state.receptor) return;
      const coords = [];
      for (const l of state.receptor.pdb.split('\n')) {
        if (/^(ATOM|HETATM)/.test(l) && !/HOH/.test(l)) coords.push([+l.slice(30, 38), +l.slice(38, 46), +l.slice(46, 54)]);
      }
      if (!coords.length) return;
      let mnx = Infinity, mny = Infinity, mnz = Infinity, mxx = -Infinity, mxy = -Infinity, mxz = -Infinity;
      for (const [x, y, z] of coords) {
        mnx = Math.min(mnx, x); mny = Math.min(mny, y); mnz = Math.min(mnz, z);
        mxx = Math.max(mxx, x); mxy = Math.max(mxy, y); mxz = Math.max(mxz, z);
      }
      state.box.cx = +((mnx + mxx) / 2).toFixed(2);
      state.box.cy = +((mny + mxy) / 2).toFixed(2);
      state.box.cz = +((mnz + mxz) / 2).toFixed(2);
      syncBoxInputs();
    }
    function syncBoxInputs() {
      for (const k of ['cx', 'cy', 'cz', 'sx', 'sy', 'sz']) if (els[k]) els[k].value = state.box[k];
    }
    function readBoxInputs() {
      for (const k of ['cx', 'cy', 'cz', 'sx', 'sy', 'sz']) {
        const val = parseFloat(els[k] && els[k].value);
        if (Number.isFinite(val)) state.box[k] = val;
      }
    }

    // ---- 3B sahne ----
    function drawScene(zoom) {
      ensureViewer();
      v.removeAllModels();
      v.removeAllShapes();
      recModel = null; poseModel = null;
      if (state.receptor) {
        recModel = v.addModel(state.receptor.pdb, 'pdb', { keepH: false });
        recModel.setStyle({ predicate: (a) => !a.hetflag }, { cartoon: { color: 'spectrum', opacity: 0.75 } });
        recModel.setStyle({ predicate: (a) => a.hetflag && a.resn !== 'HOH' }, { stick: { radius: 0.12, colorscheme: 'Jmol' } });
      }
      drawBox();
      if (state.result && state.result.poses[state.selected]) drawPose(state.result.poses[state.selected]);
      if (zoom) v.zoomTo();
      v.render();
    }
    function drawBox() {
      if (!v) return;
      const b = state.box;
      v.addBox({
        center: { x: b.cx, y: b.cy, z: b.cz },
        dimensions: { w: b.sx, h: b.sy, d: b.sz },
        color: '#d7e6ff', opacity: 0.16, wireframe: false,
      });
      v.addBox({
        center: { x: b.cx, y: b.cy, z: b.cz },
        dimensions: { w: b.sx, h: b.sy, d: b.sz },
        color: '#ffffff', opacity: 0.9, wireframe: true,
      });
    }
    function drawPose(pose) {
      if (poseModel) { v.removeModel(poseModel); poseModel = null; }
      poseModel = v.addModel(pdbqtToPdb(pose.pdbqt), 'pdb', { keepH: true });
      poseModel.setStyle({}, { stick: { radius: 0.17, colorscheme: 'greenCarbon' }, sphere: { scale: 0.26, colorscheme: 'greenCarbon' } });
      v.render();
    }
    function updateBoxLive() {
      readBoxInputs();
      if (!v) return;
      v.removeAllShapes();
      drawBox();
      v.render();
    }

    // ---- Çalıştır ----
    async function run() {
      if (state.running) return;
      if (!state.receptor) { toast('Reseptör seçin.', 'error'); return; }
      if (!state.ligand) { toast('Ligand seçin.', 'error'); return; }
      if (!dockEngine.isolated()) { toast('Kenetlenme bu ortamda çalışmıyor (masaüstü uygulamasında kullanın).', 'error'); return; }
      readBoxInputs();
      state.running = true;
      els.run.disabled = true;
      setProgress(0, 'Ligand hazırlanıyor…');
      const t0 = Date.now();
      let phase = 'Kenetlenme çalışıyor…';
      const tick = setInterval(() => {
        if (!state.running) return;
        const s = Math.round((Date.now() - t0) / 1000);
        if (els.progressText) els.progressText.textContent = `${phase} (${s} sn)`;
      }, 1000);
      try {
        const lig = await engine().ligandPdbqt(state.ligand.input, state.ligand.name);
        if (lig.torsions >= 10) toast(`Ligand çok esnek (${lig.torsions} dönebilen bağ); kenetlenme uzun sürebilir. Daha hızlı sonuç için titizliği düşürün.`, 'info');
        setProgress(0.05, phase);
        const result = await dockEngine.dock({
          receptorPdbqt: state.receptor.pdbqt,
          ligandPdbqt: lig.pdbqt,
          box: state.box,
          exhaustiveness: state.exhaustiveness,
          onProgress: (p) => setProgress(0.05 + p * 0.93, phase),
          onLog: (s) => { if (/grid/i.test(s)) { phase = 'Enerji ızgarası hesaplanıyor…'; setProgress(0.08, phase); } else if (/docking/i.test(s)) { phase = 'Kenetlenme çalışıyor…'; } },
        });
        state.result = result;
        state.selected = 0;
        setProgress(1, `${result.poses.length} poz bulundu`);
        if (M3D.Activity) {
          const best = result.poses[0] && result.poses[0].energy;
          M3D.Activity.log({ type: 'analysis', action: 'dock', title: state.ligand.name, detail: `${result.poses.length} poz${best != null ? ` · ${Number(best).toFixed(1)} kcal/mol` : ''}` });
        }
        renderPoses();
        drawScene(true);
      } catch (e) {
        setProgress(0, '');
        toast('Kenetlenme başarısız: ' + e.message, 'error');
      } finally {
        clearInterval(tick);
        state.running = false;
        els.run.disabled = false;
      }
    }

    function setProgress(p, text) {
      if (els.progress) { els.progress.value = p; els.progress.hidden = p <= 0 && !text; }
      if (els.progressText) els.progressText.textContent = text || '';
    }

    function renderPoses() {
      const r = state.result;
      if (!r || !els.poses) return;
      const rows = r.poses.map((p, i) => `
        <tr data-pose="${i}" class="${i === state.selected ? 'sel' : ''}">
          <td>${i + 1}</td>
          <td class="num">${p.energy != null ? fmt(p.energy) : '—'}</td>
          <td class="num">${p.rmsdLb != null ? num(p.rmsdLb, 2) : '—'}</td>
          <td class="num">${p.rmsdUb != null ? num(p.rmsdUb, 2) : '—'}</td>
        </tr>`).join('');
      els.poses.innerHTML = `<table class="dock-poses"><thead><tr><th>Poz</th><th>Bağlanma (kcal/mol)</th><th>RMSD a.s.</th><th>RMSD ü.s.</th></tr></thead><tbody>${rows}</tbody></table>`;
      els.poses.querySelectorAll('tr[data-pose]').forEach((tr) => tr.addEventListener('click', () => {
        state.selected = Number(tr.dataset.pose);
        els.poses.querySelectorAll('tr[data-pose]').forEach((x) => x.classList.toggle('sel', Number(x.dataset.pose) === state.selected));
        if (state.result.poses[state.selected]) drawPose(state.result.poses[state.selected]);
      }));
      if (els.exportBtn) els.exportBtn.disabled = false;
      if (els.calcBtn) els.calcBtn.disabled = false;
    }

    function renderStatus() {
      if (els.recStatus) els.recStatus.textContent = state.receptor ? `${state.receptor.name} · ${state.receptor.atomCount} atom` : 'Seçilmedi';
      if (els.ligStatus) els.ligStatus.textContent = state.ligand ? state.ligand.name : 'Seçilmedi';
    }

    /** Seçili poz ve cebi, katmanlı hesap için Hesap ekranına alınır (js/calc-layers.js). */
    function poseToCalc() {
      const pose = state.result && state.result.poses[state.selected];
      if (!pose || !recModel || !poseModel || !ctx.toCalc) return;
      try {
        const c = M3D.CalcLayers.dockedCluster(recModel.selectedAtoms({}), poseModel.selectedAtoms({}), { cutoff: 4.5 });
        ctx.toCalc(c, `${state.receptor.name} · ${state.ligand.name} pozu ${state.selected + 1}`);
        toast(M3D.CalcLayers.clusterNote(c));
      } catch (err) {
        toast(String((err && err.message) || err), 'error');
      }
    }

    // ---- Dışa aktarma ----
    function exportPose(fmtKind) {
      const r = state.result;
      if (!r) return;
      const pose = r.poses[state.selected];
      if (fmtKind === 'pdb') {
        saveOutput({ name: `poz-${state.selected + 1}.pdb`, text: pdbqtToPdb(pose.pdbqt), filterName: 'PDB yapı dosyası', ext: 'pdb' });
      } else if (fmtKind === 'pdbqt') {
        saveOutput({ name: `poz-${state.selected + 1}.pdbqt`, text: pose.pdbqt, filterName: 'PDBQT dosyası', ext: 'pdbqt' });
      }
    }
    async function exportReport() {
      const r = state.result;
      if (!r) { toast('Önce kenetlenme çalıştırın.', 'error'); return; }
      const c = company();
      const date = new Date().toLocaleString('tr-TR', { dateStyle: 'long', timeStyle: 'short' });
      const b = state.box;
      const rows = r.poses.map((p, i) => `<tr><td>${i + 1}</td><td>${p.energy != null ? fmt(p.energy) : '—'}</td><td>${p.rmsdLb != null ? num(p.rmsdLb, 2) : '—'}</td><td>${p.rmsdUb != null ? num(p.rmsdUb, 2) : '—'}</td></tr>`).join('');
      const html = `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Kenetlenme raporu</title><style>
        @page { size:A4; margin:16mm; } body { font:10pt/1.4 'Segoe UI',Arial,sans-serif; color:#16202f; }
        .top { display:flex; justify-content:space-between; border-bottom:2px solid #16202f; padding-bottom:8px; } .top img { max-height:44px; }
        h1 { font-size:16pt; margin:12px 0 2px; } .sub { color:#5b687d; font-size:9pt; }
        table { width:100%; border-collapse:collapse; margin-top:8px; } th,td { border:1px solid #e7edf5; padding:4px 8px; text-align:left; } th { background:#f1f4f8; }
        dl { display:grid; grid-template-columns:auto 1fr; gap:2px 12px; } dt { color:#5b687d; } footer { margin-top:16px; font-size:8pt; color:#5b687d; }
      </style></head><body>
        <div class="top"><div>${c.logo ? `<img src="${esc(c.logo)}">` : `<b>${esc(c.name || 'MolView')}</b>`}</div><div class="sub">${esc(c.name)}<br>${esc(date)}</div></div>
        <h1>Moleküler kenetlenme raporu</h1>
        <dl><dt>Reseptör</dt><dd>${esc(state.receptor ? state.receptor.name : '—')} (${state.receptor ? state.receptor.atomCount : 0} atom)</dd>
        <dt>Ligand</dt><dd>${esc(state.ligand ? state.ligand.name : '—')}</dd>
        <dt>Arama kutusu</dt><dd>merkez (${b.cx}, ${b.cy}, ${b.cz}) · boyut ${b.sx}×${b.sy}×${b.sz} Å</dd>
        <dt>Titizlik</dt><dd>${state.exhaustiveness}</dd></dl>
        <table><thead><tr><th>Poz</th><th>Bağlanma (kcal/mol)</th><th>RMSD alt sınır</th><th>RMSD üst sınır</th></tr></thead><tbody>${rows}</tbody></table>
        <footer>MolView ile oluşturuldu. Kenetlenme sonuçları tahminidir; deneysel doğrulama gerektirir.</footer></body></html>`;
      const saved = await exportPDF(html, 'kenetlenme-raporu.pdf');
      if (saved) toast(`PDF kaydedildi: ${saved}`);
    }

    function activate() {
      ensureViewer();
      if (!dockEngine.isolated() && els.warn) els.warn.hidden = false;
      syncBoxInputs();
      renderStatus();
      requestAnimationFrame(() => { if (v) { v.resize(); drawScene(!state.result); } });
    }

    // ---- Olaylar ----
    if (els.useReceptor) els.useReceptor.addEventListener('click', useOpenReceptor);
    if (els.useLigand) els.useLigand.addEventListener('click', useOpenLigand);
    if (els.run) els.run.addEventListener('click', run);
    if (els.centerBtn) els.centerBtn.addEventListener('click', () => { centerBoxOnReceptor(); updateBoxLive(); });
    for (const k of ['cx', 'cy', 'cz', 'sx', 'sy', 'sz']) if (els[k]) els[k].addEventListener('input', updateBoxLive);
    if (els.exh) els.exh.addEventListener('change', (e) => { state.exhaustiveness = Number(e.target.value) || 8; });

    if (els.calcBtn) els.calcBtn.addEventListener('click', poseToCalc);
    return { activate, poseToCalc, setReceptor, setLigandText, useOpenReceptor, useOpenLigand, run, exportPose, exportReport, _state: state };
  }

  M3D.Dock = { create, pdbqtToPdb, adElement };
})(typeof window !== 'undefined' ? window : globalThis);
