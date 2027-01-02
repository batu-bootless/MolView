/*
 * İşleme efektleri: parlama (bloom), alan derinliği, zemin ızgarası, zemine düşen yumuşak gölge, ölçek çubuğu,
 * ekran uzayında ana çizgi (kontur) ve sahne zemini (ortada açık, kenara doğru koyulaşan yuvarlak geçiş).
 *
 * 3B kitaplık sahneyi önce bir dokuya (renk + derinlik) çizer, sonra ekrana aktarır. Zemin, doku temizlenince atomlardan
 * önce boyanır; parlama ve alan derinliği ekrana aktarmadan hemen önce dokuya uygulanır. Bu yüzden ekran görüntüsü,
 * video ve animatör kayıtları efektleri kendiliğinden içerir. WebGL2 yoksa efektler kapalıdır (reason bunu söyler).
 *
 *   attach(viewer) → { set(parça), opts, available, reason, … }    js/viewer.js çağırır
 *   clean(ham)                 saklanan ayarların doğrulanması (saf)
 *   niceStep(pxÅ, enAz)        ızgara aralığı: 1, 2, 5, 10 … Å (saf)
 *   scaleBar(pxÅ, enÇok)       ölçek çubuğu: { len (Å), px, text } (saf)
 *   linearDepth(d, near, far)  derinlik dokusu → uzaklık (saf; gölgelendiricideki formülün aynısı)
 *   panel(kutu)                Ayarlar › İşleme bölümünü çizer
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  const T = (s) => (M3D.I18N && M3D.I18N.lang === 'en' ? M3D.I18N.t(s) : s);
  const KEY = 'molview.isleme';
  const DEF = {
    bloom: false, bloomPasses: 5, bloomThreshold: 0.55, bloomStrength: 1,
    dof: false, dofFocus: 50, dofStrength: 40,
    grid: null, gridStep: 0, gridLock: false, // null: donanım hızlandırma varsa açık
    shadow: null, shadowStrength: 45, shadowBlur: 40,
    scale: true,
    edgeWidth: 1.5, edgeStrength: 85, // ana çizgi: ekran pikseli cinsinden kalınlık ve koyuluk (%)
  };
  const RANGE = { bloomPasses: [1, 20, 1], bloomThreshold: [0, 1, 0.05], bloomStrength: [0, 3, 0.05], dofFocus: [0, 100, 1], dofStrength: [0, 100, 1], edgeWidth: [0.5, 4, 0.25], edgeStrength: [0, 100, 1], gridStep: [0, 100, 0.5], shadowStrength: [0, 100, 1], shadowBlur: [0, 100, 1] };

  function clean(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const out = { ...DEF };
    for (const k of Object.keys(DEF)) {
      if (RANGE[k]) { const v = Number(r[k]); if (r[k] != null && Number.isFinite(v)) out[k] = Math.max(RANGE[k][0], Math.min(RANGE[k][1], v)); } else if (typeof r[k] === 'boolean') out[k] = r[k];
    }
    return out;
  }
  function niceStep(px, min = 16) {
    if (!(px > 0)) return 1;
    for (let e = -1; e < 6; e++) for (const m of [1, 2, 5]) { const s = m * 10 ** e; if (s * px >= min) return s; }
    return 1e6;
  }
  function scaleBar(px, max = 130, loc = 'tr-TR') {
    if (!(px > 0)) return null;
    let len = 0.1;
    for (let e = -1; e < 6; e++) for (const m of [1, 2, 5]) { const s = m * 10 ** e; if (s * px <= max) len = s; }
    const nm = len >= 10;
    return { len, px: len * px, text: `${(nm ? len / 10 : len).toLocaleString(loc, { maximumFractionDigits: 2 })} ${nm ? 'nm' : 'Å'}` };
  }
  const linearDepth = (d, near, far) => (2 * near * far) / (far + near - (2 * d - 1) * (far - near));

  /* ---------- 4×4 matris (sütun öncelikli) ---------- */
  function inv4(m) {
    const a = Array.from(m);
    const o = new Array(16);
    const c = (i, j, k, l, p, q) => a[i] * a[j] - a[k] * a[l] - (p || 0) + (q || 0);
    const b00 = c(0, 5, 1, 4); const b01 = c(0, 6, 2, 4); const b02 = c(0, 7, 3, 4); const b03 = c(1, 6, 2, 5);
    const b04 = c(1, 7, 3, 5); const b05 = c(2, 7, 3, 6); const b06 = c(8, 13, 9, 12); const b07 = c(8, 14, 10, 12);
    const b08 = c(8, 15, 11, 12); const b09 = c(9, 14, 10, 13); const b10 = c(9, 15, 11, 13); const b11 = c(10, 15, 11, 14);
    let d = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (!d) return null;
    d = 1 / d;
    o[0] = (a[5] * b11 - a[6] * b10 + a[7] * b09) * d; o[1] = (a[2] * b10 - a[1] * b11 - a[3] * b09) * d;
    o[2] = (a[13] * b05 - a[14] * b04 + a[15] * b03) * d; o[3] = (a[10] * b04 - a[9] * b05 - a[11] * b03) * d;
    o[4] = (a[6] * b08 - a[4] * b11 - a[7] * b07) * d; o[5] = (a[0] * b11 - a[2] * b08 + a[3] * b07) * d;
    o[6] = (a[14] * b02 - a[12] * b05 - a[15] * b01) * d; o[7] = (a[8] * b05 - a[10] * b02 + a[11] * b01) * d;
    o[8] = (a[4] * b10 - a[5] * b08 + a[7] * b06) * d; o[9] = (a[1] * b08 - a[0] * b10 - a[3] * b06) * d;
    o[10] = (a[12] * b04 - a[13] * b02 + a[15] * b00) * d; o[11] = (a[9] * b02 - a[8] * b04 - a[11] * b00) * d;
    o[12] = (a[5] * b07 - a[4] * b09 - a[6] * b06) * d; o[13] = (a[0] * b09 - a[1] * b07 + a[2] * b06) * d;
    o[14] = (a[13] * b01 - a[12] * b03 - a[14] * b00) * d; o[15] = (a[8] * b03 - a[9] * b01 + a[10] * b00) * d;
    return o;
  }
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };

  /* ---------- gölgelendiriciler ---------- */
  const VS = `#version 300 es
in vec2 p; out vec2 uv; void main(){ uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;
  const HEAD = '#version 300 es\nprecision highp float; in vec2 uv; out vec4 o;\n';
  const SRC = {
    // Zemin: her piksel için bakış ışınının zemin düzlemini kestiği yer
    floor: `${HEAD}uniform mat4 inv; uniform mat4 world; uniform bool ortho; uniform vec3 C, N, S0, S1, S2, G1, G2; uniform float step1, rad, gridOn, shOn, shStr, shHalf; uniform sampler2D sh; uniform vec3 ink;
float line(float v, float w){ float d = abs(fract(v - 0.5) - 0.5) / max(fwidth(v), 1e-6); return 1.0 - smoothstep(w - 0.5, w + 0.5, d); }
void main(){
  vec4 a = inv * vec4(uv * 2.0 - 1.0, -1.0, 1.0); vec4 b = inv * vec4(uv * 2.0 - 1.0, 1.0, 1.0);
  vec3 A = (world * vec4(a.xyz / a.w, 1.0)).xyz; vec3 B = (world * vec4(b.xyz / b.w, 1.0)).xyz;
  vec3 D = B - A; float den = dot(N, D); float t = dot(N, C - A) / den;
  vec3 P = A + D * t - C;
  float g1 = dot(P, G1), g2 = dot(P, G2);
  float big = step1 * 10.0;
  float m = max(line(g1 / step1, 0.6), line(g2 / step1, 0.6)) * 0.34;
  float M = max(line(g1 / big, 0.9), line(g2 / big, 0.9)) * 0.62;
  float fine = 1.0 - smoothstep(0.25, 0.6, max(fwidth(g1), fwidth(g2)) / step1);
  float ax = 1.0 - smoothstep(0.7, 1.7, abs(g2) / max(fwidth(g2), 1e-6));
  float az = 1.0 - smoothstep(0.7, 1.7, abs(g1) / max(fwidth(g1), 1e-6));
  if (den > -1e-7 || t < 0.0) discard;
  float r = length(P) / rad; float fade = 1.0 - smoothstep(1.2, 5.2, r);
  vec3 col = ink; float al = max(m * fine, M) * gridOn;
  if (ax > 0.0) { col = mix(col, vec3(0.80, 0.27, 0.22), ax); al = max(al, ax * 0.85 * gridOn); }
  if (az > 0.0) { col = mix(col, vec3(0.20, 0.55, 0.30), az); al = max(al, az * 0.85 * gridOn); }
  al *= fade;
  vec3 q = P + C - S0; vec2 s = vec2(dot(q, S1), dot(q, S2)) / shHalf * 0.5 + 0.5; float k = 0.0;
  if (shOn > 0.0 && s.x > 0.0 && s.x < 1.0 && s.y > 0.0 && s.y < 1.0) k = texture(sh, s).a * shStr;
  float outA = k + al * (1.0 - k);
  o = vec4(outA > 0.0 ? (vec3(0.06, 0.10, 0.17) * k + col * al * (1.0 - k)) / outA : vec3(0.0), outA);
}`,
    // Parlak bölgeler: zemin (derinlik = 1) alınmaz, yoksa açık zemin sahneyi ağartır
    bright: `${HEAD}uniform sampler2D tex, dep; uniform float th;
void main(){ vec4 c = texture(tex, uv); float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)); float k = smoothstep(th, min(1.0, th + 0.35), l); o = vec4(texture(dep, uv).r < 0.99999 ? c.rgb * k : vec3(0.0), 1.0); }`,
    blur: `${HEAD}uniform sampler2D tex; uniform vec2 d;
void main(){ vec4 c = texture(tex, uv) * 0.227027; c += (texture(tex, uv + d * 1.384615) + texture(tex, uv - d * 1.384615)) * 0.316216; c += (texture(tex, uv + d * 3.230769) + texture(tex, uv - d * 3.230769)) * 0.070270; o = c; }`,
    add: `${HEAD}uniform sampler2D tex, glow; uniform float k;
void main(){ vec4 c = texture(tex, uv); vec3 g = texture(glow, uv).rgb * k; o = vec4(1.0 - (1.0 - c.rgb) * exp(-g), max(c.a, min(1.0, dot(g, vec3(0.33))))); }`,
    dof: `${HEAD}uniform sampler2D tex, dep; uniform vec2 px; uniform float near, far, focus, span, k; uniform bool ortho;
float z(vec2 q){ float d = texture(dep, q).r; if (d > 0.99999) return focus + span; return ortho ? near + d * (far - near) : 2.0 * near * far / (far + near - (2.0 * d - 1.0) * (far - near)); }
float coc(float v){ return clamp(abs(v - focus) / span, 0.0, 1.0) * k; }
void main(){ float zc = z(uv); float c0 = coc(zc); vec4 sum = texture(tex, uv); float w = 1.0;
  for (int i = 1; i < 40; i++) { float f = float(i); float r = sqrt(f / 40.0) * k; vec2 q = uv + vec2(cos(f * 2.399963), sin(f * 2.399963)) * r * px; float zs = z(q); float cs = coc(zs); if (zs > zc) cs = min(cs, c0 * 2.0); float a = smoothstep(r - 1.0, r + 1.0, cs); sum += texture(tex, q) * a; w += a; }
  o = sum / w; }`,
    // Netleştirme (keskinlik): çevresinin ortalaması çıkarılıp fark geri eklenir (maskeli keskinleştirme).
    // Zemin (derinlik = 1) dışarıda bırakılır, yoksa sahnenin dış kenarında ince bir hale kalır.
    sharp: `${HEAD}uniform sampler2D tex, dep; uniform vec2 px; uniform float k;
void main(){ vec4 c = texture(tex, uv);
  vec3 s = texture(tex, uv + vec2(px.x, 0.0)).rgb + texture(tex, uv - vec2(px.x, 0.0)).rgb
         + texture(tex, uv + vec2(0.0, px.y)).rgb + texture(tex, uv - vec2(0.0, px.y)).rgb;
  vec3 d = c.rgb - s * 0.25;
  float on = texture(dep, uv).r < 0.99999 ? 1.0 : 0.0;
  o = vec4(clamp(c.rgb + d * k * on, 0.0, 1.0), c.a); }`,
    // Ana çizgi: derinlik sıçramasından kontur. Kalınlık ekran pikseliyle verilir, bu yüzden yapıya uzaktan da
    // yakından da aynı incelikte görünür (kitaplığın çizgisi Å cinsinden olduğu için uzakta kaybolur). Çizgi
    // öndeki nesnenin içine düşer; zemine çizgi çekilmez.
    edge: `${HEAD}uniform sampler2D tex, dep; uniform vec2 px; uniform float near, far, w, k, thr; uniform bool ortho; uniform vec3 ink;
float lz(vec2 q){ float d = texture(dep, q).r; if (d > 0.99999) return 1e6; return ortho ? near + d * (far - near) : 2.0 * near * far / (far + near - (2.0 * d - 1.0) * (far - near)); }
void main(){ vec4 c = texture(tex, uv); float z0 = lz(uv); float e = 0.0;
  if (z0 < 1e5) for (int i = 0; i < 12; i++) { float a = float(i) * 0.5235988; float r = (i - (i / 2) * 2) == 0 ? w : w * 0.55; float z = lz(uv + vec2(cos(a), sin(a)) * r * px); e = max(e, smoothstep(thr, thr * 2.5, z - z0)); }
  o = vec4(mix(c.rgb, ink, e * k), c.a); }`,
    // Sahne zemini: ortada açık, kenarlara doğru koyulaşan yuvarlak geçiş; ince titreşim şerit görünmesini önler
    vig: `${HEAD}uniform vec3 a, b; uniform vec2 asp;
void main(){ vec2 p = (uv - vec2(0.5, 0.52)) * asp; float t = clamp(length(p) / 0.95, 0.0, 1.0); t = t * t * (3.0 - 2.0 * t);
  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  o = vec4(mix(a, b, t) + vec3(n / 255.0), 1.0); }`,
    copy: `${HEAD}uniform sampler2D tex; void main(){ o = texture(tex, uv); }`,
  };

  /** Yazılımsal çizici mi (sanal makine, uzak masaüstü): zemin ve gölge kendiliğinden açılmaz. */
  function software(gl) {
    try {
      const e = gl.getExtension('WEBGL_debug_renderer_info');
      return /swiftshader|llvmpipe|software|basic render/i.test(String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)));
    } catch { return false; }
  }

  function attach(viewer) {
    const r = viewer.v.renderer;
    const gl = r && r._gl;
    const ok = !!(gl && root.WebGL2RenderingContext && gl instanceof root.WebGL2RenderingContext && !r.isWebGL1() && r._fb !== undefined);
    let opts = clean(null);
    try { opts = clean(JSON.parse(root.localStorage.getItem(KEY) || 'null')); } catch { /* bozuk kayıt: varsayılan */ }
    const slow = ok && software(gl);
    const on = (k) => ok && (opts[k] == null ? !slow : opts[k]);
    const subs = [];
    const api = {
      opts, available: ok, software: slow, on, onChange: (f) => subs.push(f),
      reason: ok ? '' : 'Bu bilgisayarın ekran kartı sürücüsü işleme efektlerini desteklemiyor (WebGL2 gerekli).',
      set(p, { keep = true } = {}) {
        opts = clean({ ...opts, ...p });
        api.opts = opts;
        if (keep) try { root.localStorage.setItem(KEY, JSON.stringify(opts)); } catch { /* depolama kapalı */ }
        shadowKey = '';
        viewer.v.render();
        for (const f of subs) f(opts);
      },
      plain: false, // şeffaf ya da kâğıt için yakalama: zemin ve gölge çizilmez
      floor: () => {},
      vignette: () => false,
      /** Ana çizgi ekran uzayında çiziliyor mu (kip "Ana çizgi" ya da "Gölge ve ana çizgi"). */
      edge: () => ok && ['outline', 'both'].includes(viewer.state && viewer.state.fx) && opts.edgeStrength > 0,
      dirty() { shadowKey = ''; },
    };
    let shadowKey = '';
    if (!ok) return api;

    /* ----- yardımcılar ----- */
    const prog = {};
    let vao = null;
    function program(name) {
      if (prog[name]) return prog[name];
      const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) console.error(`işleme efekti (${name}): ${gl.getShaderInfoLog(s)}`); return s; };
      const p = gl.createProgram();
      gl.attachShader(p, mk(gl.VERTEX_SHADER, VS));
      gl.attachShader(p, mk(gl.FRAGMENT_SHADER, SRC[name]));
      gl.bindAttribLocation(p, 0, 'p');
      gl.linkProgram(p);
      const u = {};
      const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
      for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = [gl.getUniformLocation(p, a.name), a.type]; }
      return (prog[name] = { p, u });
    }
    function draw(name, values) {
      const { p, u } = program(name);
      gl.useProgram(p);
      let unit = 0;
      for (const [k, v] of Object.entries(values)) {
        if (!u[k]) continue;
        const [loc, type] = u[k];
        if (type === gl.SAMPLER_2D) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(loc, unit++); } else if (type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(loc, false, v);
        else if (type === gl.FLOAT_VEC3) gl.uniform3fv(loc, v);
        else if (type === gl.FLOAT_VEC2) gl.uniform2fv(loc, v);
        else if (type === gl.BOOL) gl.uniform1i(loc, v ? 1 : 0);
        else gl.uniform1f(loc, v);
      }
      if (!vao) {
        vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        const b = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      } else gl.bindVertexArray(vao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
      for (let i = unit - 1; i >= 0; i--) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, null); }
    }
    /** Çizici önbelleğini bozmadan kendi adımlarımızı çalıştırır. */
    function pass(fn) {
      const st = [gl.DEPTH_TEST, gl.BLEND, gl.CULL_FACE, gl.SCISSOR_TEST].map((c) => [c, gl.isEnabled(c)]);
      const mask = gl.getParameter(gl.DEPTH_WRITEMASK);
      const vp = gl.getParameter(gl.VIEWPORT);
      const fb = gl.getParameter(gl.FRAMEBUFFER_BINDING);
      const arr = gl.getParameter(gl.ARRAY_BUFFER_BINDING);
      for (const [c] of st) gl.disable(c);
      gl.depthMask(false);
      try { fn(); } finally {
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.viewport(...vp);
        gl.depthMask(mask);
        gl.bindBuffer(gl.ARRAY_BUFFER, arr);
        for (const [c, v] of st) if (v) gl.enable(c); else gl.disable(c);
        r._currentProgram = null;
        r._currentGeometryGroupHash = -1;
        r._currentMaterialId = -1;
      }
    }
    const targets = {};
    function target(name, w, h) {
      const W = Math.max(1, Math.round(w));
      const H = Math.max(1, Math.round(h));
      let t = targets[name];
      if (t && t.w === W && t.h === H) return t;
      if (!t) t = targets[name] = { tex: gl.createTexture(), fb: gl.createFramebuffer() };
      t.w = W;
      t.h = H;
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
      gl.bindTexture(gl.TEXTURE_2D, null);
      return t;
    }
    const into = (t) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.viewport(0, 0, t.w, t.h); };
    /** Bulanıklık: a dokusunu a ve b arasında gidip gelerek n kez yayar; sonuç a'dadır. */
    function blur(a, b, n, spread = 1) {
      for (let i = 0; i < n; i++) {
        const k = 1 + i * spread;
        into(b); draw('blur', { tex: a.tex, d: [k / a.w, 0] });
        into(a); draw('blur', { tex: b.tex, d: [0, k / a.h] });
      }
    }

    /* ----- sahne ölçüleri ----- */
    let cam = null;
    /** Görünen atomların sınır küresi, bakış uzayında (kamera ekseni −z). */
    let ball = null;
    function bounds() {
      const list = [viewer.atoms, ...viewer.overlays.filter((o) => o.visible).map((o) => o.atoms)];
      const n = list.reduce((s, l) => s + l.length, 0);
      const a0 = viewer.atoms[0];
      const key = `${n}|${viewer.overlays.length}|${a0 ? `${a0.x},${a0.y},${a0.z}` : ''}|${stamp}`;
      if (ball && ball.key === key) return ball;
      let c = [0, 0, 0];
      for (const l of list) for (const a of l) { c[0] += a.x; c[1] += a.y; c[2] += a.z; }
      c = c.map((v) => v / Math.max(1, n));
      let rad = 0;
      for (const l of list) for (const a of l) rad = Math.max(rad, (a.x - c[0]) ** 2 + (a.y - c[1]) ** 2 + (a.z - c[2]) ** 2);
      return (ball = { key, c, r: Math.sqrt(rad) + 1.9 });
    }
    let stamp = 0;
    api.changed = () => { stamp++; };
    function frame() {
      const w = viewer.v.getView();
      const q = w.slice(4, 8);
      const rot = M3D.ViewFx.rotate;
      const b = bounds();
      const c = rot(q, [b.c[0] + w[0], b.c[1] + w[1], b.c[2] + w[2]]);
      c[2] += w[3];
      const lock = opts.gridLock;
      const pitch = (26 * Math.PI) / 180;
      const N = lock ? rot(q, [0, 1, 0]) : [0, Math.cos(pitch), Math.sin(pitch)];
      const ref = Math.abs(N[2]) < 0.95 ? [0, 0, -1] : [0, 1, 0];
      const E1 = unit(cross(ref, N));
      const E2 = cross(N, E1);
      let G1 = E1;
      let G2 = E2;
      if (lock) { G1 = rot(q, [1, 0, 0]); G2 = rot(q, [0, 0, 1]); } else {
        // Yapı zemine dik eksen çevresinde döndükçe ızgara da onunla döner
        const a = 2 * Math.atan2(dot([q[0], q[1], q[2]], N), q[3]);
        const [s, k] = [Math.sin(a), Math.cos(a)];
        G1 = E1.map((v, i) => v * k + E2[i] * s);
        G2 = E2.map((v, i) => v * k - E1[i] * s);
        // Açılışta çizgiler ekranla 45° değil, hafif dönük durur
        const f = Math.PI / 5;
        [G1, G2] = [G1.map((v, i) => v * Math.cos(f) + G2[i] * Math.sin(f)), G2.map((v, i) => v * Math.cos(f) - G1[i] * Math.sin(f))];
      }
      // Işık soldan ve önden gelir: gölge sağa ve arkaya düşer
      const L = unit(N.map((v, i) => v - 0.5 * E1[i] - 0.34 * E2[i]));
      const S1 = unit(cross(E2, L));
      const S2 = cross(L, S1);
      return { q, c, N, L, S1, S2, G1, G2, r: b.r, C: c.map((v, i) => v - N[i] * b.r * 0.82) };
    }
    const camPos = () => { const m = cam && cam.matrixWorld ? cam.matrixWorld.elements : null; return m ? [m[12], m[13], m[14]] : [0, 0, 150]; };

    /* ----- zemin: çizici dokuyu temizledikten hemen sonra ----- */
    let inShadow = false;
    api.floor = () => {
      if (inShadow || api.plain || !viewer.model || !cam || !(on('grid') || on('shadow'))) return;
      const f = frame();
      const eye = cam.ortho ? [f.C[0], f.C[1], 1e4] : camPos();
      if (dot(f.N, eye.map((v, i) => v - f.C[i])) <= 0.5) return; // zemine alttan bakılıyor
      const inv = inv4(cam.projectionMatrix.elements);
      if (!inv) return;
      const px = viewer.pxPerA ? viewer.pxPerA() : 20;
      const l = ((n) => (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255)(viewer.bgNumber ? viewer.bgNumber() : 0xffffff);
      const ink = l > 0.86 ? [0.62, 0.69, 0.78] : l > 0.35 ? [0.93, 0.96, 1] : [0.62, 0.7, 0.82];
      pass(() => {
        gl.enable(gl.BLEND);
        gl.blendEquation(gl.FUNC_ADD);
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        draw('floor', {
          inv, world: cam.matrixWorld.elements, C: f.C, N: f.N, S0: f.c, S1: f.S1, S2: f.S2, G1: f.G1, G2: f.G2, step1: opts.gridStep || niceStep(px, 22), rad: f.r,
          gridOn: on('grid') ? 1 : 0, shOn: on('shadow') && targets.sh ? 1 : 0, shStr: opts.shadowStrength / 100, shHalf: f.r * 1.25, sh: (targets.sh || target('blank', 1, 1)).tex, ink,
        });
      });
    };

    /* ----- sahne zemini: yuvarlak geçiş (js/viewer.js zemini temizledikten hemen sonra çağırır) ----- */
    const rgb = (hex) => { const n = parseInt(String(hex).replace('#', ''), 16) || 0; return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
    api.vignette = (g) => {
      const W = r._viewportWidth;
      const H = r._viewportHeight;
      if (!g || !W || !H || gl.isContextLost()) return false;
      const m = Math.min(W, H);
      pass(() => draw('vig', { a: rgb(g[0]), b: rgb(g[1]), asp: [W / m, H / m] }));
      return true;
    };

    /* ----- gölge: sahne zemine dik bakan ışık kamerasından küçük bir dokuya çizilir ----- */
    const SH = 320;
    let light = null;
    function shadowPass(scene, render) {
      const f = frame();
      const key = [...f.q.map((v) => v.toFixed(3)), f.r.toFixed(2), stamp, viewer.model ? viewer.model.getID() : ''].join();
      if (key === shadowKey) return;
      shadowKey = key;
      if (!light) light = new viewer.v.camera.constructor(20, 1, 1, 800, true);
      const R = f.r * 1.25;
      Object.assign(light, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 4 * R + 40, ortho: true });
      light.updateProjectionMatrix();
      const pos = f.c.map((v, i) => v + f.L[i] * (R + 20));
      const e = light.matrixWorld.elements; // sütunlar: sağ, yukarı, geri (ışığa doğru), konum
      [...f.S1, 0, ...f.S2, 0, ...f.L, 0, ...pos, 1].forEach((v, i) => { e[i] = v; });
      light.matrixAutoUpdate = false;
      const keep = { umw: light.updateMatrixWorld, sv: r.setViewport, rs: r.renderSprites, bm: r._bitmap, w: r._viewportWidth, h: r._viewportHeight, cc: r._clearColor, ca: r._clearAlpha };
      inShadow = true;
      r.mvPlain = true;
      light.updateMatrixWorld = () => {};
      r.setViewport = () => { r._viewportWidth = SH; r._viewportHeight = SH; gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, SH, SH); gl.viewport(0, 0, SH, SH); };
      r.renderSprites = () => {};
      r._bitmap = null;
      r._clearAlpha = 0;
      const t = target('sh', SH, SH);
      const tmp = target('sh2', SH, SH);
      try {
        render(scene, light);
        pass(() => {
          into(t);
          draw('copy', { tex: r._targetTexture });
          blur(t, tmp, 1 + Math.round(opts.shadowBlur / 14), 0.7);
        });
      } finally {
        r.setViewport = keep.sv;
        r.renderSprites = keep.rs;
        r._bitmap = keep.bm;
        r._clearAlpha = keep.ca;
        r.mvPlain = false;
        inShadow = false;
        r._viewportWidth = keep.w;
        r._viewportHeight = keep.h;
        r.setViewport();
      }
    }

    /* ----- çiziciye bağlanma ----- */
    const render = r.render.bind(r);
    r.render = (scene, camera) => {
      cam = camera;
      if (on('shadow') && !api.plain && viewer.model && viewer.atoms.length && !gl.isContextLost()) {
        try { shadowPass(scene, render); } catch (e) { opts.shadow = false; console.error(e); }
      }
      render(scene, camera);
    };
    const toScreen = r.renderFrameBuffertoScreen.bind(r);
    r.renderFrameBuffertoScreen = () => {
      if (inShadow) return;
      const bloom = opts.bloom && opts.bloomStrength > 0;
      const dof = opts.dof && opts.dofStrength > 0;
      const sharp = viewer.quality ? viewer.quality.sharpen() : 0; // netleştirme gücü (0–1)
      const edge = api.edge();
      if (!(bloom || dof || sharp > 0 || edge) || !r._fb || !viewer.model || gl.isContextLost()) { toScreen(); return; }
      const scene = r._targetTexture;
      const [W, H] = [r._viewportWidth, r._viewportHeight];
      let last = scene;
      pass(() => {
        if (edge) { // ilk: çizgi de bulanıklığa ve parlamaya girer
          const f = frame();
          const out = target('edge', W, H);
          into(out);
          const pr = r.devicePixelRatio || root.devicePixelRatio || 1;
          draw('edge', { tex: last, dep: r._depthTexture, px: [1 / W, 1 / H], near: cam.near, far: cam.far, ortho: !!cam.ortho, w: opts.edgeWidth * pr, k: opts.edgeStrength / 100, thr: Math.max(0.3, Math.min(2, f.r * 0.02)), ink: [0.035, 0.043, 0.06] });
          last = out.tex;
        }
        if (dof) {
          const f = frame();
          const eyeZ = camPos()[2] - f.c[2];
          const out = target('dof', W, H);
          into(out);
          draw('dof', { tex: last, dep: r._depthTexture, px: [1 / W, 1 / H], near: cam.near, far: cam.far, focus: eyeZ - f.r + (2 * f.r * opts.dofFocus) / 100, span: f.r * 1.4, k: (opts.dofStrength / 100) * 0.028 * H, ortho: !!cam.ortho });
          last = out.tex;
        }
        if (bloom) {
          const a = target('b1', W / 3, H / 3);
          const b = target('b2', W / 3, H / 3);
          into(a);
          draw('bright', { tex: last, dep: r._depthTexture, th: opts.bloomThreshold });
          blur(a, b, Math.round(opts.bloomPasses), 0.35);
          const out = target('bloom', W, H);
          into(out);
          draw('add', { tex: last, glow: a.tex, k: opts.bloomStrength * 1.6 });
          last = out.tex;
        }
        if (sharp > 0) { // en son: parlama ve bulanıklıktan sonra keskinleştirme
          const out = target('sharp', W, H);
          into(out);
          draw('sharp', { tex: last, dep: r._depthTexture, px: [1 / W, 1 / H], k: sharp * 0.9 });
          last = out.tex;
        }
      });
      r._targetTexture = last;
      try { toScreen(); } finally { r._targetTexture = scene; }
    };
    return api;
  }

  /* ---------- Ayarlar › İşleme ---------- */
  const PAGES = [
    ['bloom', 'Parlama (bloom)', 'Görüntünün en parlak yerlerini çevresine ışık yayar.', [['bloom', 'check', 'Parlamayı aç'], ['bloomPasses', 'num', 'Geçiş sayısı'], ['bloomThreshold', 'num', 'Eşik'], ['bloomStrength', 'num', 'Güç']]],
    ['dof', 'Alan derinliği', 'Odak uzaklığının önü ve arkası bulanıklaşır.', [['dof', 'check', 'Alan derinliğini aç'], ['dofFocus', 'range', 'Odak (önden arkaya)'], ['dofStrength', 'range', 'Bulanıklık']]],
    ['grid', 'Zemin ızgarası', 'Yapının altında ölçekli zemin çizgileri.', [['grid', 'check', 'Izgarayı göster'], ['gridStep', 'num', 'Aralık (Å; 0 = kendiliğinden)'], ['gridLock', 'check', 'Izgarayı yapıyla birlikte döndür']]],
    ['shadow', 'Gölge', 'Yapının zemine düşen yumuşak gölgesi.', [['shadow', 'check', 'Gölgeyi göster'], ['shadowStrength', 'range', 'Koyuluk'], ['shadowBlur', 'range', 'Yumuşaklık']]],
    ['fog', 'Derinlik sisi', 'Uzaktaki atomlar zemine doğru solar.', [['@fog', 'range', 'Sis']]],
    ['mode', 'Ortam gölgesi ve ana çizgi', 'Atomların birbirine düşürdüğü yumuşak gölge ve koyu kenar çizgisi.', [['@fx', 'select', 'Kip', [['none', 'Sade'], ['soft', 'Yumuşak gölge'], ['outline', 'Ana çizgi'], ['both', 'Gölge ve ana çizgi']]], ['edgeWidth', 'num', 'Çizgi kalınlığı (piksel)'], ['edgeStrength', 'range', 'Çizgi koyuluğu']]],
    ['kalite', 'Görüntü kalitesi', 'Çizim çözünürlüğü, malzeme, yüzey ızgarası ve kıvrım bölüntüsü; sahnenin büyüklüğüne göre ayarlanır.', [['#level', 'select', 'Kalite', [['standart', 'Standart'], ['yuksek', 'Yüksek'], ['ultra', 'En yüksek']]], ['#material', 'select', 'Malzeme', [['mat', 'Mat'], ['saten', 'Saten'], ['parlak', 'Parlak']]], ['#sharpen', 'range', 'Netleştirme']]],
    ['scale', 'Ölçek çubuğu', 'Sahnenin sağ altındaki uzunluk ölçeği.', [['scale', 'check', 'Ölçek çubuğunu göster']]],
  ];
  function panel(box, { viewer, update, page = 'bloom' } = {}) {
    const h = M3D.h;
    const fx = viewer.rfx;
    const list = h('div', { class: 'rfx-list', role: 'listbox', 'aria-label': T('İşleme'), tabindex: '0' });
    const form = h('div', { class: 'rfx-form' });
    let cur = PAGES.some((p) => p[0] === page) ? page : 'bloom';
    const q = viewer.quality;
    function value(k) {
      if (k[0] === '#') return q ? q.opts[k.slice(1)] : null;
      return k[0] === '@' ? viewer.state[k.slice(1)] : typeof DEF[k] === 'number' ? fx.opts[k] : fx.opts[k] == null ? fx.on(k) : fx.opts[k];
    }
    function put(k, v) {
      if (k[0] === '#') { if (q) q.set({ [k.slice(1)]: v }); return; }
      if (k[0] === '@') update({ [k.slice(1)]: v });
      else fx.set({ [k]: v });
    }
    function paint() {
      list.replaceChildren(...PAGES.map(([id, name]) => h('button', { type: 'button', role: 'option', class: 'rfx-item', 'data-rfx': id, 'aria-selected': String(id === cur), text: T(name), onclick: () => { cur = id; paint(); } })));
      const [, name, text, rows] = PAGES.find((p) => p[0] === cur);
      const locked = !fx.available && !rows.some((r) => r[0][0] === '@' || r[0][0] === '#') && cur !== 'scale';
      form.replaceChildren(h('h4', { text: T(name) }), h('p', { class: 'muted', text: T(text) }), locked ? h('p', { class: 'note', text: T(fx.reason) }) : null, ...rows.map(([k, kind, label, items]) => {
        const v = value(k);
        const id = `rfx-${k.replace(/^[@#]/, '')}`;
        if (kind === 'check') return h('label', { class: 'check' }, h('input', { type: 'checkbox', id, disabled: locked, prop: { checked: !!v }, onchange: (e) => put(k, e.target.checked) }), ` ${T(label)}`);
        if (kind === 'select') return h('label', { class: 'rfx-row' }, h('span', { text: T(label) }), h('select', { id, class: 'dk-in', onchange: (e) => put(k, e.target.value) }, ...items.map(([o, t]) => h('option', { value: o, prop: { selected: o === v }, text: T(t) }))));
        const [min, max, step] = k === '@fog' ? [0, 100, 5] : k[0] === '#' ? (M3D.Quality ? M3D.Quality.RANGE[k.slice(1)] : [0, 100, 5]) : RANGE[k];
        return h('label', { class: 'rfx-row' }, h('span', { text: T(label) }), h('input', { type: kind === 'num' ? 'number' : 'range', id, class: 'dk-in', min, max, step, disabled: locked, prop: { value: String(v) }, oninput: (e) => { if (e.target.value !== '') put(k, Number(e.target.value)); } }));
      }), h('button', { type: 'button', class: 'btn ghost small', id: 'rfx-reset', text: T('Sıfırla'), onclick: () => { const p = {}; const qp = {}; for (const [k] of rows) { if (k[0] === '#') qp[k.slice(1)] = M3D.Quality ? M3D.Quality.DEF[k.slice(1)] : null; else if (k[0] === '@') update({ [k.slice(1)]: k === '@fx' ? 'none' : 0 }); else p[k] = DEF[k]; } if (q && Object.keys(qp).length) q.set(qp); fx.set(p); paint(); } }));
      form.replaceChildren(...[...form.childNodes].filter((n) => n.nodeType !== 3 || n.textContent !== 'null'));
    }
    paint();
    box.replaceChildren(h('div', { class: 'rfx' }, list, form));
  }

  M3D.RenderFx = { attach, clean, niceStep, scaleBar, linearDepth, inv4, panel, DEF, RANGE, PAGES };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.RenderFx;
})(typeof window !== 'undefined' ? window : globalThis);
