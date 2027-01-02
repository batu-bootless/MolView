'use strict';
/*
 * 3B malzeme (js/render-material.js): gölgelendirici yamaları uygulamanın kendi 3B kitaplığının
 * gerçek gölgelendirici metinleri üzerinde sınanır (vendor/3Dmol-min.js'ten okunur). Kitaplık
 * güncellenip kalıplar değişirse bu test kırılır: yama sessizce boşa düşmez.
 */
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');

const FILE = path.join(__dirname, '../../js/render-material.js');
const M = require(FILE);
/** Her testte temiz bir kopya (etkin malzeme ve "bozuk" işareti modül düzeyindedir). */
function fresh() {
  delete require.cache[require.resolve(FILE)];
  const m = require(FILE);
  delete require.cache[require.resolve(FILE)];
  return m;
}

/* Kitaplığın gölgelendirici metinleri: 200 karakterden uzun dizge sabitleri */
const SRC = fs.readFileSync(path.join(__dirname, '../../vendor/3Dmol-min.js'), 'utf8');
const LITS = [];
for (const m of SRC.matchAll(/"((?:[^"\\]|\\.){200,})"/g)) { try { LITS.push(JSON.parse(`"${m[1]}"`)); } catch { /* dizge değil */ } }
const FRAGS = LITS.filter((t) => t.includes('//DEFINEFRAGCOLOR'));
const VERTS = LITS.filter((t) => t.includes('gl_Position'));
const one = (list, fn, what) => { const r = list.filter(fn); assert.strictEqual(r.length >= 1, true, `kitaplıkta ${what} bulunamadı`); return r[0]; };
const SPHERE = one(FRAGS, (t) => t.includes('vec3 color = vLight*vColor;'), 'küre gölgelendiricisi');
// Çubuk gölgelendiricisi iki parçanın birleşimidir (kitaplık [gövde, ışık].join('\n') yapar)
const STICK = [one(FRAGS, (t) => t.includes('varying vec3 cposition;') && !t.includes('color *= light;'), 'çubuk gövdesi'), one(LITS, (t) => t.includes('color *= light;'), 'çubuk ışığı')].join('\n');
const LAMB = one(FRAGS, (t) => t.includes('gl_FragColor.xyz *= vLightFront;') && !t.includes('vLightBack'), 'örgü parçası');
const LAMB2 = one(FRAGS, (t) => t.includes('varying vec3 vLightBack;'), 'çift yüzlü örgü parçası');
const LAMBV = one(VERTS, (t) => t.includes('vLightFront += directionalLightColor[ 0 ] * directionalLightWeighting;') && !t.includes('vLightBack'), 'örgü köşesi');
const LAMBV2 = one(VERTS, (t) => t.includes('vLightBack += directionalLightColor[ 0 ]'), 'çift yüzlü örgü köşesi');
const count = (s, x) => s.split(x).length - 1;

test('malzeme: takımlar ve varsayılan', () => {
  assert.deepStrictEqual(M.ORDER, ['mat', 'saten', 'parlak']);
  assert.strictEqual(M.DEF, 'parlak');
  for (const k of M.ORDER) assert.ok(M.NAMES[k], `${k} adı`);
  // Mat takımı ışığa hiçbir şey eklemez (kitaplığın kendi görünümü)
  assert.deepStrictEqual(M.PRESETS.mat, { spec: 0, shine: 1, rim: 0, amb: 0, glass: 0 });
  assert.ok(M.PRESETS.parlak.spec > M.PRESETS.saten.spec && M.PRESETS.parlak.shine > M.PRESETS.saten.shine);
});

test('malzeme: kürede ışık işlevi eklenir, yayınık sonuç korunur', () => {
  const r = M.patch(SPHERE, 'x', 'parlak');
  assert.strictEqual(r.kind, 'sphere');
  assert.strictEqual(r.vs, 'x', 'köşe gölgelendiricisine dokunulmaz');
  assert.strictEqual(count(r.fs, 'vec3 molMat('), 1, 'işlev bir kez');
  assert.ok(r.fs.includes('vec3 color = molMat(vLight*vColor, vColor, norm, molL);'));
  // Işık yönü, yerel değişkenle gölgelenmeden önce alınır
  assert.ok(r.fs.indexOf('vec3 molL = vLight;') < r.fs.indexOf('vec3 vLight = directionalLightColor'));
  // İşlev main'den önce, renk çıkışı tanımının hemen ardında
  assert.ok(r.fs.indexOf('vec3 molMat(') > r.fs.indexOf('//DEFINEFRAGCOLOR') && r.fs.indexOf('vec3 molMat(') < r.fs.indexOf('void main()'));
  assert.ok(r.fs.includes('0.5500 * pow(max(dot(n, h), 0.0), 60.0000)'), 'parlama değerleri kayan sayı olarak yazılır');
});

test('malzeme: bağda silindir normaliyle parlama', () => {
  const r = M.patch(STICK, 'x', 'parlak');
  assert.strictEqual(r.kind, 'stick');
  assert.ok(r.fs.includes('color = molMat(color * light, color, norm, vLight);'));
  assert.ok(!r.fs.includes('    color *= light;'));
});

test('malzeme: örgüde (kurdele, yüzey) normal köşeden parçaya taşınır', () => {
  const r = M.patch(LAMB, LAMBV, 'parlak');
  assert.strictEqual(r.kind, 'mesh');
  for (const s of [r.fs, r.vs]) {
    assert.ok(s.includes('varying vec3 vMolN;') && s.includes('varying vec3 vMolL;'), 'iki yanda aynı değişkenler');
  }
  assert.ok(r.vs.includes('vMolN = transformedNormal;') && r.vs.includes('vMolL = dirVector;'));
  assert.ok(r.fs.includes('gl_FragColor.rgb = molMat(gl_FragColor.rgb, vColor, vMolN, vMolL);'));
  // Örgüde parlama geniş tutulur (ince kurdelede seçilsin)
  const k = M.meshOf(M.PRESETS.parlak);
  assert.ok(k.shine < M.PRESETS.parlak.shine && k.rim > M.PRESETS.parlak.rim);
  assert.ok(r.fs.includes(`pow(max(dot(n, h), 0.0), ${k.shine.toFixed(4)})`));
});

test('malzeme: çift yüzlü örgüde arka yüzün normali çevrilir', () => {
  const r = M.patch(LAMB2, LAMBV2, 'saten');
  assert.strictEqual(r.kind, 'mesh');
  assert.ok(r.fs.includes('gl_FrontFacing ? vMolN : -vMolN'));
  assert.ok(r.vs.includes('vMolN = transformedNormal;'));
});

test('malzeme: saydam örgüde cam (kenarda örtücülük), opak örgüde koşul dışı', () => {
  for (const [fs, vs] of [[LAMB, LAMBV], [LAMB2, LAMBV2]]) {
    const r = M.patch(fs, vs, 'parlak');
    assert.strictEqual(r.kind, 'mesh');
    // Cam kodu molMat'ın ardından gelir ve yalnız opaklık 1'in altındayken çalışır
    const i = r.fs.indexOf('gl_FragColor.rgb = molMat(');
    const j = r.fs.indexOf('if (opacity < 0.995)');
    assert.ok(i > 0 && j > i, 'cam kodu ışıktan sonra');
    assert.match(r.fs, /gl_FragColor\.a = clamp\(opacity \+ \(1\.0 - opacity\) \* molG, 0\.0, 1\.0\);/);
    assert.match(r.fs, /float molG = 0\.8000 \* pow\(molE, 1\.1\);/);
    // Kenar yüzey renginin açık tonuna döner (koyulaşmaz)
    assert.match(r.fs, /vec3 molT = mix\(vColor, vec3\(1\.0\), 0\.12 \+ 0\.6 \* pow\(molE, 4\.0\)\); gl_FragColor\.rgb = mix\(gl_FragColor\.rgb, molT, molG\);/);
    // Camda parlama örtücüdür: parlak nokta opaklığı da artırır
    assert.match(r.fs, /gl_FragColor\.a = max\(gl_FragColor\.a, molS\);/);
    assert.ok(/uniform float opacity;/.test(fs), 'opaklık kitaplığın kendi değişkeni');
  }
  // Saten daha zayıf cam; mat hiç dokunmaz
  assert.match(M.patch(LAMB, LAMBV, 'saten').fs, /float molG = 0\.5000 \* pow\(molE, 1\.1\);/);
  assert.strictEqual(M.patch(LAMB, LAMBV, 'mat').fs, LAMB);
  // Küre ve bağda cam yoktur (opaklık değişkeni yok)
  assert.ok(!M.patch(SPHERE, 'x', 'parlak').fs.includes('molG'));
});

test('malzeme: mat takımı ve tanınmayan metin değişmez', () => {
  for (const [fs2, vs2] of [[SPHERE, 'x'], [STICK, 'x'], [LAMB, LAMBV]]) {
    const r = M.patch(fs2, vs2, 'mat');
    assert.strictEqual(r.kind, null);
    assert.strictEqual(r.fs, fs2);
    assert.strictEqual(r.vs, vs2);
  }
  const other = 'uniform float opacity;\n//DEFINEFRAGCOLOR\nvoid main() { gl_FragColor = vec4(1.0); }';
  assert.strictEqual(M.patch(other, 'void main(){}', 'parlak').kind, null);
  assert.strictEqual(M.patch(null, null, 'parlak').kind, null);
  assert.strictEqual(M.patch(SPHERE, 'x', 'olmayan').kind, null);
});

test('malzeme: örgünün köşe yanı yamanamazsa parça yanına da dokunulmaz', () => {
  // Değişkenler iki yanda eşleşmezse program bağlanamaz: yarım yama yapılmaz
  const r = M.patch(LAMB, 'void main() { gl_Position = vec4(0.0); }', 'parlak');
  assert.strictEqual(r.kind, null);
  assert.strictEqual(r.fs, LAMB);
});

test('malzeme: iki kez geçen kalıba yama yapılmaz', () => {
  const twice = `${SPHERE}\n// vec3 color = vLight*vColor;`;
  assert.strictEqual(M.patch(twice, 'x', 'parlak').kind, null);
});

/* Kitaplığın çizicisine benzeyen küçük bir sınama çizicisi */
function fakeRenderer({ link = true } = {}) {
  const calls = [];
  class R {
    constructor() {
      this._programs = [];
      this._gl = { LINK_STATUS: 1, isContextLost: () => false, getProgramParameter: (p) => p.ok };
    }
    buildProgram(fs2, vs2, uniforms, params) {
      calls.push({ fs: fs2, vs: vs2, uniforms, params });
      const prog = { ok: link || !fs2.includes('molMat') };
      this._programs.push({ program: prog, code: fs2 });
      return prog;
    }
  }
  return { r: new R(), R, calls };
}

test('malzeme: çizicinin program kurucusu sarılır (bir kez)', () => {
  const m = fresh();
  const { r, R, calls } = fakeRenderer();
  assert.strictEqual(m.hook(r), true);
  assert.strictEqual(m.hook(new R()), true, 'ikinci çizici aynı sarmalayıcıyı kullanır');
  assert.strictEqual(R.prototype.buildProgram.molviewMaterial, true);
  r.buildProgram(SPHERE, 'x', { a: 1 }, { shaded: false });
  assert.strictEqual(calls.length, 1);
  assert.ok(calls[0].fs.includes('molMat'), 'yamalı metin');
  assert.deepStrictEqual(calls[0].uniforms, { a: 1 });
  // Mat seçilince kitaplığın metni olduğu gibi gider
  assert.strictEqual(m.use('mat'), true);
  assert.strictEqual(m.use('mat'), false, 'değişmeyen seçim');
  r.buildProgram(SPHERE, 'x', {}, {});
  assert.strictEqual(calls[1].fs, SPHERE);
  assert.strictEqual(m.use('bilinmeyen'), true, 'bilinmeyen ad varsayılana döner');
  assert.strictEqual(m.current, 'parlak');
  assert.strictEqual(m.hook(null), false);
});

test('malzeme: derlenemeyen program kitaplığın gölgelendiricisine döner', () => {
  const m = fresh();
  const { r, calls } = fakeRenderer({ link: false });
  m.hook(r);
  const prog = r.buildProgram(SPHERE, 'x', {}, {});
  assert.strictEqual(prog.ok, true, 'geri dönüş programı çalışır');
  assert.strictEqual(calls.length, 2);
  assert.strictEqual(calls[1].fs, SPHERE);
  assert.strictEqual(m.broken, true);
  assert.ok(r._programs.every((x) => x.program.ok), 'bozuk program önbellekten çıktı');
  // Bu oturumda yama kapalı kalır
  r.buildProgram(STICK, 'x', {}, {});
  assert.strictEqual(calls[2].fs, STICK);
});

test('malzeme: yenileme sahnedeki bütün malzemelere işaret koyar', () => {
  const m = fresh();
  const a = { needsUpdate: false };
  const b = { needsUpdate: false };
  let drawn = 0;
  const scene = { children: [{ material: a, children: [{ material: [b] }] }, { children: [] }] };
  assert.strictEqual(m.refresh({ v: { scene, render: () => { drawn++; } } }), 2);
  assert.ok(a.needsUpdate && b.needsUpdate);
  assert.strictEqual(drawn, 1);
  assert.strictEqual(m.refresh({}), 0);
});

test('malzeme: cam malzemede saydam örgü derinliğe yazmaz, mat ve opakta kitaplığın ayarı geri gelir', () => {
  const M2 = fresh();
  const glass = { transparent: true, opacity: 0.4, depthWrite: true, side: 2 };
  const solid = { transparent: false, opacity: 1, depthWrite: true };
  const scene = { children: [{ material: glass }, { children: [{ material: [solid] }] }] };
  assert.strictEqual(M2.current, 'parlak');
  assert.strictEqual(M2.prepare(scene), 1);
  assert.strictEqual(glass.depthWrite, false);
  assert.strictEqual(glass.side, 0, 'camda arka yüz gizlenir');
  assert.strictEqual(solid.depthWrite, true, 'opak örgüye dokunulmaz');
  M2.use('mat');
  assert.strictEqual(M2.prepare(scene), 0);
  assert.strictEqual(glass.depthWrite, true, 'mat: kitaplığın ayarı');
  assert.strictEqual(glass.side, 2);
  assert.ok(!('molDW' in glass) && !('molSide' in glass));
  M2.use('saten');
  M2.prepare(scene);
  glass.opacity = 1; // yüzey opaklaştı
  M2.prepare(scene);
  assert.strictEqual(glass.depthWrite, true);
  assert.strictEqual(M2.prepare(null), 0);
});

test('malzeme: işlev metni sayıları güvenle yazar', () => {
  const g = M.glsl({ spec: NaN, shine: 0, rim: 0.2, amb: 0.1 });
  assert.ok(g.includes('0.0000 * pow('), 'sayı olmayan değer 0');
  assert.ok(g.includes('1.0000);'), 'üs en az 1 (0^0 tanımsız)');
  assert.ok(!/\d\.\d+e/.test(g), 'üstel yazım yok');
});
