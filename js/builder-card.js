/*
 * "Yapı kurucular" penceresi: polimer zinciri, dilim (yüzey) + adsorpsiyon, çözücü kutusu.
 * Hesap: js/polymer.js, js/slab.js, js/solvent-box.js (saf), grafik js/plot.js.
 *
 *   M3D.BuilderCard.open({ crystal, molecule, title, safe, to3D, openText, toast, save, sheet })
 *     crystal() → açık kristal ({lattice, atoms, dim}) ya da null
 *     molecule() → açık moleküldeki atomlar ([{el, x, y, z}]) ya da null
 *     to3D(smiles) → 3B mol dosyası (söz) · openText(ad, metin) → yapıyı sahnede açar
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const en = () => !!(M3D.I18N && M3D.I18N.lang === 'en');
  const T = (tr) => (en() && M3D.I18N ? M3D.I18N.t(tr) : tr);
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  const fmt = (v, d = 2) => (fin(v) ? (M3D.Plot ? M3D.Plot.fmtNum(v, d) : v.toFixed(d)) : '—');

  function h(tag, attrs, ...kids) {
    const n = root.document.createElement(tag);
    for (const [k, x] of Object.entries(attrs || {})) {
      if (k === 'text') n.textContent = x;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), x);
      else if (k === 'checked' || k === 'disabled' || k === 'value') n[k] = x;
      else if (x !== false && x != null) n.setAttribute(k, x === true ? '' : x);
    }
    n.append(...kids.flat().filter((x) => x != null && x !== false));
    return n;
  }
  const opt = (v, t) => h('option', { value: v, text: t, 'data-noi18n': true });
  const field = (label, el) => h('label', { class: 'pa-field' }, h('span', { text: label }), el);
  const num = (id, value, min, max, step, aria) => h('input', { type: 'number', id, class: 'num-input', value: String(value), min: String(min), max: String(max), step: String(step), 'aria-label': aria || id });

  let dlg = null;

  function open(o) {
    if (dlg) { dlg.show(); return dlg; }
    const doc = root.document;
    const PO = M3D.Polymer; const SL = M3D.Slab; const SB = M3D.SolventBox;
    if (!PO || !SL || !SB) { o.toast(T('Bu araç bu ortamda yok.'), 'error'); return null; }

    const S = { tab: 'poly', busy: false };
    const say = (m, k) => o.toast && o.toast(m, k);
    const safe = () => (o.safe ? o.safe() : 'yapi');
    const guard = (fn) => async () => {
      if (S.busy) return;
      S.busy = true;
      try { await fn(); } catch (e) { say(T(String((e && e.message) || e)), 'error'); } finally { S.busy = false; }
    };

    /* ---------- Polimer ---------- */
    const monA = h('select', { id: 'bd-mon-a', 'aria-label': T('Monomer') }, PO.MONOMERS.map((m) => opt(m.key, T(m.name))));
    const monB = h('select', { id: 'bd-mon-b', 'aria-label': T('İkinci monomer') }, [opt('', '—'), ...PO.MONOMERS.map((m) => opt(m.key, T(m.name)))]);
    const modeSel = h('select', { id: 'bd-mode', 'aria-label': T('Dizi') }, [['ardışık', 'Ardışık'], ['blok', 'Blok'], ['rastgele', 'Rastgele']].map(([v, t]) => opt(v, T(t))));
    const nUnits = num('bd-n', 20, 1, PO.MAX_UNITS, 1, T('Birim sayısı'));
    const tacSel = h('select', { id: 'bd-tac', 'aria-label': T('Taktisite') }, [['izotaktik', 'İzotaktik'], ['sindiyotaktik', 'Sindiyotaktik'], ['ataktik', 'Ataktik']].map(([v, t]) => opt(v, T(t))));
    const capSel = h('select', { id: 'bd-cap', 'aria-label': T('Uç grup') }, [['H', T('Hidrojen')], ['C', T('Metil')], ['O', T('Hidroksil')]].map(([v, t]) => opt(v, t)));
    const seedIn = num('bd-seed', 7, 0, 99999, 1, T('Tohum'));
    const distSel = h('select', { id: 'bd-dist', 'aria-label': T('Dağılım') }, [['flory', 'Flory–Schulz'], ['schulz', 'Schulz–Zimm']].map(([v, t]) => opt(v, t)));
    const pIn = num('bd-p', 0.98, 0.5, 0.9999, 0.001, T('Dönüşüm p'));
    const kIn = num('bd-k', 3, 0.2, 50, 0.1, T('Biçim çarpanı k'));
    const polyOut = h('p', { class: 'pa-note', id: 'bd-poly-out', 'data-noi18n': true });
    const polySmi = h('code', { class: 'bd-smiles', id: 'bd-poly-smiles', 'data-noi18n': true });
    const polyPlot = h('div', { class: 'bd-plot', id: 'bd-poly-plot' });

    const polySeq = () => {
      const kinds = [monA.value, monB.value].filter(Boolean);
      return PO.sequence(kinds, { n: Number(nUnits.value), mode: kinds.length > 1 ? modeSel.value : 'homo', seed: Number(seedIn.value) });
    };
    const polyOpts = () => ({ tacticity: tacSel.value, seed: Number(seedIn.value), caps: [capSel.value, capSel.value] });

    function polyRender() {
      let info = null;
      try { info = PO.info(polySeq(), polyOpts()); } catch (e) { polyOut.textContent = String((e && e.message) || e); polySmi.textContent = ''; return; }
      const unit = info.unitMass;
      const model = distSel.value;
      const d = PO.distribution(model === 'flory'
        ? { M0: unit, p: Number(pIn.value), max: 300 }
        : { M0: unit, model: 'schulz', k: Number(kIn.value), Nn: Number(nUnits.value), max: 300 });
      const parts = [
        `${T('zincir')} ${info.formula}`,
        `${T('kütle')} ${fmt(info.mass, 1)} g/mol`,
        `${T('birim kütlesi')} ${fmt(unit, 2)} g/mol`,
        `Mn ${fmt(d.Mn, 0)} · Mw ${fmt(d.Mw, 0)} · Đ ${fmt(d.pdi, 2)}`,
      ];
      polyOut.textContent = parts.join(' · ');
      polySmi.textContent = info.smiles;
      pIn.closest('.pa-field').hidden = model !== 'flory';
      kIn.closest('.pa-field').hidden = model === 'flory';
      const has = !!PO.monomer(monA.value).stereo;
      tacSel.closest('.pa-field').hidden = !has;
      modeSel.closest('.pa-field').hidden = !monB.value;
      if (M3D.Plot) {
        M3D.Plot.create(polyPlot, {
          xLabel: T('zincir uzunluğu (birim)'), yLabel: T('ağırlık payı'),
          series: [{ name: T('dağılım'), x: d.n, y: d.w, markers: false }],
          key: 'polimer-dagilim', ariaLabel: T('Molekül ağırlığı dağılımı'),
        });
      }
    }

    const polyBuild = guard(async () => {
      const seq = polySeq();
      const info = PO.info(seq, polyOpts());
      if (info.atoms > 600) throw new Error(`Zincirde ${info.atoms} atom olur; 3B kurulum için en çok 600`);
      if (!o.to3D) throw new Error(T('Bu araç bu ortamda yok.'));
      say(T('Zincir kuruluyor…'));
      const mol = await o.to3D(info.smiles, `${T('Polimer')} ${info.formula}`);
      if (!mol) throw new Error(T('Yapı kurulamadı.'));
      if (o.openText) o.openText(`${safe()}-polimer.mol`, mol);
    });

    const polyBox = h('div', { class: 'bd-body', hidden: true },
      h('div', { class: 'bd-row' }, field(T('Monomer'), monA), field(T('İkinci monomer'), monB), field(T('Dizi'), modeSel), field(T('Birim sayısı'), nUnits)),
      h('div', { class: 'bd-row' }, field(T('Taktisite'), tacSel), field(T('Uç grup'), capSel), field(T('Tohum'), seedIn),
        field(T('Dağılım'), distSel), field('p', pIn), field('k', kIn)),
      polyOut, polySmi, polyPlot);

    /* ---------- Dilim ---------- */
    const hIn = num('bd-h', 1, -9, 9, 1, 'h');
    const kIn2 = num('bd-k2', 1, -9, 9, 1, 'k');
    const lIn = num('bd-l', 1, -9, 9, 1, 'l');
    const layIn = num('bd-layers', 4, 1, 40, 1, T('Katman'));
    const vacIn = num('bd-vac', 15, 0, 60, 0.5, T('Vakum (Å)'));
    const termSel = h('select', { id: 'bd-term', 'aria-label': T('Sonlandırma') });
    const slabOut = h('p', { class: 'pa-note', id: 'bd-slab-out', 'data-noi18n': true });
    const siteSel = h('select', { id: 'bd-site', 'aria-label': T('Adsorpsiyon bölgesi') });
    const adsSel = h('select', { id: 'bd-ads', 'aria-label': T('Adsorbat') },
      [['H', 'H'], ['O', 'O'], ['CO', 'CO'], ['H2O', 'H₂O'], ['NH3', 'NH₃'], ['OH', 'OH'], ['açık', T('açık molekül')]].map(([v, t]) => opt(v, t)));
    const hgtIn = num('bd-height', 2, 0.5, 8, 0.05, T('Yükseklik (Å)'));
    let slab = null; let sites = [];

    const ADS = {
      H: [['H', 0, 0, 0]],
      O: [['O', 0, 0, 0]],
      OH: [['O', 0, 0, 0], ['H', 0, 0, 0.97]],
      CO: [['C', 0, 0, 0], ['O', 0, 0, 1.13]],
      H2O: [['O', 0, 0, 0], ['H', 0.76, 0, 0.59], ['H', -0.76, 0, 0.59]],
      NH3: [['N', 0, 0, 0], ['H', 0.94, 0, 0.38], ['H', -0.47, 0.81, 0.38], ['H', -0.47, -0.81, 0.38]],
    };

    function slabTerms() {
      const c = o.crystal ? o.crystal() : null;
      termSel.textContent = '';
      if (!c) return;
      try {
        const t = SL.terminations(c, { h: Number(hIn.value), k: Number(kIn2.value), l: Number(lIn.value) });
        t.forEach((x, i) => termSel.append(opt(String(x.shift), `${i + 1} · ${x.elements.join(', ')} · z ${fmt(x.z, 3)}`)));
      } catch (e) { /* sonlandırma okunamadı */ }
    }

    const slabBuild = guard(() => {
      const c = o.crystal ? o.crystal() : null;
      if (!c) throw new Error('Dilim için açık bir kristal yapı (CIF) gerekir.');
      slab = SL.slab(c, {
        h: Number(hIn.value), k: Number(kIn2.value), l: Number(lIn.value),
        layers: Number(layIn.value), vacuum: Number(vacIn.value), shift: Number(termSel.value || 0),
      });
      sites = SL.sites(slab);
      siteSel.textContent = '';
      sites.forEach((s, i) => siteSel.append(opt(String(i), `${T(s.kind)}${s.el ? ` · ${s.el}` : ''} · x ${fmt(s.p[0], 2)} y ${fmt(s.p[1], 2)}`)));
      slabOut.textContent = [
        `(${slab.hkl.join('')}) · ${slab.atoms.length} ${T('atom')}`,
        `${T('yüzey alanı')} ${fmt(slab.area, 2)} Å²`,
        `${T('kalınlık')} ${fmt(slab.thickness, 2)} Å`,
        `${T('vakum')} ${fmt(slab.vacuum, 1)} Å`,
        `${T('bölge')} ${sites.length}`,
      ].join(' · ');
    });

    const openSlab = guard(() => {
      if (!slab) slabBuild();
      if (!slab) return;
      const X = M3D.Crystal;
      if (!X || !o.openText) throw new Error(T('Yapı açılamadı.'));
      o.openText(`${safe()}-dilim-${slab.hkl.join('')}.cif`, X.toCif(slab));
    });

    const adsorbNow = guard(() => {
      if (!slab) slabBuild();
      if (!slab || !sites.length) throw new Error('Önce dilimi kurun.');
      let mol = ADS[adsSel.value];
      if (adsSel.value === 'açık') {
        const m = o.molecule ? o.molecule() : null;
        if (!m || !m.length) throw new Error('Açık bir molekül yok.');
        mol = m.map((a) => [a.el, a.x, a.y, a.z]);
      }
      const site = sites[Math.max(0, Math.min(sites.length - 1, Number(siteSel.value) || 0))];
      const out = SL.adsorb(slab, mol, { site, height: Number(hgtIn.value), name: adsSel.value === 'açık' ? T('molekül') : adsSel.value });
      const X = M3D.Crystal;
      if (!X || !o.openText) throw new Error(T('Yapı açılamadı.'));
      o.openText(`${safe()}-dilim-adsorpsiyon.cif`, X.toCif(out));
      slabOut.textContent = `${out.atoms.length} ${T('atom')} · ${T(site.kind)} ${T('bölgesine')} ${fmt(Number(hgtIn.value), 2)} Å`;
    });

    const slabBox = h('div', { class: 'bd-body', hidden: true },
      h('div', { class: 'bd-row' }, field('h', hIn), field('k', kIn2), field('l', lIn), field(T('Katman'), layIn), field(T('Vakum (Å)'), vacIn), field(T('Sonlandırma'), termSel)),
      h('div', { class: 'bd-row' },
        h('button', { type: 'button', class: 'btn ghost small', id: 'bd-slab-run', text: 'Dilimi kur', onclick: slabBuild }),
        h('button', { type: 'button', class: 'btn ghost small', id: 'bd-slab-open', text: 'Dilimi aç', onclick: openSlab })),
      slabOut,
      h('div', { class: 'bd-row' }, field(T('Adsorbat'), adsSel), field(T('Bölge'), siteSel), field(T('Yükseklik (Å)'), hgtIn),
        h('button', { type: 'button', class: 'btn ghost small', id: 'bd-adsorb', text: 'Adsorbatı yerleştir', onclick: adsorbNow })),
      h('p', { class: 'pa-note', text: 'Dilim, açık kristalin örgü vektörlerine göre verilen (hkl) düzleminden kesilir; vakum iki yüzey arasındaki boşluktur. Bölgeler üst yüzeydeki atomlardan bulunur.' }));

    /* ---------- Çözücü kutusu ---------- */
    const solSel = h('select', { id: 'bd-solvent', 'aria-label': T('Çözücü') }, SB.SOLVENTS.map((s) => opt(s.key, T(s.name))));
    const densIn = num('bd-density', 0.997, 0.1, 3, 0.001, T('Yoğunluk (g/cm³)'));
    const padIn = num('bd-pad', 10, 2, 40, 0.5, T('Kenar payı (Å)'));
    const boxIn = num('bd-box', 0, 0, 200, 0.5, T('Kutu kenarı (Å)'));
    const ionSel = h('select', { id: 'bd-ion', 'aria-label': T('İyon') }, [opt('', '—'), ...SB.IONS.map((i) => opt(i.key, `${T(i.name)} (${i.key})`))]);
    const ionIn = num('bd-ion-n', 0, 0, 200, 1, T('İyon sayısı'));
    const neutCb = h('input', { type: 'checkbox', id: 'bd-neutral', checked: true });
    const seedIn2 = num('bd-seed2', 11, 0, 99999, 1, T('Tohum'));
    const boxOut = h('p', { class: 'pa-note', id: 'bd-box-out', 'data-noi18n': true });
    let built = null;

    solSel.addEventListener('change', () => { const s = SB.solvent(solSel.value); if (s) densIn.value = String(s.density); });

    const boxBuild = guard(async () => {
      const s = SB.solvent(solSel.value);
      if (!s) throw new Error('Çözücü seçilmedi.');
      if (!o.to3D) throw new Error(T('Bu araç bu ortamda yok.'));
      const solute = (o.molecule ? o.molecule() : null) || [];
      say(T('Kutu dolduruluyor…'));
      const mb = await o.to3D(s.smiles, T(s.name));
      const geom = molAtoms(mb);
      if (!geom.length) throw new Error(T('Çözücü geometrisi kurulamadı.'));
      const side = Number(boxIn.value);
      const ions = [];
      if (neutCb.checked && o.charge) {
        const q = o.charge() || 0;
        for (const x of SB.neutralize(q)) ions.push(x);
      }
      if (ionSel.value && Number(ionIn.value) > 0) {
        const ion = SB.IONS.find((i) => i.key === ionSel.value);
        if (ion) ions.push({ el: ion.el, charge: ion.charge, n: Number(ionIn.value) });
      }
      built = SB.fill({
        solute, solventMol: geom, density: Number(densIn.value), mass: s.mass,
        box: side > 1 ? [side, side, side] : null, padding: Number(padIn.value),
        ions, seed: Number(seedIn2.value), title: `${T(s.name)} ${T('kutusu')}`,
      });
      boxOut.textContent = [
        `${T('kutu')} ${built.box.map((x) => fmt(x, 1)).join(' × ')} Å`,
        `${built.solvent} ${T('çözücü molekülü')}`,
        built.ions ? `${built.ions} ${T('iyon')}` : null,
        `${built.atoms.length} ${T('atom')}`,
        built.density ? `${T('yoğunluk')} ${fmt(built.density, 3)} g/cm³` : null,
        built.filled < 0.98 ? `${T('doluluk')} ${fmt(100 * built.filled, 0)}%` : null,
      ].filter(Boolean).join(' · ');
    });

    const openBox = guard(async () => {
      if (!built) await boxBuild();
      if (!built) return;
      if (!o.openText) throw new Error(T('Yapı açılamadı.'));
      o.openText(`${safe()}-kutu.xyz`, SB.toXyz(built));
    });

    const boxBox = h('div', { class: 'bd-body', hidden: true },
      h('div', { class: 'bd-row' }, field(T('Çözücü'), solSel), field(T('Yoğunluk (g/cm³)'), densIn), field(T('Kenar payı (Å)'), padIn), field(T('Kutu kenarı (Å)'), boxIn), field(T('Tohum'), seedIn2)),
      h('div', { class: 'bd-row' }, field(T('İyon'), ionSel), field(T('İyon sayısı'), ionIn),
        h('label', { class: 'check' }, neutCb, h('span', { text: 'Çözünenin yükünü dengele' })),
        h('button', { type: 'button', class: 'btn ghost small', id: 'bd-box-run', text: 'Kutuyu kur', onclick: boxBuild }),
        h('button', { type: 'button', class: 'btn ghost small', id: 'bd-box-open', text: 'Kutuyu aç', onclick: openBox })),
      boxOut,
      h('p', { class: 'pa-note', text: 'Kutu periyodiktir ve hedef yoğunlukta doldurulur; açık molekül varsa çözünen olarak ortaya konur. Yerleştirme çakışmasızdır ama enerjisi en küçük yapı değildir: hesaptan önce kısa bir iyileştirme yapın.' }));

    /** Mol dosyasından atomlar (yalnız element ve koordinat). */
    function molAtoms(text) {
      const lines = String(text || '').split(/\r?\n/);
      if (lines.length < 4) return [];
      const na = Number(lines[3].slice(0, 3));
      if (!(na > 0)) return [];
      const out = [];
      for (let i = 0; i < na; i++) {
        const l = lines[4 + i] || '';
        const el = l.slice(31, 34).trim();
        if (!el) continue;
        out.push({ el, x: Number(l.slice(0, 10)), y: Number(l.slice(10, 20)), z: Number(l.slice(20, 30)) });
      }
      return out.filter((a) => fin(a.x) && fin(a.y) && fin(a.z));
    }

    /* ---------- pencere ---------- */
    const tabs = { poly: polyBox, slab: slabBox, box: boxBox };
    const tabBtn = (k, label) => h('button', { type: 'button', class: 'btn ghost small', 'data-tab': k, 'aria-pressed': String(S.tab === k), text: label, onclick: () => { S.tab = k; render(); } });
    const tabRow = h('div', { class: 'bd-top' });
    const buildBtn = h('button', { type: 'button', class: 'btn ghost small', id: 'bd-poly-build', text: '3B zinciri kur', onclick: polyBuild });

    function render() {
      tabRow.textContent = '';
      tabRow.append(tabBtn('poly', T('Polimer')), tabBtn('slab', T('Dilim ve yüzey')), tabBtn('box', T('Çözücü kutusu')));
      for (const [k, el] of Object.entries(tabs)) el.hidden = k !== S.tab;
      buildBtn.hidden = S.tab !== 'poly';           // yalnız polimer sekmesinde anlamlı
      if (S.tab === 'poly') polyRender();
      if (S.tab === 'slab' && !termSel.options.length) slabTerms();
    }

    for (const el of [monA, monB, modeSel, nUnits, tacSel, capSel, seedIn, distSel, pIn, kIn]) el.addEventListener('change', polyRender);
    for (const el of [hIn, kIn2, lIn]) el.addEventListener('change', slabTerms);

    dlg = h('dialog', { class: 'export-dialog bd-dialog', 'aria-labelledby': 'bd-title' },
      h('h2', { id: 'bd-title' }, h('span', { text: 'Yapı kurucular' })),
      tabRow,
      polyBox, slabBox, boxBox,
      h('div', { class: 'shot-actions' },
        buildBtn,
        h('button', { type: 'button', class: 'btn ghost small', id: 'bd-save', text: 'Kaydet', onclick: () => {
          if (S.tab === 'poly') o.save(`${polySmi.textContent}\n`, `${safe()}-polimer.smi`, 'text');
          else if (S.tab === 'slab' && slab && M3D.Crystal) o.save(M3D.Crystal.toCif(slab), `${safe()}-dilim.cif`, 'text');
          else if (S.tab === 'box' && built) o.save(SB.toXyz(built), `${safe()}-kutu.xyz`, 'text');
          else say(T('Önce yapıyı kurun.'), 'error');
        } }),
        h('span', { class: 'nw-space' }),
        h('button', { type: 'button', class: 'btn primary small', text: 'Kapat', onclick: () => dlg.close() })));
    dlg.addEventListener('close', () => { dlg.remove(); dlg = null; });
    doc.body.append(dlg);
    dlg.show();                        // kipsiz: üç boyutlu görünüm açık kalır
    render();
    return dlg;
  }

  M3D.BuilderCard = { open };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.BuilderCard;
})(typeof window !== 'undefined' ? window : globalThis);
