/*
 * Betik sunucusu (arayüz tarafı): iş parçacığını kurar, çağrıları denetler ve karşılar.
 *   M3D.ScriptHost.create({ tools, local, onOut, timeoutMs })
 *     run(code)  → { ok, ms, value } ya da { ok:false, error, line }
 *     stop()     → iş parçacığını sonlandırır
 * Çağrılar js/script-api.js listesindedir: "tool" taşıyanlar M3D.assistTools işlevine,
 * ötekiler yerel karşılayıcılara gider. Liste dışı hiçbir şey çağrılamaz.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  function create(o = {}) {
    const SPEC = M3D.ScriptAPI;
    const L = SPEC.LIMITS;
    let worker = null;
    let calls = 0;
    let timer = 0;
    let finish = null;
    let outCount = 0;

    const emit = (kind, text) => {
      if (outCount >= L.out) return;
      outCount += 1;
      const line = String(text == null ? '' : text).slice(0, L.line);
      if (o.onOut) o.onOut(kind, outCount === L.out ? `${line}\n…` : line);
    };

    function kill() {
      if (timer) { root.clearTimeout(timer); timer = 0; }
      if (worker) { try { worker.terminate(); } catch { /* yoksa */ } worker = null; }
    }

    async function dispatch(path, args) {
      calls += 1;
      if (calls > L.calls) throw new Error(`Betik çok fazla komut çağırdı (en çok ${L.calls}).`);
      const v = SPEC.check(path, args);
      if (!v.ok) throw new Error(v.error);
      const def = v.def;
      if (def.tool) {
        const tools = (typeof o.tools === 'function' ? o.tools() : o.tools) || {};
        const fn = tools[def.tool];
        if (typeof fn !== 'function') throw new Error(`"${path}" bu ortamda kullanılamıyor.`);
        const params = {};
        def.args.forEach(([name], i) => { if (args[i] !== undefined && args[i] !== null) params[name] = args[i]; });
        // Tek argümanlı komutlarda uygulama işlevi kendi alan adını bekler
        try { return await fn(mapParams(def, params, args)); } catch (err) { throw new Error(`${path}: ${(err && err.message) || err}`); }
      }
      const local = (typeof o.local === 'function' ? o.local() : o.local) || {};
      const fn = local[path];
      if (typeof fn !== 'function') throw new Error(`"${path}" bu ortamda kullanılamıyor.`);
      try { return await fn(...args); } catch (err) { throw new Error(`${path}: ${(err && err.message) || err}`); }
    }

    /** Betikteki argüman adlarını uygulama işlevinin beklediği alanlara çevirir. */
    const FIELD = {
      ac: 'sorgu', ara: 'sorgu', benzer: 'sorgu', ozellik: 'sorgu', admet: 'sorgu', guvenlik: 'sorgu', kutleSpektrumu: 'sorgu',
      altYapi: 'desen', karsilastir: 'maddeler', protein: 'ligand', 'tablo.ekle': 'maddeler', ekran: 'ekran',
      disaAktar: 'bicim', 'hesap.rehber': 'amac',
    };
    function mapParams(def, params, args) {
      const key = FIELD[def.path];
      if (key) return args[0] === undefined || args[0] === null ? {} : { [key]: args[0] };
      // Nesne argümanı doğrudan geçer (hesap.kur, gorunum, ozellikAra, hesap.sonuc…)
      const only = def.args.length === 1 && (def.args[0][1] === 'object');
      if (only) return args[0] && typeof args[0] === 'object' ? { ...args[0] } : {};
      return params;
    }

    function run(code) {
      if (worker) return Promise.resolve({ ok: false, error: 'Bir betik zaten çalışıyor.' });
      const text = String(code || '');
      if (!text.trim()) return Promise.resolve({ ok: false, error: 'Betik boş.' });
      if (text.length > L.code) return Promise.resolve({ ok: false, error: 'Betik çok uzun.' });
      calls = 0; outCount = 0;
      return new Promise((resolve) => {
        finish = (r) => { kill(); finish = null; resolve(r); };
        try { worker = new root.Worker('js/script-worker.js'); } catch (e) { finish({ ok: false, error: `Betik ortamı açılamadı: ${e.message || e}` }); return; }
        const ms = Math.min(L.maxTimeoutMs, Math.max(1000, Number(o.timeoutMs) || L.timeoutMs));
        timer = root.setTimeout(() => { if (finish) finish({ ok: false, error: `Betik ${Math.round(ms / 1000)} saniyede bitmedi, durduruldu.`, timeout: true }); }, ms);
        worker.onerror = (e) => { if (finish) finish({ ok: false, error: `Betik hatası: ${(e && e.message) || ''}`.trim() }); };
        worker.onmessage = async (ev) => {
          const m = ev.data || {};
          if (m.t === 'ready') {
            worker.postMessage({ t: 'run', code: text, surface: SPEC.surface(), blocked: SPEC.BLOCKED });
            return;
          }
          if (m.t === 'out') { emit(m.kind, m.text); return; }
          if (m.t === 'done') { if (finish) finish({ ok: true, ms: m.ms, value: m.value }); return; }
          if (m.t === 'error') { if (finish) finish({ ok: false, error: m.error, line: m.line, ms: m.ms }); return; }
          if (m.t === 'call') {
            let value; let error = '';
            try { value = await dispatch(m.path, Array.isArray(m.args) ? m.args : []); } catch (err) { error = String((err && err.message) || err); }
            if (!worker) return;                       // bu arada durdurulduysa
            try { worker.postMessage({ t: 'result', id: m.id, value: value === undefined ? null : JSON.parse(JSON.stringify(value)), error }); } catch (err) {
              worker.postMessage({ t: 'result', id: m.id, value: null, error: `Sonuç aktarılamadı: ${err.message || err}` });
            }
          }
        };
      });
    }

    function stop() {
      if (!worker) return false;
      if (finish) finish({ ok: false, error: 'Betik durduruldu.', stopped: true });
      return true;
    }

    return { run, stop, busy: () => !!worker, calls: () => calls };
  }

  M3D.ScriptHost = { create };
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.ScriptHost;
})(typeof window !== 'undefined' ? window : globalThis);
