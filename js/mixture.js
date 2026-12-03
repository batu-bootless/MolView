/*
 * Karışım (formülasyon) tehlike sınıflandırması — SEA Yönetmeliği / CLP (1272/2008) hesaplama yöntemi.
 * Saf, ağ gerektirmez. Kurallar data/rules/clp-class.json'dan gelir.
 *
 * Sağlık: akut toksisite (ATE toplanabilirliği), cilt/göz aşınma-tahriş (toplama + ağırlıklı eşik),
 *   KMÜT (GKS), STOT TM/YM, duyarlılaştırıcılar, aspirasyon. Çevre: sucul (M-katsayılı toplama).
 *
 *   const C = M3D.Mixture.create(rules)                 // rules = clp-class.json
 *   const r = C.classify([{ name, percent, h:[kodlar], ate?, mFactor? }, ...])
 *   r → { h:[kodlar], pictograms, signal:'D'|'W'|'', signalText, p:[kodlar], classes:[{ep,cat,label}], notes, totalPercent }
 *
 *   const C2 = await M3D.Mixture.load({ fetchJSON })    // tarayıcıda
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  const EP_LABEL = {
    acute_oral: 'Akut toksisite (ağızdan)',
    acute_dermal: 'Akut toksisite (ciltten)',
    acute_inhalation: 'Akut toksisite (solunarak)',
    skin: 'Cilt aşınması/tahrişi',
    eye: 'Ciddi göz hasarı/tahrişi',
    skinSens: 'Cilt duyarlılaştırıcı',
    respSens: 'Solunum duyarlılaştırıcı',
    carc: 'Kanserojen',
    muta: 'Eşey hücre mutajeni',
    repr: 'Üreme sistemine toksik',
    lact: 'Laktasyon üzerine/yoluyla etki',
    stotSE: 'BHOT tek maruziyet',
    stotRE: 'BHOT tekrarlı maruziyet',
    asp: 'Aspirasyon tehlikesi',
    aqAcute: 'Sucul ortam — akut',
    aqChronic: 'Sucul ortam — kronik',
  };
  const CAT_LABEL = { '1': 'Kategori 1', '2': 'Kategori 2', '3': 'Kategori 3', '4': 'Kategori 4', L: 'Ek kategori' };
  // Bir H kodunun hangi "önlem grubu"na ait olduğu (P ifadeleri için)
  const PGROUP = {
    acute: 'acute', skin: 'skin', eye: 'eye', skinSens: 'skinSens', respSens: 'respSens',
    carc: 'carc', muta: 'muta', repr: 'repr', stotSE: 'stotSE', stotSE3r: 'stotSE', stotSE3n: 'stotSE',
    stotRE: 'stotRE', asp: 'asp', aqAcute: 'aquatic', aqChronic: 'aquatic',
  };

  function create(rules) {
    if (!rules || !rules.h) throw new Error('clp-class kuralları gerekli');
    const baseH = (code) => String(code || '').replace(/\[.*?\]/g, '').trim().slice(0, 4).toUpperCase();

    function hazardsOf(hCodes) {
      const out = [];
      for (const raw of hCodes || []) {
        for (const part of String(raw).split('+')) {
          const b = baseH(part);
          const d = rules.h[b];
          if (d) out.push(Object.assign({ h: b }, d));
        }
      }
      return out;
    }
    const bandCat = (route, ateMix) => {
      for (const [limit, cat] of rules.ateBand[route]) if (ateMix <= limit) return cat;
      return null;
    };

    function classify(components, opts) {
      opts = opts || {};
      const notes = [];
      const comps = (components || []).map((c, i) => ({
        name: c.name || 'Bileşen ' + (i + 1),
        percent: Math.max(0, Number(c.percent) || 0),
        hazards: hazardsOf(c.h),
        hRaw: (c.h || []).slice(),
        ate: c.ate || null,
        mFactor: c.mFactor || null,
      }));
      const totalPercent = comps.reduce((s, c) => s + c.percent, 0);
      if (totalPercent > 100.5) notes.push('Bileşen yüzdeleri toplamı %100\'ü aşıyor (' + totalPercent.toFixed(1) + '); değerleri kontrol edin.');
      const resultH = new Set();
      const detail = {};
      const cutoff = rules.cutoff || 1;
      const sumBy = (pred) => comps.reduce((s, c) => s + (pred(c) ? c.percent : 0), 0);
      const has = (c, ep, cat) => c.hazards.some((h) => h.ep === ep && (cat == null || h.cat === cat));

      // --- Akut toksisite (ATE toplanabilirliği), her maruziyet yolu ---
      for (const route of rules.routes) {
        let denom = 0, unknownSum = 0;
        for (const c of comps) {
          if (c.percent < cutoff) continue;
          const hz = c.hazards.find((h) => h.ep === 'acute' && h.route === route);
          const explicitATE = c.ate && c.ate[route];
          if (!hz && !explicitATE) continue;
          const ate = explicitATE || (hz ? rules.ate[route][hz.cat] : null);
          if (ate) denom += c.percent / ate;
          else unknownSum += c.percent;
        }
        if (denom > 0) {
          const numerator = unknownSum > 10 ? Math.max(0, 100 - unknownSum) : 100;
          const ateMix = numerator / denom;
          const cat = bandCat(route, ateMix);
          if (cat) {
            resultH.add(rules.acuteH[route][cat]);
            detail['acute_' + route] = { cat, ateMix: Math.round(ateMix * 100) / 100 };
          }
          if (unknownSum > 0) notes.push('Akut toksisite (' + route + '): ATE değeri bilinmeyen bileşenler var; sonuç bilinenlere göredir.');
        }
      }

      // --- Cilt aşınması/tahrişi (Tablo 3.2.3) ---
      {
        const th = rules.thresholds.skin;
        const corr1 = sumBy((c) => has(c, 'skin', '1'));
        const irr2 = sumBy((c) => has(c, 'skin', '2'));
        if (corr1 >= th.corr1_to_corr1) { resultH.add('H314'); detail.skin = { cat: '1' }; }
        else if (corr1 >= th.corr1_to_irrit2 || irr2 >= th.irrit2 || th.corrWeight * corr1 + irr2 >= th.weighted) { resultH.add('H315'); detail.skin = { cat: '2' }; }
      }
      // --- Ciddi göz hasarı/tahrişi (Tablo 3.3.3; cilt aşındırıcılar göz hasarına katkı verir) ---
      {
        const th = rules.thresholds.eye;
        const dam1 = sumBy((c) => has(c, 'eye', '1') || has(c, 'skin', '1'));
        const irr2 = sumBy((c) => has(c, 'eye', '2'));
        if (dam1 >= th.dam1_to_dam1) { resultH.add('H318'); detail.eye = { cat: '1' }; }
        else if (dam1 >= th.dam1_to_irrit2 || irr2 >= th.irrit2 || th.damWeight * dam1 + irr2 >= th.weighted) { resultH.add('H319'); detail.eye = { cat: '2' }; }
      }

      // --- KMÜT: Kanserojen / Mutajen / Üreme (GKS) ---
      const cmr = (ep, h1, h2) => {
        const th = rules.thresholds[ep];
        if (sumBy((c) => has(c, ep, '1')) >= th['1']) { resultH.add(h1); detail[ep] = { cat: '1' }; }
        else if (sumBy((c) => has(c, ep, '2')) >= th['2']) { resultH.add(h2); detail[ep] = { cat: '2' }; }
      };
      cmr('carc', 'H350', 'H351');
      cmr('muta', 'H340', 'H341');
      cmr('repr', 'H360', 'H361');
      if (sumBy((c) => has(c, 'lact')) >= rules.thresholds.repr.lact) resultH.add('H362');

      // --- STOT tek maruziyet (TM) ---
      {
        const th = rules.thresholds.stotSE;
        const se1 = sumBy((c) => has(c, 'stotSE', '1'));
        const se2 = sumBy((c) => has(c, 'stotSE', '2'));
        if (se1 >= th['1']) { resultH.add('H370'); detail.stotSE = { cat: '1' }; }
        else if (se1 >= th['1_to_2'] || se2 >= th['2']) { resultH.add('H371'); detail.stotSE = { cat: '2' }; }
        if (sumBy((c) => has(c, 'stotSE3r')) >= rules.thresholds.stotSE3['3']) resultH.add('H335');
        if (sumBy((c) => has(c, 'stotSE3n')) >= rules.thresholds.stotSE3['3']) resultH.add('H336');
      }
      // --- STOT tekrarlı maruziyet (YM) ---
      {
        const th = rules.thresholds.stotRE;
        const re1 = sumBy((c) => has(c, 'stotRE', '1'));
        const re2 = sumBy((c) => has(c, 'stotRE', '2'));
        if (re1 >= th['1']) { resultH.add('H372'); detail.stotRE = { cat: '1' }; }
        else if (re1 >= th['1_to_2'] || re2 >= th['2']) { resultH.add('H373'); detail.stotRE = { cat: '2' }; }
      }

      // --- Duyarlılaştırıcılar ---
      if (sumBy((c) => has(c, 'skinSens', '1')) >= rules.thresholds.skinSens['1']) { resultH.add('H317'); detail.skinSens = { cat: '1' }; }
      if (sumBy((c) => has(c, 'respSens', '1')) >= rules.thresholds.respSens['1']) { resultH.add('H334'); detail.respSens = { cat: '1' }; }

      // --- Aspirasyon ---
      if (sumBy((c) => has(c, 'asp', '1')) >= rules.thresholds.asp['1']) {
        resultH.add('H304'); detail.asp = { cat: '1' };
        notes.push('Aspirasyon (H304): karışımın kinematik viskozitesi ≤ 20,5 mm²/s (40 °C) ise geçerlidir; viskozite doğrulanmalı.');
      }

      // --- Sucul çevre (M-katsayılı toplama) ---
      {
        const th = rules.thresholds.aquatic;
        const mAc = (c) => (c.mFactor && c.mFactor.acute) || 1;
        const mCh = (c) => (c.mFactor && c.mFactor.chronic) || 1;
        const acute1 = comps.reduce((s, c) => s + (has(c, 'aqAcute', '1') ? mAc(c) * c.percent : 0), 0);
        if (acute1 >= th.acute1) { resultH.add('H400'); detail.aqAcute = { cat: '1' }; }
        const chr1 = comps.reduce((s, c) => s + (has(c, 'aqChronic', '1') ? mCh(c) * c.percent : 0), 0);
        const chr2 = sumBy((c) => has(c, 'aqChronic', '2'));
        const chr3 = sumBy((c) => has(c, 'aqChronic', '3'));
        const chr4 = sumBy((c) => has(c, 'aqChronic', '4'));
        if (chr1 >= th.chronic1) { resultH.add('H410'); detail.aqChronic = { cat: '1' }; }
        else if (10 * chr1 + chr2 >= th.chronic2) { resultH.add('H411'); detail.aqChronic = { cat: '2' }; }
        else if (100 * chr1 + 10 * chr2 + chr3 >= th.chronic3) { resultH.add('H412'); detail.aqChronic = { cat: '3' }; }
        else if (chr1 + chr2 + chr3 + chr4 >= th.chronic4) { resultH.add('H413'); detail.aqChronic = { cat: '4' }; }
        if ((acute1 > 0 || chr1 > 0) && comps.some((c) => (has(c, 'aqAcute', '1') || has(c, 'aqChronic', '1')) && !c.mFactor)) {
          notes.push('Sucul tehlike: M-katsayısı bilinmeyen bileşenler için M=1 alındı; uyumlaştırılmış M değeri girilmeli.');
        }
      }

      // --- Fazlalıkları ayıkla: aşındırıcılık tahrişi, göz hasarı tahrişi örter ---
      if (resultH.has('H314')) { resultH.delete('H315'); resultH.delete('H318'); resultH.delete('H319'); }
      if (resultH.has('H318')) resultH.delete('H319');

      // --- Piktogram + sinyal kelime ---
      const picSet = new Set();
      let danger = false, warn = false;
      for (const code of resultH) {
        const p = rules.pic[code];
        if (p) picSet.add(p);
        const sig = (rules.h[code] || {}).sig;
        if (sig === 'D') danger = true; else if (sig === 'W') warn = true;
      }
      // Piktogram önceliği (SEA 1.3): kurukafa (GHS06) varsa ünlem (GHS07) gösterilmez
      let picReduced = false;
      if (picSet.has('GHS06') && picSet.has('GHS07')) { picSet.delete('GHS07'); picReduced = true; }
      const pictograms = rules.picOrder.filter((p) => picSet.has(p));
      if (picReduced) notes.push('Piktogram önceliği uygulandı: GHS06 (kurukafa) nedeniyle GHS07 (ünlem) kaldırıldı.');
      const signal = danger ? 'D' : warn ? 'W' : '';

      // --- Önlem (P) ifadeleri: tetiklenen uç noktaların önerilen kümesi ---
      const pSet = [];
      const groups = new Set();
      for (const code of resultH) {
        const ep = (rules.h[code] || {}).ep;
        const g = PGROUP[ep];
        if (g) groups.add(g);
      }
      for (const g of groups) for (const p of rules.pByEndpoint[g] || []) if (!pSet.includes(p)) pSet.push(p);

      // --- İnsan okunur sınıf listesi ---
      const classes = Object.keys(detail).map((ep) => ({
        ep, cat: detail[ep].cat, ateMix: detail[ep].ateMix,
        label: (EP_LABEL[ep] || ep) + ' · ' + (CAT_LABEL[detail[ep].cat] || detail[ep].cat),
      }));

      const hList = [...resultH].sort();
      return {
        components: comps.map((c) => ({ name: c.name, percent: c.percent, h: c.hRaw })),
        totalPercent: Math.round(totalPercent * 100) / 100,
        h: hList,
        classes,
        pictograms,
        signal,
        signalText: signal === 'D' ? 'Tehlike' : signal === 'W' ? 'Uyarı' : '',
        p: pSet,
        notes,
      };
    }

    return { classify, hazardsOf };
  }

  async function load({ fetchJSON }) {
    const rules = await fetchJSON('data/rules/clp-class.json');
    return create(rules);
  }

  M3D.Mixture = { create, load, EP_LABEL, CAT_LABEL };
})(typeof window !== 'undefined' ? window : globalThis);
