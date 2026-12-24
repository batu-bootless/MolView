"""TDA/CIS durumları arasında spin–yörünge eşleşmesi (SOC) ve SOC'li durumlar.

İşlemci: Breit–Pauli, iki elektronlu bölümü ortalama alanla (SOMF; Neese 2005) — props/magnetic.py::somf. Tek belirleyicili
başvurudan (RHF/RKS) tekli ve üçlü birli uyarılma durumları spin-orbital biçiminde yazılır:

    |I⟩ = Σ x_ia χ_στ a†_{aτ} i_{iσ} |0⟩ ,   ⟨I|O|J⟩ = Σ (O_ab δ_ij − O_ji δ_ab) ,   ⟨0|O|J⟩ = Σ O_ia

H = E_I δ_IJ + ⟨I|H_SO|J⟩ matrisi (S₀, n tekli, 3m üçlü alt düzey) köşegenleştirilir. Çıktılar: |⟨I|H_SO|J⟩| (cm⁻¹; üç alt
düzey üzerinden karelerin toplamının kökü), SOC'li uyarılma enerjileri ve osilatör şiddetleri, T₁ alt düzeylerinin
ışımalı ömürleri (vakum; durumlar arası dipoller aynı işlevlerden).
"""
import numpy as np

ALPHA = 7.2973525693e-3
CM = 219474.6313632
AU_S = 2.4188843265857e-17
PAULI = np.array([[[0, 1], [1, 0]], [[0, -1j], [1j, 0]], [[1, 0], [0, -1]]], dtype=complex)
SINGLET = np.eye(2) / np.sqrt(2)
TRIPLET = np.array([[[0, 0], [1, 0]], np.diag([1, -1]) / np.sqrt(2), [[0, 1], [0, 0]]], dtype=complex)      # M_S = +1, 0, −1


def analyse(cocc, cvir, somf, dip, mu0, singlets, triplets):
    """singlets, triplets: [(E Eh, x (dolu×boş), ‖x‖ = 1)]; somf: (3, nao, nao) sanal bölüm; dip: ⟨μ|r|ν⟩; mu0: taban durum dipolü (−Σr + çekirdek)."""
    def mo(a, l, r):
        return np.einsum('pi,xpq,qj->xij', l, a, r, optimize=True)
    h = [1j * mo(somf, cocc, cocc), 1j * mo(somf, cocc, cvir), 1j * mo(somf, cvir, cvir)]                     # oo, ov, vv
    d = [-mo(dip, cocc, cocc), -mo(dip, cocc, cvir), -mo(dip, cvir, cvir)]
    st = [(0.0, None, None, 'S0')]
    st += [(e, x, SINGLET, f'S{k + 1}') for k, (e, x) in enumerate(singlets)]
    st += [(e, x, c, f'T{k + 1}') for k, (e, x) in enumerate(triplets) for c in TRIPLET]
    n = len(st)
    v = np.zeros((n, n), dtype=complex)
    mu = np.zeros((3, n, n), dtype=complex)
    mu[:, 0, 0] = mu0
    pair = {}
    for a in range(n):
        for b in range(max(a, 1), n):
            xb, cb = st[b][1:3]
            if a == 0:
                v[0, b] = sum(np.vdot(h[1][k].conj(), xb) * (PAULI[k] * cb).sum() for k in range(3))
                mu[:, 0, b] = np.einsum('xia,ia->x', d[1], xb) * np.trace(cb)
                continue
            xa, ca = st[a][1:3]
            key = (id(xa), id(xb))
            if key not in pair:
                pair[key] = ([np.einsum('ia,ab,ib->', xa, m[2][k], xb, optimize=True) for m in (h, d) for k in range(3)],
                             [np.einsum('ia,ji,ja->', xa, m[0][k], xb, optimize=True) for m in (h, d) for k in range(3)],
                             float(np.vdot(xa, xb)))
            vv, oo, s = pair[key]
            part = np.einsum('st,ktu,su->k', ca.conj(), PAULI, cb)                # parçacık spini
            hole = np.einsum('st,kus,ut->k', ca.conj(), PAULI, cb)                # delik spini
            v[a, b] = sum(vv[k] * part[k] - oo[k] * hole[k] for k in range(3))
            spin = np.vdot(ca, cb)
            for k in range(3):
                mu[k, a, b] = spin * (vv[3 + k] - oo[3 + k] + s * mu0[k])
    for m in (v, *mu):
        m += np.triu(m, 1).conj().T
    return st, v, mu


def summary(st, v, mu, tol_cm=1e-3):
    """Arayüze giden özet: eşleşme tablosu, SOC'li düzeyler, T₁ ömürleri."""
    names = [s[3] for s in st]
    e = np.array([s[0] for s in st])
    groups = {}
    for k, m in enumerate(names):
        groups.setdefault(m, []).append(k)
    g = list(groups)
    pairs = []
    for i, a in enumerate(g):
        for b in g[i + 1:]:
            if a[0] == 'S' and b[0] == 'S':
                continue                                       # tekli–tekli eşleşme spin nedeniyle sıfır
            block = v[np.ix_(groups[a], groups[b])] * CM
            rec = {'a': a, 'b': b, 'soc_cm': float(np.linalg.norm(block))}
            if a[0] == 'S':
                rec['ms_cm'] = [float(abs(x)) for x in block[0]]
            pairs.append(rec)
    w, u = np.linalg.eigh(np.diag(e) + v)
    mt = np.einsum('pa,xpq,qb->xab', u.conj(), mu, u, optimize=True)
    levels = []
    for k in range(len(w)):
        p = {}
        for m, idx in groups.items():
            q = float((np.abs(u[idx, k]) ** 2).sum())
            if q > 5e-3:
                p[m] = round(100 * q, 2)
        de = float(w[k] - w[0])
        m2 = float((np.abs(mt[:, 0, k]) ** 2).sum())
        rec = {'E_eV': de * 27.211386245988, 'E_cm': de * CM, 'f': 2 / 3 * de * m2, 'parts': dict(sorted(p.items(), key=lambda t: -t[1])[:4])}
        rate = 4 / 3 * (ALPHA * de) ** 3 * m2 / AU_S if k else 0.0
        if rate > 0:
            rec['tau_s'] = 1 / rate
        levels.append(rec)
    out = {'pairs': pairs, 'levels': levels, 'ground_shift_cm': float((w[0] - e[0]) * CM)}
    t1 = [r for r in levels[1:] if r['parts'].get('T1', 0) > 50]
    if len(t1) == 3:
        k = [1 / r['tau_s'] for r in t1 if r.get('tau_s')]
        out['phosphorescence'] = {'E_eV': float(np.mean([r['E_eV'] for r in t1])), 'tau_s': [r.get('tau_s') for r in t1],
                                  'tau_avg_s': 3 / sum(k) if k and sum(k) > 0 else None,             # yüksek sıcaklık sınırı
                                  'zfs_cm': float(t1[-1]['E_cm'] - t1[0]['E_cm'])}
    return out


def run(mf, td_s, td_t):
    """Yakınsamış kısıtlı SCF ve aynı başvurunun tekli/üçlü TDA nesnelerinden özet."""
    from .magnetic import Magnetic
    m = Magnetic(mf)
    mol = m.mol
    c, occ = m.c[0], m.occ[0]
    vec = [[(float(e), np.sqrt(2) * np.asarray(x)) for e, (x, _) in zip(t.e, t.xy)] for t in (td_s, td_t)]
    q = mol.atom_charges()
    dip = mol.intor_symmetric('int1e_r', comp=3)
    mu0 = np.einsum('i,ix->x', q, mol.atom_coords()) - np.einsum('xij,ji->x', dip, mf.make_rdm1())
    return summary(*analyse(c[:, occ > 0], c[:, occ == 0], m.somf(), dip, mu0, *vec))
