"""Vibronik spektrum: iki elektronik durumun titreşim yapısından soğurma, yayın ya da iyonlaşma bandı.

Son durum (final): 'excited' — opt_root numaralı tekli uyarılmış durum (TDA/TDDFT, gaz fazı);
'charge' — yükü ve çokluğu verilen durum (fotoelektron spektrumu, üçlü–tekli geçişi): yalnız Franck–Condon.
Model:
  'vg' dikey gradyan   — tek uyarılmış durum gradyanı; iki durumun frekansları ve modları aynı sayılır (dakikalar);
  'vh' dikey Hessian   — uyarılmış durumun Hessian'ı taban durum geometrisinde;
  'ah' adyabatik Hessian — uyarılmış durum iyileştirilir, Hessian'ı kendi geometrisinde (en eksiksizi).
Bant biçimi zamana bağlı yoldan, sıcaklıkla ve bütün kuantalarla (props.vibronic); tek tek geçişler 0 K'de listelenir.
"""
import json

import numpy as np

from .. import engines, optimizer, pool, progress
from ..errors import QMError
from ..geom import Molecule
from ..job import task
from ..level import AB_INITIO
from ..props import hessian as hess_mod
from ..props import masses as mass_mod
from ..props import vibronic as fc
from ..props.vib import harmonic
from ..units import BOHR_ANG, HARTREE_EV
from .common import prepare
from .conformers import SubContext
from .freq import _float, frequencies
from .td import StateEngine, _grad_level, _opt_excited, _opts

AMU_ME = 1822.888486209
MODELS = {'vg': 'Dikey gradyan', 'vh': 'Dikey Hessian', 'ah': 'Adyabatik Hessian'}
STEP_ANG = 0.01                 # uyarılmış durum Hessian'ının adımı (Å)
HT_STEP = 0.05                  # Herzberg–Teller: yer değiştirme (boyutsuz normal koordinat birimi)
FINE_CM = 40.0                  # hesaplanan bandın yarı yükseklik genişliği; arayüz bunu istenen genişliğe açar
ALPHA = 7.2973525693e-3
AU_S = 2.4188843265857e-17
EPS_F = 4.319e-9                # f = EPS_F ∫ε dν̃


class Surface:
    """Bir durumun harmonik yüzeyi: frekanslar (Eh), kütle ağırlıklı normal koordinat vektörleri (a.b.), geometri (bohr)."""

    def __init__(self, name, x, hess, masses, warnings):
        self.x = np.asarray(x, float) / BOHR_ANG
        vib = harmonic(x, hess, masses)
        w = vib['freqs_cm']
        bad = w < 10.0
        if (w < -50).any():
            raise QMError('E_INPUT', f'{name}: yapı minimum değil ({int((w < -50).sum())} sanal frekans, en büyüğü {-w.min():.0f}i cm⁻¹)',
                          hint='"Dikey gradyan" modelini seçin ya da geometriyi iyileştirin')
        if bad.any():
            warnings.append({'code': 'W_VIB_SOFT', 'msg': f'{name}: {int(bad.sum())} çok yumuşak mod 10 cm⁻¹ alındı; bu modun katkısı güvenilir değil'})
        self.cm = np.where(bad, np.maximum(np.abs(w), 10.0), w)
        self.w = self.cm / fc.EH_CM
        self.vec = vib['norm_mode'] / np.sqrt(AMU_ME)
        self.show = vib['modes']


def _transition_slopes(eng, surface, ref):
    """∂μ/∂Q (mod, 3): her modda ± yer değiştirmede geçiş dipolü."""
    dq = HT_STEP / np.sqrt(surface.w)
    pts = [(surface.x + s * d * v) * BOHR_ANG for d, v in zip(dq, surface.vec) for s in (1, -1)]
    done = [0]

    def tick():
        done[0] += 1
        progress.emit('hess', done=done[0], total=len(pts), kind='ht')
    progress.emit('status', msg='Geçiş dipolünün titreşimle değişimi')
    progress.emit('hess', done=0, total=len(pts), kind='ht')
    mu = np.array([r[2] for r in pool.gradients(eng, pts, True, tick, grad=False)]).reshape(-1, 2, 3)
    return (mu[:, 0] - mu[:, 1]) / (2 * dq[:, None])


def _excited(ctx, step, mol, level, o, model, ht, ground, h0, masses, e0, warnings):
    """Uyarılmış durum: (yüzey, J, K, ΔE adyabatik, μ₀, μ' (başlangıç koordinatında), ek bilgi)."""
    kind = 'tddft' if o['kind'] == 'auto' else o['kind']
    if kind not in ('tda', 'tddft'):
        raise QMError('E_UNSUP', 'Vibronik spektrum TDA ve TDDFT ile yapılır')
    root = int(o.get('opt_root') or 1)
    info, x = {'root': root, 'kind': kind}, np.asarray(mol.coords, float)
    if model == 'ah':
        progress.emit('status', msg='Uyarılmış durum geometrisi iyileştiriliyor')
        out, mol1, ok = _opt_excited(ctx, step, mol, level, dict(o, opt_root=root, nstates=max(root + 2, 3), convergence=o.get('convergence') or 'tight', meci=None), kind)
        info['opt'] = out
        if not ok:
            raise QMError('E_OPT', 'Uyarılmış durum iyileştirmesi yakınsamadı', hint='"Dikey gradyan" modelini deneyin')
        root, x = out['root'], np.asarray(mol1.coords, float)
        info['atoms'] = [[s, *map(float, c)] for s, c in zip(mol1.symbols, x)]
    base = engines.make(ctx, _grad_level(level), mol.with_coords(x.tolist()), None, dict(o, properties=[], cubes=None))
    if base.ref != 'r':
        base.close()
        raise QMError('E_UNSUP', 'Uyarılmış durumun vibronik yapısı kapalı kabuk taban durumunda hesaplanır')
    eng = StateEngine(base, level['method'], kind, root, root + 2)
    try:
        progress.emit('status', msg='Uyarılmış durum gradyanı')
        e1, g = eng.energy_gradient(x, need_grad=True)
        mu, info['vertical_eV'] = eng.dipole_au(), float(eng.last['omega']) * HARTREE_EV
        gx = np.asarray(g).reshape(-1, 3)
        apt = None
        if model == 'vg':
            k = np.einsum('kax,ax->k', ground.vec, gx) / ground.w ** 2
            top, j = ground, np.eye(len(k))
        else:
            progress.emit('status', msg='Uyarılmış durumun titreşimleri')
            h1, apt = hess_mod.numeric(eng, x, STEP_ANG, dipole=ht)
            top = Surface('Uyarılmış durum', x, h1, masses, warnings)
            if model == 'vh':
                k = np.einsum('kax,ax->k', top.vec, gx) / top.w ** 2
                j, _, det, _ = fc.duschinsky(ground.vec, ground.x, top.vec, ground.x, masses * AMU_ME)
            else:
                j, k, det, rot = fc.duschinsky(ground.vec, ground.x, top.vec, top.x, masses * AMU_ME)
                mu, apt = mu @ rot, None if apt is None else apt.reshape(-1, 3) @ rot
            info['det'] = det
        de = e1 - e0 - (0.0 if model == 'ah' else 0.5 * float((top.w * k) @ (top.w * k)))
        slope = None
        if ht and model == 'vg':
            slope = _transition_slopes(eng, ground, mu)
        elif ht and apt is not None:                    # μ(Q') = μ + Q'·m; Q' = J·Q + K (dikey Hessian'da açılım noktası K)
            m = top.vec.reshape(len(top.w), -1) @ apt.reshape(-1, 3)
            slope, mu = j.T @ m, mu if model == 'vh' else mu + k @ m
        return top, j, k, de, mu, slope, info
    finally:
        eng.close()


def _final_molecule(mol, o):
    """Son durumun yükü ve çokluğu (uzun hesaptan önce denetlenir)."""
    f = o.get('final_state') or {}
    try:
        atoms = [[s, *map(float, c)] for s, c in zip(mol.symbols, mol.coords)]
        m1 = Molecule.from_job({'atoms': atoms, 'charge': int(f.get('charge', mol.charge + 1)), 'mult': int(f.get('mult', 2)), 'units': 'angstrom'})
    except (TypeError, ValueError) as e:
        raise QMError('E_INPUT', 'Son durumun yükü ya da çokluğu geçersiz') from e
    if (m1.charge, m1.mult) == (mol.charge, mol.mult):
        raise QMError('E_INPUT', 'Son durum başlangıç durumuyla aynı', hint='Yükü ya da çokluğu değiştirin')
    return m1


def _charged(ctx, step, mol, m1, level, o, model, ground, masses, e0, warnings):
    """Yükü/çokluğu farklı son durum: kendi SCF'si ve analitik Hessian'ı."""
    m1 = m1.with_coords(np.asarray(mol.coords, float).tolist())
    lv = dict(level, ref='u' if m1.mult > 1 and level.get('ref') in (None, 'auto', 'r') else level.get('ref'))
    sub, info = SubContext(ctx, 'son.tmp'), {'charge': m1.charge, 'mult': m1.mult}
    eng = engines.make(sub, lv, m1, step.get('solvent'), dict(o, properties=[], cubes=None))
    try:
        progress.emit('status', msg='Son durum')
        e1, g = eng.energy_gradient(m1.coords, need_grad=True)
        info['vertical_eV'] = (e1 - e0) * HARTREE_EV
        if model == 'vg':
            k = np.einsum('kax,ax->k', ground.vec, np.asarray(g).reshape(-1, 3)) / ground.w ** 2
            return ground, np.eye(len(k)), k, e1 - e0 - 0.5 * float((ground.w * k) @ (ground.w * k)), np.array([1.0, 0, 0]), None, info
        if model == 'ah':
            progress.emit('status', msg='Son durumun geometrisi iyileştiriliyor')
            ok, x, _, en = optimizer.run_smart(eng, sub, m1, o.get('convergence') or 'tight', 200, preopt=False)
            if not ok:
                raise QMError('E_OPT', 'Son durumun iyileştirmesi yakınsamadı')
            m1, e1 = m1.with_coords(np.asarray(x).tolist()), float(en[-1])
            info['atoms'] = [[s, *map(float, c)] for s, c in zip(m1.symbols, np.asarray(x))]
    finally:
        eng.close()
        if model == 'vg':
            sub.remove()
    try:
        progress.emit('status', msg='Son durumun titreşimleri')
        frequencies(sub, {'type': 'freq', 'level': lv, 'solvent': step.get('solvent'), 'options': {'isotopes': o.get('isotopes')}}, m1)
        top = Surface('Son durum', m1.coords, np.load(sub.path('hessian.npy')), masses, warnings)
    finally:
        sub.remove()
    if model == 'ah':
        j, k, info['det'], _ = fc.duschinsky(ground.vec, ground.x, top.vec, top.x, masses * AMU_ME)
        return top, j, k, e1 - e0, np.array([1.0, 0, 0]), None, info
    k = np.einsum('kax,ax->k', top.vec, np.asarray(g).reshape(-1, 3)) / top.w ** 2
    j, _, info['det'], _ = fc.duschinsky(ground.vec, ground.x, top.vec, ground.x, masses * AMU_ME)
    return top, j, k, e1 - e0 - 0.5 * float((top.w * k) @ (top.w * k)), np.array([1.0, 0, 0]), None, info


def spectrum(w0, w1, j, k, de, mu, slope, temperature, emission, keep=250):
    """Bant eğrisi (cm⁻¹ ızgarasında S(ν̃), a.b.² / cm⁻¹) ve 0 K geçişleri."""
    sigma = FINE_CM / fc.EH_CM / np.sqrt(8 * np.log(2))
    zero = (de + (0.5 if not emission else -0.5) * (w1.sum() - w0.sum())) * fc.EH_CM
    reorg = 0.5 * float(np.sum((w1 * k) ** 2)) * fc.EH_CM
    var = np.sqrt(max(reorg, 100.0) * max(float(w1.max()), 2 * fc.KB_EH * temperature) * fc.EH_CM)
    lo, hi = -300 - 14 * fc.KB_EH * temperature * fc.EH_CM - (3 * var if temperature > 1 else 0), 2 * reorg + 6 * var + 4000
    x = np.arange(np.floor(lo / 10), np.ceil(hi / 10) + 1) * 10.0
    grid = zero + (-x if emission else x)
    s = fc.lineshape(w0, w1, j, k, de, grid / fc.EH_CM, mu, slope, temperature=temperature, sigma=sigma, emission=emission) / fc.EH_CM
    order = np.argsort(grid)
    grid, s = grid[order], np.maximum(s[order], 0)
    big = np.where((s > 1e-5 * s.max()) & (grid > 0))[0]
    a, b = max(0, big[0] - 8), min(len(s), big[-1] + 9)
    st = fc.Sticks(w0, w1, j, k, mu, slope)
    total = fc.total_strength(w0, j, k, mu, slope)
    out, part = st.run(total, keep=keep)
    sgn = -1 if emission else 1
    lines = [{'cm': round(zero + sgn * float(sum(q * w1[i] for i, q in v)) * fc.EH_CM, 2), 'share': round(y / total, 7),
              'to': [[int(i) + 1, int(q)] for i, q in v]} for v, y in out]
    return {'zero_cm': round(zero, 2), 'nu': grid[a:b], 's': s[a:b], 'lines': lines, 'part': round(part, 5), 'strength': total,
            'reorg_cm': round(reorg, 2), 'S': np.round(0.5 * w1 * k * k, 5).tolist()}


@task('vibronic')
def vibronic(ctx, step, mol):
    level = prepare(ctx, step)
    if level['method'] not in AB_INITIO:
        raise QMError('E_UNSUP', 'Vibronik spektrum HF ve DFT düzeyinde hesaplanır', hint='Yöntem olarak bir DFT fonksiyoneli seçin')
    o = _opts(dict(step, options=dict(step.get('options') or {}, spin='singlet')))
    final = o.get('final') or 'excited'
    model = o.get('model') or 'vg'
    band = o.get('band') or 'absorption'
    if final not in ('excited', 'charge') or model not in MODELS or band not in ('absorption', 'emission', 'both'):
        raise QMError('E_INPUT', 'Vibronik spektrum seçenekleri geçersiz')
    temp = _float(o, 'temperature', 298.15, 0.0, 3000.0, 'Sıcaklık')
    ht = bool(o.get('herzberg_teller')) and final == 'excited'
    if final == 'excited' and (step.get('solvent') or {}).get('model') not in (None, '', 'none', 'gas'):
        raise QMError('E_UNSUP', 'Vibronik spektrum gaz fazında hesaplanır', hint='Çözücüyü kapatın; çözücü kaymasını uyarılmış durum işinden okuyun')
    if o.get('field') or o.get('point_charges'):
        raise QMError('E_UNSUP', 'Vibronik spektrum dış alanda ya da nokta yüklerle hesaplanmaz')
    if len(mol.symbols) < 2:
        raise QMError('E_INPUT', 'Tek atomun titreşimi yok')
    other = _final_molecule(mol, o) if final == 'charge' else None
    progress.emit('status', msg='Taban durumun titreşimleri')
    fopts = {k: v for k, v in o.items() if k in ('isotopes', 'properties', 'hessian')}
    res, mol = frequencies(ctx, dict(step, options=dict(fopts, temperature=max(temp, 1.0))), mol)
    warnings = res.setdefault('warnings', [])
    masses = np.asarray(mass_mod.masses(mol.symbols, o.get('isotopes')), float)
    h0, e0 = np.load(ctx.path('hessian.npy')), res['energy']['total_Eh']
    ground = Surface('Taban durum', mol.coords, h0, masses, warnings)
    first = len(warnings)
    top, j, k, de, mu, slope, info = (_excited(ctx, step, mol, level, o, model, ht, ground, h0, masses, e0, warnings) if final == 'excited' else
                                      _charged(ctx, step, mol, other, level, o, model, ground, masses, e0, warnings))
    if info.get('det', 1.0) < 0.8:
        warnings.append({'code': 'W_VIB_DUSCH', 'msg': f"İki durumun normal modları tam örtüşmüyor (|det J| = {info['det']:.2f}): geometri değişimi büyük, bant yaklaşıktır"})
    for w in warnings[first:]:
        progress.emit('warn', **w)
    progress.emit('status', msg='Bant biçimi')
    v = {'final': final, 'model': model, 'ht': slope is not None, 'temperature': temp, 'fwhm_cm': FINE_CM, 'adiabatic_eV': de * HARTREE_EV,
         'zero_eV': (de + 0.5 * float(top.w.sum() - ground.w.sum())) * HARTREE_EV, 'mu_au': np.round(mu, 7).tolist(), **info,
         'freqs_initial': np.round(ground.cm, 3).tolist(), 'freqs_final': np.round(top.cm, 3).tolist(), 'K': np.round(k * np.sqrt(top.w), 5).tolist()}
    v['strength_f'] = 2 / 3 * info['vertical_eV'] / HARTREE_EV * float(mu @ mu) if final == 'excited' else None
    curves = {}
    if band in ('absorption', 'both') or final == 'charge':
        a = spectrum(ground.w, top.w, j, k, de, mu, slope, temp, False)
        if final == 'excited':
            a['eps'] = 2 / 3 * a['nu'] / fc.EH_CM * a['s'] / EPS_F
            v['band_f'] = float(a['eps'].sum() * 10.0 * EPS_F)
        curves['absorption'] = a
    if band in ('emission', 'both') and final == 'excited':
        rj, rk, rm, rs = fc.reverse(j, k, mu, slope)
        a = spectrum(top.w, ground.w, rj, rk, de, rm, rs, temp, True)
        rate = 4 / 3 * (a['nu'] / fc.EH_CM) ** 3 * ALPHA ** 3 * a['s'] / AU_S            # s⁻¹ / cm⁻¹
        a['rate'] = rate
        v['rate_s'] = float(rate.sum() * 10.0)
        v['lifetime_ns'] = 1e9 / v['rate_s'] if v['rate_s'] > 0 else None
        curves['emission'] = a
    for name, a in curves.items():
        y = a.get('eps', a.get('rate', a['s'] / a['strength']))
        a['y'] = [float(f'{t:.5g}') for t in y]
        a['nu'] = np.round(a['nu'], 2).tolist()
        a['peak_cm'] = a['nu'][int(np.argmax(y))]
        for q in ('s', 'eps', 'rate'):
            a.pop(q, None)
    v['bands'] = curves
    v['duschinsky'] = None if model == 'vg' else 'vibronic.json'
    with open(ctx.path('vibronic.json'), 'w', encoding='utf-8') as g:
        json.dump({'schema': 1, 'J': np.round(j, 5).tolist(), 'K_au': np.round(k, 5).tolist(), 'freqs_initial': v['freqs_initial'], 'freqs_final': v['freqs_final'],
                   'modes_final': np.round(top.show, 5).tolist(), 'dipole_slopes_au': None if slope is None else np.round(slope, 8).tolist()}, g, separators=(',', ':'))
    res['files'].append({'name': 'vibronic.json', 'kind': 'vibronic'})
    progress.emit('file', name='vibronic.json', kind='vibronic')
    res['vibronic'] = v
    return res, mol
