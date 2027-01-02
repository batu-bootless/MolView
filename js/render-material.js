/*
 * 3B malzeme: kürelere, bağlara, kıvrımlara ve yüzeylere parlama, kenara doğru koyulaşma ve
 * ortam payı ekler.
 *
 * Neden: 3B kitaplığın gölgelendiricileri yalnız yayınık ışık (Lambert) hesaplar. Parlama
 * yoktur, ışık almayan yüz simsiyaha düşer, kürenin kenarı ortasıyla aynı tonda kalır. Sonuç mat
 * ve düz bir görüntüdür; çözünürlüğü artırmak bunu değiştirmez. Burada kitaplığın program kurucusu
 * sarılır ve gölgelendirici metnine kendi ışık kodumuz eklenir:
 *   - parlama:        Blinn–Phong yansıması (yarı vektör, üs ile keskinlik)
 *   - kenar:          bakış yönüne dik yüzeylerde koyulaşma (hacim hissi)
 *   - ortam payı:     ışık almayan yüzün de kendi renginden bir pay alması
 *   - cam:            saydam yüzeylerde kenara doğru artan örtücülük ve açık ton (Fresnel benzeri);
 *                     yalnız opaklığı 1'in altındaki örgülerde çalışır, opak yüzeye dokunmaz
 *
 *   PRESETS, NAMES, DEF       malzeme takımları (mat: kitaplığın kendi görünümü, değişiklik yok)
 *   patch(fs, vs, m)          gölgelendirici çiftine malzeme kodunu ekler (saf, birim testli)
 *   hook(renderer)            kitaplığın program kurucusuna bir kez bağlanır (bütün sahneler)
 *   use(ad)                   etkin malzemeyi seçer; değiştiyse true
 *   refresh(viewer)           sahnedeki malzemelerin programını yeniler
 *   prepare(sahne)            cam malzemede saydam örgülerin derinlik yazımını kapatır (her çizimden önce)
 *
 * Kalıplar bulunamazsa (kitaplık değişirse) metne dokunulmaz; program derlenemezse yama kapatılır
 * ve kitaplığın kendi gölgelendiricisi kullanılır.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  /* spec: parlama gücü, shine: parlama üssü (büyüdükçe küçük ve keskin), rim: kenar koyulaşması,
   * amb: ortam payı (rengin ışıksız yüzde kalan oranı), glass: saydam yüzeyde kenar örtücülüğü. */
  const PRESETS = {
    mat: { spec: 0, shine: 1, rim: 0, amb: 0, glass: 0 },
    saten: { spec: 0.22, shine: 22, rim: 0.22, amb: 0.1, glass: 0.5 },
    parlak: { spec: 0.55, shine: 60, rim: 0.32, amb: 0.14, glass: 0.8 },
  };
  const NAMES = { mat: 'Mat', saten: 'Saten', parlak: 'Parlak' };
  const DEF = 'parlak';
  const ORDER = ['mat', 'saten', 'parlak'];

  const f = (x) => (Number.isFinite(x) ? x : 0).toFixed(4); // GLSL kayan sayı yazımı
  /* Örgüler (kurdele, yüzey, şekiller) ince ve geniş yüzlüdür: küçük, keskin parlama ince şeritte
   * seçilmez. Parlama genişletilir, kenar koyulaşması güçlendirilir (kurdele boru gibi görünür). */
  const meshOf = (m) => ({ spec: m.spec * 0.85, shine: Math.max(8, m.shine * 0.4), rim: Math.min(0.6, m.rim * 1.35), amb: m.amb, glass: m.glass || 0 });
  /* Saydam örgüde cam görünümü: bakış yönüne dik kenarlar daha örtücü olur ve yüzey renginin açık tonuna,
   * en uçta beyaza doğru parlar (kenar koyulaşmasının yerini alır); yüzün ortası saydam kalır. İçteki kurdele
   * ve ligand görünür, yüzeyin biçimi kenarından okunur. */
  const glassOf = (m, n) => (m.glass > 0
    ? `\n    if (opacity < 0.995) { vec3 molN = normalize(${n}); float molE = 1.0 - clamp(abs(molN.z), 0.0, 1.0); float molG = ${f(Math.min(1, m.glass))} * pow(molE, 1.1); gl_FragColor.a = clamp(opacity + (1.0 - opacity) * molG, 0.0, 1.0); vec3 molT = mix(vColor, vec3(1.0), 0.12 + 0.6 * pow(molE, 4.0)); gl_FragColor.rgb = mix(gl_FragColor.rgb, molT, molG); float molS = ${f(Math.min(1, m.glass) * 0.7)} * pow(max(dot(molN, normalize(normalize(vMolL) + vec3(0.0, 0.0, 1.0))), 0.0), 48.0); gl_FragColor.rgb += vec3(molS); gl_FragColor.a = max(gl_FragColor.a, molS); }`
    : '');

  /** Eklenen ışık işlevi. lit: kitaplığın yayınık sonucu, base: yüzey rengi, n/l: göz uzayında normal ve ışık. */
  function glsl(m) {
    return [
      'vec3 molMat(vec3 lit, vec3 base, vec3 n, vec3 l) {',
      '    n = normalize(n);',
      '    float nv = clamp(n.z, 0.0, 1.0);',
      '    vec3 h = normalize(normalize(l) + vec3(0.0, 0.0, 1.0));',
      `    float sp = ${f(m.spec)} * pow(max(dot(n, h), 0.0), ${f(Math.max(1, m.shine))});`,
      `    float edge = ${f(m.rim)} * (1.0 - nv) * (1.0 - nv);`,
      `    vec3 o = (lit + base * ${f(m.amb)}) * (1.0 - edge);`,
      '    return o + vec3(sp);',
      '}',
    ].join('\n');
  }

  const MARK = '//DEFINEFRAGCOLOR';
  const VARY = '\nvarying vec3 vMolN;\nvarying vec3 vMolL;';
  /** a içinde b tam bir kez geçiyorsa yerine c konur; yoksa null. */
  function once(a, b, c) {
    const i = a.indexOf(b);
    if (i < 0 || a.indexOf(b, i + 1) >= 0) return null;
    return a.slice(0, i) + c + a.slice(i + b.length);
  }
  /** Sıralı değişiklikler; biri tutmazsa null (yarım yama yapılmaz). */
  function chain(src, steps) {
    let s = src;
    for (const [b, c] of steps) { s = once(s, b, c); if (s == null) return null; }
    return s;
  }
  const withFn = (s, m) => once(s, MARK, `${MARK}\n${glsl(m)}\n`);

  /* ---------- gölgelendirici türleri ---------- */
  // Küre (göz uzayında ışın–küre kesişimi)
  function sphere(fs, m) {
    if (!fs.includes('varying vec2 mapping;') || !fs.includes('vec3 color = vLight*vColor;')) return null;
    const s = chain(fs, [
      ['vec3 norm = normalize(vec3(mapping.x,mapping.y,z));', 'vec3 norm = normalize(vec3(mapping.x,mapping.y,z));\n    vec3 molL = vLight;'],
      ['vec3 color = vLight*vColor;', 'vec3 color = molMat(vLight*vColor, vColor, norm, molL);'],
    ]);
    return s && withFn(s, m);
  }
  // Bağ (ışın–silindir kesişimi, uç kapaklarıyla)
  function stick(fs, m) {
    if (!fs.includes('varying vec3 cposition;') || !fs.includes('vec3 light = vec3( max( dotProduct, 0.0 ) );')) return null;
    const s = chain(fs, [['    color *= light;', '    color = molMat(color * light, color, norm, vLight);']]);
    return s && withFn(s, m);
  }
  // Örgü (kıvrım, yüzey, şekiller): ışık köşede hesaplanıyor; normal ve ışık yönü parçaya taşınır
  function meshFrag(fs, m) {
    if (fs.includes('vLightBack')) {
      const s = chain(fs, [
        ['varying vec3 vLightBack;', `varying vec3 vLightBack;${VARY}`],
        ['gl_FragColor = gl_FragColor * vec4( color, opacity );', 'gl_FragColor = gl_FragColor * vec4( color, opacity );\n    gl_FragColor.rgb = molMat(gl_FragColor.rgb, vColor, gl_FrontFacing ? vMolN : -vMolN, vMolL);' + glassOf(m, 'gl_FrontFacing ? vMolN : -vMolN')],
      ]);
      return s && withFn(s, m);
    }
    if (!fs.includes('gl_FragColor.xyz *= vLightFront;')) return null;
    const s = chain(fs, [
      ['varying vec3 vLightFront;', `varying vec3 vLightFront;${VARY}`],
      ['gl_FragColor = gl_FragColor * vec4( vColor, opacity );', 'gl_FragColor = gl_FragColor * vec4( vColor, opacity );\n    gl_FragColor.rgb = molMat(gl_FragColor.rgb, vColor, vMolN, vMolL);' + glassOf(m, 'vMolN')],
    ]);
    return s && withFn(s, m);
  }
  function meshVert(vs) {
    if (!vs.includes('uniform mat3 normalMatrix;') || !vs.includes('vLightFront += directionalLightColor[ 0 ] * directionalLightWeighting;')) return null;
    return chain(vs, [
      ['varying vec3 vLightFront;', `varying vec3 vLightFront;${VARY}`],
      ['float dotProduct = dot( transformedNormal, dirVector );', 'float dotProduct = dot( transformedNormal, dirVector );\n    vMolN = transformedNormal;\n    vMolL = dirVector;'],
    ]);
  }

  /**
   * Gölgelendirici çiftine malzeme kodunu ekler (saf). m: PRESETS değeri ya da adı.
   * Dönüş: { fs, vs, kind } — kind: 'sphere' | 'stick' | 'mesh' | null (dokunulmadı).
   * Mat takımı kitaplığın metnini hiç değiştirmez: önceki görünüm birebir geri gelir.
   */
  function patch(fs, vs, m) {
    const mat = typeof m === 'string' ? PRESETS[m] : m;
    const out = { fs, vs, kind: null };
    if (typeof fs !== 'string' || typeof vs !== 'string' || !mat) return out;
    if (!(mat.spec > 0 || mat.rim > 0 || mat.amb > 0)) return out;
    let s = sphere(fs, mat);
    if (s) return { fs: s, vs, kind: 'sphere' };
    s = stick(fs, mat);
    if (s) return { fs: s, vs, kind: 'stick' };
    const a = meshFrag(fs, meshOf(mat));
    const b = a && meshVert(vs);
    if (a && b) return { fs: a, vs: b, kind: 'mesh' }; // ikisi birlikte: değişkenler eşleşmeli
    return out;
  }

  /* ---------- kitaplığa bağlanma ---------- */
  let current = DEF;
  let broken = false; // bir program derlenemediyse bu oturumda yama kapalı
  function use(name) {
    const n = ORDER.includes(name) ? name : DEF;
    if (n === current) return false;
    current = n;
    return true;
  }

  function hook(renderer) {
    const proto = renderer && Object.getPrototypeOf(renderer);
    if (!proto || typeof proto.buildProgram !== 'function') return false;
    if (proto.buildProgram.molviewMaterial) return true;
    const orig = proto.buildProgram;
    const wrapped = function buildProgram(fs, vs, uniforms, params) {
      if (broken) return orig.call(this, fs, vs, uniforms, params);
      const p = patch(fs, vs, current);
      if (!p.kind) return orig.call(this, fs, vs, uniforms, params);
      const gl = this._gl;
      const prog = orig.call(this, p.fs, p.vs, uniforms, params);
      if (prog && gl && !gl.isContextLost() && gl.getProgramParameter(prog, gl.LINK_STATUS)) return prog;
      // Derlenemedi: kitaplığın kendi gölgelendiricisine dönülür, bozuk program önbellekten çıkar
      broken = true;
      if (Array.isArray(this._programs)) this._programs = this._programs.filter((x) => x.program !== prog);
      return orig.call(this, fs, vs, uniforms, params);
    };
    wrapped.molviewMaterial = true;
    wrapped.original = orig;
    proto.buildProgram = wrapped;
    return true;
  }

  /** Sahnedeki bütün malzemelere yeniden kurulma işareti konur; sonraki çizimde program yenilenir. */
  function refresh(viewer) {
    const v = viewer && (viewer.v || viewer);
    const sc = v && v.scene;
    if (!sc) return 0;
    let n = 0;
    const seen = new Set();
    (function walk(o) {
      if (!o || seen.has(o)) return;
      seen.add(o);
      for (const mt of [].concat(o.material || [])) if (mt && typeof mt === 'object') { mt.needsUpdate = true; n++; }
      for (const c of o.children || []) walk(c);
    })(sc);
    if (typeof v.render === 'function') v.render();
    return n;
  }

  /**
   * Cam malzemede saydam örgüler (yüzey, şekil) derinliğe yazmaz: ana çizgi ve ortam gölgesi yalnız opak
   * yapıya (kurdele, atomlar) düşer ve camın ardından görünür; saydam katmanlar üst üste harmanlanır.
   * Mat takımında ve opak örgüde kitaplığın kendi ayarı geri konur. Her çizimden önce çağrılır (ucuz:
   * sahnede birkaç düzine nesne vardır). Dönüş: derinlik yazmayan malzeme sayısı.
   */
  function prepare(scene) {
    if (!scene) return 0;
    const glass = !broken && (PRESETS[current] || {}).glass > 0;
    let n = 0;
    const seen = new Set();
    (function walk(o) {
      if (!o || seen.has(o)) return;
      seen.add(o);
      for (const mt of [].concat(o.material || [])) {
        if (!mt || typeof mt !== 'object' || !('depthWrite' in mt)) continue;
        const clear = glass && mt.transparent && typeof mt.opacity === 'number' && mt.opacity < 0.995;
        if (clear) {
          // Arka yüzler de gizlenir: derinlik yazılmayınca yüzeyin iç kıvrımları öndeki camın içinden
          // görünür ve çizgili bir desen verir (kitaplıkta yüz yönü: 0 ön, 2 çift)
          if (!('molDW' in mt)) { mt.molDW = mt.depthWrite; mt.molSide = mt.side; }
          mt.depthWrite = false;
          if (mt.side === 2) mt.side = 0;
          n++;
        } else if ('molDW' in mt) { mt.depthWrite = mt.molDW; mt.side = mt.molSide; delete mt.molDW; delete mt.molSide; }
      }
      for (const c of o.children || []) walk(c);
    })(scene);
    return n;
  }

  M3D.Material = {
    PRESETS, NAMES, DEF, ORDER, patch, glsl, meshOf, hook, use, refresh, prepare,
    get current() { return current; },
    get broken() { return broken; },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.Material;
})(typeof window !== 'undefined' ? window : globalThis);
