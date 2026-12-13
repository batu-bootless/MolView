"""Atom yükleri, bağ dereceleri, orbital karakteri ve yerelleşmiş bağ analizi (HF/DFT).

Yükler: Mulliken, Löwdin, Hirshfeld, CM5, NPA (doğal atomik orbitaller), IAO; ESP uydurma
props/esp.py'de. Bağ dereceleri: Mayer (AO tabanında), Wiberg (NAO tabanında). IBO (kendinden
bağ orbitalleri): bağ, yalın çift ve iç kabuk sınıflandırması, atom katkılarıyla.

Kaynaklar:
  Mulliken, J. Chem. Phys. 23, 1833 (1955) · Löwdin, J. Chem. Phys. 18, 365 (1950)
  Hirshfeld, Theor. Chim. Acta 44, 129 (1977) · Marenich ve ark., JCTC 8, 527 (2012) (CM5)
  Reed, Weinstock, Weinhold, J. Chem. Phys. 83, 735 (1985) (NPA) · Mayer, CPL 97, 270 (1983)
  Wiberg, Tetrahedron 24, 1083 (1968) · Knizia, JCTC 9, 4834 (2013) (IAO/IBO)
"""
import numpy as np

CHARGE_SCHEMES = ('mulliken', 'lowdin', 'hirshfeld', 'cm5', 'npa', 'iao', 'mk', 'chelpg', 'resp')
ONE_CENTER = 0.90      # tek atomda bu kesirden fazlası: yalın çift / iç kabuk
TWO_CENTER = 0.90      # iki atomda toplam bu kesirden fazlası: iki merkezli bağ
BOND_ORDER_MIN = 0.05  # listelenen en küçük bağ derecesi


def spin_dms(mf):
    """(Pα, Pβ) AO yoğunluk matrisleri; kısıtlı hesapta P/2, P/2."""
    dm = np.asarray(mf.make_rdm1())
    if dm.ndim == 3:
        return dm[0], dm[1]
    return dm / 2, dm / 2


def _atom_sum(mol, v):
    out = np.zeros(mol.natm)
    for i, (_, _, p0, p1) in enumerate(mol.aoslice_by_atom()):
        out[i] = v[p0:p1].sum()
    return out


def mulliken(mol, s, dma, dmb):
    q = mol.atom_charges() - _atom_sum(mol, np.einsum('ij,ji->i', dma + dmb, s))
    spin = _atom_sum(mol, np.einsum('ij,ji->i', dma - dmb, s))
    return q, spin


def lowdin(mol, s, dma, dmb):
    from scipy.linalg import sqrtm
    s12 = np.real(sqrtm(s))
    pa = np.diag(s12 @ dma @ s12)
    pb = np.diag(s12 @ dmb @ s12)
    return mol.atom_charges() - _atom_sum(mol, pa + pb), _atom_sum(mol, pa - pb)


HIRSHFELD_GRID = 4


def hirshfeld(mol, dmt, grids=None, normalize=True):
    """Hirshfeld yükleri; serbest atom yoğunlukları aynı temel setteki küresel ortalamalı atom HF.

    Atom nüfusları sayısal ızgarada integrallenir; ızgara hatası (≈1e-5 e) toplamı net yükten saptırır.
    normalize=True iken nüfuslar toplam elektron sayısına orantılı ölçeklenir, böylece yükler tam olarak
    net yüke toplanır."""
    from pyscf.scf import hirshfeld as hmod
    from pyscf.dft import gen_grid
    if grids is None:
        grids = gen_grid.Grids(mol)
        grids.level = HIRSHFELD_GRID
        grids.verbose = 0
    q = np.asarray(hmod.hirshfeld_charges(mol, dmt, grids, verbose=0), dtype=float)
    if normalize:
        z = mol.atom_charges().astype(float)
        n = z - q
        tot = n.sum()
        if tot > 1e-8:
            q = z - n * (mol.nelectron / tot)
    return q


def cm5(mol, q_hirshfeld):
    from pyscf.scf import hirshfeld as hmod
    return np.asarray(hmod.cm5_charges(mol, hirshfeld=q_hirshfeld, verbose=0), dtype=float)


def nao_basis(mol, dmt, s):
    """NAO katsayıları (AO → NAO, ortonormal). Atom blokları AO sırasıyla aynıdır."""
    from pyscf.lo import nao

    class _Dm:  # nao() yalnız make_rdm1 çağırır; toplam yoğunluğu doğrudan veririz
        def make_rdm1(self):
            return dmt

    return nao.nao(mol, _Dm(), s)


def npa(mol, s, dma, dmb, c_nao):
    """Doğal popülasyon analizi: yükler, spin ve NAO tabanında yoğunluklar (Wiberg için)."""
    cs = c_nao.T @ s
    pa = cs @ dma @ cs.T
    pb = cs @ dmb @ cs.T
    occ_a, occ_b = np.diag(pa), np.diag(pb)
    q = mol.atom_charges() - _atom_sum(mol, occ_a + occ_b)
    spin = _atom_sum(mol, occ_a - occ_b)
    return q, spin, pa, pb


def _blocks(mol):
    return [(p0, p1) for _, _, p0, p1 in mol.aoslice_by_atom()]


def _pair_sums(mol, ma, mb):
    """W_AB = 2 Σ_{μ∈A, ν∈B} (Ma_μν Ma_νμ + Mb_μν Mb_νμ): kısıtlı hesapta Σ (M)_μν (M)_νμ."""
    bl = _blocks(mol)
    n = mol.natm
    w = np.zeros((n, n))
    ta = ma * ma.T
    tb = mb * mb.T
    for a in range(n):
        a0, a1 = bl[a]
        for b in range(a + 1, n):
            b0, b1 = bl[b]
            w[a, b] = w[b, a] = 2.0 * (ta[a0:a1, b0:b1].sum() + tb[a0:a1, b0:b1].sum())
    return w


def mayer(mol, s, dma, dmb):
    """Mayer bağ derecesi matrisi (ve atom değerlikleri satır toplamı)."""
    return _pair_sums(mol, dma @ s, dmb @ s)


def wiberg_nao(mol, pa_nao, pb_nao):
    """Wiberg bağ indisi NAO tabanında (ortonormal; S = 1)."""
    return _pair_sums(mol, pa_nao, pb_nao)


def bond_list(mat, min_order=BOND_ORDER_MIN):
    n = mat.shape[0]
    out = []
    for a in range(n):
        for b in range(a + 1, n):
            v = float(mat[a, b])
            if v >= min_order:
                out.append([a, b, round(v, 4)])
    return out


def _occupied(mf):
    c = mf.mo_coeff
    occ = mf.mo_occ
    if np.ndim(occ) == 2:
        return [(c[k][:, occ[k] > 0], k) for k in (0, 1)]
    if np.any((occ > 0) & (occ < 1.5)):
        # RO: çift dolu ve tek dolu orbitaller ayrı spinlerde
        ca = c[:, occ > 0]
        cb = c[:, occ > 1.5]
        return [(ca, 0), (cb, 1)]
    return [(c[:, occ > 0], None)]


def _iao_orth(mol, orbocc, s):
    from pyscf.lo import iao, orth
    a = iao.iao(mol, orbocc)
    return orth.vec_lowdin(a, s), iao.reference_mol(mol)


def iao_charges(mf, s):
    """Kendinden atomik orbital (IAO) yükleri; açık kabukta spin başına ayrı IAO."""
    mol = mf.mol
    q = mol.atom_charges().astype(float)
    spin = np.zeros(mol.natm)
    chans = _occupied(mf)
    for orbocc, k in chans:
        if orbocc.shape[1] == 0:
            continue
        c, pmol = _iao_orth(mol, orbocc, s)
        cs = c.T @ s
        pop_orb = cs @ orbocc
        occ = 2.0 if k is None else 1.0
        pop = _atom_sum(pmol, occ * np.einsum('ij,ij->i', pop_orb, pop_orb))
        q -= pop
        if k == 0:
            spin += pop
        elif k == 1:
            spin -= pop
    return q, (spin if len(chans) == 2 else None)


def _ncore(mol):
    """Kimyasal iç kabuk orbital sayısı (ECP'nin kapsadığı kabuklar düşülür)."""
    from pyscf.data import elements
    return int(elements.chemcore(mol))


def _localize(mol, orbs, iaos, s):
    from pyscf.lo import ibo
    if orbs.shape[1] == 0:
        return orbs
    if orbs.shape[1] == 1:
        return orbs
    return ibo.ibo(mol, orbs, iaos=iaos, s=s, verbose=0)


def ibo_analysis(mf, s, max_list=400):
    """Kendinden bağ orbitalleri: her biri için atom katkıları ve tür (iç kabuk / yalın çift / bağ / çok merkezli).

    İç kabuk ve değerlik uzayları ayrı yerelleştirilir; birlikte yerelleştirmek aynı atomdaki 1s ile
    yalın çifti karıştırır. Kısıtlı hesapta her yerel orbital bir elektron çiftidir; açık kabukta α ve β
    ayrı yerelleştirilir, her biri yarım çift sayılır. Özet: atom çifti başına iki merkezli bağ orbitali sayısı."""
    mol = mf.mol
    fock = np.asarray(mf.get_fock())
    ncore = _ncore(mol)
    items = []
    pairs = {}
    lone = np.zeros(mol.natm)
    for orbocc, k in _occupied(mf):
        if orbocc.shape[1] == 0:
            continue
        c, pmol = _iao_orth(mol, orbocc, s)
        nc = min(ncore, orbocc.shape[1])
        parts = [(_localize(mol, orbocc[:, :nc], c, s), True), (_localize(mol, orbocc[:, nc:], c, s), False)]
        f = fock if fock.ndim == 2 else fock[k]
        weight = 1.0 if k is None else 0.5
        for loc, is_core in parts:
            if loc.shape[1] == 0:
                continue
            coef = c.T @ s @ loc  # IAO tabanında (ortonormal)
            frac = np.zeros((pmol.natm, loc.shape[1]))
            for i, (_, _, p0, p1) in enumerate(pmol.aoslice_by_atom()):
                frac[i] = (coef[p0:p1] ** 2).sum(0)
            frac /= frac.sum(0, keepdims=True)
            eps = np.einsum('pi,pq,qi->i', loc, f, loc)
            for j in range(loc.shape[1]):
                order = np.argsort(-frac[:, j])
                f1 = float(frac[order[0], j])
                f2 = float(frac[order[1], j]) if mol.natm > 1 else 0.0
                if is_core:
                    kind = 'core'
                    atoms = [int(order[0])]
                elif f1 >= ONE_CENTER:
                    kind = 'lone'
                    atoms = [int(order[0])]
                    lone[order[0]] += weight
                elif f1 + f2 >= TWO_CENTER:
                    kind = 'bond'
                    atoms = sorted([int(order[0]), int(order[1])])
                    pairs[tuple(atoms)] = pairs.get(tuple(atoms), 0.0) + weight
                else:
                    kind = 'multi'
                    atoms = [int(a) for a in order if frac[a, j] >= 0.1]
                items.append({'kind': kind, 'atoms': atoms, 'spin': {None: 'ab', 0: 'a', 1: 'b'}[k],
                              'eps_Eh': float(eps[j]),
                              'contrib': [[int(a), round(float(frac[a, j]), 4)] for a in order[:4] if frac[a, j] >= 0.02]})
    items.sort(key=lambda x: x['eps_Eh'])
    out = {
        'orbitals': items[:max_list],
        'truncated': len(items) > max_list,
        'bonds': [[a, b, round(n, 2)] for (a, b), n in sorted(pairs.items())],
        'lone_pairs': [round(float(x), 2) for x in lone],
        'counts': {t: sum(1 for x in items if x['kind'] == t) for t in ('core', 'lone', 'bond', 'multi')},
    }
    return out


def orbital_character(mf, s, window=10, top=3):
    """HOMO−window … LUMO+window aralığındaki her MO için en büyük atom katkıları (Mulliken payı)
    ve baskın açısal momentum (s, p, d, f)."""
    mol = mf.mol
    labels = mol.ao_labels(fmt=False)
    lch = np.array([_lchar(lab[2]) for lab in labels])
    atom_of = np.array([lab[0] for lab in labels])

    def block(c, occ):
        occd = np.where(occ > 1e-6)[0]
        homo = int(occd.max()) if len(occd) else -1
        lo = max(0, homo - window)
        hi = min(c.shape[1], homo + 1 + window + 1)
        res = {}
        for i in range(lo, hi):
            w = c[:, i] * (s @ c[:, i])
            per_atom = np.bincount(atom_of, weights=w, minlength=mol.natm)
            per_l = np.bincount(lch, weights=w, minlength=7)
            order = np.argsort(-per_atom)[:top]
            res[str(i)] = {
                'atoms': [[int(a), round(float(per_atom[a]), 3)] for a in order if per_atom[a] > 0.02],
                'l': 'spdfghi'[int(np.argmax(per_l))],
                'l_frac': [round(float(x), 3) for x in per_l[:4]],
            }
        return res

    c, occ = mf.mo_coeff, mf.mo_occ
    if np.ndim(occ) == 2:
        return {'alpha': block(c[0], occ[0]), 'beta': block(c[1], occ[1])}
    return block(c, occ)


def _lchar(label):
    """AO etiketinden açısal momentum: '2px' → 1, '3dxy' → 2, '1s' → 0."""
    for ch in label:
        if ch in 'spdfghi':
            return 'spdfghi'.index(ch)
    return 0
