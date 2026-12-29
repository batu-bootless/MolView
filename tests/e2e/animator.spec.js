'use strict';
/*
 * Animatör (internetsiz): efekt ekleme, anahtar kareyi sürükleme, geri alma, kamera anahtarı, klavye, 34 efektin
 * başı-ortası-sonu ve kapanınca sahnenin aynen geri gelmesi, projede saklama, video ve kare dışa aktarma.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { launch, waitForTitle, idle, waitFile } = require('./harness');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-anim-'));

/** WebM kabı: genişlik ve kare sayısı (EBML öğeleri gezilir). */
function webm(b) {
  const out = { w: 0, frames: 0 };
  const DEEP = new Set(['18538067', '1654ae6b', 'ae', 'e0', '1f43b675', 'a0']);
  const walk = (at, end) => {
    while (at < end) {
      let n = 1;
      while (n < 5 && !(b[at] & (0x80 >> (n - 1)))) n++;
      const id = b.subarray(at, at + n).toString('hex');
      at += n;
      let m = 1;
      while (m < 9 && !(b[at] & (0x80 >> (m - 1)))) m++;
      let size = b[at] & (0xff >> m);
      let open = size === (0xff >> m);
      for (let i = 1; i < m; i++) { size = size * 256 + b[at + i]; if (b[at + i] !== 0xff) open = false; }
      at += m;
      const to = open ? end : Math.min(end, at + size);
      if (id === 'a3' || id === 'a1') out.frames++;
      if (id === 'b0') out.w = b.readUIntBE(at, size);
      if (DEEP.has(id)) walk(at, to);
      at = to;
    }
  };
  walk(0, b.length);
  return out;
}

describe('Animatör', { timeout: 300000 }, () => {
  let ctx;
  before(async () => {
    ctx = await launch({ offline: true });
    await waitForTitle(ctx.win, 'Kafein');
    await idle(ctx.win, { panels: false });
    await ctx.win.setViewportSize({ width: 1440, height: 900 });
    await ctx.win.evaluate(() => { M3D.Panels.show('anim'); });
    await ctx.app.evaluate(({ dialog }, d) => { dialog.showSaveDialog = async (_w, o) => ({ canceled: false, filePath: `${d}/${String(o.defaultPath).split(/[\\/]/).pop()}` }); }, tmp);
  });
  after(async () => {
    if (ctx) await ctx.app.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  });
  const ev = (f, a) => ctx.win.evaluate(f, a);
  const keys = (i = 0) => ev((n) => M3D.AnimUI.show.items[n].keys.map((k) => k.f), i);
  const last = () => ev(() => M3D.History.rows[M3D.History.rows.length - 1].name);
  const middle = async (loc) => { const b = await loc.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };

  it('çift tıklama efekti ekler; anahtar kare sürüklenir ve geri alınır', async () => {
    const { win } = ctx;
    assert.equal(await win.locator('.an-fx').count(), 34);
    await win.dblclick('.an-fx[data-fx="appear"]');
    await win.waitForSelector('.an-row');
    assert.equal(await win.textContent('#anim-title'), 'Animatör - Sunum 1');
    assert.match(await last(), /^Efekt ekle: Kafein: Belir/);
    // Denetçi efekt eklendikten sonra yenilenir; yavaş makinede bir kare sonra dolar
    await win.waitForFunction(() => /Hız eğrisi/.test(document.querySelector('#insp-pane').textContent), null, { timeout: 15000 });
    const k0 = await keys();
    const [x, y] = await middle(win.locator('.an-key').nth(2));
    await win.mouse.move(x, y);
    await win.mouse.down();
    await win.mouse.move(x + 90, y, { steps: 5 });
    await win.mouse.up();
    const k1 = await keys();
    assert.ok(k1[2] > k0[2] + 5, `${k0} → ${k1}`);
    assert.deepEqual([k1[0], k1[1], k1[3]], [k0[0], k0[1], k0[3]]);
    assert.equal(await last(), 'Anahtar kareyi taşı');
    await win.keyboard.press('Control+z');
    await win.waitForFunction((f) => M3D.AnimUI.show.items[0].keys[2].f === f, k0[2]);
  });

  it('kare kutusu, oynatma ve klavye; Esc düzenlemeye döner', async () => {
    const { win } = ctx;
    await win.fill('#an-frame', '40');
    await win.press('#an-frame', 'Enter');
    assert.equal(await ev(() => M3D.AnimStage.active), true);
    assert.equal(await win.isVisible('#anim-chip'), true);
    await win.locator('.an-rows').focus();
    await win.keyboard.press('ArrowRight');
    assert.equal(await ev(() => M3D.AnimUI.frame), 41);
    await win.keyboard.press('End');
    assert.equal(await ev(() => M3D.AnimUI.frame), 180);
    await win.keyboard.press('Control+d');
    assert.equal(await win.locator('.an-row').count(), 2);
    await win.keyboard.press('Delete');
    assert.equal(await win.locator('.an-row').count(), 1);
    await win.keyboard.press('Home');
    await win.keyboard.press('Space');
    await win.waitForFunction(() => M3D.AnimUI.playing && M3D.AnimUI.frame > 8);
    await win.keyboard.press('Space');
    assert.equal(await ev(() => M3D.AnimUI.playing), false);
    await win.keyboard.press('Escape');
    assert.deepEqual(await ev(() => [M3D.AnimStage.active, document.getElementById('anim-chip').hidden]), [false, true]);
  });

  it('kamera anahtarı seçiliyken görünüm çevrilince anahtara yazılır', async () => {
    const { win } = ctx;
    await ev(() => { M3D.AnimUI.goto(20); M3D.AnimUI.effect('cam-move'); });
    const before1 = await ev(() => M3D.AnimUI.selected.keys[1].v);
    const [x, y] = await middle(win.locator('.an-row.at .an-key').last());
    await win.mouse.click(x, y);
    const c = await win.locator('#viewer').boundingBox();
    await win.mouse.move(c.x + 400, c.y + 220);
    await win.mouse.down();
    await win.mouse.move(c.x + 500, c.y + 260, { steps: 6 });
    await win.mouse.up();
    await win.waitForFunction((v) => { const n = M3D.AnimUI.selected.keys[1].v; return n.some((q, i) => Math.abs(q - v[i]) > 0.05); }, before1);
    assert.equal(await last(), 'Kamera anahtarını ayarla');
    // başa ve sona gidince kamera kayıtlı görünümdedir
    const end = await ev(() => { const i = M3D.AnimUI.selected; M3D.AnimUI.goto(i.keys[1].f); return [M3D.viewer.v.getView().slice(4, 8), i.keys[1].v.slice(4, 8)]; });
    end[0].forEach((q, i) => assert.ok(Math.abs(q - end[1][i]) < 1e-3));
    await ev(() => M3D.AnimStage.close());
  });

  it('34 efekt sahneyi değiştirir ya da korur; kapanınca sahne piksel piksel aynıdır', async () => {
    const r = await ev(async () => {
      const V = M3D.viewer;
      const px = () => { const { canvas } = V.capture({ copy: true }); const c = document.createElement('canvas'); c.width = 200; c.height = 125; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(canvas, 0, 0, 200, 125); return g.getImageData(0, 0, 200, 125).data; };
      const diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) n++; return n; };
      const xyz = V.atoms.flatMap((a) => [a.x, a.y, a.z]);
      M3D.Extras.change((x) => { x.confs.push({ id: 'c1', name: 'A', xyz: xyz.slice() }, { id: 'c2', name: 'B', xyz: xyz.map((v, i) => v + (i % 3 ? 0 : 1.5 * Math.sin(i))) }); }, null);
      const base = px();
      const out = {};
      const target = { kind: 'atoms', atoms: [0, 1, 2, 3, 4, 5], id: null, rep: '', label: 'parça' };
      for (const t of Object.keys(M3D.Animator.TYPES)) {
        M3D.AnimUI.add('deneme');
        const it1 = M3D.AnimUI.effect(t, { at: 10, target });
        const k = it1.keys.map((x) => x.f);
        const [a, b] = [Math.max(1, k[0]), k[k.length - 1]];
        const d = [0, 0.18, 0.5, 0.82, 1].map((q) => { M3D.AnimUI.goto(a + (b - a) * q); return diff(base, px()); });
        M3D.AnimStage.close();
        out[t] = { d, back: diff(base, px()) };
        M3D.Extras.change((x) => { x.shows = x.shows.filter((s) => s.name !== 'deneme'); x.active = x.shows[0].id; }, null);
      }
      return out;
    });
    assert.equal(Object.keys(r).length, 34);
    const still = new Set(['shown', 'hold', 'record', 'cam-move', 'cam-hold', 'pause', 'stop']);
    for (const [t, { d, back }] of Object.entries(r)) {
      assert.equal(back, 0, `${t}: kapanınca sahne değişmiş (${back})`);
      const moved = Math.max(...d);
      if (still.has(t)) assert.ok(moved < 60, `${t} sahneyi değiştirmemeli: ${d}`); else assert.ok(moved > 120, `${t} sahnede görünmüyor: ${d}`);
    }
    // görünür → gizli yönü: Belir sonda görünür, Kaybol sonda gizli
    assert.ok(r.appear.d[0] > r.appear.d[4] && r.disappear.d[0] < r.disappear.d[4]);
    assert.deepEqual(ctx.errors, []);
  });

  it('sunum projede saklanır', async () => {
    const r = await ev(() => {
      const p = JSON.parse(JSON.stringify(M3D.Extras.pack()));
      const n = M3D.viewer.atoms.length;
      const back = M3D.Extras.unpack(p, n);
      return { a: M3D.Extras.get().shows, b: back.shows, bad: M3D.Extras.unpack({ sunumlar: [{ items: 'bozuk' }, null, 7] }, n).shows.length };
    });
    assert.equal(r.b.length, r.a.length);
    assert.deepEqual(r.b[0].items.map((i) => [i.type, i.keys.map((k) => k.f)]), r.a[0].items.map((i) => [i.type, i.keys.map((k) => k.f)]));
    assert.ok(r.bad <= 1);
  });

  it('video ve kare dizisi olarak kaydedilir', async () => {
    const { win } = ctx;
    const save = async (fmt) => {
      await win.click('#an-export');
      await win.waitForSelector('#anim-export[open]');
      await win.selectOption('#anim-export [name="format"]', fmt);
      await win.selectOption('#anim-export [name="width"]', '480');
      await win.selectOption('#anim-export [name="fps"]', '12');
      await win.fill('#anim-export [name="sec"]', '1');
      await win.fill('#anim-export [name="mark"]', 'Deneme');
      await win.click('#anim-export [data-go]');
      await win.waitForFunction(() => !document.querySelector('#anim-export[open]'), null, { timeout: 90000 });
    };
    await save('webm');
    const v = await waitFile(path.join(tmp, 'Kafein-Sunum-1.webm'));
    assert.deepEqual([...v.subarray(0, 4)], [0x1a, 0x45, 0xdf, 0xa3]);
    const info = webm(v);
    assert.equal(info.frames, 12);
    assert.equal(info.w, 480);
    await save('png');
    const z = await waitFile(path.join(tmp, 'Kafein-Sunum-1.zip'));
    const names = [...z.toString('latin1').matchAll(/PK\x01\x02[\s\S]{42}([\w-]+\.png)/g)].map((m) => m[1]);
    assert.equal(names.length, 12);
    assert.equal(names[0], 'Kafein-Sunum-1-0001.png');
    assert.equal(await ev(() => M3D.AnimStage.active), false);
    assert.deepEqual(ctx.errors, []);
  });
});
