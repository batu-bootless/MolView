"""Birbirinden bağımsız hesapların (yer değiştirmiş geometriler, bant görüntüleri, konformerler) ayrı süreçlere dağıtılması.

Tek bir hesap çok çekirdeği tam kullanamaz (küçük moleküllerde 4 çekirdekte yaklaşık 2,3 kat hızlanır); aynı sayıda
çekirdeğe ayrı ayrı hesaplar dağıtılınca kazanç çekirdek sayısına yaklaşır. İşçi süreç, sürücünün kendisidir
(run.py --worker): satır başına bir JSON komutu okur, bir JSON sonuç yazar. Üst süreç kapanırsa (iptal) işçiler de
kapanır. Havuz kurulamazsa ya da bir işçi düşerse çağıran, hesabı kendi sürecinde sürdürür.
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time

import numpy as np

from . import progress
from .errors import QMError

MIN_GAIN_S = 12.0       # sırayla kalan süre bundan kısaysa havuz kurulmaz (işçi açılışı birkaç saniye sürer)
RUN = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'run.py')


class Broken(Exception):
    """İşçi süreç açılamadı ya da düştü."""


class _Worker:
    def __init__(self, ctx, k, threads, mem_mb, spec):
        self.dir = ctx.path(f'pool.tmp/{k}')
        os.makedirs(self.dir, exist_ok=True)
        env = dict(os.environ, OMP_NUM_THREADS=str(threads), PYSCF_MAX_MEMORY=str(mem_mb))
        # Kapatılan işçinin geçici dosyaları iş klasöründe kalmasın
        base = env.get('PYSCF_TMPDIR')
        self.tmp = tempfile.mkdtemp(prefix='molview-', dir=base) if base and os.path.isdir(base) and base != ctx.workdir else self.dir
        env['PYSCF_TMPDIR'] = self.tmp
        for v in ('OPENBLAS_NUM_THREADS', 'MKL_NUM_THREADS', 'VECLIB_MAXIMUM_THREADS'):
            env[v] = '1'
        kw = {'creationflags': subprocess.CREATE_NO_WINDOW} if os.name == 'nt' else {}
        try:
            self.p = subprocess.Popen([sys.executable, '-I', '-X', 'utf8', '-W', 'ignore', RUN, '--worker'], env=env, cwd=self.dir,
                                      stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, **kw)
            self._send(dict(spec, dir=self.dir, resources={'threads': threads, 'memMB': mem_mb}))
        except OSError as e:
            raise Broken(str(e)) from e

    def _send(self, msg):
        self.p.stdin.write((json.dumps(progress._clean(msg)) + '\n').encode('utf-8'))  # noqa: SLF001
        self.p.stdin.flush()

    def call(self, msg):
        try:
            self._send(msg)
            line = self.p.stdout.readline()
        except (OSError, ValueError) as e:
            raise Broken(str(e)) from e
        if not line:
            raise Broken('işçi süreç kapandı')
        r = json.loads(line.decode('utf-8'))
        if not r.get('ok'):
            raise QMError(r.get('code') or 'E_INTERNAL', r.get('msg'), hint=r.get('hint'), detail=r.get('detail'))
        return r

    def close(self):
        for f in (lambda: self.p.stdin.close(), lambda: self.p.kill(), lambda: self.p.wait(10), lambda: self.p.stdout.close()):
            try:
                f()
            except (OSError, ValueError, subprocess.TimeoutExpired):
                pass
        if self.tmp != self.dir:
            shutil.rmtree(self.tmp, ignore_errors=True)


class Pool:
    """n işçi; map() öğeleri boşalan işçiye verir, sticky ile her öğe hep aynı işçide kalır (başlangıç yoğunluğu için)."""

    def __init__(self, ctx, n, spec=None):
        self.ctx, self.workers = ctx, []
        t, extra = divmod(ctx.threads, n)
        try:
            for k in range(n):
                self.workers.append(_Worker(ctx, k, max(1, t + (1 if k < extra else 0)), int(ctx.mem_mb / n), spec or {}))
        except Broken:
            self.close()
            raise

    def map(self, items, on_done=None, sticky=False):
        """Her komut için yanıt ya da QMError (öğe sırasıyla). İşçi düşerse Broken yükselir."""
        out, lock, it, stop = [None] * len(items), threading.Lock(), iter(range(len(items))), []

        def run(w, own):
            while not stop:
                with lock:
                    k = next(own, None)
                if k is None:
                    return
                try:
                    r = self.workers[w].call(items[k])
                except QMError as e:
                    r = e
                except Broken as e:
                    stop.append(e)
                    return
                with lock:
                    out[k] = r
                    if on_done:
                        on_done(k, r)
        n = len(self.workers)
        ts = [threading.Thread(target=run, args=(w, iter(range(w, len(items), n)) if sticky else it), daemon=True) for w in range(n)]
        for t in ts:
            t.start()
        for t in ts:
            while t.is_alive():
                t.join(0.5)             # kısa bekleme: iptal işareti (SIGINT) ana iş parçacığına ulaşabilsin
        if stop:
            raise stop[0]
        return out

    def close(self):
        for w in self.workers:
            w.close()
        self.workers = []
        shutil.rmtree(self.ctx.path('pool.tmp'), ignore_errors=True)


def memory_mb(mol, level, heavy=False):
    """Bir işçinin gereksindiği bellek (MB): temel set sayısının küpüyle büyüyen üç merkezli tensör baskındır."""
    from .level import BASIS_SET, scf_xc
    o = level.get('oniom')
    if o:                                                              # katmanlı işte motorların hepsi aynı işçide durur
        mid = memory_mb(mol, dict(o['mid_level'], symbols=_layer(mol, o['high'] + o['mid']))) if o.get('mid') else 0.0
        return memory_mb(mol, {**{k: v for k, v in level.items() if k != 'oniom'}, 'symbols': _layer(mol, o['high'])}, heavy) + mid + memory_mb(mol, o['low_level'])
    if level['method'] not in BASIS_SET:
        return 300.0
    n = basis_size(mol, level)
    x = 2.0 if any(s in str(level.get('xc') or '') for s in ('wb97', 'cam', 'lc-')) else 1.0
    return 450.0 + 30e-6 * n ** 3 * x * (2.5 if heavy or scf_xc(level) is None else 1.0)


def _layer(mol, atoms):
    """Katmanın öğeleri (1'den numaralı atomlar), kesilen her bağ için bir hidrojenle."""
    from .engines.oniom_eng import cut_bonds
    inside = sorted({i - 1 for i in atoms})
    return [mol.symbols[i] for i in inside] + ['H'] * len(cut_bonds(mol, inside))


def basis_size(mol, level):
    """Temel fonksiyon sayısı; katmanlı işte yüksek katmanınki."""
    from pyscf import gto

    from . import basis as basis_mod
    symbols = level.get('symbols') or (_layer(mol, level['oniom']['high']) if level.get('oniom') else mol.symbols)
    basis, ecp = basis_mod.resolve(symbols, level['basis'], level.get('ecp'), level.get('basis_text'))
    m = gto.M(atom=[[s, (0.0, 0.0, 3.0 * i)] for i, s in enumerate(symbols)], basis=basis, ecp=ecp or {}, spin=None, verbose=0)
    return m.nao_nr()


def size(ctx, mol, level, count, heavy=False):
    """İşçi sayısı: çekirdek, iş ve bellek sınırlarının en küçüğü."""
    if count < 2 or ctx.threads < 2 or os.environ.get('MOLVIEW_NO_POOL'):
        return 1
    return max(1, min(ctx.threads, count, int(0.9 * ctx.mem_mb / memory_mb(mol, level, heavy))))


def describe(engine):
    """Motoru işçide yeniden kuracak tanım; kurulamayacak motorlarda (sarmalayıcı, parça) None."""
    if hasattr(engine, 'describe'):
        return engine.describe()
    if not getattr(engine, 'portable', False) or getattr(engine, 'ghosts', None):
        return None
    level = dict(engine.level)
    if getattr(engine, 'ref', None) and level.get('ref') is not None:
        level['ref'] = engine.ref
    return {'level': level, 'solvent': engine.solvent, 'options': {k: v for k, v in engine.options.items() if k not in ('properties', 'cubes')},
            'molecule': molecule(engine.mol)}


def molecule(mol, x=None):
    x = mol.coords if x is None else x
    return {'atoms': [[s, *map(float, c)] for s, c in zip(mol.symbols, x)], 'charge': mol.charge, 'mult': mol.mult}


def open_for(engine, count, per_item_s, heavy=False):
    """count bağımsız enerji/gradyan için havuz; kazanç yoksa ya da kurulamıyorsa None."""
    if count < 2 or count * per_item_s < MIN_GAIN_S:
        return None
    spec = describe(engine)
    if spec is None:
        return None
    n = size(engine.ctx, engine.mol, engine.level, count, heavy)
    if n < 2:
        return None
    chk = engine.ctx.path(engine.options.get('chk_name') or 'chk.h5')
    if getattr(engine, 'mf', None) is not None and os.path.isfile(chk):
        os.makedirs(engine.ctx.path('pool.tmp'), exist_ok=True)
        spec['chk'] = engine.ctx.path('pool.tmp/baslangic.h5')
        shutil.copyfile(chk, spec['chk'])
    try:
        return Pool(engine.ctx, n, spec)
    except Broken:
        return None


def fan(ctx, mol, level, cmds, local, on_done=None, heavy=False, big=100):
    """Bağımsız alt hesaplar (konformer iyileştirme, frekans, spektrum). Dönen: komut başına sonuç sözlüğü ya da QMError.

    local(k): aynı hesabın bu süreçte yapılışı. big temel fonksiyondan küçük işlerde ilk hesap ölçü alınır:
    kalanı kısa sürecekse havuz kurulmaz."""
    from .level import BASIS_SET
    out = [None] * len(cmds)

    def one(k):
        try:
            out[k] = local(k)
        except QMError as e:
            out[k] = e
        if on_done:
            on_done(k, out[k])
    first = 0
    if len(cmds) > 1 and not (level['method'] in BASIS_SET and basis_size(mol, level) >= big):
        t = time.time()
        one(0)
        first = 1 if (len(cmds) - 1) * (time.time() - t) >= MIN_GAIN_S else len(cmds)
    n = size(ctx, mol, level, len(cmds) - first, heavy) if len(cmds) - first > 1 else 1
    if n > 1:
        def done(k, r):
            out[first + k] = r
            if on_done:
                on_done(first + k, r)
        pool = None
        try:
            pool = Pool(ctx, n)
            pool.map(cmds[first:], done)
        except Broken:
            pass
        finally:
            if pool is not None:
                pool.close()
    for k in range(len(cmds)):
        if out[k] is None:
            one(k)
    return out


def gradients(engine, points, dipole=False, on_done=None, grad=True):
    """[(E, gradyan (grad=False: None), dipol ya da None)] — ilk nokta ölçü alınır, kalanı kazançlıysa havuza dağıtılır."""
    out = [None] * len(points)

    def one(k):
        e, g = engine.energy_gradient(points[k], need_grad=grad)
        mu = engine.dipole_au() if dipole else None
        out[k] = (float(e), None if g is None else np.asarray(g, dtype=float).reshape(-1, 3), None if mu is None else np.asarray(mu, dtype=float))
        if on_done:
            on_done()
    t = time.time()
    for k in range(min(2, len(points))):
        t = time.time()
        one(k)
    t = time.time() - t
    pool = open_for(engine, len(points) - 2, t)
    if pool is not None:
        def done(k, r):
            if isinstance(r, QMError):
                return
            out[k + 2] = (r['E'], None if r['g'] is None else np.array(r['g'], dtype=float), None if r.get('mu') is None else np.array(r['mu'], dtype=float))
            if on_done:
                on_done()
        try:
            pool.map([{'cmd': 'grad', 'x': np.asarray(p).tolist(), 'mu': dipole, 'grad': grad} for p in points[2:]], done)
        except Broken:
            pass
        finally:
            pool.close()
    for k in range(len(points)):            # havuz yoksa hepsi, işçi düştüyse eksik kalanlar
        if out[k] is None:
            one(k)
    return out


# ---------------------------------------------------------------- işçi süreç

def _own_stdin():
    """Komut borusunu 0 numaralı tanıtıcıdan ayırır; 0'a boş aygıt bağlanır. Dönen: borudan okuyan akış.

    Dinleyici iş parçacığı boruda sürekli bekler. Windows'ta bekleyen okuma tutamacı kilitler: sonradan yüklenen Fortran
    kitaplıkları (D3, GFN) açılışta standart girdiyi sorgulayınca okuma bitene, yani sonsuza dek beklerdi."""
    own = os.fdopen(os.dup(0), 'rb')
    nul = os.open(os.devnull, os.O_RDONLY)
    os.dup2(nul, 0)
    os.close(nul)
    return own


def _listen(q, src):
    for line in src:
        q.put(json.loads(line.decode('utf-8')))
    os._exit(0)                             # üst süreç kapandı: hesap yarıda da olsa çık


def worker_main():
    import queue

    from .geom import Molecule
    from .job import Context, _apply_resources, _load_tasks
    out = progress.redirect_stdout()
    q = queue.Queue()
    threading.Thread(target=_listen, args=(q, _own_stdin()), daemon=True).start()
    init = q.get()
    ctx = Context(init['dir'], {'resources': init['resources']})
    _apply_resources(ctx)
    engs = {}

    def engine(tag):
        from . import engines
        if tag not in engs:
            if init.get('chk'):
                ctx.prev_chk, ctx.prev_level_same = init['chk'], True
            level = dict(init['level'], guess='auto') if init.get('chk') else init['level']
            opts = dict(init.get('options') or {}, properties=[], cubes=None, chk_name=f'chk{len(engs)}.h5')
            engs[tag] = engines.make(ctx, level, Molecule.from_job(init['molecule']), init.get('solvent'), opts)
            if init.get('state'):
                from .tasks.td import StateEngine
                engs[tag] = StateEngine.restore(engs[tag], init['state'])
        return engs[tag]

    def run(m):
        if m['cmd'] == 'grad':
            eng = engine(m.get('tag'))
            e, g = eng.energy_gradient(np.array(m['x'], dtype=float), need_grad=m.get('grad', True))
            mu = eng.dipole_au() if m.get('mu') else None
            if m.get('tag') is not None and hasattr(eng, 'slim'):
                eng.slim()
            return {'E': float(e), 'g': None if g is None else np.asarray(g).reshape(-1, 3).tolist(), 'mu': None if mu is None else np.asarray(mu).tolist()}
        if m['cmd'] == 'scatter':
            eng = engine(None)
            eng.energy_gradient(np.array(m['x'], dtype=float), need_grad=False)
            return {'t': eng.scattering_au(m['omega'], m['optical'], m['origin']).tolist()}
        if m['cmd'] == 'hess':
            from .tasks.vpt2 import hessian_at
            h, apt, da = hessian_at(engine(None), np.array(m['x'], dtype=float), m['analytic'], m.get('raman'))
            return {'h': h.tolist(), 'apt': None if apt is None else apt.tolist(), 'da': None if da is None else da.tolist()}
        if m['cmd'] == 'opt':
            from . import engines, optimizer
            mol = Molecule.from_job(m['molecule'])
            eng = engines.make(ctx, m['level'], mol, m.get('solvent'), dict(m.get('options') or {}, properties=[], cubes=None))
            try:
                if m['conv'] is None:
                    return {'E': float(eng.energy_gradient(mol.coords, need_grad=False)[0]), 'x': mol.coords, 'conv': True}
                ok, x, _, en = optimizer.run_smart(eng, ctx, mol, m['conv'], m['maxcycles'], emit=False, preopt=bool(m.get('preopt')))
                return {'E': float(en[-1]), 'x': np.asarray(x).tolist(), 'conv': bool(ok)}
            finally:
                eng.close()
        if m['cmd'] == 'task':
            from .job import TASKS
            if not TASKS:
                _load_tasks()
            sub = Context(os.path.join(init['dir'], 'gorev'), {'resources': init['resources']})
            os.makedirs(sub.workdir, exist_ok=True)
            try:
                return {'res': TASKS[m['name']](sub, {'type': m['name'], 'level': m['level'], 'solvent': m.get('solvent'), 'options': m['options']},
                                                Molecule.from_job(m['molecule']))[0]}
            finally:
                shutil.rmtree(sub.workdir, ignore_errors=True)
        raise QMError('E_INPUT', 'Bilinmeyen işçi komutu')

    with progress.muted():
        while True:
            try:
                r = dict(run(q.get()), ok=True)
            except QMError as e:
                d = e.to_dict()
                r = {'ok': False, **{k: d.get(k) for k in ('code', 'msg', 'hint', 'detail')}}
            except MemoryError:
                r = {'ok': False, 'code': 'E_MEM'}
            except Exception:  # noqa: BLE001 — üst süreç hatayı kendi olayı olarak bildirir
                import traceback
                r = {'ok': False, 'code': 'E_INTERNAL', 'detail': traceback.format_exc()}
            out.write(json.dumps(progress._clean(r)) + '\n')  # noqa: SLF001
            out.flush()
