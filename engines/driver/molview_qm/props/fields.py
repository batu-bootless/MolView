"""Uzayda değişen büyüklükler: yoğunluğun Laplasyeni, ELF, indirgenmiş gradyan ve NMR perdeleme yoğunluğu.

* Laplasyen ∇²ρ (e/bohr⁵): eksi bölgede yoğunluk yığılır.
* ELF: Becke, Edgecombe, J. Chem. Phys. 92, 5397 (1990); açık kabukta α ve β paydaları toplanır
  (Kohout, Savin, Int. J. Quantum Chem. 60, 875 (1996)). Molekülden uzakta tek orbital kaldığı için ELF yapay olarak
  1'e gider; Pauli terimine Savin'in sabiti (2,871·10⁻⁵) eklenir ve ELF, ρ = ELF_RHO'nun altında sıfıra iner.
* İndirgenmiş gradyan s = |∇ρ| / (2(3π²)^⅓ ρ^{4/3}) ve λ₂'nin işaretiyle yoğunluk: Johnson ve ark.,
  J. Am. Chem. Soc. 132, 6498 (2010). Bağ ve çekirdek bölgesi (ρ > RDG_RHO) dışarıda bırakılır.
* Perdeleme yoğunluğu: Σ(r) = α²/3 Σ_i [(r − R_N) × j_i(r)]_i / |r − R_N|³ (Jameson, Buckingham, J. Chem. Phys. 73,
  5684 (1980)). j_i, birim alan e_i altında GIAO'larla kurulmuş birinci mertebe akım yoğunluğudur; Σ'nın uzay
  integrali çekirdeğin izotropik perdelemesini verir.
"""
import numpy as np

ALPHA = 7.2973525693e-3          # ince yapı sabiti (CODATA 2018)

RDG_RHO = 0.05          # e/bohr³: bunun üstünde s gösterilmez
RDG_MAX = 10.0
CF = 0.3 * (6 * np.pi ** 2) ** (2 / 3)      # spin başına Thomas–Fermi: ½ Σ|∇φ|² için
ELF_RHO = 1e-3          # e/bohr³: tek orbitalli bölgede ELF'nin 0,5'e indiği yoğunluk
ELF_EPS = 0.3 * (3 * np.pi ** 2) ** (2 / 3) * ELF_RHO ** (5 / 3)        # = 2,871e-5
SECOND = ((0, 0), (0, 1), (0, 2), (1, 1), (1, 2), (2, 2))


def density_fields(mol, dma, dmb, pts, want):
    """want ⊂ {'lap', 'elf', 'rdg', 'signl2'} → {ad: dizi}."""
    second = bool({'lap', 'signl2'} & set(want))
    ao = mol.eval_gto('GTOval_sph_deriv2' if second else 'GTOval_sph_deriv1', pts) if not mol.cart else \
        mol.eval_gto('GTOval_cart_deriv2' if second else 'GTOval_cart_deriv1', pts)
    dmt = dma + dmb
    out = {}
    c = ao[0] @ dmt
    rho = np.einsum('gi,gi->g', c, ao[0])
    grad = 2 * np.array([np.einsum('gi,gi->g', c, ao[1 + k]) for k in range(3)])
    if second:
        dc = [ao[1 + k] @ dmt for k in range(3)]
        h = {(i, j): 2 * (np.einsum('gi,gi->g', c, ao[4 + n]) + np.einsum('gi,gi->g', dc[i], ao[1 + j]))
             for n, (i, j) in enumerate(SECOND)}
        if 'lap' in want:
            out['lap'] = h[0, 0] + h[1, 1] + h[2, 2]
        if 'signl2' in want:
            m = np.empty((len(pts), 3, 3))
            for (i, j), v in h.items():
                m[:, i, j] = m[:, j, i] = v
            out['signl2'] = np.sign(np.linalg.eigvalsh(m)[:, 1]) * rho
    if 'rdg' in want:
        r = np.maximum(rho, 1e-30)
        s = np.sqrt((grad ** 2).sum(0)) / (2 * (3 * np.pi ** 2) ** (1 / 3) * r ** (4 / 3))
        out['rdg'] = np.where((rho > RDG_RHO) | (rho < 1e-12), RDG_MAX, np.minimum(s, RDG_MAX))
    if 'elf' in want:
        same = np.array_equal(dma, dmb)
        pauli, tf = np.full(len(pts), ELF_EPS / 2 if same else ELF_EPS), np.zeros(len(pts))
        for dm in ((dma,) if same else (dma, dmb)):
            cs = ao[0] @ dm
            r = np.maximum(np.einsum('gi,gi->g', cs, ao[0]), 1e-30)
            g2 = sum((2 * np.einsum('gi,gi->g', cs, ao[1 + k])) ** 2 for k in range(3))
            tau = sum(np.einsum('gi,gi->g', ao[1 + k] @ dm, ao[1 + k]) for k in range(3)) / 2
            pauli += np.maximum(tau - g2 / (8 * r), 0)
            tf += CF * r ** (5 / 3)
        out['elf'] = np.where(rho > 1e-6, 1 / (1 + (pauli / np.maximum(tf, 1e-30)) ** 2), 0.0)
    return out


def giao_current(mol, dm0, dm1, pts):
    """Birim alan başına birinci mertebe akım (sayı akımı) j[i][x](r); dm0 toplam yoğunluk, dm1[i] = Im D⁽¹⁾ toplamı."""
    ao = mol.eval_gto('GTOval_cart_deriv1' if mol.cart else 'GTOval_sph_deriv1', pts)
    f, df = ao[0], ao[1:4]
    centers = np.empty((mol.nao_nr(), 3))
    for a, (_, _, p0, p1) in enumerate(mol.aoslice_by_atom()):
        centers[p0:p1] = mol.atom_coord(a)
    c = f @ dm0
    rho = np.einsum('gi,gi->g', c, f)
    # (a) ½ e_i × Σ D φ_μ φ_ν (r − R_ν)
    v = rho[:, None] * pts - (c * f) @ centers
    j = np.empty((3, 3, len(pts)))
    eye = np.eye(3)
    for i in range(3):
        j[i] = .5 * np.cross(eye[i], v).T
    # (b) ½ Σ D (e_i · ((R_μ − R_ν) × r)) φ_μ ∇φ_ν
    t = np.empty((3, 3, len(pts)))
    for k in range(3):
        w = (f * centers[:, k]) @ dm0 - c * centers[:, k]
        for x in range(3):
            t[k, x] = np.einsum('gi,gi->g', w, df[x])
    r = pts.T
    for i in range(3):
        a, b = (i + 1) % 3, (i + 2) % 3
        j[i] += .5 * (t[a] * r[b] - t[b] * r[a])
    # (c) Σ Im D⁽¹⁾ φ_μ ∇φ_ν
    for i in range(3):
        w = f @ dm1[i]
        for x in range(3):
            j[i, x] += np.einsum('gi,gi->g', w, df[x])
    return j


def shielding_density(mol, dm0, dm1, pts, center, tensor=False):
    """Çekirdeğin (center, bohr) perdeleme yoğunluğu, ppm/bohr³; tensor: [i, k] bileşenleri."""
    j = giao_current(mol, dm0, dm1, pts)
    d = pts - np.asarray(center)
    r3 = np.maximum(np.linalg.norm(d, axis=1), 1e-6) ** 3
    fac = ALPHA ** 2 * 1e6 / r3
    s = np.array([np.cross(d, j[i].T).T * fac for i in range(3)])
    return s if tensor else (s[0, 0] + s[1, 1] + s[2, 2]) / 3


def save_dm1(path, dm1):
    """Birinci mertebe yoğunluğun (3, nao, nao; bakışımsız) alt üçgeni, tek duyarlı."""
    n = dm1.shape[-1]
    i, k = np.tril_indices(n, -1)
    np.save(path, dm1[:, i, k].astype(np.float32), allow_pickle=False)


def load_dm1(path, nao):
    a = np.load(path, allow_pickle=False)
    i, k = np.tril_indices(nao, -1)
    if a.shape != (3, len(i)):
        return None
    out = np.zeros((3, nao, nao))
    out[:, i, k] = a
    return out - out.transpose(0, 2, 1)
