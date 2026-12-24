"""Titreşimsel dairesel dikroizm (VCD): atomik eksenel tensörler ve dönme şiddetleri.

Manyetik alan altındaki dalga işlevinin (GIAO) ve çekirdek yer değiştirmesinin birinci mertebe değişimleri kullanılır
(P. J. Stephens, J. Phys. Chem. 89, 748 (1985); J. R. Cheeseman ve ark., Chem. Phys. Lett. 252, 211 (1996)):

    G[λ, α, β] = ∂μ_mag,β / ∂Ṙ_λα = 2 ⟨ψ'_β | ∂Ψ/∂R_λα⟩ + (Z_λ/2) ε_βγα R_λγ ,   ∂Ψ/∂B_β = i ψ'_β

Kapalı ya da açık kabuk tek belirleyicide ⟨∂Ψ/∂B|∂Ψ/∂R⟩ = Σ_i ⟨φ_i^B| 1 − P |φ_i^R⟩ (P: dolu orbitaller).
Dönme şiddeti (normal koordinat Q, kütle mₑ biriminde): R = ½ (∂μ/∂Q)·(∂μ_mag/∂Q̇); başlangıç noktasından bağımsızdır.
"""
import numpy as np

ALPHA = 7.2973525693e-3
DEBYE2 = 2.541746473e-18 ** 2           # (e·a₀)² → esu²·cm²
AMU_ME = 1822.888486209
UNIT = 1e44                             # dönme şiddeti 10⁻⁴⁴ esu²·cm² biriminde verilir
EPS = np.zeros((3, 3, 3))
for _i, _j, _k in ((0, 1, 2), (1, 2, 0), (2, 0, 1)):
    EPS[_i, _j, _k], EPS[_i, _k, _j] = 1.0, -1.0


def axial_tensors(magnetic, mo1):
    """G (natm, 3, 3) a.b.: mo1 — Hessian yanıtı, spin başına atom listesi [(3, nao, dolu)] (AO tabanında)."""
    mol = magnetic.mol
    natm, nao = mol.natm, mol.nao_nr()
    aos = mol.aoslice_by_atom()
    center = np.zeros((nao, 3))
    for a in range(natm):
        center[aos[a, 2]:aos[a, 3]] = mol.atom_coord(a)
    s = mol.intor('int1e_ovlp')
    with mol.with_common_orig((0.0, 0.0, 0.0)):
        r = mol.intor('int1e_r', comp=3)
        rd = mol.intor('int1e_irp', comp=9).reshape(3, 3, nao, nao)              # ⟨μ|r_γ ∂_α|ν⟩
    d = -mol.intor('int1e_ipovlp', comp=3)                                       # ⟨μ|∂_α ν⟩ = −⟨∂_α μ|ν⟩
    lon = -0.5 * np.einsum('bgd,mg,dmn->bmn', EPS, center, r)                    # ψ' içindeki London bölümünün ⟨χ_μ| … |χ_ν⟩'sü
    lond = -0.5 * np.einsum('bgd,mg,damn->bamn', EPS, center, rd)
    mo10 = magnetic.mo10()
    g = 1.0 if magnetic.unrestricted else 2.0
    out = np.zeros((natm, 3, 3))
    for k, (c, occ) in enumerate(zip(magnetic.c, magnetic.occ)):
        co = c[:, occ > 0]
        if not co.shape[1]:
            continue
        cb = np.einsum('pq,xqi->xpi', c, mo10[k])                         # ψ' orbital bölümü (AO)
        left = np.einsum('bmn,mi->bni', lon, co) + np.einsum('bmi,mn->bni', cb, s)            # ⟨ψ'_i|χ_ν⟩
        x = np.einsum('bni,nj->bij', left, co)
        leftd = np.einsum('bamn,mi->bani', lond, co) + np.einsum('bmi,amn->bani', cb, d)      # ⟨ψ'_i|∂_α χ_ν⟩
        cd = np.einsum('mj,amn->ajn', co, d)
        for a in range(natm):
            p0, p1 = aos[a, 2:]
            u = np.asarray(mo1[k][a])
            t = np.einsum('bni,ani->ab', left, u) - np.einsum('bani,ni->ab', leftd[:, :, p0:p1], co[p0:p1])
            y = np.einsum('mj,mn,ani->aji', co, s, u, optimize=True) - np.einsum('ajn,ni->aji', cd[:, :, p0:p1], co[p0:p1])
            out[a] += 2 * g * (t - np.einsum('bij,aji->ab', x, y))
    z = mol.atom_charges()
    for a in range(natm):
        out[a] += 0.5 * z[a] * np.einsum('bga,g->ab', EPS, mol.atom_coord(a))
    return out


def rotational_strengths(norm_mode, apt, aat):
    """Mod başına dönme şiddeti (10⁻⁴⁴ esu²·cm²). norm_mode: (mod, atom, 3) kütle ağırlıklı normal koordinat vektörü, bohr/(bohr·√amu)."""
    p = np.einsum('kax,axb->kb', norm_mode, apt)
    m = np.einsum('kax,axb->kb', norm_mode, aat)
    return 0.5 * np.einsum('kb,kb->k', p, m) / AMU_ME * ALPHA * DEBYE2 * UNIT
