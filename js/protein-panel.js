/*
 * "Protein analizi" kartı: dizi görüntüleyici, etkileşimler (H-bağı, tuz köprüsü), Ramachandran
 * grafiği ve bağlanma cebi tablosu. Hesaplar js/protein.js'te; burada yalnızca arayüz.
 * Yalnızca makromolekül açıkken görünür; her sekme ilk açıldığında hesaplanır.
 */
(function (root) {
  'use strict';
  const M3D = root.M3D;
  const P = M3D.Protein;
  const C = M3D.CHEM;
  const $ = (sel, el = document) => el.querySelector(sel);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (x, d = 1) => Number(x).toLocaleString((window.M3D && window.M3D.I18N ? window.M3D.I18N.locale : 'tr-TR'), { minimumFractionDigits: d, maximumFractionDigits: d });
  const resName = (rn) => { const n = C.AMINO[rn] ? C.AMINO[rn][0] : C.NUCLEIC[rn] || rn; return M3D.I18N ? M3D.I18N.t(n) : n; };
  const short = (rn) => rn.charAt(0) + rn.slice(1).toLowerCase();
  const resLabel = (r) => `${short(r.resn)}${r.resi}${r.icode || ''} (${r.chain || '–'})`;

  let api = null; // { viewer, toast, save(name, text, ext, filterName), title() }
  let card;
  let body;
  let tab = 'seq';
  let S = null; // açık yapının önbelleği

  function init(options) {
    api = options;
    card = $('#protein-card');
    body = $('#pa-body');
    $('#pa-tabs').addEventListener('click', (e) => {
      const b = e.target.closest('[data-pa]');
      if (b) setTab(b.dataset.pa);
    });
    body.addEventListener('click', onClick);
    body.addEventListener('change', onChange);
  }

  function update(current) {
    const show = !!(current && current.info.isMacro && api.viewer.atoms.length);
    card.hidden = !show;
    S = null;
    if (!show) return;
    const atoms = api.viewer.atoms;
    const residues = P.residues(atoms);
    S = {
      entry: current.entry,
      atoms,
      residues,
      chains: P.chains(residues),
      selected: new Set(),
      ix: { hbond: false, salt: false, scope: 'ligand' },
      ligands: P.ligandInstances(atoms),
    };
    S.ix.scope = S.ligands.some((l) => !l.ion) ? 'ligand' : 'all';
    if (!S.residues.length) {
      card.hidden = true;
      return;
    }
    render();
  }

  function setTab(t) {
    tab = t;
    document.querySelectorAll('#pa-tabs [data-pa]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pa === t)));
    render();
  }

  function render() {
    if (!S) return;
    if (tab === 'seq') body.innerHTML = renderSequence();
    else if (tab === 'ix') body.innerHTML = renderInteractions();
    else if (tab === 'rama') body.innerHTML = renderRamachandran();
    else body.innerHTML = renderPocket();
    markSelection();
  }

  /* ---------- Dizi ---------- */
  function renderSequence() {
    const blocks = S.chains.map((c) => {
      let html = '';
      let prev = null;
      c.residues.forEach((r, k) => {
        if (prev && r.resi - prev.resi > 1) html += `<span class="seq-gap" title="${r.resi - prev.resi - 1} kalıntı yapıda yok (${prev.resi + 1}–${r.resi - 1})">…</span>`;
        if (k % 10 === 0) html += `${k ? '</span>' : ''}<span class="seq-blk"><i>${r.resi}</i>`;
        const ss = r.ss === 'h' ? ' h' : r.ss === 's' ? ' s' : '';
        html += `<b class="seq-r${ss}" data-r="${r.i}" title="${esc(resName(r.resn))} ${r.resi}${r.icode}">${r.letter}</b>`;
        prev = r;
      });
      html += '</span>';
      const kind = c.kind === 'protein' ? 'protein' : 'nükleik asit';
      return `
        <div class="seq-chain">
          <div class="seq-head"><span><b>Zincir ${esc(c.chain || '–')}</b> <span class="muted">${c.residues.length} kalıntı · ${kind}</span></span>
            <button type="button" class="link-btn" data-fasta="${esc(c.chain)}|${c.kind}">FASTA kopyala</button></div>
          <div class="seq">${html}</div>
        </div>`;
    });
    return `
      <p class="pa-note"><span class="seq-key h">sarmal</span> <span class="seq-key s">β-tabaka</span> Harfe tıklayın: kalıntı 3B'de vurgulanır. 3B'de bir atoma tıklamak da dizide işaretler.</p>
      <div class="seq-sel" id="seq-sel" hidden></div>
      ${blocks.join('')}`;
  }

  function markSelection() {
    const box = $('#seq-sel');
    body.querySelectorAll('.seq-r.on').forEach((b) => b.classList.remove('on'));
    for (const i of S.selected) {
      const b = body.querySelector(`.seq-r[data-r="${i}"]`);
      if (b) b.classList.add('on');
    }
    if (!box) return;
    box.hidden = !S.selected.size;
    if (S.selected.size) {
      const list = [...S.selected].slice(0, 12).map((i) => resLabel(S.residues[i]));
      box.innerHTML = `Seçili: ${esc(list.join(', '))}${S.selected.size > 12 ? ` ve ${S.selected.size - 12} kalıntı daha` : ''} <button type="button" class="link-btn" data-clear-sel>Temizle</button>`;
    }
  }

  function focusSelection() {
    const atoms = [];
    for (const i of S.selected) atoms.push(...S.residues[i].all);
    if (atoms.length) api.viewer.focusAtoms(atoms);
    else api.viewer.setHighlight(null);
    if (M3D.BuilderUI) M3D.BuilderUI.select(atoms.map((a) => a.index)); // denetçi ve ağaç da aynı kalıntıları gösterir
  }

  function fasta(chain, kind) {
    const c = S.chains.find((x) => x.chain === chain && x.kind === kind);
    const id = S.entry.meta.pdbId || (S.entry.meta.title || 'yapi').replace(/\s+/g, '_');
    return `>${id}:${chain}\n${c.sequence.replace(/(.{60})/g, '$1\n').trim()}\n`;
  }

  /** 3B'de tıklanan atomun kalıntısını dizide işaretler. */
  function picked(atom) {
    if (!S || card.hidden) return;
    const k = P.resKey(atom);
    const r = S.residues.find((x) => x.key === k);
    if (!r) return;
    S.selected = new Set([r.i]);
    if (tab !== 'seq') setTab('seq');
    else markSelection();
    if (!M3D.Selection) focusSelection(); // seçim ve vurgu js/selection.js'te; tıklama bakışı değiştirmez
    const b = body.querySelector(`.seq-r[data-r="${r.i}"]`);
    if (b) b.scrollIntoView({ block: 'nearest' });
  }

  /* ---------- Etkileşimler ---------- */
  function interactions() {
    if (!S.hb || S.hbScope !== S.ix.scope) {
      S.hb = P.hbonds(S.atoms, { scope: S.ix.scope });
      S.hbScope = S.ix.scope;
    }
    if (!S.sb) S.sb = P.saltBridges(S.atoms);
    return { hb: S.hb, sb: S.sb };
  }

  const atomLabel = (a) => `${short(P.resn(a))}${a.resi} ${P.name(a)}${a.chain ? ` (${a.chain})` : ''}`;

  function renderInteractions() {
    const { hb, sb } = interactions();
    const rows = [];
    if (S.ix.hbond) rows.push(...hb.map((x) => ({ ...x, t: 'H-bağı' })));
    if (S.ix.salt) rows.push(...sb.map((x) => ({ ...x, t: 'Tuz köprüsü' })));
    rows.sort((x, y) => x.d - y.d);
    S.ixRows = rows;
    const hasLig = S.ligands.some((l) => !l.ion);
    return `
      <div class="pa-controls">
        <label class="check"><input type="checkbox" data-ix="hbond"${S.ix.hbond ? ' checked' : ''}> <span class="ix-swatch hb"></span> Hidrojen bağları <span class="muted">${hb.length}</span></label>
        <label class="check"><input type="checkbox" data-ix="salt"${S.ix.salt ? ' checked' : ''}> <span class="ix-swatch sb"></span> Tuz köprüleri <span class="muted">${sb.length}</span></label>
        <label class="pa-field">H-bağları için kapsam
          <select data-ix-scope>
            <option value="ligand"${S.ix.scope === 'ligand' ? ' selected' : ''}${hasLig ? '' : ' disabled'}>Ligand çevresi</option>
            <option value="all"${S.ix.scope === 'all' ? ' selected' : ''}>Tüm yapı</option>
          </select>
        </label>
      </div>
      <p class="pa-note">Geometrik ölçüt: H-bağı verici···alıcı 2,5–3,5 Å (hidrojen konumu kullanılmaz); tuz köprüsü Asp/Glu ↔ Lys/Arg/His ≤ 4 Å.</p>
      ${rows.length
        ? `<ol class="pa-list">${rows.slice(0, 150).map((x, i) => `<li><button type="button" data-ixrow="${i}"><span>${esc(atomLabel(x.a))} ··· ${esc(atomLabel(x.b))}</span><span class="muted">${fmt(x.d, 2)} Å</span></button></li>`).join('')}</ol>
           ${rows.length > 150 ? `<p class="pa-note">İlk 150 gösteriliyor (toplam ${rows.length}); hepsi 3B'de çizili.</p>` : ''}`
        : '<p class="pa-note">Görmek için yukarıdan bir etkileşim türü seçin.</p>'}`;
  }

  function drawInteractions() {
    const { hb, sb } = interactions();
    api.viewer.setInteractions([...(S.ix.hbond ? hb : []), ...(S.ix.salt ? sb : [])]);
  }

  /* ---------- Ramachandran ---------- */
  const PLOT = { x0: 34, y0: 8, w: 258, h: 258 };
  const px = (phi) => PLOT.x0 + ((phi + 180) / 360) * PLOT.w;
  const py = (psi) => PLOT.y0 + ((180 - psi) / 360) * PLOT.h;
  let REGION_SVG = null;

  function regionBackground() {
    if (REGION_SVG) return REGION_SVG;
    const step = 5;
    const cw = (PLOT.w * step) / 360;
    let out = '';
    for (let psi = 180; psi > -180; psi -= step) {
      let run = null;
      const flush = (end) => {
        if (run && run.r !== 'outlier') {
          out += `<rect x="${px(run.start).toFixed(1)}" y="${py(psi).toFixed(1)}" width="${(px(end) - px(run.start)).toFixed(1)}" height="${(cw + 0.3).toFixed(1)}" class="rr-${run.r}"/>`;
        }
      };
      for (let phi = -180; phi < 180; phi += step) {
        const r = P.region(phi + step / 2, psi - step / 2, 'ALA');
        if (!run || run.r !== r) {
          flush(phi);
          run = { start: phi, r };
        }
      }
      flush(180);
    }
    return (REGION_SVG = out);
  }

  function renderRamachandran() {
    if (!S.pp) {
      S.pp = P.phiPsi(S.residues);
      S.ppSum = P.ramachandranSummary(S.pp);
    }
    const pts = S.pp;
    const sum = S.ppSum;
    if (!pts.length) return '<p class="pa-note">Bu yapıda φ/ψ açısı hesaplanabilen amino asit yok.</p>';
    const pct = (n) => fmt((100 * n) / Math.max(1, sum.scored), 1);
    const axis = [-180, -90, 0, 90, 180];
    const dots = pts
      .map((p, i) => {
        const cls = p.region === 'outlier' ? 'rp-out' : p.region === 'glycine' ? 'rp-gly' : p.region === 'allowed' ? 'rp-alw' : 'rp-fav';
        const r = p.region === 'outlier' ? 3.4 : 2.3;
        return `<circle cx="${px(p.phi).toFixed(1)}" cy="${py(p.psi).toFixed(1)}" r="${r}" class="${cls}" data-pp="${i}"><title>${esc(resLabel(p.res))}: φ ${fmt(p.phi, 0)}°, ψ ${fmt(p.psi, 0)}°</title></circle>`;
      })
      .join('');
    const outliers = pts.map((p, i) => [p, i]).filter(([p]) => p.region === 'outlier');
    return `
      <svg class="rama" viewBox="0 0 300 300" role="img" aria-label="Ramachandran grafiği: ${pts.length} kalıntı">
        <rect x="${PLOT.x0}" y="${PLOT.y0}" width="${PLOT.w}" height="${PLOT.h}" class="rr-bg"/>
        ${regionBackground()}
        ${axis.map((v) => `<line x1="${px(v)}" y1="${PLOT.y0}" x2="${px(v)}" y2="${PLOT.y0 + PLOT.h}" class="rr-grid"/><line x1="${PLOT.x0}" y1="${py(v)}" x2="${PLOT.x0 + PLOT.w}" y2="${py(v)}" class="rr-grid"/>`).join('')}
        ${axis.map((v) => `<text x="${px(v)}" y="${PLOT.y0 + PLOT.h + 13}" class="rr-tick" text-anchor="middle">${v}</text><text x="${PLOT.x0 - 4}" y="${py(v) + 3}" class="rr-tick" text-anchor="end">${v}</text>`).join('')}
        <text x="${PLOT.x0 + PLOT.w / 2}" y="298" class="rr-axis" text-anchor="middle">φ (°)</text>
        <text x="9" y="${PLOT.y0 + PLOT.h / 2}" class="rr-axis" text-anchor="middle" transform="rotate(-90 9 ${PLOT.y0 + PLOT.h / 2})">ψ (°)</text>
        ${dots}
      </svg>
      <div class="rama-legend">
        <span><i class="rp-fav"></i>Tercih edilen %${pct(sum.favored)}</span>
        <span><i class="rp-alw"></i>İzinli %${pct(sum.allowed)}</span>
        <span><i class="rp-out"></i>Aykırı ${sum.outliers}</span>
        <span><i class="rp-gly"></i>Glisin ${sum.glycine}</span>
      </div>
      ${outliers.length ? `<div class="chips">${outliers.slice(0, 30).map(([p, i]) => `<button type="button" class="chip" data-pp="${i}">${esc(resLabel(p.res))}</button>`).join('')}</div>` : ''}
      <p class="pa-note">${pts.length} kalıntının omurga dihedral açıları. Bölgeler genel durum için yaklaşıktır (Lovell vd. 2003); kesin doğrulama için MolProbity kullanın. Noktaya tıklayın: kalıntı 3B'de gösterilir.</p>`;
  }

  /* ---------- Bağlanma cebi ---------- */
  function renderPocket() {
    const ligs = S.ligands;
    if (!ligs.length) return '<p class="pa-note">Bu yapıda ligand ya da iyon yok.</p>';
    if (!S.pocketKey || !ligs.some((l) => l.key === S.pocketKey)) S.pocketKey = (ligs.find((l) => !l.ion) || ligs[0]).key;
    if (!S.cutoff) S.cutoff = 4.5;
    const lig = ligs.find((l) => l.key === S.pocketKey);
    if (!S.pocketRows || S.pocketFor !== `${lig.key}@${S.cutoff}`) {
      S.pocketRows = P.pocket(S.atoms, lig, { cutoff: S.cutoff });
      S.pocketFor = `${lig.key}@${S.cutoff}`;
    }
    const rows = S.pocketRows;
    const counts = {};
    for (const r of rows) for (const t of r.types) counts[t] = (counts[t] || 0) + 1;
    return `
      <div class="pa-controls">
        <label class="pa-field">Ligand
          <select data-pocket-lig>${ligs
            .map((l) => `<option value="${esc(l.key)}"${l.key === lig.key ? ' selected' : ''}>${esc(l.resn)} · ${esc(l.chain || '–')} ${l.resi}${l.ion ? ' (iyon)' : ` (${l.atoms.length} atom)`}</option>`)
            .join('')}</select>
        </label>
        <label class="pa-field">Uzaklık
          <select data-pocket-cut>${[4, 4.5, 5, 6].map((c) => `<option value="${c}"${c === S.cutoff ? ' selected' : ''}>${fmt(c, 1)} Å</option>`).join('')}</select>
        </label>
      </div>
      <div class="pa-actions">
        <button type="button" class="btn ghost small" data-pocket-show>3B'de göster</button>
        <button type="button" class="btn ghost small" data-pocket-csv${rows.length ? '' : ' disabled'}>CSV indir</button>
        ${api.toCalc ? `<button type="button" class="btn ghost small" data-pocket-calc title="Ligandı ve çevresindeki kalıntıları, uçları hidrojenle kapatılmış bir küme olarak Hesap ekranına alır: ligand yüksek katman, çevre düşük katman"${rows.length && !lig.ion ? '' : ' disabled'}>Hesaba al (katmanlı)</button>` : ''}
      </div>
      <p class="pa-note">${rows.length} kalıntı${Object.keys(counts).length ? ' · ' + Object.entries(counts).map(([k, n]) => `${esc(k)} ${n}`).join(' · ') : ''}</p>
      ${rows.length
        ? `<table class="pa-table"><thead><tr><th>Kalıntı</th><th>Mesafe</th><th>Etkileşim</th></tr></thead><tbody>${rows
            .map((r, i) => `<tr data-prow="${i}"><td>${esc(short(r.resn))}${r.resi} <span class="muted">${esc(r.chain || '')}</span></td><td>${fmt(r.d, 2)} Å</td><td>${esc(r.types.join(', ') || '—')}</td></tr>`)
            .join('')}</tbody></table>`
        : ''}`;
  }

  function pocketLigand() {
    return S.ligands.find((l) => l.key === S.pocketKey);
  }

  /* ---------- Olaylar ---------- */
  async function onClick(e) {
    const t = e.target;
    const letter = t.closest('.seq-r');
    if (letter) {
      const i = Number(letter.dataset.r);
      if (e.ctrlKey || e.metaKey || e.shiftKey) S.selected.has(i) ? S.selected.delete(i) : S.selected.add(i);
      else S.selected = S.selected.size === 1 && S.selected.has(i) ? new Set() : new Set([i]);
      markSelection();
      focusSelection();
      return;
    }
    if (t.closest('[data-clear-sel]')) {
      S.selected.clear();
      markSelection();
      focusSelection();
      return;
    }
    const fa = t.closest('[data-fasta]');
    if (fa) {
      const [chain, kind] = fa.dataset.fasta.split('|');
      const text = fasta(chain, kind);
      try {
        await navigator.clipboard.writeText(text);
        api.toast(`Zincir ${chain} dizisi (FASTA) panoya kopyalandı.`);
      } catch {
        api.toast('Panoya erişilemedi.', 'error');
      }
      return;
    }
    const row = t.closest('[data-ixrow]');
    if (row) {
      const x = S.ixRows[Number(row.dataset.ixrow)];
      api.viewer.focusAtoms([x.a, x.b]);
      return;
    }
    const pp = t.closest('[data-pp]');
    if (pp) {
      const p = S.pp[Number(pp.dataset.pp)];
      api.viewer.focusAtoms(p.res.all);
      return;
    }
    const pr = t.closest('[data-prow]');
    if (pr) {
      const r = S.pocketRows[Number(pr.dataset.prow)];
      body.querySelectorAll('tr.on').forEach((x) => x.classList.remove('on'));
      pr.classList.add('on');
      api.viewer.focusAtoms([...r.atoms, ...pocketLigand().atoms]);
      return;
    }
    if (t.closest('[data-pocket-show]')) {
      const atoms = [...pocketLigand().atoms];
      for (const r of S.pocketRows) atoms.push(...r.atoms);
      api.viewer.focusAtoms(atoms);
      return;
    }
    if (t.closest('[data-pocket-calc]')) {
      const lig = pocketLigand();
      try {
        const c = M3D.CalcLayers.pocketCluster(S.atoms, lig, { cutoff: S.cutoff });
        api.toCalc(c, `${S.entry.meta.pdbId || 'yapi'} ${lig.resn} cebi`);
        api.toast(M3D.CalcLayers.clusterNote(c));
      } catch (err) {
        api.toast(String((err && err.message) || err), 'error');
      }
      return;
    }
    if (t.closest('[data-pocket-csv]')) {
      const lig = pocketLigand();
      const id = S.entry.meta.pdbId || 'yapi';
      api.save(`${id}-${lig.resn}-${lig.chain}${lig.resi}-cep.csv`, P.toCSV(S.pocketRows, resName), 'csv', 'CSV tablosu');
    }
  }

  function onChange(e) {
    const t = e.target;
    if (t.dataset.ix) {
      S.ix[t.dataset.ix] = t.checked;
      drawInteractions();
      render();
    } else if (t.hasAttribute('data-ix-scope')) {
      S.ix.scope = t.value;
      drawInteractions();
      render();
    } else if (t.hasAttribute('data-pocket-lig')) {
      S.pocketKey = t.value;
      render();
    } else if (t.hasAttribute('data-pocket-cut')) {
      S.cutoff = Number(t.value);
      render();
    }
  }

  M3D.ProteinPanel = { init, update, picked, setTab };
})(window);
