/*
 * Kenetlenme motoru: AutoDock Vina (WebAssembly, çok iş parçacıklı) sarmalayıcısı.
 * SharedArrayBuffer gerektirir → sayfa çapraz köken yalıtımlı olmalı (electron/main.js COOP/COEP başlıkları).
 * Girdi: reseptör + ligand PDBQT (js/dock-prep.js), arama kutusu. Çıktı: enerjili pozlar (PDBQT blokları).
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  const VINA_DIR = 'vendor/vina/';
  let factoryPromise = null;
  function loadFactory() {
    // ES modülü; klasik betikten dinamik import ile yüklenir. location.href = molview://app/…
    if (!factoryPromise) {
      const url = new URL(VINA_DIR + 'vina.js', root.location.href).href;
      factoryPromise = import(url).then((m) => m.default);
    }
    return factoryPromise;
  }

  function isolated() {
    return typeof root.crossOriginIsolated === 'undefined' || root.crossOriginIsolated === true;
  }

  // Vina aramayı titizlik (exhaustiveness) kopyaları arasında iş parçacıklarına böler.
  // Çekirdek sayısınca (en çok 8) kullan → büyük/esnek ligandlarda belirgin hızlanma.
  function defaultCpu() {
    const n = (root.navigator && root.navigator.hardwareConcurrency) || 4;
    return Math.max(1, Math.min(8, n));
  }

  // Vina çıktı PDBQT'sini pozlara böler: her MODEL bloğu + "VINA RESULT:" enerjisi.
  function parsePoses(outText) {
    const poses = [];
    const re = /^MODEL\s+(\d+)\s*$([\s\S]*?)^ENDMDL\s*$/gm;
    let m;
    while ((m = re.exec(outText)) !== null) {
      const block = m[2];
      const res = /VINA RESULT:\s*(-?\d+\.\d+)\s+(-?\d+\.\d+)\s+(-?\d+\.\d+)/.exec(block);
      // MODEL/ENDMDL olmadan tek poz da olabilir; ATOM satırlarını koru
      const atoms = block.split('\n').filter((l) => /^(ATOM|HETATM|ROOT|ENDROOT|BRANCH|ENDBRANCH|TORSDOF|REMARK)/.test(l));
      poses.push({
        index: Number(m[1]),
        energy: res ? parseFloat(res[1]) : null,
        rmsdLb: res ? parseFloat(res[2]) : null,
        rmsdUb: res ? parseFloat(res[3]) : null,
        pdbqt: atoms.join('\n') + '\n',
      });
    }
    return poses;
  }

  // Vina çıktı tablosundan yüzde ilerleme ("*" satırı) — kaba gösterim.
  function dock(opts) {
    const {
      receptorPdbqt,
      ligandPdbqt,
      box, // { cx, cy, cz, sx, sy, sz }
      exhaustiveness = 8,
      numModes = 9,
      seed = 0,
      cpu = defaultCpu(),
      onLog = () => {},
      onProgress = () => {},
    } = opts;

    if (!isolated()) {
      return Promise.reject(new Error('Kenetlenme için yalıtılmış ortam gerekli (uygulamada çalışır).'));
    }

    return loadFactory().then((factory) => new Promise((resolve, reject) => {
      const out = [];
      const err = [];
      let settled = false;
      let starSeen = 0;
      const base = new URL(VINA_DIR + 'vina.js', root.location.href).href;
      const args = [
        '--receptor', '/receptor.pdbqt',
        '--ligand', '/ligand.pdbqt',
        '--out', '/ligand_out.pdbqt',
        '--center_x', String(box.cx), '--center_y', String(box.cy), '--center_z', String(box.cz),
        '--size_x', String(box.sx), '--size_y', String(box.sy), '--size_z', String(box.sz),
        '--exhaustiveness', String(exhaustiveness),
        '--num_modes', String(numModes),
        '--cpu', String(cpu),
        '--seed', String(seed),
      ];
      const mod = {
        mainScriptUrlOrBlob: base,
        arguments: args,
        noInitialRun: true,
        locateFile: (p) => new URL(VINA_DIR + p, root.location.href).href,
        print: (s) => {
          out.push(s);
          onLog(s);
          // "*" ilerleme çubuğu tek satırda gelir
          const stars = (s.match(/\*/g) || []).length;
          if (stars > 0 && /\*{3,}/.test(s)) { starSeen = stars; onProgress(Math.min(0.99, stars / 51)); }
        },
        printErr: (s) => { err.push(s); onLog(s); },
        preRun: [function () {
          mod.FS.writeFile('/receptor.pdbqt', receptorPdbqt);
          mod.FS.writeFile('/ligand.pdbqt', ligandPdbqt);
        }],
        onExit: () => { finish(); },
        onAbort: (r) => fail(new Error('Kenetlenme motoru durdu: ' + r)),
      };

      function readOut() {
        try { return mod.FS.readFile('/ligand_out.pdbqt', { encoding: 'utf8' }); } catch (e) { return ''; }
      }
      function finish() {
        if (settled) return;
        const text = readOut();
        const poses = parsePoses(text);
        if (!poses.length) { fail(new Error('Kenetlenme pozu üretilemedi.')); return; }
        settled = true;
        onProgress(1);
        resolve({ poses, log: out.join('\n'), stderr: err.join('\n') });
      }
      function fail(e) {
        if (settled) return;
        settled = true;
        reject(e);
      }

      factory(mod).then(() => {
        onProgress(0.02);
        try { mod.callMain(args); } catch (e) { /* proxied main; onExit ile biter */ }
        // Çıktı dosyasını yokla (çözülme onExit ile de gelebilir)
        const t0 = Date.now();
        // Büyük/esnek ligandlar uzun sürebilir; kullanıcı aramayı bilerek başlattı
        const limit = Math.max(120000, exhaustiveness * 90000);
        const timer = setInterval(() => {
          if (settled) { clearInterval(timer); return; }
          const text = readOut();
          if (/ENDMDL/.test(text) && mod.__done !== false) { clearInterval(timer); finish(); return; }
          if (Date.now() - t0 > limit) { clearInterval(timer); fail(new Error('Kenetlenme zaman aşımına uğradı.')); }
        }, 500);
      }, (e) => fail(e instanceof Error ? e : new Error('Motor yüklenemedi: ' + e)));
    }));
  }

  M3D.DockEngine = { dock, parsePoses, isolated };
})(typeof self !== 'undefined' ? self : globalThis);
