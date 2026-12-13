"""Kutuplanabilirlik ve hiperkutuplanabilirlikler (HF/DFT).

α (statik): birleşik pertürbasyonlu HF/KS yanıt denklemi, analitik.
α(ω) (dinamik): frekansa bağlı doğrusal yanıt (TDHF/TDDFT), verilen dalga boylarında.
β (statik): HF'de analitik (2n+1 kuralı); DFT'de analitik α'nın sonlu alan türevi
    β_ijk = ∂α_ij/∂F_k (DFT çekirdeğinin üçüncü türevi gerekmez).
γ (statik): analitik α'nın ikinci sonlu alan türevi, γ_iijj = ∂²α_ii/∂F_j²;
    ortalama γ = (1/5) Σ_ij γ_iijj (statik γ tam simetrik).
Taylor açılımı: μ(F) = μ0 + αF + ½βF² + (1/6)γF³.
Birimler: atomik birim; α ayrıca Å³ (= 10⁻²⁴ esu), β 10⁻³⁰ esu, γ 10⁻³⁶ esu.
"""
import numpy as np

from .. import engines, progress
from ..errors import QMError
from ..job import task
from ..level import AB_INITIO
from ..units import BOHR_ANG
from .common import collect, prepare

ALPHA_ANG3 = BOHR_ANG ** 3                 # 1 au α = 0.148185 Å³
BETA_ESU30 = 8.639418e-3                  # 1 au β = 8.6394e-33 esu = 8.6394e-3 × 10⁻³⁰ esu
GAMMA_ESU36 = 5.0367e-4                   # 1 au γ = 5.0367e-40 esu = 5.0367e-4 × 10⁻³⁶ esu
HC_NM_EH = 45.56335252767                 # λ (nm) = 45.5634 / ω (Eh)
FIELD_STEP = 0.003                         # au


def alpha_summary(a):
    a = np.asarray(a, dtype=float)
    a = 0.5 * (a + a.T)
    w = np.linalg.eigvalsh(a)
    iso = float(np.trace(a) / 3)
    xx, yy, zz = a[0, 0], a[1, 1], a[2, 2]
    xy, xz, yz = a[0, 1], a[0, 2], a[1, 2]
    aniso = float(np.sqrt(0.5 * ((xx - yy) ** 2 + (yy - zz) ** 2 + (zz - xx) ** 2 + 6 * (xy ** 2 + xz ** 2 + yz ** 2))))
    return {'tensor_au': a.tolist(), 'iso_au': iso, 'aniso_au': aniso, 'principal_au': w.tolist(),
            'iso_ang3': iso * ALPHA_ANG3, 'aniso_ang3': aniso * ALPHA_ANG3}


def beta_summary(b, mu_au):
    b = np.asarray(b, dtype=float)
    vec = np.array([sum(b[i, j, j] + b[j, i, j] + b[j, j, i] for j in range(3)) / 3 for i in range(3)])
    tot = float(np.linalg.norm(vec))
    out = {'tensor_au': b.tolist(), 'vector_au': vec.tolist(), 'total_au': tot, 'total_esu30': tot * BETA_ESU30}
    mn = float(np.linalg.norm(mu_au))
    if mn > 1e-6:
        par = float(0.6 * vec @ (np.asarray(mu_au) / mn))  # β_∥ = (3/5) β_vec · μ̂
        out['parallel_au'] = par
        out['parallel_esu30'] = par * BETA_ESU30
    return out


def _field_engine(ctx, level, mol, solvent, opts, base, field):
    o = {k: v for k, v in opts.items() if k not in ('properties', 'cubes')}
    o['field'] = list(field)
    o['chk_name'] = 'polar-field.h5'
    eng = engines.make(ctx, level, mol, solvent, o)
    eng._dm = base._dm
    eng.level = dict(eng.level, scf=dict(eng.level['scf'], conv='verytight'))
    return eng


@task('polar')
def polarizability(ctx, step, mol):
    level = prepare(ctx, step)
    if level['method'] not in AB_INITIO:
        raise QMError('E_UNSUP', 'Kutuplanabilirlik yalnız HF ve DFT ile hesaplanır', hint='HF ya da DFT yöntemi seçin')
    opts = dict(step.get('options') or {})
    if opts.get('field'):
        raise QMError('E_UNSUP', 'Kutuplanabilirlik hesabında ayrıca dış alan verilemez')
    want_beta = bool(opts.get('beta'))
    want_gamma = bool(opts.get('gamma'))
    waves = opts.get('wavelengths_nm') or []
    if not isinstance(waves, (list, tuple)) or len(waves) > 12:
        raise QMError('E_INPUT', 'Dalga boyu listesi en çok 12 değer olmalı')
    try:
        waves = [float(x) for x in waves]
    except (TypeError, ValueError) as e:
        raise QMError('E_INPUT', 'Dalga boyu geçersiz') from e
    if any(not 100.0 <= w <= 100000.0 for w in waves):
        raise QMError('E_INPUT', 'Dalga boyu 100–100000 nm aralığında olmalı')
    h = float(opts.get('field_step') or FIELD_STEP)
    if not 1e-4 <= h <= 0.01:
        raise QMError('E_INPUT', 'Sonlu alan adımı 0.0001–0.01 au aralığında olmalı')

    eng = engines.make(ctx, level, mol, step.get('solvent'), opts)
    try:
        if eng.ref == 'ro':
            raise QMError('E_UNSUP', 'Kutuplanabilirlik RO referansta hesaplanamıyor', hint='U referans seçin')
        eng.level = dict(eng.level, scf=dict(eng.level['scf'], conv='verytight'))
        eng.energy_gradient(mol.coords, need_grad=False)
        res = {'files': []}
        collect(eng, ctx, mol, level, res)
        progress.emit('status', msg='Statik kutuplanabilirlik (yanıt denklemi) hesaplanıyor')
        a0 = eng.polarizability_au()
        mu_au = np.asarray(eng.dipole_au())
        out = {'alpha': alpha_summary(a0), 'method': {'alpha': 'analytic'}}
        if waves:
            dyn = []
            for w in waves:
                om = HC_NM_EH / w
                progress.emit('status', msg=f'Dinamik kutuplanabilirlik: {w:g} nm')
                a = eng.polarizability_freq_au(om)
                dyn.append({'wavelength_nm': w, 'omega_Eh': om, **alpha_summary(a)})
            out['alpha_dynamic'] = dyn
        if want_beta or want_gamma:
            analytic_beta = want_beta and level['method'] == 'hf' and not want_gamma
            if analytic_beta:
                progress.emit('status', msg='Birinci hiperkutuplanabilirlik (analitik) hesaplanıyor')
                out['beta'] = beta_summary(eng.hyperpolarizability_au(), mu_au)
                out['method']['beta'] = 'analytic'
            else:
                alphas = {}
                total = 6
                for n, (k, sgn) in enumerate([(k, sgn) for k in range(3) for sgn in (+1, -1)]):
                    progress.emit('status', msg=f'Sonlu alan kutuplanabilirliği {n + 1}/{total}')
                    f = np.zeros(3)
                    f[k] = sgn * h
                    fe = _field_engine(ctx, level, mol, step.get('solvent'), opts, eng, f)
                    try:
                        fe.energy_gradient(mol.coords, need_grad=False)
                        alphas[(k, sgn)] = np.asarray(fe.polarizability_au())
                    finally:
                        fe.close()
                if want_beta:
                    b = np.zeros((3, 3, 3))
                    for k in range(3):
                        b[:, :, k] = (alphas[(k, 1)] - alphas[(k, -1)]) / (2 * h)
                    b = (b + b.transpose(1, 2, 0) + b.transpose(2, 0, 1) + b.transpose(0, 2, 1)
                         + b.transpose(1, 0, 2) + b.transpose(2, 1, 0)) / 6  # statik β tam simetrik
                    out['beta'] = beta_summary(b, mu_au)
                    out['method']['beta'] = 'finite_field'
                if want_gamma:
                    g = np.zeros((3, 3))
                    for j in range(3):
                        d2 = (alphas[(j, 1)] - 2 * np.asarray(a0) + alphas[(j, -1)]) / h ** 2
                        g[:, j] = np.diag(d2)
                    g_sym = 0.5 * (g + g.T)  # γ_iijj = γ_jjii
                    avg = float(g_sym.sum() / 5)
                    out['gamma'] = {'iijj_au': g_sym.tolist(), 'average_au': avg, 'average_esu36': avg * GAMMA_ESU36}
                    out['method']['gamma'] = 'finite_field'
                out['field_step_au'] = h
        res['polarizability'] = out
    finally:
        eng.close()
    return res, mol
