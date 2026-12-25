"""Tepkime yolları: kısıtlı iyileştirme yardımcıları, tarama, geçiş durumu, tepkime yolu (IRC).

- scan: rijit (yalnız tek noktalar; koordinat, son atomun tarafı taşınarak değiştirilir) ya da
  gevşek (her noktada kısıtlı iyileştirme, önceki noktanın geometrisinden) 1B/2B tarama.
- ts: Hessian'lı (ilk adımda hesaplanır ya da önceki frekans adımından okunur) geçiş durumu
  iyileştirmesi; yakınsayınca sanal modlar denetlenir.
- irc: geçiş durumundan iki yönlü kütle ağırlıklı tepkime yolu; uçlar isteğe bağlı iyileştirilir.
"""
import json
import os

import numpy as np

from .. import constraints as C
from .. import engines, optimizer, progress
from ..errors import QMError
from ..job import task
from ..level import AB_INITIO, TIGHT_BINDING
from ..props import hessian as hess_mod
from ..props import masses as mass_mod
from ..props.vib import harmonic
from ..units import HARTREE_KCAL
from .common import collect, prepare

SCAN_MAX_POINTS = 400


def _hessian(eng, mol, which='auto'):
    """Analitik (varsa) ya da sayısal Hessian (Eh/Bohr²)."""
    if which != 'numeric':
        reason = eng.analytic_hessian_reason() if hasattr(eng, 'analytic_hessian_reason') else None
        if not reason:
            eng.energy_gradient(mol.coords, need_grad=False)
            progress.emit('hess', done=0, total=1, analytic=True)
            an = eng.hessian()
            if an is not None:
                progress.emit('hess', done=1, total=1, analytic=True)
                return np.asarray(an[0], dtype=float)
    h, _ = hess_mod.numeric(eng, mol.coords, dipole=False)
    eng.energy_gradient(mol.coords, need_grad=False)
    return h


def renewer(eng, mol, opts):
    def renew(x):
        progress.emit('status', msg='Hessian matrisi son geometride yenileniyor')
        return _hessian(eng, mol.with_coords(np.asarray(x).tolist()), opts.get('hessian') or 'auto')
    return renew


def _prev_hessian(ctx, natoms):
    """Seçilen hesaptan kopyalanan ya da zincirin önceki frekans adımından kalan Hessian (atom sayısı aynıysa)."""
    for p in (ctx.path('start-hessian.npy'), ctx.path('hessian.npy')):
        if os.path.exists(p):
            h = np.load(p, allow_pickle=False)
            if h.shape == (3 * natoms, 3 * natoms):
                return h
    return None


def _engine_opts(level, opts, n):
    o = dict(opts)
    if level['method'] in TIGHT_BINDING and n > 200:
        o.setdefault('engine', 'binary')
    return o


def _write_traj(ctx, mol, name, frames, comments):
    with open(ctx.path(name), 'w', encoding='utf-8') as f:
        for x, c in zip(frames, comments):
            f.write(mol.with_coords(np.asarray(x).tolist()).xyz(c))
    progress.emit('file', name=name, kind='trajectory')


# ---------------------------------------------------------------- tarama

def _scan_axes(items, mol):
    if not items:
        raise QMError('E_INPUT', 'Tarama için en az bir koordinat gerekir')
    if len(items) > 2:
        raise QMError('E_INPUT', 'En çok iki koordinat birlikte taranabilir')
    axes = []
    for k, it in enumerate(items):
        t = str(it.get('type') or '').lower()
        if t not in ('distance', 'angle', 'dihedral'):
            raise QMError('E_INPUT', f'{k + 1}. tarama koordinatı uzaklık, açı ya da dihedral olmalı')
        c = C.parse([{'type': t, 'atoms': it.get('atoms')}], len(mol.symbols))[0]
        start = it.get('start')
        start = C.measure(mol.coords, t, c['atoms']) if start in (None, '') else float(start)
        try:
            end = float(it.get('end'))
            npts = int(it.get('points') or it.get('steps') or 0)
        except (TypeError, ValueError) as e:
            raise QMError('E_INPUT', f'{k + 1}. tarama koordinatı: bitiş ve nokta sayısı gerekir') from e
        if npts < 2 or npts > 200:
            raise QMError('E_INPUT', f'{k + 1}. tarama koordinatı: nokta sayısı 2–200 olmalı')
        for v in (start, end):
            C._check_value(t, v, k + 1)  # noqa: SLF001 — aynı modülün doğrulaması
        axes.append({'type': t, 'atoms': c['atoms'], 'start': start, 'end': end, 'points': npts,
                     'values': np.linspace(start, end, npts).tolist()})
    total = int(np.prod([a['points'] for a in axes]))
    if total > SCAN_MAX_POINTS:
        raise QMError('E_INPUT', f'Tarama en çok {SCAN_MAX_POINTS} nokta olabilir ({total} istendi)')
    return axes


@task('scan')
def scan(ctx, step, mol):
    level = prepare(ctx, step)
    opts = dict(step.get('options') or {})
    mode = opts.get('mode') or 'relaxed'
    if mode not in ('relaxed', 'rigid'):
        raise QMError('E_INPUT', f'Bilinmeyen tarama türü: {mode}')
    axes = _scan_axes(opts.get('coordinates'), mol)
    fixed = C.parse(opts.get('constraints'), len(mol.symbols))
    conv = opts.get('convergence') or 'normal'
    maxcycles = max(1, min(2000, int(opts.get('maxcycles') or 200)))
    n1 = axes[0]['points']
    n2 = axes[1]['points'] if len(axes) > 1 else 1
    total = n1 * n2
    eng = engines.make(ctx, level, mol, step.get('solvent'), _engine_opts(level, opts, len(mol.symbols)))
    energies = np.full((n1, n2), np.nan)
    actual = []          # her noktada ölçülen koordinat değerleri
    frames, comments, order = [], [], []
    conv_flags = []
    learned = {}         # komşu noktaların öğrettiği GFN2 farkı sonraki noktalarda da kullanılır
    x_row = np.asarray(mol.coords, dtype=float)
    try:
        k = 0
        for i in range(n1):
            # Yılan düzeni: ikinci eksende gidiş-dönüş, komşu noktalar birbirinin başlangıcı olur
            js = range(n2) if i % 2 == 0 else range(n2 - 1, -1, -1)
            x = x_row
            for j in js:
                target = [axes[0]['values'][i]] + ([axes[1]['values'][j]] if n2 > 1 else [])
                for ax, v in zip(axes, target):
                    x = C.set_value(mol.symbols, x, ax['type'], ax['atoms'], v)
                if mode == 'rigid':
                    e, _ = eng.energy_gradient(x, need_grad=False)
                    ok = True
                else:
                    cons = fixed + [{'type': ax['type'], 'atoms': ax['atoms'], 'value': v} for ax, v in zip(axes, target)]
                    ok, x, _cyc, es = optimizer.run_smart(
                        eng, ctx, mol.with_coords(x.tolist()), conv, maxcycles, constraints=C.to_text(cons), emit=False, fixed=cons, memory=learned)
                    x = np.asarray(x, dtype=float)
                    e = es[-1] if es else eng.energy_gradient(x, need_grad=False)[0]
                energies[i, j] = e
                vals = [C.measure(x, ax['type'], ax['atoms']) for ax in axes]
                actual.append({'i': i, 'j': j, 'values': vals})
                conv_flags.append(bool(ok))
                frames.append(x.copy())
                comments.append(f'scan {i + 1}/{n1}' + (f' {j + 1}/{n2}' if n2 > 1 else '') + f' E={e:.10f}')
                order.append([i, j])
                k += 1
                progress.emit('scan', point=k, total=total, i=i, j=j, E=float(e), values=vals,
                              converged=bool(ok), xyz=np.round(x, 6).tolist())
                if j == (n2 - 1 if i % 2 == 0 else 0):
                    x_row = x
        # En düşük enerjili nokta sonuç geometrisi; en yüksek nokta geçiş durumu tahmini
        flat = np.nanargmin(energies)
        bi, bj = np.unravel_index(flat, energies.shape)
        hi, hj = np.unravel_index(np.nanargmax(energies), energies.shape)
        best = frames[order.index([int(bi), int(bj)])]
        _write_traj(ctx, mol, 'scan.xyz', frames, comments)
        mol_best = mol.with_coords(best.tolist())
        eng.energy_gradient(mol_best.coords, need_grad=False)
        e0 = float(np.nanmin(energies))
        res = {
            'scan': {
                'mode': mode,
                'axes': [{k2: a[k2] for k2 in ('type', 'atoms', 'start', 'end', 'points', 'values')} for a in axes],
                'energies_Eh': [[None if np.isnan(v) else float(v) for v in row] for row in energies],
                'rel_kcal': [[None if np.isnan(v) else float((v - e0) * HARTREE_KCAL) for v in row] for row in energies],
                'order': order, 'measured': actual, 'converged': conv_flags,
                'min': [int(bi), int(bj)], 'max': [int(hi), int(hj)],
                'barrier_kcal': float((np.nanmax(energies) - e0) * HARTREE_KCAL),
                'trajectory': 'scan.xyz',
            },
            'files': [{'name': 'scan.xyz', 'kind': 'trajectory'}],
        }
        if mode == 'relaxed' and not all(conv_flags):
            w = {'code': 'W_SCAN_CONV', 'msg': f'{conv_flags.count(False)} tarama noktasında iyileştirme yakınsamadı'}
            res.setdefault('warnings', []).append(w)
            progress.emit('warn', **w)
        collect(eng, ctx, mol_best, level, res, gas_reference=False)
    finally:
        eng.close()
    return res, mol_best


# ---------------------------------------------------------------- geçiş durumu

@task('ts')
def transition_state(ctx, step, mol):
    level = prepare(ctx, step)
    opts = dict(step.get('options') or {})
    conv = opts.get('convergence') or 'normal'
    maxcycles = max(1, min(1000, int(opts.get('maxcycles') or 200)))
    hmode = opts.get('ts_hessian') or 'first'   # first | each | previous
    fixed = C.parse(opts.get('constraints'), len(mol.symbols))
    eng = engines.make(ctx, level, mol, step.get('solvent'), _engine_opts(level, opts, len(mol.symbols)))
    traj = optimizer.Trajectory(ctx, mol)
    try:
        h0 = _prev_hessian(ctx, len(mol.symbols)) if hmode == 'previous' else None
        if h0 is None:
            progress.emit('status', msg='Başlangıç Hessian matrisi hesaplanıyor')
            h0 = _hessian(eng, mol, opts.get('hessian') or 'auto')
        vib0 = harmonic(mol.coords, h0, mass_mod.masses(mol.symbols, opts.get('isotopes')))
        n_imag0 = int(sum(1 for f in vib0['freqs_cm'] if f < 0))
        if n_imag0 == 0:
            w = {'code': 'W_TS_GUESS', 'msg': 'Başlangıç yapısında sanal frekans yok; iyileştirici en düşük modu izleyecek, '
                                              'tahmini tarama tepesinden almak daha güvenlidir'}
            progress.emit('warn', **w)
        else:
            w = None
        converged, final, cycles, energies = optimizer.run_ts(eng, ctx, mol, conv, maxcycles, h0, renewer(eng, mol, opts), constraints=C.to_text(fixed),
                                                              traj=traj, every=1 if hmode == 'each' else None)
        mol = mol.with_coords(np.asarray(final).tolist())
        eng.energy_gradient(mol.coords, need_grad=False)
        res = {'converged': bool(converged), 'cycles': int(cycles), 'optimizer': 'internal', 'transition': True,
               'convergence': conv, 'trajectory': traj.name, 'opt_energies_Eh': energies,
               'ts_guess_imaginary': n_imag0, 'ts_guess_freq_cm': float(vib0['freqs_cm'][0]),
               'files': [{'name': traj.name, 'kind': 'trajectory'}]}
        if w:
            res['warnings'] = [w]
        progress.emit('file', name=traj.name, kind='trajectory')
        collect(eng, ctx, mol, level, res)
    finally:
        eng.close()
    if not converged:
        raise QMError('E_OPT', f'Geçiş durumu araması {cycles} döngüde yakınsamadı',
                      hint='Son geometriden sürdürün, her adımda Hessian hesaplatın ya da tahmini değiştirin', partial=res)
    return res, mol


# ---------------------------------------------------------------- tepkime yolu

@task('irc')
def reaction_path(ctx, step, mol):
    level = prepare(ctx, step)
    opts = dict(step.get('options') or {})
    direction = opts.get('direction') or 'both'
    if direction not in ('both', 'forward', 'backward'):
        raise QMError('E_INPUT', f'Bilinmeyen yön: {direction}')
    maxpoints = max(5, min(500, int(opts.get('maxpoints') or 60)))
    stepsize = float(opts.get('stepsize') or 0.1)
    if not (0.01 <= stepsize <= 0.5):
        raise QMError('E_INPUT', 'IRC adım boyu 0,01–0,5 (Bohr·amu½) arasında olmalı')
    optimize_ends = opts.get('optimize_ends', True) is not False
    eng = engines.make(ctx, level, mol, step.get('solvent'), _engine_opts(level, opts, len(mol.symbols)))
    try:
        h0 = _prev_hessian(ctx, len(mol.symbols))
        if h0 is None:
            progress.emit('status', msg='Geçiş durumunda Hessian hesaplanıyor')
            h0 = _hessian(eng, mol, opts.get('hessian') or 'auto')
        e_ts, _ = eng.energy_gradient(mol.coords, need_grad=False)
        vib = harmonic(mol.coords, h0, mass_mod.masses(mol.symbols, opts.get('isotopes')))
        n_imag = int(sum(1 for f in vib['freqs_cm'] if f < 0))
        warnings = []
        if n_imag != 1:
            warnings.append({'code': 'W_IRC_START', 'msg': f'Başlangıç yapısında {n_imag} sanal frekans var; '
                                                         'tepkime yolu bir geçiş durumundan (tam bir sanal frekans) başlamalı'})
            progress.emit('warn', **warnings[-1])
        out = {}
        evals = {'n': 0, 'g': []}

        class _Count:
            """İyileştiricinin her enerji hesabında 'irc' olayı (enerji, geometri)."""
            def __init__(self, inner):
                self.inner = inner

            def energy_gradient(self, x, need_grad=True):
                e, g = self.inner.energy_gradient(x, need_grad)
                evals['n'] += 1
                if g is not None:
                    evals['g'].append((np.asarray(x, float).ravel().copy(), float(np.sqrt(np.mean(np.asarray(g) ** 2)))))
                progress.emit('irc', point=evals['n'], total=2 * maxpoints if direction == 'both' else maxpoints,
                              E=float(e), dE_kcal=float((e - e_ts) * HARTREE_KCAL), xyz=np.round(np.asarray(x), 6).tolist())
                return e, g

            def __getattr__(self, k):
                return getattr(self.inner, k)

        converged, final, cycles, _ = optimizer.run_internal(
            _Count(eng), ctx, mol, 'normal', maxpoints, hessian=h0, irc=True, irc_direction=direction,
            irc_step=stepsize, out=out, emit=False)
        path = out.get('path') or []
        pe = out.get('path_E') or []
        if not path or len(pe) != len(path):
            raise QMError('E_OPT', 'Tepkime yolu üretilemedi')
        # TS'nin yoldaki yeri: en yüksek enerjili nokta; tepkime koordinatı kütle ağırlıklı yay uzunluğu
        m = np.repeat(np.sqrt(mass_mod.masses(mol.symbols, opts.get('isotopes'))), 3)
        its = int(np.argmax(pe))
        s = [0.0]
        for a, b in zip(path[:-1], path[1:]):
            s.append(s[-1] + float(np.linalg.norm((np.asarray(b) - np.asarray(a)).ravel() / 0.529177210903 * m)))
        s = np.asarray(s) - s[its]
        grms = []                                   # yol noktasının hesaplandığı geometri bulunabildiyse gradyanı
        for q in path:
            d = [(float(np.abs(x - np.asarray(q).ravel()).max()), g) for x, g in evals['g']]
            near = min(d) if d else (1.0, None)
            grms.append(near[1] if near[0] < 1e-4 else None)
        ends = {'first': path[0], 'last': path[-1]}
        end_res = {}
        if optimize_ends:
            for key in ('first', 'last'):
                progress.emit('status', msg=f'Yolun {"başı" if key == "first" else "sonu"} iyileştiriliyor')
                ok, xf, _c, es = optimizer.run_smart(eng, ctx, mol.with_coords(np.asarray(ends[key]).tolist()),
                                                     'normal', 300, emit=False, preopt=False)
                end_res[key] = {'converged': bool(ok), 'E_Eh': float(es[-1]) if es else None,
                                'xyz': [[sy, *np.round(c, 8).tolist()] for sy, c in zip(mol.symbols, np.asarray(xf))]}
                ends[key] = np.asarray(xf)
        # Yol boyunca yansıtılmış frekanslar (gradyan yönü çıkarılmış): eşit aralıklı noktalarda
        npf = max(0, min(25, int(opts.get('path_freqs') or 0)))
        path_freqs = []
        if npf:
            masses = mass_mod.masses(mol.symbols, opts.get('isotopes'))
            idx = sorted(set(np.linspace(0, len(path) - 1, npf).round().astype(int).tolist()))
            for c, k in enumerate(idx):
                progress.emit('status', msg=f'Yol boyunca frekans {c + 1}/{len(idx)}')
                mk = mol.with_coords(np.asarray(path[k]).tolist())
                _ek, gk = eng.energy_gradient(mk.coords, need_grad=True)
                hk = _hessian(eng, mk, opts.get('hessian') or 'auto')
                vk = harmonic(mk.coords, hk, masses, gradient=None if k == its else np.asarray(gk))
                path_freqs.append({'index': int(k), 's': float(s[k]), 'freqs_cm': np.round(vk['freqs_cm'], 3).tolist(),
                                   'rotor': vk['rotor'], 'projected': k != its})
        _write_traj(ctx, mol, 'irc.xyz', path, [f'irc {k + 1} s={s[k]:.4f} E={e:.10f}' for k, e in enumerate(pe)])
        e_first = end_res.get('first', {}).get('E_Eh') or pe[0]
        e_last = end_res.get('last', {}).get('E_Eh') or pe[-1]
        res = {
            'irc': {
                'direction': direction, 'points': len(path), 'ts_index': its,
                's_amu_bohr': np.round(s, 6).tolist(), 'energies_Eh': pe,
                'rel_kcal': [(e - pe[its]) * HARTREE_KCAL for e in pe],
                'trajectory': 'irc.xyz', 'ends': end_res, 'grms_au': grms,
                'barrier_forward_kcal': (pe[its] - e_first) * HARTREE_KCAL,
                'barrier_reverse_kcal': (pe[its] - e_last) * HARTREE_KCAL,
                'reaction_kcal': (e_last - e_first) * HARTREE_KCAL,
                'ts_freq_cm': float(vib['freqs_cm'][0]), 'ts_imaginary': n_imag,
                'path_freqs': path_freqs,
            },
            'converged': bool(converged),
            'files': [{'name': 'irc.xyz', 'kind': 'trajectory'}],
        }
        if warnings:
            res['warnings'] = warnings
        with open(ctx.path('irc.json'), 'w', encoding='utf-8') as f:
            json.dump(res['irc'], f, separators=(',', ':'))
        eng.energy_gradient(mol.coords, need_grad=False)
        collect(eng, ctx, mol, level, res, gas_reference=False)
    finally:
        eng.close()
    return res, mol


__all__ = ['scan', 'transition_state', 'reaction_path', 'AB_INITIO']
