"""Geometri iyileştirme: iç koordinatlı iyileştirici + bizim motor sarmalayıcımız.

Her enerji/gradyan hesabında 'opt' olayı yayınlanır (enerji, değişim, gradyan ve yer değiştirme
ölçütleri, yakınsama bayrakları, geometri) ve kare traj.xyz'e eklenir. Ölçütler yaygın kuantum
programlarındaki gevşek / varsayılan / sıkı / çok sıkı kümelerin karşılığıdır.
"""
import os
import shutil

import numpy as np

from . import progress
from .errors import QMError
from .level import OPT_CONV
from .constraints import kabsch
from .units import AU2CM, BOHR_ANG

# [enerji Eh, rms gradyan Eh/Bohr, en büyük gradyan, rms yer değiştirme Å, en büyük yer değiştirme Å]
CRITERIA = {
    'loose': (1e-6, 1.7e-3, 2.5e-3, 6.7e-3, 1e-2),
    'normal': (1e-6, 3e-4, 4.5e-4, 1.2e-3, 1.8e-3),
    'tight': (1e-6, 1e-5, 1.5e-5, 4e-5, 6e-5),
    'verytight': (1e-6, 1e-6, 2e-6, 4e-6, 6e-6),
}


def _patch_units():
    # İyileştiricinin Bohr sabitini sürücünün CODATA 2018 değerine eşitle (birim tutarlılığı)
    from geometric import engine, internal, molecule, nifty, optimize
    internal.ang2bohr = optimize.ang2bohr = nifty.ang2bohr = 1.0 / BOHR_ANG
    engine.bohr2ang = internal.bohr2ang = molecule.bohr2ang = nifty.bohr2ang = optimize.bohr2ang = BOHR_ANG


def _metrics(g, x, xprev):
    """Atom başına gradyan normlarının rms/en büyüğü ve hizalanmış yer değiştirme (Å)."""
    gn = np.sqrt((g * g).sum(1))
    out = {'grms': float(np.sqrt((gn * gn).mean())), 'gmax': float(gn.max())}
    if xprev is not None:
        from geometric.step import calc_drms_dmax
        drms, dmax = calc_drms_dmax(x.ravel() / BOHR_ANG, xprev.ravel() / BOHR_ANG)
        out.update(drms=float(drms), dmax=float(dmax))
    return out


class Trajectory:
    def __init__(self, ctx, mol, name='traj.xyz'):
        self.path = ctx.path(name)
        self.mol = mol
        self.name = name
        self.frames = 0
        open(self.path, 'w', encoding='utf-8').close()

    def add(self, coords, comment):
        with open(self.path, 'a', encoding='utf-8') as f:
            f.write(self.mol.with_coords(coords).xyz(comment))
        self.frames += 1


class _Stop(Exception):
    """run_internal(stop=…) iyileştirmeyi bıraktı."""


def run_internal(engine, ctx, mol, conv='normal', maxcycles=200, constraints=None, transition=False,
                 hessian=None, traj=None, irc=False, irc_direction='both', irc_step=None, out=None, emit=True, known=None,
                 trust=None, stop=None, state=None, expand=None):
    """İç koordinatlı iyileştirici. Dönüş: (converged, son koordinatlar Å, döngü sayısı, enerjiler).

    hessian: None | 'first' | 'each' | (3N×3N dizi, Eh/Bohr²) — dizi verilirse dosyaya yazılıp okunur.
    irc=True: tepkime yolu (iki yön); out sözlüğüne 'path' (Å kareleri) ve 'path_E' (Eh) yazılır.
    emit=False: 'opt' olayları yayınlanmaz (tarama gibi üst görevler kendi olaylarını yayınlar).
    known: önceden hesaplanmış [(koordinat Å, enerji, gradyan)]; ilk adımlar olarak kaydedilir, aynı geometri yeniden
    hesaplanmaz. trust: (ilk, en büyük) güven yarıçapı, Å. stop(döngü rms gradyanları) True dönerse iyileştirme bırakılır.
    state: aynı iyileştirmeyi sürdüren önceki çağrının sözlüğü (döngü sayısı ve kayıtlar oradan devam eder).
    expand: iyileştirilen bölgenin koordinatlarından bütün molekülünkini veren işlev (olay ve kareler için)."""
    import geometric
    import geometric.molecule
    from geometric.errors import GeomOptNotConvergedError

    _patch_units()
    thr = CRITERIA[conv]
    fresh = state is None or not state
    state = {} if state is None else state
    if fresh:
        state.update(cycle=0, e_prev=None, x_prev=None, energies=[], last_x=None)
    rms = []

    def record(x, e, g):
        state['cycle'] += 1
        met = _metrics(g, x, state['x_prev'])
        de = None if state['e_prev'] is None else e - state['e_prev']
        flags = {
            'energy': de is not None and abs(de) < thr[0],
            'grms': met['grms'] < thr[1], 'gmax': met['gmax'] < thr[2],
            'drms': 'drms' in met and met['drms'] < thr[3], 'dmax': 'dmax' in met and met['dmax'] < thr[4],
        }
        state['flags'] = flags
        whole = expand(x) if expand else x
        if emit:
            progress.emit('opt', cycle=state['cycle'], E=e, dE=de, converged=flags, xyz=whole.round(6).tolist(), **met)
        if traj:
            traj.add(whole, f"cycle {state['cycle']} E={e:.10f}")
        state['e_prev'], state['x_prev'], state['last_x'] = e, x, x
        state['energies'].append(e)
        state['last'] = (x, e, g)
        rms.append(met['grms'])

    known = list(known or [])
    for p in known if fresh else ():
        record(*p)

    class _Engine(geometric.engine.Engine):
        def calc_new(self, coords, dirname):  # noqa: ARG002 — dizin kullanılmıyor
            x = np.asarray(coords, dtype=float).reshape(-1, 3) * BOHR_ANG
            while known:
                xk, e, g = known.pop()
                if np.abs(xk - x).max() < 1e-7:
                    known.clear()
                    return {'energy': e, 'gradient': np.asarray(g).ravel()}
            e, g = engine.energy_gradient(x)
            record(x, e, g)
            if stop and stop(rms):
                raise _Stop
            return {'energy': e, 'gradient': np.asarray(g).ravel()}

    gm = geometric.molecule.Molecule()
    gm.elem = list(mol.symbols)
    gm.xyzs = [np.asarray(mol.coords, dtype=float)]
    if irc:
        gm.build_topology()  # IRC kurulumu parça (molekül) sayısını bağlantılardan okur
    eng = _Engine(gm)

    tmp = ctx.path('opt.tmp')
    shutil.rmtree(tmp, ignore_errors=True)
    os.makedirs(tmp, exist_ok=True)
    cfg = os.path.join(os.path.dirname(geometric.__file__), 'config', 'logConsole.ini')
    kw = dict(customengine=eng, input=os.path.join(tmp, 'opt'), maxiter=int(maxcycles),
              convergence_set=OPT_CONV[conv], logIni=cfg, transition=bool(transition))
    if irc:
        kw.update(irc=True, irc_direction=irc_direction)
        if irc_step:
            kw['trust'] = float(irc_step)
    if trust:
        kw['trust'], kw['tmax'] = trust
    if constraints:
        cpath = os.path.join(tmp, 'constraints.txt')
        with open(cpath, 'w', encoding='utf-8') as f:
            f.write(constraints)
        kw['constraints'] = cpath
    if isinstance(hessian, np.ndarray):
        hpath = os.path.join(tmp, 'hessian.txt')
        np.savetxt(hpath, hessian)
        kw['hessian'] = 'file:' + hpath
    elif hessian:
        kw['hessian'] = hessian
    converged = True
    try:
        res = geometric.optimize.run_optimizer(**kw)
        final = np.asarray(res.xyzs[-1], dtype=float)
        if out is not None:
            out['path'] = [np.asarray(xx, dtype=float) for xx in res.xyzs]
            out['path_E'] = [float(e) for e in getattr(res, 'qm_energies', [])]
    except (GeomOptNotConvergedError, _Stop):
        converged = False
        final = state['last_x']
    except QMError:
        raise
    except Exception as e:  # noqa: BLE001 — iyileştiricinin kendi hataları
        if state['last_x'] is None:
            raise QMError('E_OPT', 'İyileştirme başlatılamadı', detail=e) from e
        converged = False
        final = state['last_x']
        progress.emit('warn', code='W_OPT_ABORT', msg='İyileştirici erken durdu; son geometri korundu', detail=str(e)[:300])
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    if final is None:
        raise QMError('E_OPT', 'İyileştirme hiçbir adım üretmedi')
    return converged, np.asarray(final), state['cycle'], state['energies']


TS_TRUST = (0.05, 0.15)     # Å: ikinci türevler gerçek olduğundan geçiş durumu adımları varsayılandan (0,01–0,03) uzundur
TS_ROUNDS = 8


def run_ts(engine, ctx, mol, conv, maxcycles, hessian, renew, constraints=None, traj=None, every=None, transition=True):
    """Geçiş durumu araması. Güncellenen Hessian bozulup arama yerinde saymaya başlarsa (son 4 döngüde rms gradyan
    öncekilerin en iyisinin %70'ine inmediyse) ikinci türevler o geometride yeniden hesaplanır: renew(koordinat) → Hessian.
    every: ikinci türevler bu kadar döngüde bir yenilenir. transition=False: aynı düzen, enerji minimumu için."""
    state, x, known = {}, np.asarray(mol.coords, dtype=float), None

    def stalled(rms):
        if every:
            return len(rms) >= every and not all(state['flags'].values())
        return len(rms) >= 7 and min(rms[-4:]) > 0.7 * min(rms[:-4])
    rounds = maxcycles if every else TS_ROUNDS
    for k in range(rounds):
        left = maxcycles - state.get('cycle', 0)
        ok, x, n, en = run_internal(engine, ctx, mol.with_coords(x.tolist()), conv, left, constraints, transition, hessian, traj, known=known,
                                    trust=TS_TRUST if transition else None, stop=stalled if k < rounds - 1 else None, state=state)
        if ok or n >= maxcycles or 'last' not in state:
            break
        xk, e, g = state['last']
        known = [(xk, e, g)]
        x = xk
        hessian = renew(x)
    return ok, x, n, en


START_ATOMS = (4, 200)      # GFN2'den başlangıç alınan molekül boyutu
START_GOOD = 6e-3           # Eh/Bohr: ilk rms gradyan bundan küçükse yapı zaten iyidir, ön iyileştirme yapılmaz
START_RMSD = 0.6            # Å: ön iyileştirme yapıyı bundan fazla değiştirdiyse (ör. başka konformer) kullanılmaz


def cheap_engine(ctx, mol, method):
    """Başlangıç bilgisi (Hessian, kaba yol) için GFN2 motoru; hesabın yöntemi zaten ucuzsa ya da sistem kapsam dışıysa None."""
    from .level import BASIS_SET
    if method not in BASIS_SET or not START_ATOMS[0] <= len(mol.symbols) <= START_ATOMS[1] or max(mol.numbers) > 86:
        return None
    from . import engines
    try:
        return engines.make(ctx, {'method': 'gfn2'}, mol, None, {'engine': 'library'})
    except QMError:
        return None


def run_smart(engine, ctx, mol, conv='normal', maxcycles=200, constraints=None, traj=None, emit=True, preopt=True, method=None, fixed=None,
              memory=None):
    """run_internal, pahalı düzeylerde GFN2'nin yardımıyla (adım sayısı azalır).

    Olağan yol run_learned'dir. Kısıtlar yalnız metin olarak verilmişse (fixed yok) ya da o yol yürümezse başlangıç
    Hessian'ı GFN2'nindir; ilk gradyan büyükse (kaba yapı) önce GFN2 ile ön iyileştirme yapılır, yalnız bağ yapısı aynı
    kalıyor, yapı az değişiyor ve hesabın kendi düzeyinde enerji düşüyorsa kullanılır. Yakınsama ölçütleri ve varılan
    en küçük nokta her durumda hesabın kendi düzeyindedir. fixed: çözümlenmiş kısıt listesi. memory: art arda benzer
    iyileştirmelerde (tarama) öğrenilen farkı taşıyan sözlük."""
    run = dict(conv=conv, constraints=constraints, traj=traj, emit=emit)
    cheap = cheap_engine(ctx, mol, method or engine.level['method'])
    if cheap is None:
        return run_internal(engine, ctx, mol, maxcycles=maxcycles, **run)
    x0 = np.asarray(mol.coords, dtype=float)
    points = [(x0, *engine.energy_gradient(x0))]
    if (not constraints or fixed) and len(mol.symbols) <= LEARN_ATOMS:
        state = {}
        r = run_learned(engine, cheap, ctx, mol, points[0], maxcycles=maxcycles, fixed=fixed, memory=memory,
                        first=STEP[0] if preopt else 0.2, state=state, **run)
        if r is not None:
            return r
        if state.get('cycle'):                           # öğrenen yol yerinde saydı: en iyi noktadan olağan yolla sürer
            known = state['last']
            return run_internal(engine, ctx, mol.with_coords(known[0].tolist()), maxcycles=maxcycles, known=[known], state=state, **run)
    first = mol
    try:
        if preopt and _metrics(points[0][2], x0, None)['grms'] > START_GOOD:
            first = _preoptimized(engine, cheap, ctx, mol, constraints, points) or mol
        h = _cheap_hessian(cheap, first)
    except QMError as e:
        if e.code not in CHEAP_FAILS:
            raise
        first, h = mol, None                             # yalnız hızlandırma: iyileştirme kendi tahminiyle sürer
    used = len(points)
    return run_internal(engine, ctx, first, maxcycles=max(1, maxcycles - used + 1), hessian=h, known=points, **run)


CHEAP_FAILS = ('E_SCF', 'E_ENGINE', 'E_OPT', 'E_UNSUP')
LEARN_ATOMS = 120           # öğrenen iyileştirmenin üst sınırı (daha büyük sistemde fark yüzeyinin kendisi pahalılaşır)
STEP = (0.35, 0.6)          # Å: bir adımda en çok yer değiştiren atomun yolu (başlangıç, üst sınır)
FLAT = 0.1                  # yumuşak kip: kuvvetler ölçütün altındayken beklenen enerji düşüşü ölçütün bu katından küçükse yakınsamıştır


class _Sum:
    """Ucuz yüzey + öğrenilen fark; run_internal'a motor gibi verilir. limit Å'dan uzağa gidince durur."""

    def __init__(self, cheap, diff, x0, limit):
        self.cheap, self.diff, self.x0, self.limit = cheap, diff, x0, limit
        self.best, self.far = (x0, None), False

    def energy_gradient(self, x, need_grad=True):  # noqa: ARG002
        x = np.asarray(x, dtype=float)
        e, g = self.cheap.energy_gradient(x)
        d, dg = self.diff.value(x / BOHR_ANG)
        total = (e + d, g + dg)
        m = _metrics(np.zeros_like(x), x, self.x0)['dmax']
        if m > self.limit:
            self.far = True
            if self.best[1] is not None and self.best[0] is not self.x0:
                return total
            y = self.x0 + (kabsch(self.x0, x)[0] - self.x0) * self.limit / m      # ilk adım bile sınırı aşıyor: sınırda kalan parçası
            x, e = y, self.cheap.energy_gradient(y)[0]
            d = self.diff.value(y / BOHR_ANG)[0]
        if self.best[1] is None or e + d < self.best[1]:
            self.best = (x, e + d)
        return total


STALL = 12                  # bu kadar döngüdür rms gradyan %30 azalmadıysa öğrenen yol bırakılır


def _internal(x, g):
    """Gradyanın katı öteleme ve dönme doğrultularından arındırılmış parçası."""
    c = x - x.mean(0)
    b = np.array([np.tile(v, (len(x), 1)).ravel() for v in np.eye(3)] + [np.cross(v, c).ravel() for v in np.eye(3)]).T
    u, w, _ = np.linalg.svd(b, full_matrices=False)
    u = u[:, w > 1e-6 * w[0]]
    return (g.ravel() - u @ (u.T @ g.ravel())).reshape(-1, 3)


PROBE = dict(atoms=60, most=7, step=0.05, found=0.995, below=-20.0, leave=0.25)


def _fragments(mol):
    from .geom import bonds
    root = list(range(len(mol.symbols)))

    def find(i):
        while root[i] != i:
            i = root[i]
        return i
    for i, j in bonds(mol):
        root[find(i)] = find(j)
    return len({find(i) for i in root})


def _downhill(engine, cheap, diff, x, g, symbols):
    """Durağan x noktası eyer mi? En alt titreşim kipi gerçek düzeyde aranır: her adımda H·v bir gradyan farkıyla ölçülür,
    öğrenilen yüzeyin Hessian'ı ölçülen yönlerde düzeltilir (Davidson benzeri). Eyerse eksi eğrilik boyunca kaydırılmış
    yapı, değilse None. Zayıf bağlı parçalarda gerekir: orada öğrenilen yüzey eğriliğin işaretinde yanılabilir."""
    from .props import hessian, masses as mass
    m = np.sqrt(np.repeat(np.asarray(mass.masses(symbols, None)), 3))
    with progress.muted():
        h = hessian.numeric(cheap, x, dipole=False)[0] + hessian.numeric_from_gradient(lambda y: diff.value(y / BOHR_ANG)[1], x)
    c = x - x.mean(0)
    rigid = m[:, None] * np.array([np.tile(v, (len(x), 1)).ravel() for v in np.eye(3)] + [np.cross(v, c).ravel() for v in np.eye(3)]).T
    q, w, _ = np.linalg.svd(rigid, full_matrices=False)
    q = q[:, w > 1e-6 * w.max()]
    p = np.eye(len(m)) - q @ q.T
    h = p @ (h / np.outer(m, m)) @ p + q @ q.T                              # öteleme ve dönmeler yukarı itilir
    vs, hv = np.zeros((len(m), 0)), np.zeros((len(m), 0))
    for k in range(PROBE['most'] + 1):
        d = hv - h @ vs
        w, u = np.linalg.eigh(h + d @ vs.T + vs @ d.T - vs @ (0.5 * (vs.T @ d + d.T @ vs)) @ vs.T)
        low, down = u[:, 0], np.sign(w[0]) * np.sqrt(abs(w[0])) * AU2CM < PROBE['below']
        if k == PROBE['most'] or np.linalg.norm(vs.T @ low) > PROBE['found']:
            break
        v = low - vs @ (vs.T @ low)
        v /= np.linalg.norm(v)
        move = (v / m).reshape(-1, 3)
        size = PROBE['step'] / np.sqrt((move ** 2).sum(1)).max()
        y = x + size * move
        e2, g2 = engine.energy_gradient(y)
        g2 = _internal(y, g2)
        with progress.muted():
            el, gl = cheap.energy_gradient(y)
        diff.add(y / BOHR_ANG, e2 - el, g2 - gl)
        vs = np.column_stack([vs, v])
        hv = np.column_stack([hv, p @ ((g2 - g).ravel() / m) * BOHR_ANG / size])
    move = (low / m).reshape(-1, 3)
    return x + move * PROBE['leave'] / np.sqrt((move ** 2).sum(1)).max() if down else None


def _projector(fixed, x):
    """Kısıtlı koordinatların Kartezyen yönleri (dik birim sütunlar); gradyandan çıkarılır."""
    from . import constraints as C
    n, rows = len(x), []
    for c in fixed or []:
        if c['type'] in ('atom', 'xyz'):
            for i in c['atoms']:
                rows += [np.eye(3 * n)[3 * i + k] for k in range(3)]
            continue
        row = np.zeros((n, 3))
        for i in c['atoms']:
            for k in range(3):
                v = []
                for h in (1e-4, -1e-4):
                    y = x.copy()
                    y[i, k] += h
                    v.append(C.measure(y, c['type'], c['atoms']))
                d = v[0] - v[1]
                row[i, k] = d - 360.0 * round(d / 360.0) if c['type'] == 'dihedral' else d
        rows.append(row.ravel())
    if not rows:
        return None
    u, w, _ = np.linalg.svd(np.array(rows).T, full_matrices=False)
    return u[:, w > 1e-8 * w.max()]


def run_learned(engine, cheap, ctx, mol, start, conv='normal', maxcycles=200, constraints=None, fixed=None, traj=None, emit=True, memory=None,
                first=STEP[0], state=None, expand=None):
    """Her adımda E_GFN2 + öğrenilen fark yüzeyinin en küçüğüne gider (fast/surrogate.py). Dönüş run_internal'ınki gibi;
    ucuz yüzey bu molekülde çalışmıyorsa ya da ilerleme durduysa None (state'te varılan nokta). Yer değiştirme ölçütü bir sonraki (öngörülen) adıma uygulanır."""
    from .fast.surrogate import Difference
    from .geom import bonds
    thr = CRITERIA[conv]
    x, e, g = start
    memory = {} if memory is None else memory
    diff = memory.get('diff')
    if diff is None:
        diff = memory['diff'] = Difference(mol.symbols, x / BOHR_ANG, noise=0.1 if conv in ('tight', 'verytight') else 1.0)
    graph, limit = bonds(mol), first
    state = {} if state is None else state
    # Dış alan, nokta yükü ya da sabit atom yoksa net kuvvet ve moment sıfırdır; kalan parça ızgara hatasıdır (~10⁻⁵) ve ayıklanır
    free = getattr(engine, 'field', None) is None and getattr(engine, 'points', None) is None and not any(
        c['type'] in ('atom', 'xyz') for c in fixed or [])
    energies, best, prev, low = [], None, None, []
    checks = 2 if free and not fixed and len(x) <= PROBE['atoms'] and _fragments(mol) > 1 else 0
    for cycle in range(1, maxcycles + 1):
        try:
            with progress.muted():
                el, gl = cheap.energy_gradient(x)
            energies.append(e)
            if free:
                g = _internal(x, g)
            diff.add(x / BOHR_ANG, e - el, g - gl)
            u = _projector(fixed, x)
            pg = g if u is None else (g.ravel() - u @ (u.T @ g.ravel())).reshape(-1, 3)
            if best is not None and e > best[1] + 1e-5 and not fixed:
                limit = max(0.05, 0.4 * min(limit, prev[1]))
            else:
                if prev is not None and prev[0] < 0 and (e - best[1]) / prev[0] > 0.6:
                    limit = min(STEP[1], 1.6 * limit)
                best = (x, e)
            sur = _Sum(cheap, diff, best[0], limit)
            with progress.muted():
                enough = max(0.1 * thr[1], 0.03 * _metrics(pg, x, None)['grms'])
                ok, y, _, es = run_internal(sur, ctx, mol.with_coords(best[0].tolist()), 'verytight', 150, constraints=constraints, emit=False,
                                            trust=(min(0.1, limit / 4), min(0.3, limit)),
                                            stop=lambda r: sur.far or not fixed and r[-1] < enough)
        except QMError as ex:
            if ex.code not in CHEAP_FAILS or cycle > 1:
                raise
            return None
        y, ey = (np.asarray(y, dtype=float), es[-1]) if not sur.far else sur.best
        if sur.far and bonds(mol.with_coords(y.tolist())) != graph:
            y = best[0] + 0.5 * (y - best[0])
        met = _metrics(pg, x, None)
        near = _metrics(np.zeros_like(x), y, x)
        met.update(drms=near['drms'], dmax=near['dmax'])
        de = None if len(energies) < 2 else e - energies[-2]
        gain = 0.5 * float((pg * (kabsch(x, y)[0] - x)).sum()) / BOHR_ANG        # beklenen enerji düşüşü
        flags = {'energy': abs(gain) < thr[0] or de is not None and abs(de) < thr[0], 'grms': met['grms'] < thr[1], 'gmax': met['gmax'] < thr[2],
                 'drms': met['drms'] < thr[3], 'dmax': met['dmax'] < thr[4]}
        if flags['grms'] and flags['gmax'] and abs(gain) < FLAT * thr[0]:
            flags.update(drms=True, dmax=True)
        whole = expand(x) if expand else x
        if emit:
            progress.emit('opt', cycle=cycle, E=e, dE=de, converged=flags, xyz=whole.round(6).tolist(), **met)
        if traj:
            traj.add(whole, f'cycle {cycle} E={e:.10f}')
        if all(flags.values()):
            away = _downhill(engine, cheap, diff, x, g, mol.symbols) if checks else None
            if away is None or cycle == maxcycles:
                return True, x, cycle, energies
            progress.emit('warn', code='W_OPT_SADDLE', msg='İyileştirme bir eyer noktasına vardı; yapı sanal titreşim boyunca kaydırılıp sürdürülüyor')
            checks, limit, low, best, prev, x = checks - 1, STEP[0], [], None, None, away
            e, g = engine.energy_gradient(x)
            continue
        if cycle == maxcycles:
            break
        low.append(met['grms'])
        if len(low) > STALL and min(low[-STALL:]) > 0.7 * min(low[:-STALL]):
            state.update(cycle=cycle, e_prev=e, x_prev=x, energies=energies, last_x=x, last=(x, e, g))
            return None
        prev = (gain if best[1] == e else ey - best[1], _metrics(np.zeros_like(x), y, best[0])['dmax'])
        x = y
        e, g = engine.energy_gradient(x)
    return False, best[0], cycle, energies


def _preoptimized(engine, cheap, ctx, mol, constraints, points):
    from .geom import bonds
    ok, x, _, _ = run_internal(cheap, ctx, mol, 'normal', 300, constraints=constraints, emit=False)
    new = mol.with_coords(np.asarray(x).tolist())
    if not ok or bonds(new) != bonds(mol):
        return None
    if _metrics(np.zeros_like(x), x, points[0][0])['drms'] > START_RMSD:
        return None
    e, g = engine.energy_gradient(x)
    if e >= points[0][1]:
        return None
    points.append((np.asarray(x, dtype=float), e, g))
    return new


def _cheap_hessian(cheap, mol):
    """GFN2 Hessian'ı (Eh/Bohr²), artı tanımlıya çevrilmiş; öteleme ve dönmeleri iyileştirici ayıklar."""
    from .props.hessian import numeric
    with progress.muted():
        h, _ = numeric(cheap, mol.coords, dipole=False)
    if not np.isfinite(h).all():
        return None
    w, u = np.linalg.eigh(h)
    return (u * np.maximum(np.abs(w), 1e-3)) @ u.T


def run_native(engine, ctx, mol, conv='normal', maxcycles=200, traj=None):
    """Motorun kendi iyileştiricisi (büyük sistemler, GFN-FF/NDDO)."""
    state = {'e_prev': None, 'energies': []}

    def on_cycle(cycle, e, gnorm, xyz):
        de = None if (state['e_prev'] is None or e is None) else e - state['e_prev']
        ev = {'cycle': cycle, 'E': e, 'dE': de, 'gnorm': gnorm, 'native': True}
        if xyz is not None:
            ev['xyz'] = np.round(np.asarray(xyz), 6).tolist()
            if traj:
                traj.add(xyz, f'cycle {cycle} E={e:.10f}' if e is not None else f'cycle {cycle}')
        progress.emit('opt', **ev)
        state['e_prev'] = e
        if e is not None:
            state['energies'].append(e)

    converged, final, cycles = engine.optimize(conv, maxcycles, on_cycle)
    return converged, np.asarray(final), cycles, state['energies']
