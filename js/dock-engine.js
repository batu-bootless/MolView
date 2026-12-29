/*
 * Yerleştirme motoru sarmalayıcısı (gömülü WebAssembly motoru, çok iş parçacıklı).
 * SharedArrayBuffer gerektirir → sayfa çapraz köken yalıtımlı olmalı (electron/main.js COOP/COEP başlıkları).
 *
 *   buildArgs(job)        → motorun komut satırı dizisi (saf; birim testleri bunu sınar)
 *   run(job)              → { poses, table, score, log, args, cancelled, ms }
 *   cancel(handle)        → çalışan aramayı durdurur, kısmi sonuç okunur
 *   parsePoses(text)      → poz başına enerji + terim dökümü (REMARK satırlarından)
 *   parseTable(log) · parseScoreOnly(log) · progressOf(log)
 *
 * Kipler: 'dock' (tam arama), 'local' (yalnız yerel iyileştirme), 'score' (yalnız skor, kutu gerekmez),
 * 'random' (rastgele konum). Skorlama: 'vina' | 'vinardo' (ad4 hazır harita ister, sunulmaz).
 * Skor bir tahmindir: deneysel bağlanma afinitesi ya da biyolojik etkinlik değildir.
 */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});

  const VINA_DIR = 'vendor/vina/';
  const DEFAULTS = {
    mode: 'dock', scoring: 'vina', exhaustiveness: 8, numModes: 9,
    energyRange: 3, minRmsd: 1, spacing: 0.375, seed: 42, maxEvals: 0, refine: true,
  };
  let factoryPromise = null;
  function loadFactory() {
    if (!factoryPromise) {
      const url = new URL(VINA_DIR + 'vina.js', root.location.href).href;
      factoryPromise = import(url).then((m) => m.default);
    }
    return factoryPromise;
  }
  const isolated = () => typeof root.crossOriginIsolated === 'undefined' || root.crossOriginIsolated === true;
  function defaultCpu(exhaustiveness = DEFAULTS.exhaustiveness) {
    const n = (root.navigator && root.navigator.hardwareConcurrency) || 4;
    // Arama titizlik kopyalarına bölünür; çekirdek sayısı titizlikten büyükse motor uyarı verir
    return Math.max(1, Math.min(8, n, Math.max(1, exhaustiveness)));
  }

  /** Eksik alanları doldurur, cpu'yu titizliğe kırpar, kipe göre kutu zorunluluğunu denetler. */
  function normalize(job) {
    const j = { ...DEFAULTS, ...job };
    j.exhaustiveness = Math.max(1, Math.round(j.exhaustiveness));
    j.numModes = Math.max(1, Math.min(50, Math.round(j.numModes)));
    j.cpu = Math.max(1, Math.min(job && job.cpu ? job.cpu : defaultCpu(j.exhaustiveness), j.exhaustiveness, 16));
    if (!['vina', 'vinardo'].includes(j.scoring)) throw new Error(`Bilinmeyen skorlama: ${j.scoring}`);
    if (!['dock', 'local', 'score', 'random'].includes(j.mode)) throw new Error(`Bilinmeyen kip: ${j.mode}`);
    if (!j.receptorPdbqt) throw new Error('Reseptör PDBQT yok.');
    if (!j.ligandPdbqt) throw new Error('Ligand PDBQT yok.');
    // Yalnız skor ve yerel iyileştirme kutusuz da çalışır (motor haritayı ligandın çevresinden kurar).
    if (j.mode !== 'score' && j.mode !== 'local' && !j.box) throw new Error('Arama kutusu gerekli.');
    return j;
  }

  /** Motorun komut satırı; kipe göre yalnız gereken anahtarlar yazılır. */
  function buildArgs(job) {
    const j = normalize(job);
    const a = ['--receptor', '/receptor.pdbqt', '--ligand', '/ligand.pdbqt'];
    if (j.flexPdbqt) a.push('--flex', '/flex.pdbqt');
    if (j.mode !== 'score') a.push('--out', '/ligand_out.pdbqt');
    if (j.scoring !== 'vina') a.push('--scoring', j.scoring);
    if (j.box) {
      const b = j.box;
      a.push('--center_x', String(b.cx), '--center_y', String(b.cy), '--center_z', String(b.cz),
        '--size_x', String(b.sx), '--size_y', String(b.sy), '--size_z', String(b.sz));
      if (j.spacing !== DEFAULTS.spacing) a.push('--spacing', String(j.spacing));
    } else if (j.mode === 'score' || j.mode === 'local') {
      // Kutu verilmediyse motor haritayı ligandın çevresinden kurar (ligand + tampon); yoksa
      // "Grid box dimensions must be greater than 0" hatası verir.
      a.push('--autobox');
    }
    if (j.mode === 'score') a.push('--score_only');
    else if (j.mode === 'local') a.push('--local_only');
    else if (j.mode === 'random') a.push('--randomize_only');
    else {
      a.push('--exhaustiveness', String(j.exhaustiveness), '--num_modes', String(j.numModes),
        '--energy_range', String(j.energyRange), '--min_rmsd', String(j.minRmsd),
        '--cpu', String(j.cpu), '--seed', String(j.seed));
      if (j.maxEvals > 0) a.push('--max_evals', String(j.maxEvals));
      if (!j.refine) a.push('--no_refine');
    }
    return a;
  }

  const num = (v) => (v == null || v === '' ? null : parseFloat(v));
  /** Motorun kendi hata satırları ve iş parçacığı çökmesi: beklemeden bildirilir. */
  const ERROR_LINE = /^\s*(ERROR|Parse error|Error):?\s*(.+)$/im;
  const WORKER_FAIL = /worker sent an error|Uncaught \d+|Aborted\(/i;
  function engineError(text) {
    const s = String(text || '');
    const m = ERROR_LINE.exec(s);
    if (m) return m[2].trim();
    if (WORKER_FAIL.test(s)) return 'motor iş parçacığı durdu (dosya biçimi ya da bellek)';
    return null;
  }

  /**
   * İşin kabaca büyüklüğü: motorun adım sayısı (50 + hareketli atom + 10·serbestlik derecesi)
   * ile orantılıdır (vina.cpp:891). Etanol ≈ 1; büyük ligand ve esnek yan zincir bunu büyütür.
   */
  function workUnits(ligandPdbqt, flexPdbqt) {
    const lig = String(ligandPdbqt || '');
    const m = /^TORSDOF\s+(\d+)/m.exec(lig);
    const tors = m ? Number(m[1]) : 0;
    const atoms = (lig.match(/^ATOM/gm) || []).length;
    const flexDof = (String(flexPdbqt || '').match(/^BRANCH/gm) || []).length;
    const flexAtoms = (String(flexPdbqt || '').match(/^ATOM/gm) || []).length;
    return Math.max(0.5, (50 + atoms + flexAtoms + 10 * (tors + flexDof)) / 100);
  }

  /** Zaman aşımı ligandın büyüklüğüne ve titizliğe göre; iptal düğmesi her zaman çalışır. */
  function timeLimit(j) {
    if (j.timeoutMs) return j.timeoutMs;
    if (j.mode === 'score' || j.mode === 'random') return 120000;
    const unit = workUnits(j.ligandPdbqt, j.flexPdbqt);
    const ms = j.exhaustiveness * 60000 * unit * (j.mode === 'local' ? 0.25 : 1);
    return Math.min(3600000, Math.max(180000, Math.round(ms)));
  }

  const pick = (block, label) => {
    const m = new RegExp(`^REMARK\\s+${label}:?\\s*(-?\\d+\\.?\\d*)`, 'm').exec(block);
    return m ? parseFloat(m[1]) : null;
  };

  /** Çıktı PDBQT'sini pozlara böler; her pozun REMARK terim dökümünü de okur. */
  function parsePoses(outText) {
    const text = String(outText || '');
    const poses = [];
    const re = /^MODEL\s+(\d+)\s*$([\s\S]*?)^ENDMDL\s*$/gm;
    let m;
    while ((m = re.exec(text)) !== null) {
      const block = m[2];
      const res = /VINA RESULT:\s*(-?\d+\.?\d*)\s+(-?\d+\.?\d*)\s+(-?\d+\.?\d*)/.exec(block);
      const lines = block.split('\n').filter((l) => /^(ATOM|HETATM|ROOT|ENDROOT|BRANCH|ENDBRANCH|TORSDOF|BEGIN_RES|END_RES|REMARK)/.test(l));
      poses.push({
        index: Number(m[1]),
        energy: res ? parseFloat(res[1]) : null,
        rmsdLb: res ? parseFloat(res[2]) : null,
        rmsdUb: res ? parseFloat(res[3]) : null,
        interIntra: pick(block, 'INTER \\+ INTRA'),
        inter: pick(block, 'INTER'),
        intra: pick(block, 'INTRA'),
        confIndependent: pick(block, 'CONF_INDEPENDENT'),
        unbound: pick(block, 'UNBOUND'),
        pdbqt: `${lines.join('\n')}\n`,
      });
    }
    if (!poses.length && /^(ATOM|HETATM)/m.test(text)) {
      // tek poz, MODEL bloğu olmadan (yerel iyileştirme / rastgele kip)
      poses.push({
        index: 1,
        energy: (() => { const r = /VINA RESULT:\s*(-?\d+\.?\d*)/.exec(text); return r ? parseFloat(r[1]) : null; })(),
        rmsdLb: 0, rmsdUb: 0,
        interIntra: pick(text, 'INTER \\+ INTRA'), inter: pick(text, 'INTER'), intra: pick(text, 'INTRA'),
        confIndependent: pick(text, 'CONF_INDEPENDENT'), unbound: pick(text, 'UNBOUND'),
        pdbqt: text,
      });
    }
    return poses;
  }

  /** Günlükteki poz tablosu: mode | affinity | rmsd l.b. | rmsd u.b. */
  function parseTable(log) {
    const out = [];
    for (const line of String(log || '').split('\n')) {
      const m = /^\s*(\d+)\s+(-?\d+\.?\d*)\s+(-?\d+\.?\d*)\s+(-?\d+\.?\d*)\s*$/.exec(line);
      if (m) out.push({ mode: Number(m[1]), affinity: parseFloat(m[2]), rmsdLb: parseFloat(m[3]), rmsdUb: parseFloat(m[4]) });
    }
    return out;
  }

  /** "Yalnız skor" kipinin dökümü (1)…(4). */
  function parseScoreOnly(log) {
    const t = String(log || '');
    const g = (re) => { const m = re.exec(t); return m ? parseFloat(m[1]) : null; };
    const total = g(/Estimated Free Energy of Binding\s*:\s*(-?\d+\.?\d*)/);
    if (total == null) return null;
    return {
      total,
      intermolecular: g(/\(1\) Final Intermolecular Energy\s*:\s*(-?\d+\.?\d*)/),
      ligandReceptor: g(/Ligand - Receptor\s*:\s*(-?\d+\.?\d*)/),
      ligandFlex: g(/Ligand - Flex side chains\s*:\s*(-?\d+\.?\d*)/),
      internal: g(/\(2\) Final Total Internal Energy\s*:\s*(-?\d+\.?\d*)/),
      torsional: g(/\(3\) Torsional Free Energy\s*:\s*(-?\d+\.?\d*)/),
      unbound: g(/\(4\) Unbound System's Energy[^:]*:\s*(-?\d+\.?\d*)/),
    };
  }

  /** İlerleme çubuğu: motor 51 yıldız basar. */
  function progressOf(log) {
    const stars = (String(log || '').match(/\*/g) || []).length;
    return Math.min(0.99, stars / 51);
  }

  const handles = new Set();
  /** Çalışan aramayı durdurur: iş parçacıkları sonlandırılır, kısmi çıktı okunur. */
  function cancel(h) {
    if (h && typeof h.abort === 'function') { h.abort(); return true; }
    let any = false;
    for (const x of handles) { x.abort(); any = true; }
    return any;
  }

  /**
   * Aramayı çalıştırır. job: { receptorPdbqt, flexPdbqt?, ligandPdbqt, box, mode, scoring,
   * exhaustiveness, numModes, energyRange, minRmsd, spacing, seed, cpu, maxEvals, refine,
   * onLog, onProgress, onStart(handle), signal, timeoutMs }
   */
  function run(job) {
    let j;
    try { j = normalize(job); } catch (e) { return Promise.reject(e); }
    const args = buildArgs(j);
    const onLog = j.onLog || (() => {});
    const onProgress = j.onProgress || (() => {});
    if (!isolated()) return Promise.reject(new Error('Yerleştirme için yalıtılmış ortam gerekli (uygulamada çalışır).'));

    return loadFactory().then((factory) => new Promise((resolve, reject) => {
      const out = [];
      const err = [];
      const started = Date.now();
      let settled = false;
      let cancelled = false;
      let timer = 0;
      let mod = null;
      const base = new URL(VINA_DIR + 'vina.js', root.location.href).href;
      const handle = {
        abort() {
          if (settled) return;
          cancelled = true;
          try { if (mod && mod.PThread && mod.PThread.terminateAllThreads) mod.PThread.terminateAllThreads(); } catch { /* yoksay */ }
          finish();
        },
        get log() { return out.join('\n'); },
      };
      handles.add(handle);
      const cleanup = () => { handles.delete(handle); if (timer) clearInterval(timer); };

      mod = {
        mainScriptUrlOrBlob: base,
        arguments: args,
        noInitialRun: true,
        locateFile: (p) => new URL(VINA_DIR + p, root.location.href).href,
        print: (s) => {
          out.push(s);
          onLog(s);
          const e = engineError(s);
          if (e) { fail(new Error(`Motor: ${e}`)); return; }
          if (/\*/.test(s)) onProgress(progressOf(out.join('\n')));
        },
        printErr: (s) => {
          err.push(s);
          onLog(s);
          const e = engineError(s);
          if (e) fail(new Error(`Motor: ${e}`));
        },
        preRun: [function () {
          mod.FS.writeFile('/receptor.pdbqt', j.receptorPdbqt);
          mod.FS.writeFile('/ligand.pdbqt', j.ligandPdbqt);
          if (j.flexPdbqt) mod.FS.writeFile('/flex.pdbqt', j.flexPdbqt);
        }],
        onExit: () => finish(),
        onAbort: (r) => fail(new Error(`Yerleştirme motoru durdu: ${r}`)),
      };

      const readOut = () => {
        try { return mod.FS.readFile('/ligand_out.pdbqt', { encoding: 'utf8' }); } catch { return ''; }
      };
      function finish() {
        if (settled) return;
        const log = out.join('\n');
        const text = j.mode === 'score' ? '' : readOut();
        const poses = parsePoses(text);
        const score = parseScoreOnly(log);
        if (!poses.length && !score) {
          if (cancelled) { settled = true; cleanup(); resolve({ poses: [], table: [], score: null, log, stderr: err.join('\n'), args, cancelled: true, ms: Date.now() - started }); return; }
          fail(new Error('Yerleştirme pozu üretilemedi.'));
          return;
        }
        settled = true;
        cleanup();
        onProgress(1);
        resolve({
          poses, table: parseTable(log), score, log, stderr: err.join('\n'), args,
          cancelled, ms: Date.now() - started, scoring: j.scoring, mode: j.mode,
          exhaustiveness: j.exhaustiveness, seed: j.seed, box: j.box || null,
        });
      }
      function fail(e) {
        if (settled) return;
        settled = true;
        cleanup();
        reject(e);
      }

      if (j.signal) {
        if (j.signal.aborted) { handle.abort(); return; }
        j.signal.addEventListener('abort', () => handle.abort(), { once: true });
      }
      if (typeof j.onStart === 'function') j.onStart(handle);

      factory(mod).then(() => {
        onProgress(0.02);
        try { mod.callMain(args); } catch { /* proxy main: onExit ile biter */ }
        const limit = timeLimit(j);
        timer = setInterval(() => {
          if (settled) { clearInterval(timer); return; }
          if (j.mode !== 'score' && /ENDMDL/.test(readOut())) { finish(); return; }
          if (j.mode === 'score' && parseScoreOnly(out.join('\n'))) { finish(); return; }
          if (Date.now() - started > limit) fail(new Error('Yerleştirme zaman aşımına uğradı.'));
        }, 400);
      }, (e) => fail(e instanceof Error ? e : new Error(`Motor yüklenemedi: ${e}`)));
    }));
  }

  /** Sırayla birden çok ligand: her biri için run; ara sonuçlar onResult ile bildirilir. */
  async function queue(jobs, { onResult = () => {}, signal } = {}) {
    const results = [];
    for (let i = 0; i < jobs.length; i++) {
      if (signal && signal.aborted) break;
      try {
        const r = await run({ ...jobs[i], signal });
        results.push({ ok: true, name: jobs[i].name || `Ligand ${i + 1}`, ...r });
      } catch (e) {
        results.push({ ok: false, name: jobs[i].name || `Ligand ${i + 1}`, error: e.message });
      }
      onResult(results[results.length - 1], i, jobs.length);
    }
    return results;
  }

  /** Eski çağrı (tek kipli): yeni `run` üzerinden. */
  function dock(opts) {
    return run({ ...opts, mode: 'dock' }).then((r) => ({ poses: r.poses, log: r.log, stderr: r.stderr }));
  }

  M3D.DockEngine = {
    run, queue, cancel, dock, buildArgs, normalize, parsePoses, parseTable, parseScoreOnly,
    progressOf, isolated, defaultCpu, DEFAULTS, engineError, workUnits, timeLimit,
  };
})(typeof self !== 'undefined' ? self : globalThis);
