"""Kavramsal DFT tanımlayıcıları (aynı geometride, aynı düzeyde N−1, N, N+1 elektron).

Dikey iyonlaşma enerjisi I = E(N−1) − E(N), elektron ilgisi A = E(N) − E(N+1).
Kimyasal potansiyel μ = −(I + A)/2, sertlik η = I − A, yumuşaklık S = 1/η,
elektrofilisite ω = μ² / (2η)  (Parr, Szentpály, Liu, JACS 121, 1922 (1999)).
Yoğunlaştırılmış Fukui işlevleri Hirshfeld yükleriyle (Yang ve Mortier, JACS 108, 5708 (1986)):
f⁺_k = q_k(N) − q_k(N+1) (nükleofil saldırısı), f⁻_k = q_k(N−1) − q_k(N) (elektrofil saldırısı),
f⁰_k = (f⁺ + f⁻)/2; ikili tanımlayıcı Δf = f⁺ − f⁻.
Orbital (Koopmans) tahminleri de verilir: I ≈ −ε_HOMO, A ≈ −ε_LUMO.
"""
import numpy as np

from .. import engines, progress
from ..errors import QMError
from ..geom import Molecule
from ..units import HARTREE_EV


def _ion_mult(mol, dn):
    """N + dn elektronlu iyon için çokluk: kapalı kabuktan ikili; açık kabukta bir azaltılır."""
    m = mol.mult
    return m - 1 if m > 1 else 2


def _ion_energy(ctx, level, mol, solvent, options, dn):
    ion = Molecule(mol.symbols, mol.coords, mol.charge - dn, _ion_mult(mol, dn))
    lv = dict(level)
    if lv.get('ref') == 'r':
        lv['ref'] = 'auto'
    opts = {k: v for k, v in (options or {}).items() if k not in ('properties', 'cubes')}
    opts['chk_name'] = 'cdft-cation.h5' if dn < 0 else 'cdft-anion.h5'
    eng = engines.make(ctx, lv, ion, solvent, opts)
    try:
        e, _ = eng.energy_gradient(ion.coords, need_grad=False)
        q = None
        if hasattr(eng, 'hirshfeld_charges'):
            q = eng.hirshfeld_charges()
        return float(e), q
    finally:
        eng.close()


def descriptors(ctx, level, mol, solvent, options, e0, q0, orbitals=None):
    out = {'method': 'delta_scf', 'warnings': []}
    res = {}
    for name, dn in (('cation', -1), ('anion', +1)):
        progress.emit('status', msg='Kavramsal DFT: ' + ('katyon' if dn < 0 else 'anyon') + ' hesaplanıyor')
        try:
            res[name] = _ion_energy(ctx, level, mol, solvent, options, dn)
        except QMError as e:
            out['warnings'].append({'code': 'W_CDFT', 'msg': f"{'Katyon' if dn < 0 else 'Anyon'} hesabı yapılamadı: {e.msg}"})
    ev = HARTREE_EV
    if 'cation' in res:
        out['IP_eV'] = (res['cation'][0] - e0) * ev
        out['E_cation_Eh'] = res['cation'][0]
    if 'anion' in res:
        out['EA_eV'] = (e0 - res['anion'][0]) * ev
        out['E_anion_Eh'] = res['anion'][0]
    if 'IP_eV' in out and 'EA_eV' in out:
        i, a = out['IP_eV'], out['EA_eV']
        out['mu_eV'] = -(i + a) / 2
        out['chi_eV'] = (i + a) / 2
        out['eta_eV'] = i - a
        if out['eta_eV'] > 1e-6:
            out['S_per_eV'] = 1.0 / out['eta_eV']
            out['omega_eV'] = out['mu_eV'] ** 2 / (2 * out['eta_eV'])
    if q0 is not None:
        q0 = np.asarray(q0)
        f = {}
        if 'anion' in res and res['anion'][1] is not None:
            f['f_plus'] = (q0 - np.asarray(res['anion'][1])).tolist()
        if 'cation' in res and res['cation'][1] is not None:
            f['f_minus'] = (np.asarray(res['cation'][1]) - q0).tolist()
        if 'f_plus' in f and 'f_minus' in f:
            fp, fm = np.asarray(f['f_plus']), np.asarray(f['f_minus'])
            f['f_zero'] = ((fp + fm) / 2).tolist()
            f['dual'] = (fp - fm).tolist()
            if 'omega_eV' in out:
                f['omega_local_eV'] = (out['omega_eV'] * fp).tolist()
        if f:
            f['charges'] = 'hirshfeld'
            out['fukui'] = f
    if orbitals and orbitals.get('homo_eV') is not None and orbitals.get('lumo_eV') is not None:
        out['koopmans'] = {'IP_eV': -orbitals['homo_eV'], 'EA_eV': -orbitals['lumo_eV']}
    if not out['warnings']:
        del out['warnings']
    return out
