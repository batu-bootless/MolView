'use strict';
/* Görüntü kalitesi planı: js/render-quality.js saf hesapları. */
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const Q = require(path.join(__dirname, '../../js/render-quality.js'));

test('kalite: ayar doğrulaması varsayılana döner', () => {
  assert.deepStrictEqual(Q.clean(null), { level: 'yuksek', sharpen: 30, material: 'parlak' });
  assert.deepStrictEqual(Q.clean({ level: 'olmayan', sharpen: 999, material: 'cam' }), { level: 'yuksek', sharpen: 100, material: 'parlak' });
  assert.deepStrictEqual(Q.clean({ level: 'ultra', sharpen: -5, material: 'mat' }), { level: 'ultra', sharpen: 0, material: 'mat' });
  assert.strictEqual(Q.clean({ sharpen: 47 }).sharpen, 45); // 5'in katına yuvarlanır
  // Eski sürümün kaydı (malzeme alanı yok) varsayılan malzemeyle açılır
  assert.strictEqual(Q.clean({ level: 'standart', sharpen: 0 }).material, 'parlak');
});

test('kalite: sahne büyüklüğü sınıfı', () => {
  assert.strictEqual(Q.sizeClass(24), 0); // kafein
  assert.strictEqual(Q.sizeClass(300), 0);
  assert.strictEqual(Q.sizeClass(1260), 1); // küçük protein
  assert.strictEqual(Q.sizeClass(12000), 2);
  assert.strictEqual(Q.sizeClass(90000), 3);
});

test('kalite: yüksek basamak küçük molekülde çözünürlüğü ve ızgarayı yükseltir', () => {
  const std = Q.plan({ level: 'standart', atoms: 24 });
  const hi = Q.plan({ level: 'yuksek', atoms: 24 });
  const ultra = Q.plan({ level: 'ultra', atoms: 24 });
  assert.strictEqual(std.pixel, 2);
  assert.strictEqual(hi.pixel, 3);
  assert.strictEqual(ultra.pixel, 4);
  assert.strictEqual(std.surf.scale, 2);
  assert.ok(hi.surf.scale > std.surf.scale, 'yüzey ızgarası sıklaşır');
  assert.ok(ultra.surf.scale >= hi.surf.scale);
  assert.ok(ultra.cartoon > std.cartoon, 'kıvrım bölüntüsü artar');
  assert.ok(ultra.sphere > std.sphere, 'küre bölüntüsü artar');
  assert.strictEqual(ultra.surf.smooth, 2); // en yüksekte bir ek yumuşatma geçişi
});

test('kalite: çok atomlu sahnede kalite düşürülür (hız)', () => {
  const small = Q.plan({ level: 'ultra', atoms: 24 });
  const big = Q.plan({ level: 'ultra', atoms: 60000 });
  assert.ok(big.pixel < small.pixel);
  assert.ok(big.surf.scale < small.surf.scale);
  assert.ok(big.cartoon < small.cartoon);
  assert.strictEqual(Q.plan({ level: 'yuksek', atoms: 60000 }).surf.scale, 1.5);
});

test('kalite: ekran piksel oranı taban, tuval alanı tavan', () => {
  // Yüksek çözünürlüklü ekranda plan ekranın kendi oranının altına inmez
  assert.strictEqual(Q.plan({ level: 'standart', atoms: 24, dpr: 3 }).pixel, 3);
  // Çok büyük tuvalde arka tampon sınırı çözünürlüğü kırpar
  const wide = Q.plan({ level: 'ultra', atoms: 24, area: 3840 * 2160 });
  assert.ok(wide.pixel < 4 && wide.pixel >= 1, `beklenen kırpma, gelen ${wide.pixel}`);
  assert.ok(wide.pixel ** 2 * 3840 * 2160 <= 14e6 + 1);
});

test('kalite: yazılımsal çizicide kalite zorlanmaz', () => {
  const p = Q.plan({ level: 'ultra', atoms: 24, software: true });
  assert.strictEqual(p.pixel, 1);
  assert.strictEqual(p.surf.scale, 2);
  assert.strictEqual(p.surf.smooth, 1);
  assert.strictEqual(p.cartoon, 10);
  assert.strictEqual(p.sharpen, 0);
});

test('kalite: netleştirme 0–1 aralığında verilir', () => {
  assert.strictEqual(Q.plan({ sharpen: 0, atoms: 24 }).sharpen, 0);
  assert.strictEqual(Q.plan({ sharpen: 100, atoms: 24 }).sharpen, 1);
  assert.strictEqual(Q.plan({ sharpen: 30, atoms: 24 }).sharpen, 0.3);
});

test('kalite: ortam gölgesi basamağa göre güçlenir', () => {
  assert.ok(Q.plan({ level: 'ultra', atoms: 24 }).ao.strength > Q.plan({ level: 'standart', atoms: 24 }).ao.strength);
  assert.ok(Q.plan({ level: 'ultra', atoms: 24 }).ao.radius >= Q.plan({ level: 'yuksek', atoms: 24 }).ao.radius);
});

test('kalite: basamak adları', () => {
  assert.strictEqual(Q.label('standart'), 'Standart');
  assert.strictEqual(Q.label('yuksek'), 'Yüksek');
  assert.strictEqual(Q.label('ultra'), 'En yüksek');
  assert.strictEqual(Q.label('yok'), 'Yüksek');
});

test('kalite: piksel oranı yalnız çağrı boyunca yükseltilir', () => {
  const win = { devicePixelRatio: 1 };
  let seen = 0;
  const out = Q.withPixelRatio(win, 3, () => { seen = win.devicePixelRatio; });
  assert.strictEqual(seen, 3);
  assert.strictEqual(out, 3);
  assert.strictEqual(win.devicePixelRatio, 1, 'çağrıdan sonra eski değerine döner');
  // Hedef ekranın oranının altındaysa dokunulmaz
  const hi = { devicePixelRatio: 3 };
  Q.withPixelRatio(hi, 2, () => { seen = hi.devicePixelRatio; });
  assert.strictEqual(seen, 3);
});

test('kalite: 3B kitaplık yamaları küre bölüntüsünü ve yüzey ızgarasını taşır', () => {
  // Kitaplık yüklenmeden yama kurulmaz
  assert.strictEqual(Q.hook({}), false);
  const calls = [];
  const win = {
    $3Dmol: {
      GLDraw: { drawSphere(geo, pos, rad, color, quality) { calls.push(quality); } },
      ProteinSurface: class {
        constructor() { this.scaleFactor = 2; this.defaultScaleFactor = 2; this.verts = []; this.faces = []; }
        initparm(extent, btype, volume) { this.seen = [this.scaleFactor, this.defaultScaleFactor, volume]; }
        marchingcube() { this.marched = true; }
        static MarchingCube = { laplacianSmooth(n) { calls.push(`smooth${n}`); } };
      },
    },
  };
  assert.strictEqual(Q.hook(win), true);
  Q.live.sphere = 4;
  Q.live.surfScale = 3.2;
  Q.live.surfSmooth = 2;
  win.$3Dmol.GLDraw.drawSphere({}, {}, 1, {}); // kalite verilmezse plandan gelir
  win.$3Dmol.GLDraw.drawSphere({}, {}, 1, {}, 1); // açıkça verilen kalite korunur
  assert.deepStrictEqual(calls.slice(0, 2), [4, 1]);
  const ps = new win.$3Dmol.ProteinSurface();
  ps.initparm([[0, 0, 0], [10, 10, 10]], true, 2e6);
  assert.deepStrictEqual(ps.seen, [3.2, 6.4, 2e6], 'büyük hacimde kitaplık varsayılanı yarıya böler');
  ps.marchingcube(1);
  assert.ok(ps.marched, 'özgün yüzey çıkarımı çalışır');
  assert.ok(calls.includes('smooth1'), 'ek yumuşatma geçişi uygulanır');
  Q.live.sphere = 2;
  Q.live.surfScale = 2;
  Q.live.surfSmooth = 1;
});
