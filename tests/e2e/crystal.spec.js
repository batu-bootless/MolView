'use strict';
/*
 * Gerçek kristal yapısı (deneysel, CIF) — uçtan uca.
 * Çevrimiçi COD erişimi ağ gerektirir (kullanıcı makinesinde çalışır) ve burada sınanmaz;
 * saf yardımcılar birim testlerdedir (tests/unit/cod.test.js). Bu paket görüntüleme yarısını
 * sınar: bir kristal CIF (kaya tuzu, NaCl) açılır, birim hücre bozulmadan gösterilir ve
 * koordinasyon (iyonik) bağları çizilir. İnternetsiz (dosya ilişkilendirme yolu).
 */
const { describe, it, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { launch, waitForTitle, idle } = require('./harness');

const FIXTURE = path.join(__dirname, '..', 'fixtures', 'nacl.cif');

describe('Gerçek kristal yapısı (CIF)', { timeout: 180000 }, () => {
  let ctx;
  after(async () => ctx && ctx.app.close());

  it('kristal CIF açılır: 8 atom, hücre bozulmaz, koordinasyon bağları çizilir', async () => {
    ctx = await launch({ offline: true, args: [FIXTURE] });
    const { win } = ctx;
    await waitForTitle(win, 'nacl.cif');

    // Yerel dosya olarak, CIF biçiminde yüklendi
    assert.match(await win.textContent('#info .eyebrow'), /Yerel dosya/);

    const state = await win.evaluate(() => {
      const v = window.M3D.viewer;
      const atoms = v.atoms;
      const els = {};
      for (const a of atoms) els[a.elem] = (els[a.elem] || 0) + 1;
      // En yakın Na–Cl uzaklığı (kartezyen): repack yapılsaydı bileşenler çökerdi
      let minNaCl = Infinity;
      for (const a of atoms) {
        if (a.elem !== 'Na') continue;
        for (const b of atoms) {
          if (b.elem !== 'Cl') continue;
          const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
          if (d < minNaCl) minNaCl = d;
        }
      }
      return { count: atoms.length, els, minNaCl, coord: v.coordCount || 0 };
    });

    assert.equal(state.count, 8, 'birim hücrede 8 atom');
    assert.equal(state.els.Na, 4, '4 Na');
    assert.equal(state.els.Cl, 4, '4 Cl');
    // Kaya tuzunda en yakın Na–Cl ≈ a/2 ≈ 2,82 Å; repack çökertmesi olsaydı çok daha küçük olurdu
    assert.ok(state.minNaCl > 2.4 && state.minNaCl < 3.2, `en yakın Na–Cl ≈ 2,82 Å (ölçülen ${state.minNaCl.toFixed(2)})`);
    // Metal–anyon koordinasyon (iyonik) bağları çizildi
    assert.ok(state.coord >= 1, `koordinasyon bağı çizildi (${state.coord})`);

    assert.deepEqual(ctx.errors, [], ctx.errors.join('\n'));
  });

  it('açık bir CIF kristali için "gerçek kristal yapısı" düğmesi gösterilmez (zaten kristal)', async () => {
    // entry.format === 'cif' olduğunda düğme gizlenir (çevrimiçi getirme gereksiz)
    assert.equal(await ctx.win.$('[data-crystal]'), null, 'kristal düğmesi yok');
  });

  it('bilgi kartındaki "Kristal hesabı" düğmesi birim hücreyi Hesap ekranına alır', async () => {
    const { win } = ctx;
    await idle(win);
    await win.click('[data-calc-crystal]');
    await win.waitForFunction(() => M3D.calcCtl.getModel().jobType === 'pbc' && M3D.calcCtl.getModel().pbcCell);
    assert.equal(await win.evaluate(() => document.querySelector('.stage').dataset.view), 'calc');
    const m = await win.evaluate(() => M3D.calcCtl.getModel());
    assert.deepEqual([m.method, m.xc], ['dft', 'pbe']);
    assert.ok(Math.abs(m.pbcCell.lattice[0][0] - 5.6402) < 1e-3, JSON.stringify(m.pbcCell));
    assert.match(await win.locator('.calc-pbc-sum').innerText(), /8 atom · Yüzey merkezli kübik/);
    assert.deepEqual(ctx.errors, [], ctx.errors.join('\n'));
  });

  it('çevrimdışı kristal paketi: NaCl gömülü paketten yüklenir (ağsız)', async () => {
    // data/pack/cod.pak uygulamayla gömülür; M3D.COD.offline(formül) onu okur ve
    // internet olmadan gerçek kristal yapıyı döndürür.
    const c2 = await launch({ offline: true });
    try {
      // Boş uygulama: renderer scriptleri yüklenip M3D hazır olana dek bekle
      await c2.win.waitForFunction(
        () => window.M3D && window.M3D.COD && window.M3D.COD.offline && window.M3D.viewer,
        null,
        { timeout: 60000 }
      );
      const res = await c2.win.evaluate(async () => {
        const off = await window.M3D.COD.offline('ClNa');
        if (!off) return { ok: false };
        await window.M3D.viewer.load(off);
        const v = window.M3D.viewer;
        const els = {};
        for (const a of v.atoms) els[a.elem] = (els[a.elem] || 0) + 1;
        let minNaCl = Infinity;
        for (const a of v.atoms) {
          if (a.elem !== 'Na') continue;
          for (const b of v.atoms) {
            if (b.elem !== 'Cl') continue;
            const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
            if (d < minNaCl) minNaCl = d;
          }
        }
        return {
          ok: true,
          offline: !!off.meta.offline,
          crystal: !!off.meta.crystal,
          format: off.format,
          mineral: off.meta.mineral,
          na: els.Na || 0,
          cl: els.Cl || 0,
          minNaCl,
        };
      });
      assert.ok(res.ok, 'paket ClNa kaydını döndürdü');
      assert.equal(res.format, 'cif', 'CIF biçimi');
      assert.equal(res.offline, true, 'çevrimdışı işaretli');
      assert.equal(res.crystal, true, 'kristal işaretli');
      assert.match(res.mineral || '', /halite/i, 'mineral adı halit');
      assert.ok(res.na >= 1 && res.cl >= 1, `Na ve Cl yüklendi (Na=${res.na}, Cl=${res.cl})`);
      // Kaya tuzunda en yakın Na–Cl ≈ a/2 ≈ 2,7 Å; repack çökertmesi olsaydı çok daha küçük olurdu
      assert.ok(res.minNaCl > 2.4 && res.minNaCl < 3.2, `en yakın Na–Cl ≈ 2,7 Å (ölçülen ${Number(res.minNaCl).toFixed(2)})`);
      assert.deepEqual(c2.errors, [], c2.errors.join('\n'));
    } finally {
      await c2.app.close();
    }
  });
});
