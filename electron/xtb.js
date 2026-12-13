/*
 * Yarı-ampirik kuantum hesap (xtb) — ana süreç köprüsü.
 * xtb ayrı bir yürütülebilir ikilidir; burada child_process ile çağrılır (WASM değil).
 * İkili yoksa özellik nazikçe kapanır ({ available:false }).
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const parse = require('./xtb-parse');

const WIN = process.platform === 'win32';
const PLAT = WIN ? 'win' : process.platform === 'darwin' ? 'mac' : 'linux';
const MAX_ATOMS = 300;

// İkili dizinini çöz: üretimde resources/xtb, geliştirmede vendor/xtb/<plat>
function distDir(app) {
  const packed = app && app.isPackaged;
  if (packed) return path.join(process.resourcesPath, 'xtb');
  return path.join(__dirname, '..', 'vendor', 'xtb', PLAT);
}

// Paketle gelen ikili (Windows/Linux) — yoksa Ayarlar'dan kurulan hesap motoru paketindeki ikili (Mac dahil)
function bundled(app) {
  if (PLAT === 'mac') return null; // Mac'te uygulamayla ikili gelmez
  const d = distDir(app);
  const bin = path.join(d, 'bin', WIN ? 'xtb.exe' : 'xtb');
  try {
    if (!fs.existsSync(bin)) return null;
  } catch {
    return null;
  }
  return { bin, share: path.join(d, 'share', 'xtb'), libs: WIN ? [path.join(d, 'bin'), path.join(d, 'lib')] : [path.join(d, 'lib'), path.join(d, 'lib64')], source: 'bundled' };
}

function fromPack() {
  let m = null;
  try {
    m = require('./engines').getManager();
  } catch {
    m = null;
  }
  if (!m) return null;
  const bin = m.binary('xtb');
  if (!bin) return null;
  const root = path.dirname(path.dirname(bin));
  const libs = WIN ? [path.dirname(bin), path.join(root, 'bin'), path.dirname(root)] : [path.join(root, 'lib')];
  return { bin, share: m.shareDir('xtb') || path.join(root, 'share', 'xtb'), libs, source: 'pack' };
}

function resolveXtb(app) {
  return bundled(app) || fromPack();
}

function binPath(app) {
  const r = resolveXtb(app);
  return r ? r.bin : path.join(distDir(app), 'bin', WIN ? 'xtb.exe' : 'xtb');
}

function available(app) {
  return !!resolveXtb(app);
}

function childEnv(app) {
  const r = resolveXtb(app) || { share: path.join(distDir(app), 'share', 'xtb'), libs: [] };
  const env = { ...process.env, XTBPATH: r.share, OMP_NUM_THREADS: '2', MKL_NUM_THREADS: '2', OPENBLAS_NUM_THREADS: '2', OMP_STACKSIZE: '1G' };
  delete env.PYTHONPATH;
  delete env.PYTHONHOME;
  if (WIN) {
    env.PATH = `${r.libs.join(';')};${env.PATH || ''}`;
  } else if (PLAT === 'linux') {
    env.LD_LIBRARY_PATH = `${r.libs.join(':')}:${env.LD_LIBRARY_PATH || ''}`;
  }
  return env;
}

let running = false;

// { xyz, charge, uhf, task:'opt'|'sp', atomCount } → sonuç nesnesi
async function run(app, opts = {}) {
  if (!available(app)) return { available: false };
  if (running) throw new Error('Başka bir hesap sürüyor; lütfen bekleyin.');
  const n = opts.atomCount || 0;
  if (n > MAX_ATOMS) throw new Error(`Bu özellik en çok ${MAX_ATOMS} atomluk yapılar içindir (${n} atom).`);

  running = true;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'molview-xtb-'));
  const t0 = Date.now();
  try {
    fs.writeFileSync(path.join(tmp, 'mol.xyz'), String(opts.xyz || ''));
    const task = opts.task === 'sp' ? '--sp' : '--opt';
    const args = ['mol.xyz', task, '--gfn', '2', '--chrg', String(opts.charge | 0), '--uhf', String(opts.uhf | 0), '--namespace', 'mol'];
    const timeoutMs = Math.max(120000, n * 2500); // atom sayısıyla ölçeklenen zaman aşımı
    const stdout = await exec(binPath(app), args, { cwd: tmp, env: childEnv(app), timeoutMs });

    const props = parse.parseXtbStdout(stdout);
    let optimizedXyz = null;
    let atoms = null;
    const optPath = path.join(tmp, 'mol.xtbopt.xyz');
    if (opts.task !== 'sp' && fs.existsSync(optPath)) {
      optimizedXyz = fs.readFileSync(optPath, 'utf8');
      try {
        atoms = parse.parseXyz(optimizedXyz).atoms;
      } catch {
        atoms = null;
      }
    }
    let charges = null;
    const chgPath = path.join(tmp, 'mol.charges');
    if (fs.existsSync(chgPath)) charges = parse.parseCharges(fs.readFileSync(chgPath, 'utf8'));

    return {
      available: true,
      ok: true,
      task: opts.task === 'sp' ? 'sp' : 'opt',
      optimizedXyz,
      atoms,
      charges,
      energy: props.energy,
      gap: props.gap,
      homo: props.homo,
      lumo: props.lumo,
      dipole: props.dipole,
      elapsedMs: Date.now() - t0,
    };
  } finally {
    running = false;
    try {
      fs.rmSync(tmp, { recursive: true, force: true });
    } catch {
      /* yoksay */
    }
  }
}

function exec(bin, args, { cwd, env, timeoutMs }) {
  return new Promise((resolve, reject) => {
    let out = '';
    let err = '';
    let done = false;
    const child = spawn(bin, args, { cwd, env });
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      try {
        child.kill('SIGKILL');
      } catch {
        /* yoksay */
      }
      reject(new Error('Hesap zaman aşımına uğradı.'));
    }, timeoutMs);
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', (e) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      reject(e);
    });
    child.on('close', (code) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      // xtb başarı durumunda normalde 0 döner; çıktı yoksa hata say
      if (!out && code !== 0) reject(new Error(err.trim().slice(0, 300) || `xtb ${code} koduyla çıktı.`));
      else resolve(out);
    });
  });
}

function register(ipcMain, app) {
  ipcMain.handle('xtb:info', () => { const r = resolveXtb(app); return { available: !!r, source: r ? r.source : null, platform: PLAT, maxAtoms: MAX_ATOMS }; });
  ipcMain.handle('xtb:run', async (_e, opts) => {
    try {
      return await run(app, opts);
    } catch (e) {
      return { available: available(app), ok: false, error: String(e && e.message ? e.message : e).slice(0, 300) };
    }
  });
}

module.exports = { register, available, run, resolveXtb, bundled, fromPack, childEnv };
