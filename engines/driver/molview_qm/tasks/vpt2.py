"""Anharmonik titreşim (VPT2/GVPT2): temel frekanslar, üst ton ve birleşim bantları, IR ve Raman yoğunlukları, sıfır nokta
enerjisi, titreşim–dönme sabitleri.

Önce harmonik frekans işi yapılır (tasks.freq); sonra Hessian ve dipol türevleri her normal koordinat boyunca ±δ
yer değiştirmelerinde hesaplanır. +Q'yu −Q'ya götüren bir bakışım işlemi varsa eksi yön, artı yönün görüntüsünden
alınır. Kuram: props.vpt2.
"""
import json
import time

import numpy as np

from .. import engines, pool, progress
from ..errors import QMError
from ..job import task
from ..level import AB_INITIO, label, normalize
from ..props import hessian as hess_mod
from ..props import masses as mass_mod
from ..props import raman as raman_mod
from ..props import vpt2
from ..props.thermo import thermo
from ..props.vib import harmonic
from ..units import BOHR_ANG, IR_KMMOL
from .common import prepare
from .freq import _float, frequencies, thermo_options

STEP = 0.02                   # Å·√amu
MAX_ACTIVE = 90
AUTO_MODES = 30               # "auto": bundan çok modda üçüncü ve dördüncü türevler GFN2 ile
SMALL_BASIS = 'def2-svp'


def lower_level(level, source, modes):
    """Üçüncü ve dördüncü türevlerin düzeyi; seçilen düzeyin kendisiyse None."""
    if source == 'auto':
        source = 'gfn2' if modes > AUTO_MODES else 'same'
    if source == 'same' or 'basis' not in level:             # yarı deneysel yöntem ve kuvvet alanı zaten hızlı
        return None
    if source == 'small':
        low = {k: v for k, v in level.items() if k not in ('basis_text', 'ecp', 'rel')}
        return None if str(level['basis']).lower() == SMALL_BASIS else normalize(dict(low, basis=SMALL_BASIS))
    return normalize({'method': 'gfn2'})


def hessian_at(eng, x, analytic, raman=False):
    """(H (3N, 3N), dipol türevleri, raman isteniyorsa ∂α/∂R) — analitik varsa analitik, yoksa gradyan farklarıyla."""
    eng.energy_gradient(x, need_grad=True)
    da = None
    if raman:
        with progress.muted():
            da = raman_mod.alpha_derivatives(eng)
    if analytic:
        an = eng.hessian()
        if an is not None:
            h, apt = an
            h = np.asarray(h, float)
            n = len(x)
            return (h.transpose(0, 2, 1, 3).reshape(3 * n, 3 * n) if h.ndim == 4 else h), None if apt is None else np.asarray(apt, float).reshape(-1, 3, 3), da
    with progress.muted():
        return (*hess_mod.numeric(eng, x, dipole=True)[:2], da)


def hessians(eng, points, analytic, tick, raman=False):
    """Her geometride hessian_at; ilki ölçü alınır, kalanı kazançlıysa süreç havuzuna dağıtılır."""
    out = [None] * len(points)
    t = time.time()

    def one(k):
        out[k] = hessian_at(eng, points[k], analytic, raman)
        tick()
    if points:
        one(0)
    p = pool.open_for(eng, len(points) - 1, time.time() - t, heavy=True)
    if p is not None:
        def done(k, r):
            if not isinstance(r, QMError):
                out[k + 1] = np.array(r['h']), *(None if r[q] is None else np.array(r[q]) for q in ('apt', 'da'))
                tick()
        try:
            p.map([{'cmd': 'hess', 'x': np.asarray(x).tolist(), 'analytic': analytic, 'raman': raman} for x in points[1:]], done)
        except pool.Broken:
            pass
        finally:
            p.close()
    for k in range(len(points)):
        if out[k] is None:
            one(k)
    return out


@task('vpt2')
def anharmonic(ctx, step, mol):
    opts = dict(step.get('options') or {})
    delta = _float(opts, 'vpt2_step', STEP, 0.002, 0.1, 'Yer değiştirme adımı')
    floor = _float(opts, 'vpt2_min_cm', 0.0, 0.0, 2000.0, 'En düşük anharmonik mod')
    source = opts.get('vpt2_field') or 'same'
    if source not in ('same', 'auto', 'small', 'gfn2'):
        raise QMError('E_INPUT', f'Bilinmeyen anharmonik alan düzeyi: {source}')
    if len(mol.symbols) < 2:
        raise QMError('E_INPUT', 'Tek atomun titreşimi yok')
    progress.emit('status', msg='Harmonik frekanslar')
    res, mol = frequencies(ctx, dict(step, options=dict(opts, raman=bool(opts.get('raman')), roa=False, raman_nm=0, raman_tensor=True, project_gradient=False)), mol)
    warnings = res.setdefault('warnings', [])
    if res['imaginary']:
        raise QMError('E_INPUT', f"Yapı bir minimum değil ({res['imaginary']} sanal frekans): anharmonik düzeltme hesaplanamaz",
                      hint='Önce geometriyi sıkı ölçütle iyileştirin', partial=res)
    masses = mass_mod.masses(mol.symbols, opts.get('isotopes'))
    h0 = np.load(ctx.path('hessian.npy'))
    if h0.ndim == 4:
        h0 = h0.transpose(0, 2, 1, 3).reshape(3 * len(masses), -1)
    apt0 = np.load(ctx.path('apt.npy')) if any(f['kind'] == 'apt' for f in res['files']) else None
    x0 = np.asarray(mol.coords, float)
    # İzotop, dış alan ya da nokta yük geometrinin bakışımını bozar
    ops = [] if any(opts.get(k) for k in ('isotopes', 'field', 'point_charges')) else vpt2.operations(mol.symbols, x0)
    da0 = np.load(ctx.path('scatter.npy')).reshape(-1, 3, 3, 3) if any(f['kind'] == 'scatter' for f in res['files']) else None
    h0, apt0 = vpt2.average(ops, np.zeros_like(x0), h0, apt0)
    if da0 is not None:
        da0 = vpt2.average_alpha(ops, np.zeros_like(x0), da0)
    vib = harmonic(mol.coords, h0, masses)
    use = np.where(vib['freqs_cm'] >= floor)[0]
    if not len(use) or len(use) > MAX_ACTIVE:
        raise QMError('E_INPUT', f'Anharmonik işlenecek mod sayısı 1–{MAX_ACTIVE} olmalı (şimdi {len(use)})', partial=res)
    freqs, vecs = vib['freqs_cm'][use], vib['norm_mode'][use] / np.sqrt(vpt2.AMU_ME)      # bohr / (bohr·√mₑ)
    dq = vpt2.steps(freqs, vecs, delta)
    cart = vecs / np.sqrt(freqs / vpt2.EH_CM)[:, None, None] * dq[:, None, None] * BOHR_ANG
    flip = vpt2.flips(ops, vib['modes'][use])
    for k, op in enumerate(flip):
        if op is not None:                                   # yön tam bakışımlı: yoksa H₊ + H₋ − 2H₀ farkına birinci türev sızar
            cart[k] = 0.5 * (cart[k] - vpt2.moved(op, cart[k]))
    points, where = [], []
    for k in range(len(use)):
        for s in (1, -1):
            if s > 0 or flip[k] is None:
                where.append((k, s))
                points.append(x0 + s * cart[k])

    level = prepare(ctx, step)
    field_level = lower_level(level, source, len(use))
    hybrid = field_level is not None
    if hybrid:
        # Melez alan: ω, normal koordinatlar ve dipol türevleri istenen düzeyde; yalnız üçüncü ve dördüncü türevler alt düzeyde
        level = field_level
        points = [x0, *points]
    curved = da0 is not None and level['method'] in AB_INITIO     # alt düzey kutuplanabilirlik vermiyorsa α doğrusal alınır
    eng = engines.make(ctx, level, mol, None if hybrid else step.get('solvent'), dict(opts, properties=[], cubes=None))
    try:
        count = [0]

        def tick():
            count[0] += 1
            progress.emit('hess', done=count[0], total=len(points), kind='vpt2')
        progress.emit('status', msg='Yer değiştirmiş geometrilerde ikinci türevler')
        progress.emit('hess', done=0, total=len(points), kind='vpt2')
        rs = hessians(eng, points, level['method'] in AB_INITIO if hybrid else res['hessian'] == 'analytic', tick, curved)
    finally:
        eng.close()
    da_base = da0
    if hybrid:
        r0 = rs.pop(0)
        da_base = r0[2] if curved else None
        r0 = vpt2.average(ops, np.zeros_like(x0), *r0[:2])
    base = r0 if hybrid else (h0, apt0)
    plus, minus = [None] * len(use), [None] * len(use)
    for (k, s), r in zip(where, rs):
        (plus if s > 0 else minus)[k] = vpt2.average(ops, cart[k], *r[:2])
    for k, op in enumerate(flip):
        if op is not None:
            minus[k] = vpt2.image(op, *plus[k])
    ap, am = [], []
    if curved:
        side = {(k, s): vpt2.average_alpha(ops, cart[k] * s, r[2]) for (k, s), r in zip(where, rs)}
        ap = [side[k, 1] for k in range(len(use))]
        am = [side[k, -1] if op is None else vpt2.image_alpha(op, ap[k]) for k, op in enumerate(flip)]
    progress.emit('status', msg='Anharmonik düzeyler')
    ok = apt0 is not None and all(r[1] is not None for r in (base, *plus, *minus))
    f, rot = vpt2.field(freqs, vecs.reshape(len(use), -1), base[0], [r[0] for r in plus], [r[0] for r in minus], dq, base[1] if ok else None,
                        [r[1] for r in plus], [r[1] for r in minus], x0 / BOHR_ANG, masses, apt0 if ok else None)
    sol = f.solve()
    ir = vpt2.intensities(f.w * 0 + 1, f.d1 * vpt2.R2, IR_KMMOL) * f.w if ok else None        # harmonik
    if ok:
        mom = f.moments()
        val = np.array([mom[x['index']] for x in sol])
        area = vpt2.intensities([max(x['cm'], 0) for x in sol], val, IR_KMMOL)
    ram = None
    if da0 is not None:
        alpha = vpt2.surface(freqs, vecs.reshape(len(use), -1), da_base, ap, am, dq, da0)
        mom = f.moments(alpha)
        ram = vpt2.raman([x['cm'] for x in sol], [mom[x['index']] for x in sol])
    names = [int(i) + 1 for i in use]                        # frekans tablosundaki 1'den başlayan mod numaraları
    bands = []
    for x, y, z in zip(sol, area if ok else [None] * len(sol), ram or [None] * len(sol)):
        bands.append({'modes': [names[i] for i in x['state']], 'harm': round(x['harm'], 3), 'vpt2': round(x['vpt2'], 3), 'cm': round(x['cm'], 3),
                      'ir': None if y is None else round(float(y), 4), 'mix': [[[names[i] for i in s], round(w, 3)] for s, w in x['mix']] if len(x['mix']) > 1 else None,
                      **({} if z is None else {'raman': round(z[0], 4), 'depol': round(z[1], 4)})})
    fund = {b['modes'][0]: b for b in bands if len(b['modes']) == 1}
    zero_h = 0.5 * float(vib['freqs_cm'].sum())
    zero = f.zero_point() + 0.5 * float(np.delete(vib['freqs_cm'], use).sum())
    # Isıl katkılar temel frekanslardan (basit pertürbasyon kuramı), sıfır nokta enerjisi anharmonik
    nu = np.array([fund[i + 1]['cm'] if i + 1 in fund and fund[i + 1]['cm'] > 0 else vib['freqs_cm'][i] for i in range(len(vib['freqs_cm']))])
    th_opts = dict(thermo_options(opts), freq_scale=1.0, zpe_scale=1.0)
    th = thermo(res['thermo']['E0'], nu, masses, mol.coords, mult=mol.mult, sym_number=res['thermo']['sym_number'], **th_opts)
    shift = zero / vpt2.EH_CM - th['ZPE']
    th['ZPE'] += shift
    for k in ('E_0K', 'U', 'H', 'G'):
        th[k] += shift
    th['corr'] = {k: v + shift for k, v in th['corr'].items()}
    th['parts'] = {k: dict(p, **{q: p[q] + shift for q in ('E', 'H', 'G')}) if k == 'vib' else p for k, p in th['parts'].items()}
    al = vpt2.alphas(f, rot)
    use_ax = np.where(rot['use'])[0]
    be = rot['cm']
    res['anharm'] = {
        'bands': bands, 'active': names, 'zpe_harm_cm': round(zero_h, 3), 'zpe_cm': round(zero, 3), 'thermo': th,
        'ir_harm': None if ir is None else np.round(ir, 4).tolist(),
        'chi': np.round(f.chi_, 4).tolist(), 'fermi': [[names[i] for i in t] for t in sorted(f.fermi)],
        'darling': [[[names[i] for i in a], [names[i] for i in b], round(v, 3)] for a, b, v in f.pairs if abs(v) > 1],
        'rot': {'axes': ['ABC'[2 - (len(use_ax) - 1 - k)] if len(use_ax) == 3 else 'B' for k in range(len(use_ax))], 'Be_cm': np.round(be, 6).tolist(),
                'B0_cm': np.round(be - 0.5 * al.sum(axis=0), 6).tolist(), 'alpha_cm': np.round(al, 7).tolist()} if not floor else None,
        'raman_curved': curved if da0 is not None else None,
        'step': delta, 'hessians': len(points) + 1, 'field': label(level) if hybrid else None, 'mirrored': sum(o is not None for o in flip),
    }
    if len(use) > 1 and min(np.diff(np.sort(freqs))) < 0.5:
        warnings.append({'code': 'W_VPT2_DEGENERATE', 'msg': 'Eş enerjili modların üst tonları ve birleşimleri yaklaşıktır (dönme–titreşim ayrışması işlenmez); temel frekanslar geçerlidir'})
    low = [b for i, b in fund.items() if vib['freqs_cm'][i - 1] < 300 and abs(b['cm'] - b['harm']) > 0.3 * b['harm']]
    if low:
        w = {'code': 'W_VPT2_LARGE', 'msg': f'{len(low)} düşük frekanslı modda anharmonik düzeltme çok büyük: büyük genlikli hareket bu kuramla güvenilir değil; '
                                            '"En düşük anharmonik mod" sınırını yükseltin'}
        warnings.append(w)
        progress.emit('warn', **w)
    with open(ctx.path('anharm.json'), 'w', encoding='utf-8') as g:
        i, j, k = np.indices(f.f3.shape)
        c = (i <= j) & (j <= k) & (np.abs(f.f3) > 0.05)
        quart = [[names[a], names[a], names[b], names[d], round(float(f.q4[a][b, d]), 3)] for a in range(f.n) for b in range(f.n) for d in range(b, f.n) if abs(f.q4[a][b, d]) > 0.05]
        json.dump({'schema': 1, 'unit': 'cm-1', 'omega': np.round(f.w, 4).tolist(), 'modes': names, 'quartic': quart,
                   'cubic': [[names[a], names[b], names[d], round(float(x), 3)] for a, b, d, x in zip(i[c], j[c], k[c], f.f3[c])],
                   'chi': np.round(f.chi_, 5).tolist()}, g, separators=(',', ':'))
    res['files'].append({'name': 'anharm.json', 'kind': 'anharm'})
    progress.emit('file', name='anharm.json', kind='anharm')
    return res, mol
