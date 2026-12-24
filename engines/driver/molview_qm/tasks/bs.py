"""Kırık simetri (BS) çözümü ve Heisenberg eşleşme sabiti J.

Yüksek spinli (HS) çözümün spin yoğunluğu seçilen atomlarda ters çevrilir ya da parçaların ayrı yoğunlukları ters
spinle birleştirilir; bu başlangıçtan U-SCF kırık simetri çözümüne götürülür. Ĥ = −2J Ŝ₁·Ŝ₂ uzlaşımıyla
    J = −(E_HS − E_BS) / (⟨S²⟩_HS − ⟨S²⟩_BS)
Yamaguchi ve ark., Chem. Phys. Lett. 149, 537 (1988); Soda ve ark., Chem. Phys. Lett. 319, 223 (2000).
J < 0 antiferromanyetik (düşük spin kararlı), J > 0 ferromanyetik eşleşmedir.
"""
import numpy as np

from .. import engines, progress
from ..errors import QMError
from ..geom import Molecule, fragments_from
from ..job import task
from ..level import AB_INITIO
from ..units import HARTREE_KCAL
from .common import collect, prepare

EH_CM = 219474.6313632


@task('bs')
def broken_symmetry(ctx, step, mol):
    level = prepare(ctx, step)
    if level['method'] not in AB_INITIO:
        raise QMError('E_UNSUP', 'Kırık simetri hesabı HF ve DFT ile yapılır')
    opts = dict(step.get('options') or {})
    hs_mult = int(opts.get('hs_mult') or mol.mult + 2)
    if hs_mult <= mol.mult or (hs_mult - mol.mult) % 2:
        raise QMError('E_INPUT', 'Yüksek spin çokluğu, molekülün çokluğundan çift sayı kadar büyük olmalı')
    start = str(opts.get('start') or 'flip')
    n = len(mol.symbols)
    level = dict(level, ref='u')
    flip, frags = [], None
    if start == 'flip':
        flip = sorted({int(i) - 1 for i in opts.get('flip') or []})
        if not flip or flip[0] < 0 or flip[-1] >= n or len(flip) == n:
            raise QMError('E_INPUT', 'Spini ters çevrilecek atomları seçin (en az bir, en çok N − 1 atom)')
    elif start == 'fragments':
        frags = fragments_from(mol, opts.get('fragments'))
        signs = [-1 if f.get('flip') else 1 for f in opts.get('fragments') or []] or [1] + [-1] * (len(frags) - 1)
        ms = sum(sg * (f.mult - 1) for sg, f in zip(signs, frags))
        if ms != mol.mult - 1:
            raise QMError('E_INPUT', f'Parça spinlerinin toplamı (Ms = {ms}/2) molekülün çokluğuyla ({mol.mult}) uyuşmuyor',
                          hint='Parça çokluklarını ve ters spinli parçayı gözden geçirin')
    else:
        raise QMError('E_INPUT', f'Bilinmeyen kırık simetri başlangıcı: {start}')

    progress.emit('status', msg=f'Yüksek spinli çözüm hesaplanıyor (çokluk {hs_mult})')
    hs = engines.make(ctx, level, Molecule(mol.symbols, mol.coords, mol.charge, hs_mult), step.get('solvent'),
                      {'chk_name': 'hs.h5', 'properties': [], 'field': opts.get('field')})
    eng = engines.make(ctx, level, mol, step.get('solvent'), opts)
    try:
        e_hs, _ = hs.energy_gradient(mol.coords, need_grad=False)
        s = hs.mf.get_ovlp()
        s2_hs = float(hs.mf.spin_square()[0])
        spin_hs = _atom_spins(hs.mf, s)
        if frags:
            dm = _fragment_density(ctx, level, mol, frags, signs, hs.mf.mol)
        else:
            dm = flipped_density(hs.mf.mol, s, np.asarray(hs.mf.make_rdm1()), flip)
        eng._dm = dm
        progress.emit('status', msg='Kırık simetri çözümü hesaplanıyor')
        ctx.prev_level_same = False
        e_bs, _ = eng.energy_gradient(mol.coords, need_grad=False)
        s2_bs = float(eng.mf.spin_square()[0])
        res = {}
        collect(eng, ctx, mol, level, res, gas_reference=False)
        ds2 = s2_hs - s2_bs
        j = -(e_hs - e_bs) / ds2 if abs(ds2) > 1e-6 else None
        smin = (mol.mult - 1) / 2
        out = {'start': start, 'flip': [i + 1 for i in flip], 'hs_mult': hs_mult, 'E_HS_Eh': float(e_hs), 'E_BS_Eh': float(e_bs),
               'S2_HS': s2_hs, 'S2_BS': s2_bs, 'dE_HS_BS_kcal': float(e_hs - e_bs) * HARTREE_KCAL,
               'J_cm': None if j is None else j * EH_CM, 'J_kcal': None if j is None else j * HARTREE_KCAL,
               'spins_HS': spin_hs, 'spins_BS': _atom_spins(eng.mf, s)}
        warns = res.setdefault('warnings', [])
        pure = smin * (smin + 1)
        if s2_bs - pure < 0.05:
            out['collapsed'] = True
            warns.append({'code': 'W_BS', 'msg': 'SCF kırık simetri yerine saf spinli çözüme düştü (⟨S²⟩ ≈ ' + f'{s2_bs:.2f}'.replace('.', ',') +
                                                 '); bu yöntemde açık kabuklu tekli çözüm bulunamadı'})
        elif j is not None:
            # Spin izdüşümü: E(S) = −J S(S+1) + sabit → düşük spinli saf durumun enerjisi
            out['E_LS_Eh'] = float(e_bs + j * (s2_bs - pure))
            out['ladder'] = [{'S': q / 2, 'E_cm': float(-j * EH_CM * (q / 2 * (q / 2 + 1) - pure))} for q in range(mol.mult - 1, hs_mult, 2)]
        for w in warns:
            progress.emit('warn', **w)
        if not warns:
            res.pop('warnings')
        res['bs'] = out
    finally:
        hs.close()
        eng.close()
    return res, mol


def _atom_spins(mf, s):
    from ..props import population as pop
    a, b = pop.spin_dms(mf)
    _, sp = pop.mulliken(mf.mol, s, a, b)
    return [round(float(x), 4) for x in sp]


def flipped_density(pmol, s, dm, atoms):
    """HS yoğunluğundan başlangıç: toplam yoğunluk aynı kalır, spin yoğunluğu (dik tabanda) seçilen atomlarda
    ters çevrilir; iki bölge arasındaki spin blokları sıfırlanır."""
    w, v = np.linalg.eigh(s)
    w = np.maximum(w, 1e-12)
    sh, si = (v * np.sqrt(w)) @ v.T, (v / np.sqrt(w)) @ v.T
    m = sh @ (dm[0] - dm[1]) @ sh
    sel = np.zeros(pmol.nao_nr(), dtype=bool)
    ao = pmol.aoslice_by_atom()
    for i in atoms:
        sel[ao[i][2]:ao[i][3]] = True
    m[np.ix_(sel, sel)] *= -1
    m[np.ix_(sel, ~sel)] = 0
    m[np.ix_(~sel, sel)] = 0
    m = si @ m @ si
    t = dm[0] + dm[1]
    return np.array([0.5 * (t + m), 0.5 * (t - m)])


def _fragment_density(ctx, level, mol, frags, signs, pmol):
    """Parçaların kendi U-SCF yoğunluklarının blok birleşimi; işareti −1 olan parçada α ve β yer değiştirir."""
    dm = np.zeros((2, pmol.nao_nr(), pmol.nao_nr()))
    ao = pmol.aoslice_by_atom()
    for k, (f, sg) in enumerate(zip(frags, signs)):
        progress.emit('status', msg=f'Başlangıç için parça {k + 1}/{len(frags)} hesaplanıyor')
        eng = engines.make(ctx, level, f.alone(), None, {'chk_name': f'frag{k + 1}.h5', 'properties': []})
        try:
            eng.energy_gradient(f.alone().coords, need_grad=False)
            d = np.asarray(eng.mf.make_rdm1())
        finally:
            eng.close()
        if sg < 0:
            d = d[::-1]
        idx = np.concatenate([np.arange(ao[i][2], ao[i][3]) for i in f.real])
        for q in (0, 1):
            dm[q][np.ix_(idx, idx)] = d[q]
    return dm
