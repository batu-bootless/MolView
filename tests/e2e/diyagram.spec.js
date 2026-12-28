'use strict';
/* Etkileşim diyagramı tasarımcısı: çizim, sekme, açıklama, renk, ayar, 2B–3B eşleme, çizim araçları, kayıt. */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { launch, waitForTitle, idle, ribbon, waitFile, ROOT } = require('./harness');

const PDB = path.join(ROOT, 'tests/fixtures/ix-3poz.pdb');

/** Ekrandaki durumun sayıları (sahne nesnesi olduğu gibi taşınamaz). */
const snap = (win) => win.evaluate(() => {
  const D = window.M3D.IxDesigner;
  const s = D.state();
  const sc = s.scene;
  const q = (sel) => document.querySelectorAll(`#ix-pane ${sel}`).length;
  return {
    open: s.open, tool: D.tool, stale: s.stale, show3d: s.show3d, sheet: s.sheet ? { id: s.sheet.id, name: s.sheet.name, hidden: s.sheet.hidden.slice() } : null,
    labels: sc ? Object.keys(sc.labels).length : 0, contacts: sc ? sc.contacts.length : 0, groups: sc ? sc.groups.length : 0,
    atoms: sc ? sc.ligand.atoms.length : 0, elems: sc ? sc.ligand.elems.join('') : '',
    tabs: q('.ix-tab'), lines: q('[data-line]'), symbols: q('[data-symbol]'), rows: q('[data-row]'), labelEls: q('[data-label]'),
    sel: window.M3D.Selection ? window.M3D.Selection.get().length : 0,
  };
});

/** Ekranda hangi paneller duruyor; ayrıca saklanan düzen (geçici gizleme oraya yazılmamalı). */
const layout = (win) => win.evaluate(() => {
  const vis = (q) => {
    const e = document.querySelector(q);
    if (!e || getComputedStyle(e).visibility === 'hidden') return false;
    const r = e.getBoundingClientRect();
    return r.width > 40 && r.height > 14;
  };
  const get = (k) => JSON.parse(localStorage.getItem(k) || '{}');
  return {
    open: Object.entries({ belge: '#library-panel', denetci: '#insp-pane, #info-panel:not([hidden])', gecmis: '#hist-box', varliklar: '#assets-box', animator: '#anim-box', serit: '#toolstrip .rb-body' })
      .filter(([, q]) => q.split(', ').some(vis)).map(([k]) => k),
    stage: document.querySelector('#stage').getBoundingClientRect().width / window.innerWidth,
    saved: { anim: get('molview.dock').anim !== false, left: !(get('molview.yerlesim').left || {}).hidden, right: !(get('molview.yerlesim').right || {}).hidden, ribbon: !get('molview.serit').min },
  };
});
const ALL = ['belge', 'denetci', 'gecmis', 'varliklar', 'animator', 'serit'];
const SAVED = { anim: true, left: true, right: true, ribbon: true };
/** Panellerin beklenen hale gelmesini bekler (sütun kayması kısa bir geçiştir). */
async function panels(win, want, msg) {
  let l;
  for (let i = 0; i < 40; i++) {
    l = await layout(win);
    if (l.open.join() === want.join()) return l;
    await win.waitForTimeout(150);
  }
  assert.deepEqual(l.open, want, msg);
  return l;
}
async function panelMenu(win, label) {
  await win.click('#ix-pane [data-act="panels"]');
  await win.click(`.ctx-menu button:has-text("${label}")`);
}

/** Çizim hesabı eşzamansızdır: en az n etiketli bir sahne bekler. */
async function ready(win, n = 3) {
  await win.waitForFunction((k) => {
    const s = window.M3D.IxDesigner.state();
    return !!(s.open && s.scene && !s.stale && Object.keys(s.scene.labels).length >= k);
  }, n, { timeout: 180000 });
  await idle(win);
}
/** Tuvaldeki bir öğenin ortasına tıklar. */
async function clickAt(win, sel) {
  const b = await win.$eval(`#ix-pane ${sel}`, (e) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await win.mouse.click(b.x, b.y);
}

/** Üstünde başka öğe olmayan ilk eşleşmeye tıklar (çizgilerin görünmez tıklama yolları etiketi örtebilir). */
async function clickTop(win, sel) {
  const hit = await win.evaluate((q) => {
    for (const g of document.querySelectorAll(`#ix-pane ${q}`)) {
      const r = g.getBoundingClientRect();
      if (!r.width) continue;
      const x = r.x + r.width / 2;
      const y = r.y + r.height / 2;
      const e = document.elementFromPoint(x, y);
      if (e && (e === g || g.contains(e))) return { x, y };
    }
    return null;
  }, sel);
  if (!hit) throw new Error(`tıklanabilir öğe bulunamadı: ${sel}`);
  await win.mouse.click(hit.x, hit.y);
}

/** Üstünde başka öğe olmayan bir ligand atomuna tıklar; tıklanan 2B atom dizinini döndürür. */
async function clickAtom(win, only = null) {
  const hit = await win.evaluate((want) => {
    for (const g of document.querySelectorAll('#ix-pane [data-atom]')) {
      const i = Number(g.dataset.atom);
      if (want != null && i !== want) continue;
      const r = g.getBoundingClientRect();
      if (!r.width) continue;
      const x = r.x + r.width / 2;
      const y = r.y + r.height / 2;
      const e = document.elementFromPoint(x, y);
      if (e && e.closest('[data-atom]') === g) return { i, x, y };
    }
    return null;
  }, only);
  if (!hit) throw new Error(`tıklanabilir atom bulunamadı${only == null ? '' : `: ${only}`}`);
  await win.mouse.click(hit.x, hit.y);
  return hit.i;
}

describe('Etkileşim diyagramı', { timeout: 900000 }, () => {
  let ctx;
  let tmp;
  before(async () => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-diyagram-'));
    ctx = await launch({ offline: true, env: { GALLIUM_OVERRIDE_CPU_CAPS: 'sse4.1' } });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win);
    await ctx.app.evaluate(({ dialog }, d) => {
      dialog.showSaveDialog = async (_w, o) => ({ canceled: false, filePath: `${d}/${String(o.defaultPath).split(/[\\/]/).pop()}` });
    }, tmp);
  });
  after(async () => {
    if (ctx) await ctx.app.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('şerit düğmesi proteindeki ligandlar için çizim açar', async () => {
    const { win } = ctx;
    await win.setInputFiles('#file-input', PDB);
    await waitForTitle(win, 'ix-3poz');
    await idle(win);
    await ribbon(win, 'h-diagram');
    await ready(win, 20);
    const s = await snap(win);
    assert.ok(s.open, 'pencere açık');
    assert.match(s.sheet.name, /Çizim 1$/);
    assert.ok(s.labels >= 25, `etiket: ${s.labels}`);
    assert.ok(s.contacts >= 20, `temas: ${s.contacts}`);
    assert.equal(s.tabs, 2, 'her ligand bir sekme');
    assert.ok(s.lines >= 20 && s.symbols >= 10, `çizgi ${s.lines}, simge ${s.symbols}`);
    assert.ok(s.rows >= 6, `açıklama satırı: ${s.rows}`);
    assert.ok(await win.isVisible('#ix-pane .ix-left'));
    assert.ok(await win.isVisible('#ix-pane .ix-bottom'));
  });

  it('açılınca ekranda yalnız 3B ve diyagram kalır; paneller istenince açılır', async () => {
    const { win } = ctx;
    let l = await panels(win, [], 'paneller ve şerit gizli');
    assert.ok(l.stage > 0.97, `sahne bütün genişliği kaplar: ${l.stage}`);
    assert.ok(await win.isVisible('#viewer') && await win.isVisible('#ix-host'));
    assert.deepEqual(l.saved, SAVED, 'geçici gizleme saklanan düzene yazılmaz');

    await panelMenu(win, 'Belge');
    l = await panels(win, ['belge'], 'yalnız istenen panel açılır');
    assert.equal((await snap(win)).open, true, 'diyagram açık kalır');
    await panelMenu(win, 'Belge');
    l = await panels(win, [], 'yeniden gizlenir');
    assert.deepEqual(l.saved, SAVED);

    await win.click('.rz-right.rz-hidden');
    await panels(win, ['denetci', 'gecmis', 'varliklar'], 'sağ kenardaki tutamak sağ sütunu açar');
    await panelMenu(win, 'Bütün panelleri göster');
    await panels(win, ALL, 'hepsi geri gelir');
    assert.equal((await snap(win)).open, true);
    await panelMenu(win, 'Yalnız 3B ve diyagram');
    await panels(win, [], 'yeniden yalnız 3B ve diyagram');
  });

  it('başka görünümde paneller geri gelir, 3B’ye dönünce yeniden gizlenir', async () => {
    const { win } = ctx;
    await win.click('.view-switch [data-view="table"]');
    await panels(win, ['belge', 'denetci', 'serit'], 'tabloda paneller yerinde');
    await win.click('.view-switch [data-view="3d"]');
    await panels(win, []);
    await win.click('#ix-pane [data-act="min"]');
    await panels(win, ALL, 'diyagram kenara çekilince paneller döner');
    await win.click('.ix-tuck');
    await panels(win, []);
    await ready(win, 3);
  });

  it('açıklama: tık gizler, çift tık renk penceresi açar', async () => {
    const { win } = ctx;
    const before = await snap(win);
    await clickAt(win, '[data-row="hbond"]');
    // Gizleme çizimi yeniden kurar; yük altında birkaç kare sürebilir
    await win.waitForFunction((n) => {
      const st = window.M3D.IxDesigner.state();
      return !!(st.sheet && st.sheet.hidden.includes('hbond')) && document.querySelectorAll('#ix-pane [data-line]').length < n;
    }, before.lines, { timeout: 30000 });
    await idle(win);
    const off = await snap(win);
    assert.ok(off.lines < before.lines, `çizgi azalmalı: ${before.lines} → ${off.lines}`);
    assert.equal(off.labels, before.labels, 'etiketler kalır');
    assert.ok(off.sheet.hidden.includes('hbond'), 'çizimde gizli olarak saklanır');
    await clickAt(win, '[data-row="hbond"]');
    await win.waitForFunction((n) => document.querySelectorAll('#ix-pane [data-line]').length === n, before.lines, { timeout: 30000 });
    await idle(win);
    assert.equal((await snap(win)).lines, before.lines, 'yeniden gösterilir');

    await win.dblclick('#ix-pane [data-row="hbond"]');
    await win.waitForSelector('dialog.ixc-dialog[open]');
    await win.fill('#ixc-hex', '#aa3300');
    await win.press('#ixc-hex', 'Tab');
    await win.click('#ixc-ok').catch(() => {}); // Enter ile kapanmışsa düğme çoktan kalkmış olur
    await win.waitForSelector('dialog.ixc-dialog', { state: 'detached' });
    // Ayar değişince çizim arka planda yeniden hesaplanır; yeni renk hem simgede hem açıklamada görünmeli
    await win.waitForFunction(() => ['[data-symbol]', '[data-row="hbond"]'].every((q) => [...document.querySelectorAll(`#ix-pane ${q} *`)]
      .some((x) => ['fill', 'stroke'].some((k) => (x.getAttribute(k) || '').toLowerCase() === '#aa3300'))), null, { timeout: 30000 });
    await idle(win);
  });

  it('ayarlar: tür kapanır, renkler sıfırlanır', async () => {
    const { win } = ctx;
    await win.click('#ix-pane [data-act="gear"]');
    await win.waitForSelector('dialog.ixs-dialog[open]');
    await win.uncheck('#ixs-t-clash');
    await win.click('#ixs-colors');
    await win.click('#ixs-ok');
    await win.waitForSelector('dialog.ixs-dialog', { state: 'detached' });
    await ready(win, 20);
    assert.ok(!(await win.evaluate(() => [...document.querySelectorAll('#ix-pane [data-symbol] *, #ix-pane [data-row="hbond"] *')]
      .some((x) => ['fill', 'stroke'].some((k) => (x.getAttribute(k) || '').toLowerCase() === '#aa3300')))), 'renkler sıfırlandı');
    assert.equal(await win.$$eval('#ix-pane [data-row="clash"]', (r) => r.length), 0, 'kapalı tür açıklamada yok');
    await win.click('#ix-pane [data-act="gear"]');
    await win.waitForSelector('dialog.ixs-dialog[open]');
    await win.check('#ixs-t-clash');
    await win.click('#ixs-ok');
    await win.waitForSelector('dialog.ixs-dialog', { state: 'detached' });
    await ready(win, 20);
  });

  it('2B–3B eşleme: etiket tıklanınca 3B’de seçilir', async () => {
    const { win } = ctx;
    await clickTop(win, '[data-label]');
    await idle(win);
    const s = await snap(win);
    assert.ok(s.sel > 0, '3B seçim oluştu');
    // Seçili etiket vurgulanır (çizim bir sonraki ekran karesinde yenilenir)
    await win.waitForFunction(() => [...document.querySelectorAll('#ix-pane [data-label] rect')].some((x) => (x.getAttribute('fill') || '').toLowerCase() === '#fff3e4'), null, { timeout: 30000 });
    assert.ok(s.show3d, '3B gösterim açık');
    await win.click('#ix-pane [data-act="show"]');
    await idle(win);
    assert.equal((await snap(win)).show3d, false, '3B gösterim kapanır');
    await win.click('#ix-pane [data-act="show"]');
    await idle(win);
  });

  it('sekmeler: ikinci çizim açılır, sekme kapanır', async () => {
    const { win } = ctx;
    const ids = await win.$$eval('#ix-pane .ix-tab', (t) => t.map((x) => x.dataset.id));
    await win.click(`#ix-pane .ix-tab[data-id="${ids[1]}"] .ix-tab-name`);
    await ready(win, 3);
    assert.equal((await snap(win)).sheet.id, ids[1]);
    await win.click(`#ix-pane .ix-tab[data-id="${ids[1]}"] .ix-tab-x`);
    await win.waitForFunction(() => document.querySelectorAll('#ix-pane .ix-tab').length === 1, null, { timeout: 60000 });
    await idle(win);
    const s = await snap(win);
    assert.equal(s.tabs, 1);
    assert.equal(s.sheet.id, ids[0]);
  });

  it('çizim araçları: ligand atomuna oksijen ekler, siler', async () => {
    const { win } = ctx;
    await ready(win, 20);
    const before = await snap(win);
    await win.click('#ix-pane [data-tool="add"]');
    await win.waitForSelector('#ix-pane .ix-adds:not([hidden])');
    await win.click('#ix-pane .ix-adds .ix-el[data-el="O"]');
    const which = await clickAtom(win);
    await win.waitForFunction((n) => {
      const s = window.M3D.IxDesigner.state();
      return !!(s.scene && !s.stale && s.scene.ligand.atoms.length === n);
    }, before.atoms + 1, { timeout: 60000 }).catch(async () => {
      const d = await win.evaluate(() => {
        const s = window.M3D.IxDesigner.state();
        const t = document.querySelector('#toast');
        return { atoms: s.scene ? s.scene.ligand.atoms.length : null, stale: s.stale, tool: window.M3D.IxDesigner.tool, el: window.M3D.IxEdit.element, msg: document.querySelector('#ix-pane .ix-msg').textContent, toast: t.hidden ? '' : t.textContent };
      });
      throw new Error(`atom eklenmedi (tıklanan ${which}, önce ${before.atoms}): ${JSON.stringify(d)}`);
    });
    await idle(win);
    const mid = await snap(win);
    assert.equal(mid.atoms, before.atoms + 1, 'atom eklendi');
    assert.equal(mid.elems.split('O').length, before.elems.split('O').length + 1, 'eklenen atom oksijen');

    await win.click('#ix-pane [data-tool="erase"]');
    const last = mid.atoms - 1;
    assert.equal(await win.$eval(`#ix-pane [data-atom="${last}"] text`, (t) => t.textContent), 'O', 'son atom eklenen oksijen');
    assert.equal(await clickAtom(win, last), last);
    await win.waitForFunction((n) => {
      const s = window.M3D.IxDesigner.state();
      return !!(s.scene && !s.stale && s.scene.ligand.atoms.length === n);
    }, before.atoms, { timeout: 180000 });
    await idle(win);
    assert.equal((await snap(win)).atoms, before.atoms, 'atom silindi');
    await win.click('#ix-pane [data-tool="select"]');
    assert.equal((await snap(win)).tool, 'select');
  });

  it('kayıt: SVG, PNG, BMP ve CSV dosyaya yazılır', async () => {
    const { win } = ctx;
    for (const [item, ext] of [['SVG', 'svg'], ['PNG', 'png'], ['BMP', 'bmp'], ['CSV', 'csv']]) {
      await win.click('#ix-pane .ix-bottom [data-act="save"]');
      await win.waitForSelector('.ctx-menu');
      await win.click(`.ctx-menu button:has-text("${item}")`);
      await win.waitForSelector('.ctx-menu', { state: 'detached' });
      const t0 = Date.now();
      let hit = null;
      while (Date.now() - t0 < 60000 && !hit) {
        hit = fs.readdirSync(tmp).find((f) => f.toLowerCase().endsWith(`.${ext}`));
        if (!hit) await new Promise((r) => setTimeout(r, 200));
      }
      assert.ok(hit, `${ext} yazılmadı: ${fs.readdirSync(tmp).join(', ') || 'klasör boş'}`);
      const b = await waitFile(path.join(tmp, hit), 60000);
      assert.ok(b.length > 300, `${hit}: ${b.length} bayt`);
      if (ext === 'svg') assert.match(b.toString('utf8').slice(0, 120), /<svg/);
      if (ext === 'png') assert.equal(b.subarray(1, 4).toString('latin1'), 'PNG');
      if (ext === 'bmp') assert.equal(b.subarray(0, 2).toString('latin1'), 'BM');
      if (ext === 'csv') {
        const rows = b.toString('utf8').trim().split('\n');
        assert.ok(rows.length > 10, `temas satırı: ${rows.length}`);
        assert.ok(rows[0].split(';').length >= 7, rows[0]);
      }
    }
  });

  it('proje: çizimler kaydedilip geri yüklenir', async () => {
    const { win } = ctx;
    const r = await win.evaluate(() => {
      const X = window.M3D.Extras;
      const p = X.pack();
      const back = X.unpack(p, window.M3D.Viewer ? 0 : 0);
      return { count: (p.diyagramlar || []).length, sheet: p.etkinDiyagram, keys: Object.keys(p), backNames: (back.diagrams || []).map((d) => d.name) };
    });
    assert.ok(r.count >= 1, 'projede çizim var');
    assert.ok(r.sheet, 'etkin çizim yazılır');
    assert.ok(r.keys.includes('diyagramlar'));
  });

  it('1440, 1280 ve 1024 px: pencere parçaları birbirini örtmez, dışarı taşmaz', async () => {
    const { win } = ctx;
    const size = (w, h) => ctx.app.evaluate(({ BrowserWindow }, [a, b]) => { BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 0, width: a, height: b }); }, [w, h]);
    const clash = () => win.evaluate(() => {
      const pane = document.querySelector('#ix-pane').getBoundingClientRect();
      const l = ['.ix-head', '.ix-tabs', '.ix-left', '.ix-bottom', '#ix-host'].map((k) => [k, document.querySelector(`#ix-pane ${k}`)])
        .filter(([, e]) => e && e.offsetWidth).map(([k, e]) => [k, e.getBoundingClientRect()]);
      const out = l.filter(([, r]) => r.left < pane.left - 1 || r.right > pane.right + 1 || r.bottom > pane.bottom + 1).map(([k]) => `${k} dışarıda`);
      const over = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 3 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3;
      // Sol ve alt araç çubukları kâğıdın üstünde durur; aralarında ve başlıkla örtüşme olmamalı
      const pairs = [['.ix-head', '.ix-tabs'], ['.ix-head', '.ix-left'], ['.ix-head', '.ix-bottom'], ['.ix-tabs', '.ix-left'], ['.ix-tabs', '.ix-bottom'], ['.ix-left', '.ix-bottom']];
      const at = Object.fromEntries(l);
      for (const [a, b] of pairs) if (at[a] && at[b] && over(at[a], at[b])) out.push(`${a} × ${b}`);
      return out;
    });
    try {
      for (const [w, h] of [[1440, 900], [1280, 800], [1024, 720]]) {
        await size(w, h);
        await win.waitForTimeout(500);
        assert.deepEqual(await clash(), [], `${w} px`);
        assert.ok(await win.isVisible('#ix-host'), `${w} px: kâğıt görünür`);
      }
    } finally {
      await size(1440, 900);
      await win.waitForTimeout(400);
    }
  });

  it('pencere kapanıp yeniden açılır, konsol hatası yok', async () => {
    const { win, errors } = ctx;
    await win.click('#ix-pane [data-act="x"]');
    await idle(win);
    assert.equal((await snap(win)).open, false);
    const l = await panels(win, ALL, 'kapanınca önceki düzen döner');
    assert.deepEqual(l.saved, SAVED);

    // Diyagramdan önce kapalı olan panel, diyagram kapanınca da kapalı kalır
    await win.click('#anim-box [data-close="anim"]');
    const rest = ALL.filter((k) => k !== 'animator');
    await panels(win, rest);
    await ribbon(win, 'h-diagram');
    await ready(win, 3);
    await panels(win, []);
    await win.click('#ix-pane [data-act="x"]');
    await panels(win, rest, 'kapalı panel açılmaz');
    await ribbon(win, 'h-diagram');
    await ready(win, 3);
    assert.equal((await snap(win)).open, true);
    assert.deepEqual(errors, []);
  });
});
