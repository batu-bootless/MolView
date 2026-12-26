'use strict';
// Hirshfeld yüzeyi, atom yoğunluğu ve eşyüzey ağı: fiziksel denetimler
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');
const AD = require(path.join(ROOT, 'js/atom-density.js'));
const IM = require(path.join(ROOT, 'js/iso-mesh.js'));
require(path.join(ROOT, 'js/cod.js'));
const CR = require(path.join(ROOT, 'js/crystal.js'));
const H = require(path.join(ROOT, 'js/hirshfeld.js'));
const XF = require(path.join(ROOT, 'js/xray-ff.js'));

/* ---------- Atom yoğunluğu ---------- */

test('atom yoğunluğu: ∫ρ dV her element için elektron sayısını verir', () => {
  const Z = { H: 1, C: 6, N: 7, O: 8, F: 9, S: 16, Cl: 17, Fe: 26, Br: 35, I: 53 };
  for (const [el, z] of Object.entries(Z)) {
    assert.ok(Math.abs(AD.electrons(el) - z) < 0.01, `${el}: ${AD.electrons(el)} ≠ ${z}`);
  }
  // Bütün tabloda da tutmalı (c terimi en dar Gauss'a katılır)
  let worst = 0;
  for (const el of XF.elements) {
    const n = AD.electrons(el);
    if (Number.isFinite(n)) worst = Math.max(worst, Math.abs(n - AD.coefs(el).z));
  }
  assert.ok(worst < 0.02, `en büyük sapma ${worst}`);
});

test('atom yoğunluğu: tek düze azalır, kesme yarıçapı dışında yok sayılır', () => {
  const prev = AD.rho('C', 0);
  let last = prev;
  for (let r = 0.1; r < 3; r += 0.1) {
    const v = AD.rho('C', r);
    assert.ok(v <= last + 1e-12, `r=${r} artmış`);
    last = v;
  }
  assert.ok(AD.rho('C', AD.cutoff('C')) < 10 * AD.EPS, 'kesme yarıçapında katkı yok sayılır');
  assert.ok(AD.rho('C', 0.5) > AD.rho('H', 0.5), 'karbon hidrojenden yoğun');
  // Sayısal türev ile analitik türev (dρ/dr²) tutarlı
  const r2 = 1.21; const h = 1e-5;
  const d = (AD.rho('O', Math.sqrt(r2 + h)) - AD.rho('O', Math.sqrt(r2 - h))) / (2 * h);
  assert.ok(Math.abs(AD.rhoD('O', r2).d1 - d) < 1e-4 * Math.abs(d) + 1e-9);
});

test('atom yoğunluğu: toplam alanın gradyanı ve Hessian\'ı sayısal türevlerle uyuşur', () => {
  const f = AD.sum([{ el: 'O', x: 0, y: 0, z: 0 }, { el: 'H', x: 0.96, y: 0, z: 0 }, { el: 'H', x: -0.24, y: 0.93, z: 0 }]);
  const p = [0.4, 0.35, 0.2]; const h = 1e-4;
  const a = f.full(...p);
  for (let k = 0; k < 3; k++) {
    const q = p.slice(); q[k] += h; const u = f.at(...q);
    q[k] -= 2 * h; const d = f.at(...q);
    assert.ok(Math.abs((u - d) / (2 * h) - a.g[k]) < 1e-4 * Math.abs(a.g[k]) + 1e-6, `g[${k}]`);
    const h2 = (u - 2 * a.rho + d) / (h * h);
    assert.ok(Math.abs(h2 - a.h[k]) < 2e-3 * Math.abs(a.h[k]) + 1e-4, `h[${k}]`);
  }
});

/* ---------- Eşyüzey ağı ---------- */

test('eşyüzey ağı: kürenin alanı ve hacmi bilinen değere yakınsar', () => {
  const R = 2.0; const step = 0.125; const half = R + 0.5;
  const n = [0, 0, 0].map(() => Math.round((2 * half) / step) + 1);
  const data = new Float32Array(n[0] * n[1] * n[2]);
  for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) for (let k = 0; k < n[2]; k++) {
    const x = -half + i * step; const y = -half + j * step; const z = -half + k * step;
    data[(i * n[1] + j) * n[2] + k] = R - Math.hypot(x, y, z);
  }
  const m = IM.mesh({ n, origin: [-half, -half, -half], step, data }, 0);
  assert.ok(m.closed, 'ağ kapalı olmalı');
  const area = 4 * Math.PI * R * R; const vol = (4 / 3) * Math.PI * R ** 3;
  assert.ok(Math.abs(m.area / area - 1) < 0.01, `alan ${m.area} ≠ ${area}`);
  assert.ok(Math.abs(m.volume / vol - 1) < 0.01, `hacim ${m.volume} ≠ ${vol}`);
  const sum = IM.vertexAreas(m).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - m.area) < 1e-6 * m.area, 'köşe alanları toplamı ağ alanına eşit');
});

/* ---------- Hirshfeld bölüşümü ---------- */

test('Hirshfeld: özdeş atomlar arasında yüzey tam orta noktadadır ve ∫w dV hücre hacmini verir', () => {
  const a = 3.0; const el = 'C';
  const outside = [];
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) for (let k = -3; k <= 3; k++) {
    if (i || j || k) outside.push({ el, x: i * a, y: j * a, z: k * a });
  }
  const s = H.surface([{ el, x: 0, y: 0, z: 0 }], outside, { step: 0.2, margin: 3.2 });
  assert.ok(s.closed, 'yüzey kapalı');
  // Ağırlıklar uzayı tam böler: ∫w dV = a³ (bütün atomlar denk)
  assert.ok(Math.abs(s.weightVolume / a ** 3 - 1) < 0.005, `∫w dV = ${s.weightVolume}, beklenen ${a ** 3}`);
  // [x,0,0] ekseninde yüzey a/2'dedir
  let best = Infinity;
  for (let v = 0; v < s.mesh.nv; v++) {
    const x = s.mesh.positions[v * 3]; const y = s.mesh.positions[v * 3 + 1]; const z = s.mesh.positions[v * 3 + 2];
    if (Math.abs(y) < 0.05 && Math.abs(z) < 0.05 && x > 0) best = Math.min(best, Math.abs(x - a / 2));
  }
  assert.ok(best < 0.01, `orta noktadan sapma ${best} Å`);
  // Komşusuz atomda dₑ sonsuz, temas yok
  const tek = H.surface([{ el: 'O', x: 0, y: 0, z: 0 }], [], { step: 0.25, margin: 3 });
  assert.equal(H.contacts(tek.diEl, tek.deEl, tek.areas).length, 0);
  assert.equal(H.fingerprint(tek.di, tek.de, tek.areas).total, 0);
});

test('Hirshfeld: üre kristalinde yüzey, parmak izi ve temaslar', () => {
  const c = CR.fromCif(fs.readFileSync(path.join(ROOT, 'tests/fixtures/ure.cif'), 'utf8'));
  const L = c.lattice; const V = CR.volume(c); const Zc = 2;
  assert.equal(c.atoms.length, 8 * Zc);
  const all = [];
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) for (const a of c.atoms) {
    const f = [a[1] + i, a[2] + j, a[3] + k];
    all.push({ el: a[0], x: f[0] * L[0][0] + f[1] * L[1][0] + f[2] * L[2][0], y: f[0] * L[0][1] + f[1] * L[1][1] + f[2] * L[2][1], z: f[0] * L[0][2] + f[1] * L[1][2] + f[2] * L[2][2] });
  }
  // Merkeze en yakın karbondan bağlarla molekülü büyüt
  const COV = { H: 0.31, C: 0.76, N: 0.71, O: 0.66 };
  const cen = [0, 1, 2].map((k) => 0.5 * (L[0][k] + L[1][k] + L[2][k]));
  let seed = 0; let bd = Infinity;
  all.forEach((a, i) => { if (a.el !== 'C') return; const d = (a.x - cen[0]) ** 2 + (a.y - cen[1]) ** 2 + (a.z - cen[2]) ** 2; if (d < bd) { bd = d; seed = i; } });
  const set = new Set([seed]); const stack = [seed];
  while (stack.length) {
    const a = all[stack.pop()];
    all.forEach((b, j) => {
      if (set.has(j)) return;
      if (Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1.25 * ((COV[a.el] || 0.8) + (COV[b.el] || 0.8))) { set.add(j); stack.push(j); }
    });
  }
  const inside = [...set].map((i) => all[i]);
  assert.equal(inside.length, 8, 'üre molekülü sekiz atom');
  const s = H.surface(inside, all.filter((_, i) => !set.has(i)), { step: 0.2 });
  assert.ok(s.closed);
  // Hirshfeld hacmi hücre hacmini Z'ye böler (bölüşüm teoremi)
  assert.ok(Math.abs(s.weightVolume / (V / Zc) - 1) < 0.005, `∫w dV = ${s.weightVolume}, hücre/Z = ${V / Zc}`);
  // Yüzeyin kapladığı hacim de aynı mertebede, alan beklenen aralıkta
  assert.ok(s.volume > 0.9 * (V / Zc) && s.volume < 1.05 * (V / Zc), `yüzey hacmi ${s.volume}`);
  assert.ok(s.area > 80 && s.area < 100, `alan ${s.area} Å²`);
  assert.ok(s.globularity > 0.85 && s.globularity < 0.95, `küresellik ${s.globularity}`);
  // Hidrojen bağı: d_norm kırmızı bölgesi (vdW toplamından kısa temas)
  assert.ok(s.dnormRange[0] < -0.3, `en kısa temas d_norm = ${s.dnormRange[0]}`);
  const rows = H.contacts(s.diEl, s.deEl, s.areas);
  const pct = Object.fromEntries(rows.map((r) => [r.pair, r.percent]));
  assert.ok(Math.abs(rows.reduce((a, r) => a + r.percent, 0) - 100) < 1e-6, 'yüzdeler toplamı 100');
  // Karşılıklı çiftler bakışık olmalı: O···H ≈ H···O
  assert.ok(Math.abs(pct['O···H'] - pct['H···O']) < 3, `O···H ${pct['O···H']} / H···O ${pct['H···O']}`);
  // Üre: yüzey hidrojen ve oksijen temaslarıyla kaplıdır (N–H···O ağı)
  const hh = pct['H···H'] || 0; const oh = (pct['O···H'] || 0) + (pct['H···O'] || 0);
  assert.ok(hh > 20, `H···H %${hh}`);
  assert.ok(oh > 25, `O···H + H···O %${oh}`);
  assert.ok(hh + oh > 70, `baskın temaslar %${hh + oh}`);
  // Parmak izi: toplam alan yüzey alanına eşit, kutular bir ızgara
  const fp = H.fingerprint(s.di, s.de, s.areas);
  assert.ok(Math.abs(fp.total - s.area) < 1e-6 * s.area);
  assert.equal(fp.counts.length, fp.size * fp.size);
  assert.ok(fp.max > 0);
  // Eğrilik: şekil dizini [-1,1], düzlemsel halka yüzeyinde eğrilik sonlu
  const cur = H.curvature(s);
  for (let v = 0; v < s.mesh.nv; v += 97) {
    assert.ok(cur.shape[v] >= -1.0001 && cur.shape[v] <= 1.0001, `şekil dizini ${cur.shape[v]}`);
    assert.ok(Number.isFinite(cur.curved[v]));
  }
  // Küp kaydı görüntüleme hattının beklediği biçimde
  const cube = H.cubeOf(s, 'w');
  assert.equal(cube.data.length, cube.n[0] * cube.n[1] * cube.n[2]);
  assert.equal(cube.axes.length, 3);
  assert.ok(cube.axes[0][0] > 0);
  assert.ok(H.csv(s, rows).includes('alan (Å²)'));
});

test('boşluk çözümlemesi: yoğun kristalde boşluk yok, moleküler kristalde var', () => {
  const blok = (c) => {
    const L = c.lattice; const out = [];
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) for (const a of c.atoms) {
      const f = [a[1] + i, a[2] + j, a[3] + k];
      out.push({ el: a[0], x: f[0] * L[0][0] + f[1] * L[1][0] + f[2] * L[2][0], y: f[0] * L[0][1] + f[1] * L[1][1] + f[2] * L[2][1], z: f[0] * L[0][2] + f[1] * L[1][2] + f[2] * L[2][2] });
    }
    return out;
  };
  const tuz = CR.fromCif(fs.readFileSync(path.join(ROOT, 'tests/fixtures/nacl.cif'), 'utf8'));
  const v1 = H.voids(blok(tuz), { lattice: tuz.lattice }, { step: 0.25, cellVolume: CR.volume(tuz) });
  assert.equal(v1.volume, 0, 'tuzda prokristal boşluğu yok');
  const ure = CR.fromCif(fs.readFileSync(path.join(ROOT, 'tests/fixtures/ure.cif'), 'utf8'));
  const v2 = H.voids(blok(ure), { lattice: ure.lattice }, { step: 0.22, cellVolume: CR.volume(ure) });
  assert.ok(v2.fraction > 0.03 && v2.fraction < 0.25, `üre boşluk oranı ${v2.fraction}`);
  assert.ok(v2.area > 0 && v2.mesh.nv > 0, 'boşluk yüzeyi çizilebilir');
});
