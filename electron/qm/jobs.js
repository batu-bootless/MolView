'use strict';
/**
 * Hesap işleri kuyruğu.
 *
 * Her iş kendi klasöründe yaşar:  <taban>/<id>/
 *   job.json        sürücüye verilen iş (molekül, adımlar, kaynaklar)
 *   state.json      durum: queued | preparing | running | done | error | cancelled | interrupted
 *   progress.jsonl  sürücünün ilerleme olayları (her satıra bir JSON)
 *   log.txt         motorların ayrıntılı çıktısı (en çok 20 MB; aşılırsa baştan kırpılır)
 *   result.json     sonuç (sürücü yazar)
 * <taban>/index.json yalnızca hızlı liste önbelleğidir; her açılışta klasörlerden yeniden kurulur.
 *
 * Ağır hesap ayrı süreçte çalışır; ana süreç yalnızca satır okur. İptal süreç ağacını öldürür
 * (Windows: taskkill /T /F; diğerleri: süreç grubuna SIGTERM, 5 sn sonra SIGKILL).
 */
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { EventEmitter } = require('node:events');

const TRANSIENT = new Set(['EPERM', 'EACCES', 'EBUSY']);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const STATES = ['queued', 'preparing', 'running', 'done', 'error', 'cancelled', 'interrupted'];
const ACTIVE = new Set(['queued', 'preparing', 'running']);
const LOG_MAX = 20 * 1024 * 1024;
const LOG_KEEP = 10 * 1024 * 1024;
const ID_RE = /^c-\d{8}-\d{4}$/;
// Küp isteği: sürücüdeki ITEM_RE ile aynı; en çok 24 öğe, üç ızgara çözünürlüğü
const CUBE_ITEM_RE = /^(?:(a|b):)?(homo|lumo)([+-]\d{1,3})?$|^(?:(a|b):)?mo:(\d{1,5})$|^(density|density_a|density_b|spin|esp|esp_mapped|lap|elf|rdg|signl2|cavity|shield:\d{1,4})$/;
const CUBE_GRIDS = new Set(['coarse', 'medium', 'fine']);
/** Izgara: adlı çözünürlük ya da {spacing, margin} (bohr); sınırlar sürücüdeki make_grid ile aynı. */
function cubeGrid(g) {
  if (CUBE_GRIDS.has(g)) return g;
  if (g && typeof g === 'object') {
    const spacing = Number(g.spacing);
    const margin = Number(g.margin);
    if (!(spacing >= 0.03 && spacing <= 1.5 && margin >= 1 && margin <= 20)) throw Object.assign(new Error('Izgara aralığı 0,03–1,5 bohr, kenar payı 1–20 bohr olmalı'), { code: 'E_INPUT' });
    return { spacing, margin };
  }
  return 'medium';
}
const AUX_TIMEOUT_MS = 30 * 60 * 1000;
const AUX_MAX = 2;

const isValidId = (id) => typeof id === 'string' && ID_RE.test(id);

/** Aynı hesabı tanımak için girdi özeti: molekül + adımlar (başlık ve kaynaklar hariç). Konformer başlangıçları (seeds)
 *  molekülden türetilir ve süre sınırına göre değişebilir: özete yalnız var/yok bilgisi girer. */
function inputHash(job) {
  const canon = (v) => {
    if (Array.isArray(v)) return v.map(canon);
    if (v && typeof v === 'object') return Object.keys(v).sort().reduce((o, k) => { o[k] = k === 'seeds' && Array.isArray(v[k]) ? v[k].length > 0 : canon(v[k]); return o; }, {});
    if (typeof v === 'number') return Math.round(v * 1e6) / 1e6;
    return v;
  };
  // Harici program işinde girdi metni de özete girer (aynı molekül, farklı girdi = farklı hesap)
  const ext = job.external && typeof job.external.input === 'string' ? job.external.input.replace(/\r/g, '') : undefined;
  return crypto.createHash('sha256').update(JSON.stringify(canon({ molecule: job.molecule, steps: job.steps, ext, startFrom: job.startFrom || undefined, hessianFrom: job.hessianFrom || undefined }))).digest('hex');
}

/** Sonuçtan liste satırı için kısa özet. */
function summarize(result) {
  if (!result || !Array.isArray(result.steps) || !result.steps.length) return null;
  const last = result.steps[result.steps.length - 1];
  const opt = result.steps.filter((s) => s && s.type === 'opt').pop() || last;
  // Bileşik enerji adımı da frekans ve termokimya taşır
  const fq = result.steps.filter((s) => s && ['freq', 'composite', 'vpt2', 'vibronic'].includes(s.type)).pop() || null;
  const e = last.energy || {};
  const o = last.orbitals || (opt.orbitals || {});
  const th = fq && fq.thermo ? fq.thermo : null;
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  return {
    energy: num(e.total_Eh),
    hof: num(e.hof_kcal),
    gap: num(o.gap_eV),
    label: last.method_label || opt.method_label || '',
    converged: typeof opt.converged === 'boolean' ? opt.converged : null,
    steps: result.steps.length,
    ...(fq ? {
      imaginary: Number.isInteger(fq.imaginary) ? fq.imaginary : null,
      zpe: th ? num(th.ZPE) : null,
      H: th ? num(th.H) : null,
      G: th ? num(th.G) : null,
      T: th ? num(th.T) : null,
    } : {}),
    ...(last.solvent && typeof last.solvent === 'object' ? { solvent: String(last.solvent.label || last.solvent.model || '').slice(0, 80) } : {}),
  };
}

function validateJob(spec) {
  const err = (msg) => Object.assign(new Error(msg), { code: 'E_INPUT' });
  if (!spec || typeof spec !== 'object') throw err('İş tanımı eksik');
  const m = spec.molecule;
  if (!m || !Array.isArray(m.atoms) || !m.atoms.length) throw err('Molekülde atom yok');
  if (m.atoms.length > 20000) throw err('Atom sayısı çok büyük');
  for (const a of m.atoms) {
    if (!Array.isArray(a) || a.length < 4 || typeof a[0] !== 'string' || !a.slice(1, 4).every((x) => Number.isFinite(Number(x)))) throw err('Atom satırı geçersiz');
  }
  const charge = m.charge == null ? 0 : Number(m.charge);
  const mult = m.mult == null ? 1 : Number(m.mult);
  if (!Number.isInteger(charge) || !Number.isInteger(mult) || mult < 1 || mult > 20) throw err('Yük ya da çokluk geçersiz');
  if (!Array.isArray(spec.steps) || !spec.steps.length || spec.steps.length > 20) throw err('İş adımları geçersiz');
  for (const s of spec.steps) if (!s || typeof s.type !== 'string') throw err('Adım türü eksik');
}

const RESERVED = new Set(['job.json', 'state.json', 'progress.jsonl', 'log.txt', 'result.json', 'index.json', 'aux-cubes.json', 'aux-cubes.result.json', 'start.h5', 'start-hessian.npy']);
const FILE_RE = /^[\w.-]{1,120}$/;
const IMPORT_MAX = 512 * 1024 * 1024; // içe aktarılan dosyaların toplamı
const CUBE_FILE_RE = /^cube-[\w.-]{1,100}\.cube$/;
const EXT_INPUT = 'girdi.gjf';
const WFN_FILE = 'wfn.h5';
// Başka bir hesaptan kopyalanan başlangıç verileri: iş alanı → [kaynaktaki dosya, yeni klasördeki adı, ad, bulunamama nedeni]
const START_FILES = {
  startFrom: [WFN_FILE, 'start.h5', 'orbitalleri', 'dalga işlevi saklanmamış'], // sürücü seçeneği: start
  hessianFrom: ['hessian.npy', 'start-hessian.npy', 'Hessian\'ı', 'frekans hesabı içermiyor'], // opt_hessian / ts_hessian: 'previous'
};
const EXT_OUTPUTS = ['girdi.log', 'girdi.out', 'stdout.txt'];

/**
 * Öğrenmeli kuvvet alanı adımlarına ayarlardaki model yolunu yazar. Yol arayüze hiç verilmez:
 * arayüz yalnız "model seçili mi" bilgisini görür, dosya yolu burada eklenir.
 */
function withMlModel(steps, model) {
  if (!Array.isArray(steps)) return steps;
  return steps.map((s) => {
    const lv = s && s.level;
    if (!lv || lv.method !== 'mlpot') return s;
    const m = { ...(lv.model || {}) };
    if (!m.path && model && model.path) {
      m.path = model.path;
      if (model.backend && (!m.backend || m.backend === 'auto')) m.backend = model.backend;
      if (model.name && !m.name) m.name = model.name;
    }
    return { ...s, level: { ...lv, model: m } };
  });
}

function formulaOf(atoms) {
  const counts = {};
  for (const a of atoms) counts[a[0]] = (counts[a[0]] || 0) + 1;
  const order = Object.keys(counts).sort((a, b) => (a === 'C' ? -1 : b === 'C' ? 1 : a === 'H' ? -1 : b === 'H' ? 1 : a.localeCompare(b)));
  return order.map((s) => s + (counts[s] > 1 ? counts[s] : '')).join('');
}

/** İçe aktarılacak kaydın denetimi: iş tanımı, sonuç, olaylar ve dosya adları/boyutları. */
function validateImport(rec) {
  const err = (msg) => Object.assign(new Error(msg), { code: 'E_INPUT' });
  if (!rec || typeof rec !== 'object') throw err('İçe aktarılacak kayıt eksik');
  const { job, result } = rec;
  if (!job || typeof job !== 'object' || !job.molecule) throw err('İçe aktarılan kayıtta molekül yok');
  validateJob({ molecule: job.molecule, steps: Array.isArray(job.steps) && job.steps.length ? job.steps : [{ type: 'sp' }] });
  if (!result || typeof result !== 'object' || !Array.isArray(result.steps) || !result.steps.length || result.steps.length > 200) throw err('İçe aktarılan sonuç geçersiz');
  if (rec.events != null && (!Array.isArray(rec.events) || rec.events.length > 200000)) throw err('İlerleme olayları geçersiz');
  const files = rec.files || {};
  if (typeof files !== 'object' || Array.isArray(files)) throw err('Dosya listesi geçersiz');
  let total = 0;
  for (const [name, text] of Object.entries(files)) {
    if (!FILE_RE.test(name) || name.startsWith('.') || RESERVED.has(name) || name.endsWith('.tmp')) throw err(`Geçersiz dosya adı: ${String(name).slice(0, 60)}`);
    if (typeof text !== 'string') throw err(`Dosya içeriği metin değil: ${name}`);
    total += Buffer.byteLength(text);
    if (total > IMPORT_MAX) throw err('İçe aktarılan dosyalar çok büyük');
  }
}

/** Komut kalıbını argümanlara böler (tırnaklı parçalar korunur); {input} ve {base} yer tutucuları. */
function splitArgs(tpl, input) {
  const out = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m;
  const base = input.replace(/\.[^.]+$/, '');
  let had = false;
  while ((m = re.exec(String(tpl || ''))) !== null) {
    const raw = m[1] != null ? m[1] : m[2] != null ? m[2] : m[3];
    if (/\{input\}/.test(raw)) had = true;
    out.push(raw.replace(/\{input\}/g, input).replace(/\{base\}/g, base));
  }
  if (!had) out.push(input);
  return out;
}

// Sayılabilir aşamalar: motor olayı → listede gösterilen ilerleme ({k: tür, done, total})
const count = (k) => (ev) => (ev.done >= ev.total ? null : { k, done: ev.done, total: ev.total });
const PART = {
  hess: (ev) => count(ev.kind || 'hess')(ev),
  raman: count('raman'),
  scan: (ev) => ({ k: 'scan', done: ev.point, total: ev.total }),
  irc: (ev) => ({ k: 'irc', done: ev.point }), // üst sınır bilinir, gerçek uzunluk bilinmez
  neb: (ev) => ({ k: 'neb', done: ev.iter }),
  md: (ev) => ({ k: 'md', done: ev.step, total: ev.total }),
};

class JobQueue extends EventEmitter {
  /**
   * @param {object} o
   * @param {() => string} o.baseDir        iş klasörlerinin tabanı (çalışma alanı değişebilir)
   * @param {(jobPath: string) => [string, string[], object]|null} o.command  sürücü komutu; null → motor yok
   * @param {() => {threads:number, memMB:number, jobs:number, tempDir:string}} o.resources
   * @param {string} [o.app]   uygulama sürümü (job.json'a yazılır)
   * @param {() => string} [o.user]
   */
  constructor(o) {
    super();
    this.baseDirFn = o.baseDir;
    this.command = o.command;
    this.resources = o.resources || (() => ({ threads: 1, memMB: 2000, jobs: 1, tempDir: '' }));
    this.mlModel = o.mlModel || (() => null);
    this.app = o.app || '';
    this.user = o.user || (() => '');
    this.platform = o.platform || process.platform;
    this.spawnFn = o.spawn || spawn;
    this.killGraceMs = o.killGraceMs != null ? o.killGraceMs : 5000;
    this.queue = [];               // bekleyen iş id'leri (sıra)
    this.running = new Map();      // id → { child, dir, cancel, ... }
    this.dirs = new Map();         // id → mutlak klasör (çalışma alanı değişse de süren iş bulunur)
    this.initialized = new Set();  // açılışta yarıda kalanları işaretlenen tabanlar
    this.locks = new Map();        // id → durum yazımı zinciri (eşzamanlı yazımlar sıraya girer)
    this.ending = new Set();       // süreci bitmiş ama son durumu daha yazılmamış işler (söz)
    this.aux = new Map();          // id → süren yardımcı iş (küp üretimi) { child, timer }
    this.auxTimeoutMs = o.auxTimeoutMs || AUX_TIMEOUT_MS;
    this.external = o.external || (() => null); // harici program: () => {path, args} | null
    this.importer = o.importer || null;         // dış çıktı ayrıştırıcı (js/qm-io/importer.js)
    this.extPollMs = o.extPollMs || 1500;
  }

  _importer() {
    if (!this.importer) this.importer = require('../../js/qm-io/importer.js');
    return this.importer;
  }

  baseDir() { return this.baseDirFn(); }

  dirOf(id) {
    if (!isValidId(id)) throw Object.assign(new Error('Geçersiz hesap kimliği'), { code: 'E_INPUT' });
    return this.dirs.get(id) || path.join(this.baseDir(), id);
  }

  async _readJson(p) {
    for (let i = 0; ; i++) {
      try { return JSON.parse(await fsp.readFile(p, 'utf8')); } catch (e) {
        // Windows: dosya o an yeniden adlandırılıyorsa (virüs tarayıcı, eşzamanlı yazım) kısa süre sonra yeniden dene
        if (i < 6 && e && TRANSIENT.has(e.code)) { await sleep(10 * (i + 1)); continue; }
        return null;
      }
    }
  }

  async _writeJson(p, obj) {
    this._tmpSeq = (this._tmpSeq || 0) + 1;
    const tmp = `${p}.${process.pid}-${this._tmpSeq}.tmp`;
    await fsp.writeFile(tmp, JSON.stringify(obj, null, 1));
    for (let i = 0; ; i++) {
      try { await fsp.rename(tmp, p); return; } catch (e) {
        // Windows'ta hedef dosya o an okunuyorsa yeniden adlandırma geçici olarak reddedilir (EPERM/EACCES/EBUSY)
        if (i < 12 && e && TRANSIENT.has(e.code)) { await sleep(15 * (i + 1)); continue; }
        await fsp.rm(tmp, { force: true }).catch(() => {});
        throw e;
      }
    }
  }

  async _state(id) { return this._readJson(path.join(this.dirOf(id), 'state.json')); }

  _setState(id, patch) {
    const p = path.join(this.dirOf(id), 'state.json');
    const run = async () => {
      const cur = (await this._readJson(p)) || {};
      const next = { ...cur, ...patch, id };
      for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
      await this._writeJson(p, next);
      this.emit('update', this._row(next));
      return next;
    };
    const prev = this.locks.get(id) || Promise.resolve();
    const out = prev.then(run, run);
    this.locks.set(id, out.catch(() => {}));
    return out;
  }

  _row(st) {
    return {
      id: st.id, title: st.title || '', status: st.status, label: st.label || '', jobType: st.jobType || '',
      createdAt: st.createdAt, startedAt: st.startedAt || null, finishedAt: st.finishedAt || null,
      natoms: st.natoms || 0, formula: st.formula || '', error: st.error || null, summary: st.summary || null,
      live: st.live || null, resumedFrom: st.resumedFrom || null, hash: st.hash || '', createdBy: st.createdBy || '',
      queuePos: st.status === 'queued' ? this.queue.indexOf(st.id) : -1,
      imported: st.imported || null, source: st.source || '', external: !!st.external,
    };
  }

  /** Açılışta: "sürüyor/hazırlanıyor" görünen ama bu süreçte çalışmayan işler yarıda kalmıştır. */
  async init() {
    const base = this.baseDir();
    if (this.initialized.has(base)) return;
    this.initialized.add(base);
    let names = [];
    try { names = await fsp.readdir(base); } catch { return; }
    const queued = [];
    for (const n of names) {
      if (!isValidId(n) || this.running.has(n)) continue;
      const st = await this._readJson(path.join(base, n, 'state.json'));
      if (!st) continue;
      if (st.status === 'running' || st.status === 'preparing') {
        await this._setState(n, { status: 'interrupted', finishedAt: st.finishedAt || new Date().toISOString(), live: null });
      } else if (st.status === 'queued' && !this.queue.includes(n)) {
        queued.push(st);
      }
    }
    // Bekleyen işler oluşturulma sırasıyla kuyruğa döner
    queued.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
    for (const st of queued) { this.dirs.set(st.id, path.join(base, st.id)); this.queue.push(st.id); }
    await this._writeIndex();
    this._pump();
  }

  async _newId() {
    const base = this.baseDir();
    const d = new Date();
    const day = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    let names = [];
    try { names = await fsp.readdir(base); } catch { /* yok */ }
    let n = 0;
    for (const x of names) {
      const m = /^c-(\d{8})-(\d{4})$/.exec(x);
      if (m && m[1] === day) n = Math.max(n, Number(m[2]));
    }
    for (;;) {
      n += 1;
      const id = `c-${day}-${String(n).padStart(4, '0')}`;
      try {
        await fsp.mkdir(path.join(base, id), { recursive: false });
        return id;
      } catch (e) {
        if (e.code === 'ENOENT') { await fsp.mkdir(base, { recursive: true }); n -= 1; continue; }
        if (e.code !== 'EEXIST') throw e;
      }
    }
  }

  /**
   * Yeni iş. spec: {title, molecule, steps, label?, jobType?, resumedFrom?, force?, startFrom?, hessianFrom?}
   * startFrom: orbitalleri başlangıç olarak kullanılacak bitmiş hesabın kimliği (dalga işlevi yeni klasöre kopyalanır);
   * hessianFrom: başlangıç Hessian'ı alınacak bitmiş frekans hesabı.
   * Aynı girdi daha önce gönderildiyse (bitti/sürüyor/bekliyor) force olmadan {duplicate:id} döner.
   */
  async submit(spec, { startDir = null } = {}) {
    validateJob(spec);
    if (spec.external) {
      const text = typeof spec.external.input === 'string' ? spec.external.input : '';
      if (!text.trim() || text.length > 4 * 1024 * 1024) throw Object.assign(new Error('Harici program girdisi geçersiz'), { code: 'E_INPUT' });
    }
    await this.init();
    const hash = inputHash(spec);
    if (!spec.force) {
      const dup = (await this.list()).find((r) => r.hash === hash && (ACTIVE.has(r.status) || r.status === 'done'));
      if (dup) return { duplicate: dup.id, status: dup.status };
    }
    const starts = [];
    for (const [key, [src, name, what, why]] of Object.entries(START_FILES)) {
      if (spec[key] == null) continue;
      const bad = (msg) => Object.assign(new Error(msg), { code: 'E_INPUT' });
      if (!isValidId(spec[key])) throw bad(`Başlangıç ${what} için seçilen hesap geçersiz`);
      const from = startDir ? path.join(startDir, name) : path.join(this.dirOf(spec[key]), src);
      try { await fsp.access(from); } catch { throw bad(`Başlangıç ${what} bulunamadı: kaynak hesap silinmiş ya da ${why}`); }
      starts.push([key, from, name]);
    }
    const id = await this._newId();
    const dir = path.join(this.baseDir(), id);
    this.dirs.set(id, dir);
    const res = this.resources();
    const now = new Date().toISOString();
    const job = {
      schema: 1, id, title: String(spec.title || '').slice(0, 200), createdBy: this.user(), app: this.app, createdAt: now,
      molecule: { atoms: spec.molecule.atoms, charge: Number(spec.molecule.charge || 0), mult: Number(spec.molecule.mult || 1), units: 'angstrom' },
      steps: withMlModel(spec.steps, this.mlModel()),
      resources: { threads: res.threads, memMB: res.memMB },
    };
    if (spec.resumedFrom) job.resumedFrom = spec.resumedFrom;
    for (const [key, from, name] of starts) {
      await fsp.copyFile(from, path.join(dir, name));
      job[key] = spec[key];
    }
    if (spec.external) {
      const text = spec.external.input;
      await fsp.writeFile(path.join(dir, EXT_INPUT), text.replace(/\r?\n/g, '\n'), 'utf8');
      job.external = { input: EXT_INPUT };
    }
    // Arayüzün kurulum modeli (yeniden açma ve süre tahmini için); sürücü okumaz
    if (spec.setup && typeof spec.setup === 'object') {
      try { const t = JSON.stringify(spec.setup); if (t.length <= 8000) job.setup = JSON.parse(t); } catch { /* yoksay */ }
    }
    await this._writeJson(path.join(dir, 'job.json'), job);
    const formula = formulaOf(job.molecule.atoms);
    await this._setState(id, {
      status: 'queued', title: job.title, label: String(spec.label || ''), jobType: String(spec.jobType || spec.steps.map((s) => s.type).join('+')),
      createdAt: now, natoms: job.molecule.atoms.length, formula, hash, resumedFrom: spec.resumedFrom || null, createdBy: job.createdBy,
      external: job.external ? true : undefined,
    });
    this.queue.push(id);
    this.emit('submitted', { id, title: job.title, label: spec.label || '' });
    await this._writeIndex();
    this._pump();
    return { id };
  }

  _pump() {
    if (this.closing) return; // kapanışta boşalan yere yeni iş başlatılmaz (süreci kimse durdurmazdı)
    const max = Math.max(1, Math.min(4, this.resources().jobs || 1));
    while (this.running.size < max && this.queue.length) {
      const id = this.queue.shift();
      this._ending(this._start(id), `iş başlatılamadı ${id}: `);
    }
  }

  /** Durum yazımı sürerken kapanış beklesin diye sözü izler; hatası günlüğe düşer. */
  _ending(work, label = '') {
    const p = work.catch((e) => this.emit('log', `${label}${(e && e.message) || e}`)).finally(() => this.ending.delete(p));
    this.ending.add(p);
  }

  /** Süreç başlamadan durdurulan iş: iptalse biter, uygulama kapanıyorsa kuyrukta kalır (açılışta başlar). */
  async _notStarted(rec) {
    this.running.delete(rec.id);
    if (this.closing) {
      this.queue.unshift(rec.id);
      await this._setState(rec.id, { status: 'queued', startedAt: null });
      return;
    }
    await this._setState(rec.id, { status: 'cancelled', finishedAt: new Date().toISOString() });
    await this._writeIndex();
    this.emit('finished', { id: rec.id, status: 'cancelled' });
    this._pump();
  }

  async _start(id) {
    const dir = this.dirOf(id);
    const rec = { id, dir, child: null, cancel: false, buf: '', logBytes: 0, live: null, liveTimer: null, lastFlush: 0, error: null };
    this.running.set(id, rec);
    await this._setState(id, { status: 'preparing', startedAt: new Date().toISOString() });
    const jobPath = path.join(dir, 'job.json');
    const job = await this._readJson(jobPath);
    if (rec.cancel) return this._notStarted(rec);
    rec.external = !!(job && job.external);
    if (rec.external) return this._startExternal(rec, job);
    const cmd = this.command(jobPath);
    if (!cmd) {
      this.running.delete(id);
      await this._setState(id, {
        status: 'error', finishedAt: new Date().toISOString(),
        error: { code: 'E_ENGINE', msg: 'Hesap motorları kurulu değil', hint: 'Ayarlar › Hesap motorları bölümünden kurun' },
      });
      await this._writeIndex();
      this.emit('finished', { id, status: 'error' });
      this._pump();
      return;
    }
    const [exe, args, extraEnv] = cmd;
    const res = this.resources();
    const env = { ...process.env, ...(extraEnv || {}), PYTHONUNBUFFERED: '1' };
    delete env.PYTHONPATH;
    delete env.PYTHONHOME;
    if (res.tempDir) env.PYSCF_TMPDIR = res.tempDir;
    const logPath = path.join(dir, 'log.txt');
    const progPath = path.join(dir, 'progress.jsonl');
    rec.logFd = fs.openSync(logPath, 'a');
    rec.progFd = fs.openSync(progPath, 'a');
    try { rec.logBytes = fs.fstatSync(rec.logFd).size; } catch { rec.logBytes = 0; }
    let child;
    try {
      child = this.spawnFn(exe, args, { cwd: dir, env, windowsHide: true, detached: this.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) {
      this._closeFds(rec);
      this.running.delete(id);
      await this._setState(id, { status: 'error', finishedAt: new Date().toISOString(), error: { code: 'E_ENGINE', msg: 'Hesap süreci başlatılamadı', detail: String(e.message || e) } });
      await this._writeIndex();
      this.emit('finished', { id, status: 'error' });
      this._pump();
      return;
    }
    rec.child = child;
    // Dinleyiciler await'ten önce: süreç hemen biterse ya da başlatılamazsa olay kaçmasın
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => this._onStdout(rec, chunk));
    child.stderr.on('data', (chunk) => this._onLog(rec, chunk));
    child.on('error', (e) => { rec.error = { code: 'E_ENGINE', msg: 'Hesap süreci başlatılamadı', detail: String(e.message || e) }; });
    rec.started = this._setState(id, { status: 'running', pid: child.pid }).catch(() => {});
    child.on('close', (code, signal) => this._ending(Promise.resolve(rec.started).then(() => this._onExit(rec, code, signal))));
    await rec.started;
  }

  _onStdout(rec, chunk) {
    rec.buf += chunk;
    let i;
    while ((i = rec.buf.indexOf('\n')) >= 0) {
      const line = rec.buf.slice(0, i).trim();
      rec.buf = rec.buf.slice(i + 1);
      if (!line) continue;
      let ev;
      try { ev = JSON.parse(line); } catch { this._onLog(rec, `${line}\n`); continue; }
      if (!ev || typeof ev.ev !== 'string') continue;
      try { fs.writeSync(rec.progFd, `${line}\n`); } catch { /* disk dolu: olay yine iletilir */ }
      this._live(rec, ev);
      this.emit('progress', { id: rec.id, ev });
    }
  }

  // Liste satırındaki canlı durum (adım, döngü, enerji); state.json en çok saniyede bir yazılır
  _live(rec, ev) {
    const l = rec.live || (rec.live = {});
    if (ev.ev === 'start') Object.assign(l, { step: ev.step, nsteps: ev.nsteps, type: ev.type, cycle: null, conf: null, part: null });
    else if (ev.ev === 'opt') Object.assign(l, { cycle: ev.cycle, E: ev.E, part: null });
    else if (ev.ev === 'scf') Object.assign(l, { scf: ev.iter, E: l.cycle ? l.E : ev.E });
    else if (ev.ev === 'conf') Object.assign(l, { conf: { stage: ev.stage, done: ev.done, total: ev.total }, E: ev.E ?? l.E });
    else if (PART[ev.ev]) l.part = PART[ev.ev](ev);
    else if (ev.ev === 'error') rec.error = { code: ev.code, msg: ev.msg, hint: ev.hint || null, detail: ev.detail || null };
    else if (ev.ev === 'warn') l.warnings = (l.warnings || 0) + 1;
    else if (ev.ev === 'ext') Object.assign(l, { cycle: ev.n, E: ev.E });
    if (rec.done) return;
    const now = Date.now();
    const flush = () => {
      rec.liveTimer = null;
      if (rec.done) return;
      rec.lastFlush = Date.now();
      this._setState(rec.id, { live: { ...rec.live } }).catch(() => {});
    };
    if (now - rec.lastFlush > 1000 || ev.ev === 'start') {
      if (rec.liveTimer) { clearTimeout(rec.liveTimer); rec.liveTimer = null; }
      flush();
    } else if (!rec.liveTimer) {
      // Motor uzun süre sessiz kalırsa (uzun bir SCF ya da Hessian adımı) son durum yine de yazılsın
      rec.liveTimer = setTimeout(flush, 1000 - (now - rec.lastFlush) + 20);
      if (rec.liveTimer.unref) rec.liveTimer.unref();
    }
  }

  _onLog(rec, chunk) {
    const b = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
    try {
      fs.writeSync(rec.logFd, b);
      rec.logBytes += b.length;
      if (rec.logBytes > LOG_MAX) this._trimLog(rec);
    } catch { /* yoksay */ }
  }

  _trimLog(rec) {
    const p = path.join(rec.dir, 'log.txt');
    try {
      fs.closeSync(rec.logFd);
      const size = fs.statSync(p).size;
      const fd = fs.openSync(p, 'r');
      const keep = Buffer.alloc(Math.min(LOG_KEEP, size));
      fs.readSync(fd, keep, 0, keep.length, size - keep.length);
      fs.closeSync(fd);
      fs.writeFileSync(p, Buffer.concat([Buffer.from('[… günlüğün başı kırpıldı …]\n'), keep]));
      rec.logFd = fs.openSync(p, 'a');
      rec.logBytes = fs.fstatSync(rec.logFd).size;
    } catch { /* yoksay */ }
  }

  _closeFds(rec) {
    for (const k of ['logFd', 'progFd', 'outFd']) {
      if (rec[k] != null) { try { fs.closeSync(rec[k]); } catch { /* yoksay */ } rec[k] = null; }
    }
  }

  async _onExit(rec, code, signal) {
    if (rec.external) return this._onExitExternal(rec, code, signal);
    if (rec.buf.trim()) this._onStdout(rec, '\n');
    rec.done = true;
    if (rec.liveTimer) { clearTimeout(rec.liveTimer); rec.liveTimer = null; }
    if (rec.killTimer) clearTimeout(rec.killTimer);
    this._closeFds(rec);
    this.running.delete(rec.id);
    const result = await this._readJson(path.join(rec.dir, 'result.json'));
    let status;
    let error = null;
    if (rec.cancel) {
      status = 'cancelled';
    } else if (code === 0 && result && result.ok) {
      status = 'done';
    } else {
      status = 'error';
      error = rec.error || (result && result.error) || { code: 'E_INTERNAL', msg: `Hesap süreci beklenmedik biçimde sonlandı (${signal || code})` };
    }
    await this._setState(rec.id, {
      status, finishedAt: new Date().toISOString(), error, summary: summarize(result), live: null, pid: null, exitCode: code,
      label: (summarize(result) || {}).label || undefined,
    });
    await this._writeIndex();
    this.emit('finished', { id: rec.id, status, error });
    this._pump();
  }

  /* ---------- Harici kuantum programı ----------
   * Girdi (girdi.gjf) iş klasörüne yazılır; program, Ayarlar'daki yol ve komut kalıbıyla, kabuk kullanılmadan
   * iş klasöründe çalıştırılır. Standart çıktı stdout.txt'ye, programın çıktı dosyası ve standart çıktı günlüğe
   * akar. Bitince çıktı (girdi.log, girdi.out ya da stdout.txt) ayrıştırılıp sonuç olarak yazılır; girdi.fchk
   * varsa orbitaller ondan alınır (yüzeyler için).
   */
  async _startExternal(rec, job) {
    const id = rec.id;
    const dir = rec.dir;
    const fail = async (error) => {
      this.running.delete(id);
      await this._setState(id, { status: 'error', finishedAt: new Date().toISOString(), error });
      await this._writeIndex();
      this.emit('finished', { id, status: 'error', error });
      this._pump();
    };
    const ext = this.external();
    if (!ext || !ext.path) {
      return fail({ code: 'E_EXTERNAL', msg: 'Harici kuantum programı ayarlanmamış', hint: 'Ayarlar › Hesap motorları › Harici kuantum programı bölümünden programın yolunu seçin' });
    }
    try { await fsp.access(ext.path); } catch {
      return fail({ code: 'E_EXTERNAL', msg: 'Harici kuantum programı bulunamadı', hint: 'Ayarlar\'daki program yolunu denetleyin', detail: ext.path });
    }
    if (rec.cancel) return this._notStarted(rec);
    let exe = ext.path;
    let args = splitArgs(ext.args || '{input}', (job.external && job.external.input) || EXT_INPUT);
    const opts = { cwd: dir, env: { ...process.env, ...(ext.env || {}) }, windowsHide: true, detached: this.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] };
    if (this.platform === 'win32' && /\.(bat|cmd)$/i.test(exe)) {
      // Toplu iş dosyaları yalnız komut yorumlayıcısıyla çalışır; metakarakterli kalıp reddedilir
      if ([exe, ...args].some((a) => /["&|<>^%!\r\n]/.test(a))) return fail({ code: 'E_EXTERNAL', msg: 'Komut kalıbında izin verilmeyen karakter var', hint: '& | < > ^ % ! " karakterleri kullanılamaz' });
      args = ['/d', '/s', '/c', `"${[exe, ...args].map((a) => `"${a}"`).join(' ')}"`];
      exe = process.env.ComSpec || 'cmd.exe';
      opts.windowsVerbatimArguments = true;
    }
    const logPath = path.join(dir, 'log.txt');
    rec.logFd = fs.openSync(logPath, 'a');
    rec.progFd = fs.openSync(path.join(dir, 'progress.jsonl'), 'a');
    rec.outFd = fs.openSync(path.join(dir, 'stdout.txt'), 'a');
    rec.tail = new Map(); // dosya → okunan bayt
    rec.extN = 0;
    rec.extScan = '';
    try { rec.logBytes = fs.fstatSync(rec.logFd).size; } catch { rec.logBytes = 0; }
    this._onLog(rec, `[harici program] ${path.basename(ext.path)} ${args.join(' ')}\n`);
    let child;
    try {
      child = this.spawnFn(exe, args, opts);
    } catch (e) {
      this._closeFds(rec);
      return fail({ code: 'E_EXTERNAL', msg: 'Harici program başlatılamadı', detail: String(e.message || e) });
    }
    rec.child = child;
    child.stdout.on('data', (chunk) => {
      try { fs.writeSync(rec.outFd, chunk); } catch { /* yoksay */ }
      this._extText(rec, chunk.toString('utf8'));
    });
    child.stderr.on('data', (chunk) => this._onLog(rec, chunk));
    child.on('error', (e) => { rec.error = { code: 'E_EXTERNAL', msg: 'Harici program başlatılamadı', detail: String(e.message || e) }; });
    rec.poll = setInterval(() => this._extPoll(rec), this.extPollMs);
    if (rec.poll.unref) rec.poll.unref();
    rec.started = this._setState(id, { status: 'running', pid: child.pid }).catch(() => {});
    child.on('close', (code, signal) => this._ending(Promise.resolve(rec.started).then(() => this._onExit(rec, code, signal))));
    await rec.started;
    return undefined;
  }

  /** Programın çıktı dosyasının yeni kısmı günlüğe; SCF enerjileri canlı duruma. */
  _extPoll(rec) {
    for (const name of ['girdi.log', 'girdi.out']) {
      const p = path.join(rec.dir, name);
      let size;
      try { size = fs.statSync(p).size; } catch { continue; }
      const from = rec.tail.get(name) || 0;
      if (size <= from) continue;
      const len = Math.min(size - from, 4 * 1024 * 1024);
      const buf = Buffer.alloc(len);
      try {
        const fd = fs.openSync(p, 'r');
        try { fs.readSync(fd, buf, 0, len, from); } finally { fs.closeSync(fd); }
      } catch { continue; }
      rec.tail.set(name, from + len);
      this._extText(rec, buf.toString('utf8'));
    }
  }

  _extText(rec, t) {
    this._onLog(rec, t);
    const s = rec.extScan + t;
    const re = /SCF Done:\s+E\(\S+\)\s+=\s+(-?\d+\.\d+)|FINAL SINGLE POINT ENERGY\s+(-?\d+\.\d+)/g;
    let m;
    let last = null;
    while ((m = re.exec(s)) !== null) { rec.extN += 1; last = Number(m[1] || m[2]); }
    rec.extScan = s.slice(-200);
    if (last != null) {
      const ev = { ev: 'ext', n: rec.extN, E: last };
      this._live(rec, ev);
      this.emit('progress', { id: rec.id, ev });
    }
  }

  async _onExitExternal(rec, code, signal) {
    rec.done = true;
    if (rec.poll) clearInterval(rec.poll);
    if (rec.liveTimer) { clearTimeout(rec.liveTimer); rec.liveTimer = null; }
    if (rec.killTimer) clearTimeout(rec.killTimer);
    try { this._extPoll(rec); } catch { /* yoksay */ }
    if (rec.outFd != null) { try { fs.closeSync(rec.outFd); } catch { /* yoksay */ } rec.outFd = null; }
    let status;
    let error = null;
    let result = null;
    if (rec.cancel) {
      status = 'cancelled';
    } else {
      try {
        result = await this._importExternalOutput(rec);
      } catch (e) {
        error = { code: e.code || 'E_EXTERNAL', msg: e.message || 'Harici programın çıktısı okunamadı', detail: e.detail || null };
      }
      if (result && result.ok) status = 'done';
      else {
        status = 'error';
        if (!error) {
          error = (result && result.error) || rec.error
            || { code: 'E_EXTERNAL', msg: `Harici program hatayla sonlandı (${signal || code})`, hint: 'Ayrıntı için Günlük sekmesine bakın' };
        }
      }
    }
    this._closeFds(rec);
    this.running.delete(rec.id);
    await this._setState(rec.id, {
      status, finishedAt: new Date().toISOString(), error, summary: summarize(result), live: null, pid: null, exitCode: code,
      label: (summarize(result) || {}).label || undefined,
    });
    await this._writeIndex();
    this.emit('finished', { id: rec.id, status, error });
    this._pump();
  }

  async _importExternalOutput(rec) {
    const imp = this._importer();
    let found = null;
    for (const name of EXT_OUTPUTS) {
      let text;
      try { text = await fsp.readFile(path.join(rec.dir, name), 'utf8'); } catch { continue; }
      const d = imp.detect(name, text);
      if (d && (d.kind === 'external-log' || d.kind === 'external-out')) { found = { name, text, kind: d.kind }; break; }
    }
    if (!found) throw Object.assign(new Error('Harici programın çıktısı bulunamadı ya da tanınmadı'), { code: 'E_EXTERNAL', detail: `Aranan: ${EXT_OUTPUTS.join(', ')}` });
    const job = await this._readJson(path.join(rec.dir, 'job.json'));
    const r = imp.toRecord(found.name, found.text, { kind: found.kind, title: (job && job.title) || '' });
    // Ara dosya varsa orbitaller (yüzey üretimi için) son adıma eklenir
    try {
      const ftext = await fsp.readFile(path.join(rec.dir, 'girdi.fchk'), 'utf8');
      const fr = imp.toRecord('girdi.fchk', ftext, { kind: 'external-fchk' });
      const last = r.result.steps[r.result.steps.length - 1];
      const fs0 = fr.result.steps[0];
      if (fr.files['orbitals.molden'] && last && fs0 && last.natoms === fs0.natoms) {
        r.files['orbitals.molden'] = fr.files['orbitals.molden'];
        last.orbitals_file = 'orbitals.molden';
        if (!last.orbitals && fs0.orbitals) last.orbitals = fs0.orbitals;
      }
    } catch { /* ara dosya yok */ }
    await this._writeRecordFiles(rec.dir, r);
    for (const n of r.notes || []) this._onLog(rec, `[içe aktarma] ${n}\n`);
    return r.result;
  }

  /** Kaydın sonuç, olay ve ek dosyalarını iş klasörüne yazar. */
  async _writeRecordFiles(dir, r) {
    for (const [name, text] of Object.entries(r.files || {})) {
      if (!FILE_RE.test(name) || name.startsWith('.') || RESERVED.has(name)) continue;
      await fsp.writeFile(path.join(dir, name), text, 'utf8');
    }
    if (Array.isArray(r.events) && r.events.length) {
      await fsp.appendFile(path.join(dir, 'progress.jsonl'), r.events.map((e) => JSON.stringify(e)).join('\n') + '\n', 'utf8');
    }
    await this._writeJson(path.join(dir, 'result.json'), r.result);
  }

  /**
   * Dışarıda yapılmış bir hesabın sonucunu yeni iş olarak kaydeder: {job, result, events, files, kind, source, notes}.
   * Durum doğrudan "bitti" (çıktı hatayla bitmişse "hata") olur; iş kuyruğa girmez.
   */
  async importResult(rec) {
    validateImport(rec);
    await this.init();
    const id = await this._newId();
    const dir = path.join(this.baseDir(), id);
    this.dirs.set(id, dir);
    const now = new Date().toISOString();
    const kind = String(rec.kind || (rec.result.imported && rec.result.imported.kind) || 'external').slice(0, 40);
    const source = String(rec.source || (rec.result.imported && rec.result.imported.source) || '').replace(/^.*[\\/]/, '').slice(0, 160);
    const m = rec.job.molecule;
    const job = {
      schema: 1, id, title: String(rec.job.title || source || 'İçe aktarılan hesap').slice(0, 200), createdBy: this.user(), app: this.app, createdAt: now,
      molecule: { atoms: m.atoms.map((a) => [String(a[0]), Number(a[1]), Number(a[2]), Number(a[3])]), charge: Number(m.charge || 0), mult: Number(m.mult || 1), units: 'angstrom' },
      steps: Array.isArray(rec.job.steps) && rec.job.steps.length ? rec.job.steps.slice(0, 50) : [{ type: rec.result.steps[0].type || 'sp' }],
      imported: { kind, source, at: now },
    };
    const result = { ...rec.result, imported: { ...(rec.result.imported || {}), kind, source } };
    try {
      await this._writeJson(path.join(dir, 'job.json'), job);
      await this._writeRecordFiles(dir, { result, events: rec.events || [], files: rec.files || {} });
      const notes = Array.isArray(rec.notes) ? rec.notes.map((x) => String(x).slice(0, 500)).slice(0, 50) : [];
      await fsp.writeFile(path.join(dir, 'log.txt'), [`İçe aktarıldı: ${source || '(adsız)'} · ${now}`, ...notes.map((n) => `· ${n}`)].join('\n') + '\n', 'utf8');
    } catch (e) {
      await fsp.rm(dir, { recursive: true, force: true }).catch(() => {});
      this.dirs.delete(id);
      throw e;
    }
    const sum = summarize(result);
    const ok = result.ok !== false;
    const jobType = String(rec.jobType || result.steps.map((s) => s && s.type).filter(Boolean).join('+') || 'sp').slice(0, 80);
    await this._setState(id, {
      status: ok ? 'done' : 'error', title: job.title, label: (sum && sum.label) || String(rec.label || ''), jobType,
      createdAt: now, finishedAt: now, natoms: job.molecule.atoms.length, formula: formulaOf(job.molecule.atoms), hash: inputHash(job),
      createdBy: job.createdBy, imported: kind, source, summary: sum,
      error: ok ? null : (result.error || { code: 'E_EXTERNAL', msg: 'Harici hesap hatayla sonlanmış' }),
    });
    this.emit('imported', { id, title: job.title, kind, source });
    await this._writeIndex();
    return { id };
  }

  /** Arayüzde üretilen hacim verisini (yalnız cube-*.cube) iş klasörüne yazar. */
  async writeFile(id, name, text) {
    if (typeof name !== 'string' || !CUBE_FILE_RE.test(name)) throw Object.assign(new Error('Yalnız hacim verisi dosyaları yazılabilir'), { code: 'E_INPUT' });
    if (typeof text !== 'string' || !text || text.length > 400 * 1024 * 1024) throw Object.assign(new Error('Dosya içeriği geçersiz'), { code: 'E_INPUT' });
    const dir = this.dirOf(id);
    const st = await this._readJson(path.join(dir, 'state.json'));
    if (!st) throw Object.assign(new Error('Hesap bulunamadı'), { code: 'E_INPUT' });
    if (ACTIVE.has(st.status)) throw Object.assign(new Error('Hesap sürerken dosya yazılamaz'), { code: 'E_INPUT' });
    const p = path.join(dir, name);
    const tmp = `${p}.${process.pid}.tmp`;
    await fsp.writeFile(tmp, text, 'utf8');
    await fsp.rename(tmp, p);
    return { ok: true, name };
  }

  /** İptal: bekleyen iş kuyruktan çıkar, süren işin süreç ağacı sonlandırılır. */
  async cancel(id) {
    const qi = this.queue.indexOf(id);
    if (qi >= 0) {
      this.queue.splice(qi, 1);
      await this._setState(id, { status: 'cancelled', finishedAt: new Date().toISOString() });
      await this._writeIndex();
      this.emit('finished', { id, status: 'cancelled' });
      return true;
    }
    const rec = this.running.get(id);
    if (!rec) return false;
    rec.cancel = true;
    this._kill(rec);
    return true;
  }

  _kill(rec) {
    const child = rec.child;
    if (!child || child.exitCode != null) return;
    const pid = child.pid;
    if (this.platform === 'win32') {
      try {
        const k = this.spawnFn('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
        if (k && k.on) k.on('error', () => { try { child.kill(); } catch { /* yoksay */ } });
      } catch { try { child.kill(); } catch { /* yoksay */ } }
      return;
    }
    const sig = (s) => { try { process.kill(-pid, s); } catch { try { child.kill(s); } catch { /* yoksay */ } } };
    sig('SIGTERM');
    rec.killTimer = setTimeout(() => { if (child.exitCode == null) sig('SIGKILL'); }, this.killGraceMs);
  }

  /**
   * Bitmiş bir hesabın kaydedilmiş dalga işlevinden hacim verisi (küp) üretir: sürücü --aux kipinde,
   * iş klasöründe. Aynı hesapta aynı anda tek yardımcı iş, toplamda en çok AUX_MAX. İlerleme 'aux' olayıyla.
   * Sonuç: {cubes: [{name, item, kind, label, min, max, grid, …}]}.
   */
  async runAux(id, req) {
    if (!req || typeof req !== 'object') throw Object.assign(new Error('Küp isteği eksik'), { code: 'E_INPUT' });
    const items = Array.isArray(req.items) ? req.items.map((x) => String(x).trim()).filter(Boolean) : [];
    if (!items.length || items.length > 24 || !items.every((x) => CUBE_ITEM_RE.test(x))) throw Object.assign(new Error('Geçersiz küp isteği'), { code: 'E_INPUT' });
    const grid = cubeGrid(req.grid);
    const dir = this.dirOf(id);
    // Yer, ilk beklemeden önce ayrılır: aynı hesaba gelen ikinci istek dosyaları ezmesin
    if (this.aux.has(id)) throw Object.assign(new Error('Bu hesap için yüzey üretimi zaten sürüyor'), { code: 'E_BUSY' });
    if (this.aux.size >= AUX_MAX) throw Object.assign(new Error('Aynı anda en çok iki yüzey üretimi yapılır'), { code: 'E_BUSY' });
    const rec = { child: null, cancel: false, buf: '', err: '', error: null };
    this.aux.set(id, rec);
    try {
      return await this._runAux(id, dir, items, grid, rec);
    } finally {
      if (this.aux.get(id) === rec) this.aux.delete(id);
    }
  }

  async _runAux(id, dir, items, grid, rec) {
    const st = await this._readJson(path.join(dir, 'state.json'));
    if (!st) throw Object.assign(new Error('Hesap bulunamadı'), { code: 'E_INPUT' });
    if (ACTIVE.has(st.status)) throw Object.assign(new Error('Hesap sürerken yüzey üretilemez'), { code: 'E_INPUT' });
    try { await fsp.access(path.join(dir, WFN_FILE)); } catch {
      throw Object.assign(new Error('Bu hesapta kaydedilmiş dalga işlevi yok'), { code: 'E_INPUT', hint: 'Yüzeyler HF ve DFT hesaplarından üretilir' });
    }
    if (rec.cancel) throw Object.assign(new Error('Yüzey üretimi iptal edildi'), { code: 'E_CANCEL' });
    const reqName = 'aux-cubes.json';
    const reqPath = path.join(dir, reqName);
    const resPath = path.join(dir, 'aux-cubes.result.json');
    const r = this.resources();
    await fsp.rm(resPath, { force: true });
    await fsp.writeFile(reqPath, JSON.stringify({ schema: 1, kind: 'cubes', items, grid, wavefunction: WFN_FILE, resources: { threads: r.threads, memMB: r.memMB } }), 'utf8');
    const cmd = this.command(reqPath, { aux: true });
    if (!cmd) throw Object.assign(new Error('Hesap motorları kurulu değil'), { code: 'E_ENGINE' });
    const [exe, args, extraEnv] = cmd;
    const env = { ...process.env, ...(extraEnv || {}), PYTHONUNBUFFERED: '1' };
    delete env.PYTHONPATH;
    delete env.PYTHONHOME;
    if (r.tempDir) env.PYSCF_TMPDIR = r.tempDir;
    return new Promise((resolve, reject) => {
      let child;
      try {
        child = this.spawnFn(exe, args, { cwd: dir, env, windowsHide: true, detached: this.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
      } catch (e) {
        reject(Object.assign(new Error('Yüzey süreci başlatılamadı'), { code: 'E_ENGINE', detail: String(e.message || e) }));
        return;
      }
      rec.child = child;
      if (rec.cancel) this._kill(rec);
      rec.timer = setTimeout(() => { rec.cancel = true; rec.timeout = true; this._kill(rec); }, this.auxTimeoutMs);
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', (chunk) => {
        rec.buf += chunk;
        let i;
        while ((i = rec.buf.indexOf('\n')) >= 0) {
          const line = rec.buf.slice(0, i).trim();
          rec.buf = rec.buf.slice(i + 1);
          if (!line.startsWith('{')) continue;
          let ev;
          try { ev = JSON.parse(line); } catch { continue; }
          if (!ev || typeof ev.ev !== 'string') continue;
          if (ev.ev === 'error') rec.error = ev;
          if (ev.ev === 'cube' || ev.ev === 'status' || ev.ev === 'file') this.emit('aux', { id, ev });
        }
      });
      child.stderr.setEncoding('utf8');
      child.stderr.on('data', (t) => { rec.err = (rec.err + t).slice(-8000); });
      child.on('error', (e) => { rec.error = { code: 'E_ENGINE', msg: 'Yüzey süreci başlatılamadı', detail: String(e.message || e) }; });
      child.on('close', async (code) => {
        clearTimeout(rec.timer);
        if (rec.killTimer) clearTimeout(rec.killTimer);
        if (rec.cancel) {
          reject(Object.assign(new Error(rec.timeout ? 'Yüzey üretimi zaman aşımına uğradı' : 'Yüzey üretimi iptal edildi'), { code: rec.timeout ? 'E_TIMEOUT' : 'E_CANCEL' }));
          return;
        }
        const out = await this._readJson(resPath);
        if (code === 0 && out && out.ok) { resolve({ cubes: out.cubes || [] }); return; }
        const e = rec.error || { code: 'E_INTERNAL', msg: 'Yüzey üretilemedi' };
        reject(Object.assign(new Error(e.msg || 'Yüzey üretilemedi'), { code: e.code || 'E_INTERNAL', hint: e.hint, detail: rec.err.slice(-1500) }));
      });
    });
  }

  cancelAux(id) {
    const rec = this.aux.get(id);
    if (!rec) return false;
    rec.cancel = true;
    if (rec.child) this._kill(rec);
    return true;
  }

  /** Uygulama kapanırken: bekleyenleri bırak (açılışta kuyruğa döner), sürenleri iptal et. */
  async shutdown({ waitMs = 6000 } = {}) {
    this.closing = true;
    const recs = [...this.running.values()];
    for (const a of this.aux.values()) { a.cancel = true; if (a.child) this._kill(a); }
    for (const r of recs) { r.cancel = true; this._kill(r); }
    const t0 = Date.now();
    // Süreç durduktan sonra işin son durumu diske yazılana kadar da beklenir
    while ((this.running.size || this.ending.size) && Date.now() - t0 < waitMs) await sleep(25);
    return recs.length;
  }

  /** Pencere yeniden açıldı (Mac'te uygulama kapanmaz): bekleyen işler sürer. */
  reopen() {
    if (!this.closing) return;
    this.closing = false;
    this._pump();
  }

  runningCount() { return this.running.size; }

  /** Motoru kullanan bir süreç var mı (hesap ya da yüzey üretimi). */
  active() { return this.running.size > 0 || this.aux.size > 0; }

  /** Sıra değiştirme: dir = -1 (öne) | 1 (geriye). */
  async move(id, dir) {
    const i = this.queue.indexOf(id);
    if (i < 0) return false;
    const j = Math.max(0, Math.min(this.queue.length - 1, i + (dir < 0 ? -1 : 1)));
    if (i === j) return false;
    this.queue.splice(i, 1);
    this.queue.splice(j, 0, id);
    for (const qid of this.queue) {
      const st = await this._state(qid);
      if (st) this.emit('update', this._row(st));
    }
    return true;
  }

  async list() {
    await this.init();
    const base = this.baseDir();
    let names = [];
    try { names = await fsp.readdir(base); } catch { /* yok */ }
    const ids = new Set(names.filter(isValidId));
    for (const id of this.running.keys()) ids.add(id);
    const rows = [];
    for (const id of ids) {
      const st = await this._readJson(path.join(this.dirOf(id), 'state.json'));
      if (st && STATES.includes(st.status)) rows.push(this._row({ ...st, id }));
    }
    rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return rows;
  }

  /** index.json yazımları sıraya girer: her yazım öncekinin bitmesini bekler ve o anki durumları okur
   *  (eşzamanlı iki yazımdan eskisinin yenisinin üstüne yazması böylece önlenir). */
  _writeIndex() {
    const run = () => this._writeIndexNow();
    this._indexChain = (this._indexChain || Promise.resolve()).then(run, run);
    return this._indexChain;
  }

  async _writeIndexNow() {
    try {
      const base = this.baseDir();
      await fsp.mkdir(base, { recursive: true });
      const rows = [];
      for (const n of await fsp.readdir(base)) {
        if (!isValidId(n)) continue;
        const st = await this._readJson(path.join(base, n, 'state.json'));
        if (st) rows.push(this._row({ ...st, id: n }));
      }
      await this._writeJson(path.join(base, 'index.json'), { version: 1, updated: new Date().toISOString(), jobs: rows });
    } catch { /* önbellek; yazılamazsa sorun değil */ }
  }

  /** Bir işin tamamı: durum, iş tanımı, sonuç ve ilerleme olayları (en çok maxEvents, sondan). */
  async get(id, { maxEvents = 5000 } = {}) {
    const dir = this.dirOf(id);
    const st = await this._readJson(path.join(dir, 'state.json'));
    if (!st) return null;
    const job = await this._readJson(path.join(dir, 'job.json'));
    const result = await this._readJson(path.join(dir, 'result.json'));
    let events = [];
    try {
      const txt = await fsp.readFile(path.join(dir, 'progress.jsonl'), 'utf8');
      const lines = txt.split('\n').filter(Boolean);
      for (const ln of lines.slice(-maxEvents)) { try { events.push(JSON.parse(ln)); } catch { /* yarım satır */ } }
    } catch { events = []; }
    let files = [];
    try { files = (await fsp.readdir(dir)).filter((n) => !n.endsWith('.tmp') && !n.startsWith('.')); } catch { /* yok */ }
    return { state: this._row({ ...st, id }), job, result, events, files, dir };
  }

  /** İş klasöründen dosya okur (yalnızca düz ad, alt klasör ve '..' yok). */
  async readFile(id, name, { maxBytes = 20 * 1024 * 1024, encoding = 'utf8' } = {}) {
    if (typeof name !== 'string' || !/^[\w.-]{1,120}$/.test(name) || name.startsWith('.')) throw Object.assign(new Error('Geçersiz dosya adı'), { code: 'E_INPUT' });
    const p = path.join(this.dirOf(id), name);
    const st = await fsp.stat(p);
    maxBytes = Math.min(Math.max(1, Number(maxBytes) || 0), 512 * 1024 * 1024); // arayüzden gelen sınır en çok 512 MB
    if (st.size > maxBytes) {
      if (name === 'log.txt') { // günlükte son kısım yeterli
        const fd = await fsp.open(p, 'r');
        try {
          const buf = Buffer.alloc(maxBytes);
          await fd.read(buf, 0, maxBytes, st.size - maxBytes);
          return encoding === 'base64' ? buf.toString('base64') : buf.toString('utf8');
        } finally { await fd.close(); }
      }
      throw Object.assign(new Error('Dosya çok büyük'), { code: 'E_SIZE' });
    }
    return fsp.readFile(p, encoding === 'base64' ? 'base64' : 'utf8');
  }

  async delete(id) {
    if (this.running.has(id) || this.queue.includes(id)) {
      await this.cancel(id);
      const t0 = Date.now();
      while (this.running.has(id) && Date.now() - t0 < 8000) await new Promise((r) => setTimeout(r, 50));
    }
    if (this.cancelAux(id)) {
      const t0 = Date.now();
      while (this.aux.has(id) && Date.now() - t0 < 8000) await new Promise((r) => setTimeout(r, 50));
    }
    const dir = this.dirOf(id);
    await fsp.rm(dir, { recursive: true, force: true });
    this.dirs.delete(id);
    this.emit('removed', { id });
    await this._writeIndex();
    return true;
  }

  /** Son geometriden sürdürme: aynı adımlarla yeni iş (iyileştirmede son kare, diğerlerinde başlangıç). */
  async resume(id) {
    const g = await this.get(id);
    if (!g || !g.job) throw Object.assign(new Error('Hesap bulunamadı'), { code: 'E_INPUT' });
    if (ACTIVE.has(g.state.status)) throw Object.assign(new Error('Hesap zaten sürüyor'), { code: 'E_INPUT' });
    if (g.job.imported) throw Object.assign(new Error('İçe aktarılan hesap sürdürülemez'), { code: 'E_INPUT' });
    if (g.job.external) {
      // Harici program: aynı girdiyle yeniden çalıştırılır
      const input = await fsp.readFile(path.join(g.dir, g.job.external.input || EXT_INPUT), 'utf8');
      return this.submit({ title: g.job.title.replace(/ \(yeniden\)$/, '') + ' (yeniden)', molecule: g.job.molecule, steps: g.job.steps, label: g.state.label, jobType: g.state.jobType, external: { input }, resumedFrom: id, force: true });
    }
    let atoms = null;
    const steps = (g.result && g.result.steps) || [];
    const lastStep = steps[steps.length - 1];
    if (lastStep && Array.isArray(lastStep.atoms) && lastStep.atoms.length === g.job.molecule.atoms.length) atoms = lastStep.atoms;
    if (!atoms) {
      for (let i = g.events.length - 1; i >= 0; i--) {
        const ev = g.events[i];
        if (ev.ev === 'opt' && Array.isArray(ev.xyz) && ev.xyz.length === g.job.molecule.atoms.length) {
          atoms = g.job.molecule.atoms.map((a, k) => [a[0], ...ev.xyz[k]]);
          break;
        }
      }
    }
    // Tamamlanmış adımları atla: kalan adımlar son geometriden sürer
    const done = steps.filter((s) => s.ok).length;
    const rest = g.job.steps.slice(done);
    const remaining = rest.length ? rest : g.job.steps;
    if (remaining[0] && remaining[0].level === '@prev') {
      const prev = g.job.steps.slice(0, done).reverse().find((s) => s.level && s.level !== '@prev');
      remaining[0] = { ...remaining[0], level: prev ? prev.level : remaining[0].level };
    }
    return this.submit({
      title: g.job.title.replace(/ \(sürdürme\)$/, '') + ' (sürdürme)',
      molecule: { ...g.job.molecule, atoms: atoms || g.job.molecule.atoms },
      steps: remaining,
      label: g.state.label,
      jobType: g.state.jobType,
      setup: g.job.setup,
      resumedFrom: id,
      force: true,
      ...Object.fromEntries(Object.keys(START_FILES).filter((k) => g.job[k]).map((k) => [k, g.job[k]])),
    }, { startDir: g.dir });
  }
}

module.exports = { JobQueue, inputHash, summarize, validateJob, validateImport, splitArgs, formulaOf, isValidId, withMlModel, STATES };
