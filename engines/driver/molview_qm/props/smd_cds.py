"""SMD çözücü modelinin CDS terimi (boşluk oluşumu, dağılım, çözücü yapısı).

Kaynak: A. V. Marenich, C. J. Cramer, D. G. Truhlar, J. Phys. Chem. B 113 (2009)
6378-6396, doi:10.1021/jp810292n (denklem 4-8 ve tablo 3).

    G_CDS = sum_k sigma_k A_k + sigma[M] sum_k A_k

* A_k: k atomunun çözücüye açık yüzey alanı (SASA), atom yarıçapı + 0.40 Å çözücü
  yarıçapıyla.
* sigma_k: atomik yüzey gerilimi; atom türüne ve komşu atomlara olan uzaklığa
  (yumuşak kesme işlevi T) bağlıdır.
* sigma[M]: moleküler yüzey gerilimi; yalnızca su dışı çözücülerde (gamma, phi, psi).

Enerji ve analitik gradyan birlikte hesaplanır. SASA, her atom küresinde Lebedev
noktalarıyla sayısal olarak bulunur; bir noktanın başka bir küre içinde kalıp
kalmadığı keskin değil, dar bir geçişle (C2 sürekli) belirlenir. Böylece enerji
geometriyle pürüzsüz değişir ve iyileştirme/frekans hesaplarında kullanılabilir.
"""

import numpy as np

from ..units import BOHR_ANG, HARTREE_KCAL

SOLVENT_RADIUS = 0.40   # Å

# CDS atom yarıçapları (Å), indeks = atom numarası (1..102). Ana grup için Bondi
# (1964) ve Mantina vd. (2009) değerleri; SMD'nin yayımlanmış uygulamasıyla aynı.
_RADII = (
    0.0,
    1.20, 1.40, 1.82, 1.53, 1.92, 1.70, 1.55, 1.52, 1.47, 1.54,
    2.27, 1.73, 1.84, 2.10, 1.80, 1.80, 1.75, 1.88, 2.75, 2.31,
    2.16, 1.87, 1.79, 1.89, 1.97, 1.94, 1.92, 1.84, 1.86, 2.10,
    1.87, 2.11, 1.85, 1.90, 1.85, 2.02, 3.03, 2.49, 2.19, 1.86,
    2.07, 2.09, 2.09, 2.07, 1.95, 2.02, 2.03, 2.30, 1.93, 2.17,
    2.06, 2.06, 1.98, 2.16, 3.43, 2.68, 2.40, 2.35, 2.39, 2.29,
    2.36, 2.29, 2.33, 2.37, 2.21, 2.29, 2.16, 2.35, 2.27, 2.42,
    2.21, 2.12, 2.17, 2.10, 2.17, 2.16, 2.02, 2.09, 2.17, 2.09,
    1.96, 2.02, 2.07, 1.97, 2.02, 2.20, 3.48, 2.83, 2.60, 2.37,
    2.43, 2.40, 2.21, 2.43, 2.44, 2.45, 2.44, 2.45, 2.45, 2.45,
    2.46, 2.46,
)
MAX_Z = len(_RADII) - 1

H, C, N, O, F, SI, P, S, CL, BR, I = 1, 6, 7, 8, 9, 14, 15, 16, 17, 35, 53

# Yüzey gerilimi katsayıları, cal mol⁻¹ Å⁻² (tablo 3). Anahtar: atom numarası ya da
# (atom, komşu) çifti; 'NC3' üçlü C≡N bağına özgü terimdir.
SIGMA_WATER = {
    H: 48.69, C: 129.74, (H, C): -60.77, (C, C): -72.95, (O, C): 68.69,
    (N, C): -48.22, 'NC3': 84.10, (O, N): 121.98, F: 38.18, CL: 9.82,
    BR: -8.72, S: -9.10, (O, P): 68.85,
}
SIGMA_N = {
    C: 58.10, (H, C): -36.37, (C, C): -62.05, O: -17.56, (H, O): -19.39,
    (O, C): -15.70, N: 32.62, (C, N): -99.76, CL: -24.31, BR: -35.42,
    S: -33.17, SI: -18.04,
}
SIGMA_ALPHA = {C: 48.10, O: 193.06, (O, C): 95.99, (C, N): 152.20, (N, C): -41.00}
SIGMA_BETA = {C: 32.87, O: -43.79, (O, O): -128.16, (O, N): 79.13}
SIGMA_GAMMA = 0.35      # gamma / gamma0, gamma0 = 1 cal mol⁻¹ Å⁻²
SIGMA_PHI2 = -4.19
SIGMA_PSI2 = -6.68

# Kesme işlevi parametreleri (R̄, ΔR̄), Å.
RZZ = {
    (H, C): (1.55, 0.3), (H, O): (1.55, 0.3),
    (C, H): (1.55, 0.3), (C, C): (1.84, 0.3), (C, N): (1.84, 0.3),
    (C, O): (1.84, 0.3), (C, F): (1.84, 0.3), (C, P): (2.2, 0.3),
    (C, S): (2.2, 0.3), (C, CL): (2.1, 0.3), (C, BR): (2.3, 0.3),
    (C, I): (2.6, 0.3),
    (N, C): (1.84, 0.3), 'NC3': (1.225, 0.065),
    (O, C): (1.33, 0.1), (O, N): (1.5, 0.3), (O, O): (1.8, 0.3), (O, P): (2.1, 0.3),
}

GRID_POINTS = 1202      # atom küresi başına Lebedev noktası
BURY_WIDTH = 0.10       # Å, bir noktanın komşu küre içine girişindeki geçiş yarı genişliği


def radius(z):
    if not 1 <= int(z) <= MAX_Z:
        raise ValueError(f'SMD yarıçapı tanımsız: Z={z}')
    return _RADII[int(z)]


def _coeffs(water, n, alpha, beta):
    """Çözücüye göre atomik ve bağ gerilimi katsayıları (cal mol⁻¹ Å⁻²)."""
    if water:
        return dict(SIGMA_WATER)
    keys = set(SIGMA_N) | set(SIGMA_ALPHA) | set(SIGMA_BETA)
    return {k: SIGMA_N.get(k, 0.0) * n + SIGMA_ALPHA.get(k, 0.0) * alpha
            + SIGMA_BETA.get(k, 0.0) * beta for k in keys}


def molecular_tension(water, beta, gamma, phi, psi):
    if water:
        return 0.0
    return SIGMA_GAMMA * gamma + SIGMA_PHI2 * phi ** 2 + SIGMA_PSI2 * psi ** 2


def _switch(r, rb, dr):
    """T(R) = exp(ΔR̄ / (R − ΔR̄ − R̄)), R < R̄ + ΔR̄; değer ve türev."""
    r = np.asarray(r, dtype=float)
    t = np.zeros_like(r)
    dt = np.zeros_like(r)
    m = r < rb + dr
    if np.any(m):
        x = r[m] - dr - rb
        e = np.exp(dr / x)
        t[m] = e
        dt[m] = -e * dr / x ** 2
    return t, dt


def atomic_tensions(z, x, sig, weights=None):
    """Atomik yüzey gerilimleri sigma_k (cal mol⁻¹ Å⁻²).

    weights verilirse (her atomun alanı A_k, Å²) ayrıca sum_k A_k sigma_k'nın
    konumlara göre gradyanı da döner (cal mol⁻¹ Å⁻¹).
    """
    z = np.asarray(z, dtype=int)
    x = np.asarray(x, dtype=float)
    nat = len(z)
    d = x[:, None, :] - x[None, :, :]
    r = np.sqrt((d ** 2).sum(-1))
    np.fill_diagonal(r, np.inf)
    u = d / r[..., None]
    sigma = np.zeros(nat)
    grad = np.zeros((nat, 3)) if weights is not None else None

    def pair(i, zj, key):
        js = np.nonzero(z == zj)[0]
        js = js[js != i]
        if len(js) == 0 or key not in RZZ:
            return js, np.zeros(0), np.zeros(0)
        t, dt = _switch(r[i, js], *RZZ[key])
        return js, t, dt

    def push(i, js, coef):
        # coef_j * dR_ij/dx: +u_ij atom i'ye, −u_ij atom j'ye.
        if grad is None or len(js) == 0:
            return
        g = coef[:, None] * u[i, js]
        grad[i] += g.sum(0)
        np.subtract.at(grad, js, g)

    for i in range(nat):
        zi = int(z[i])
        w = weights[i] if weights is not None else 0.0
        if zi in (F, SI, S, CL, BR):
            sigma[i] = sig.get(zi, 0.0)
        elif zi == H:
            s = sig.get(H, 0.0)
            for zj in (C, O):
                key = (H, zj)
                js, t, dt = pair(i, zj, key)
                s += sig.get(key, 0.0) * t.sum()
                push(i, js, w * sig.get(key, 0.0) * dt)
            sigma[i] = s
        elif zi == C:
            s = sig.get(C, 0.0)
            js, t, dt = pair(i, C, (C, C))
            s += sig.get((C, C), 0.0) * t.sum()
            push(i, js, w * sig.get((C, C), 0.0) * dt)
            js, t, dt = pair(i, N, (C, N))
            tcn = t.sum()
            s += sig.get((C, N), 0.0) * tcn ** 2
            push(i, js, w * sig.get((C, N), 0.0) * 2.0 * tcn * dt)
            sigma[i] = s
        elif zi == N:
            s = sig.get(N, 0.0)
            # C≡N: sum_C T(R_NC; 1.225, 0.065)
            cs = np.nonzero(z == C)[0]
            if len(cs):
                t3, dt3 = _switch(r[i, cs], *RZZ['NC3'])
                s += sig.get('NC3', 0.0) * t3.sum()
                push(i, cs, w * sig.get('NC3', 0.0) * dt3)
            # N–C: [sum_C T(R_NC) (sum_{k≠N,C} T(R_Ck))²]^1.3
            terms = []
            tnc = 0.0
            for j in cs:
                tij, dtij = _switch(r[i, j:j + 1], *RZZ[(N, C)])
                if tij[0] == 0.0:
                    continue
                ks = np.array([k for k in range(nat) if k != i and k != j
                               and (C, int(z[k])) in RZZ], dtype=int)
                if len(ks):
                    tk = np.zeros(len(ks))
                    dtk = np.zeros(len(ks))
                    for zk in set(int(v) for v in z[ks]):
                        m = z[ks] == zk
                        tk[m], dtk[m] = _switch(r[j, ks[m]], *RZZ[(C, zk)])
                    inner = tk.sum()
                else:
                    tk = dtk = np.zeros(0)
                    inner = 0.0
                tnc += tij[0] * inner ** 2
                terms.append((j, tij[0], dtij[0], ks, inner, dtk))
            key = (N, C)
            if tnc > 0.0:
                s += sig.get(key, 0.0) * tnc ** 1.3
                c0 = w * sig.get(key, 0.0) * 1.3 * tnc ** 0.3
                for j, tij, dtij, ks, inner, dtk in terms:
                    push(i, np.array([j]), np.array([c0 * dtij * inner ** 2]))
                    if len(ks):
                        push(j, ks, c0 * tij * 2.0 * inner * dtk)
            sigma[i] = s
        elif zi == O:
            s = sig.get(O, 0.0)
            for zj in (C, N, O, P):
                key = (O, zj)
                js, t, dt = pair(i, zj, key)
                s += sig.get(key, 0.0) * t.sum()
                push(i, js, w * sig.get(key, 0.0) * dt)
            sigma[i] = s
    return sigma, grad


def _smoothstep(v):
    """0 → 1 geçişi, v ∈ [0, 1]; değer ve türev (C2)."""
    v = np.clip(v, 0.0, 1.0)
    return v ** 3 * (10.0 - 15.0 * v + 6.0 * v ** 2), 30.0 * v ** 2 * (1.0 - v) ** 2


_GRIDS = {}


def _grid(npts):
    if npts not in _GRIDS:
        from pyscf.dft import LebedevGrid
        g = LebedevGrid.MakeAngularGrid(npts)
        _GRIDS[npts] = (np.ascontiguousarray(g[:, :3]), np.ascontiguousarray(g[:, 3]))
    return _GRIDS[npts]


def sasa(z, x, npts=GRID_POINTS, width=BURY_WIDTH, tensions=None):
    """Atom başına çözücüye açık alan (Å²).

    tensions verilirse sum_k tensions_k A_k'nın konum gradyanı da döner.
    """
    z = np.asarray(z, dtype=int)
    x = np.asarray(x, dtype=float)
    nat = len(z)
    rad = np.array([radius(v) for v in z]) + SOLVENT_RADIUS
    dirs, wts = _grid(npts)
    area = np.zeros(nat)
    grad = np.zeros((nat, 3)) if tensions is not None else None
    for i in range(nat):
        dij = np.linalg.norm(x - x[i], axis=1)
        nb = np.nonzero((dij < rad[i] + rad + width) & (np.arange(nat) != i))[0]
        pts = x[i] + rad[i] * dirs                     # (P, 3)
        a0 = 4.0 * np.pi * rad[i] ** 2 * wts           # (P,)
        if len(nb) == 0:
            area[i] = a0.sum()
            continue
        v = pts[:, None, :] - x[nb][None, :, :]        # (P, M, 3)
        dist = np.sqrt((v ** 2).sum(-1))               # (P, M)
        lo = rad[nb] - width
        f, df = _smoothstep((dist - lo) / (2.0 * width))
        df = df / (2.0 * width)
        expo = f.prod(axis=1)                          # (P,)
        area[i] = (a0 * expo).sum()
        if grad is not None and tensions[i] != 0.0:
            live = expo > 0.0
            if np.any(live):
                # d expo / d dist_pj = expo * f'_pj / f_pj (f > 0 her yerde, live için)
                ratio = df[live] / f[live]
                coef = (tensions[i] * a0[live] * expo[live])[:, None] * ratio   # (L, M)
                e = v[live] / dist[live][..., None]                              # (L, M, 3)
                g = (coef[..., None] * e).sum(0)                                 # (M, 3)
                grad[i] += g.sum(0)
                grad[nb] -= g
    return area, grad


def cds(z, x_ang, descriptors, water, npts=GRID_POINTS, width=BURY_WIDTH, gradient=True):
    """SMD CDS enerjisi (kcal/mol) ve gradyanı (kcal mol⁻¹ Å⁻¹, (N, 3)).

    descriptors: (n, n25, alpha, beta, gamma, eps, phi, psi) — SMD çözücü tablosu sırası.
    """
    n, _, alpha, beta, gamma, _, phi, psi = descriptors
    sig = _coeffs(water, n, alpha, beta)
    smol = molecular_tension(water, beta, gamma, phi, psi)
    sigma, _ = atomic_tensions(z, x_ang, sig)
    area, _ = sasa(z, x_ang, npts, width)
    e = float(((sigma + smol) * area).sum()) / 1000.0
    if not gradient:
        return e, None, area
    _, g_area = sasa(z, x_ang, npts, width, tensions=sigma + smol)
    _, g_sig = atomic_tensions(z, x_ang, sig, weights=area)
    return e, (g_area + g_sig) / 1000.0, area


def descriptors(name):
    """SMD çözücü tanımlayıcıları [n, n25, α, β, γ, ε, φ, ψ] (Minnesota çözücü tanımlayıcı veri tabanı).

    Değerler kitaplığın Apache-2.0 lisanslı veri modülünden okunur."""
    from pyscf.solvent._solvent_data import solvent_db
    if name in solvent_db:
        return [float(v) for v in solvent_db[name]]
    low = {k.lower(): k for k in solvent_db}
    key = low.get(str(name).strip().lower())
    if key is None:
        raise KeyError(name)
    return [float(v) for v in solvent_db[key]]


def coulomb_radii_ang(alpha):
    """SMD elektrostatik (Coulomb) atom yarıçapları, Å; indeks = atom numarası.

    Marenich vd. 2009, denklem 16 ve tablo 2: H 1.20, C 1.85, N 1.89, O 1.52 (çözücünün Abraham
    asitliği α < 0.43 ise 1.52 + 1.8(0.43 − α)), F 1.73, Si 2.47, P 2.12, S 2.49, Cl 2.38;
    Br ve I için SMD18 değerleri 2.60 ve 2.74 (Engelage vd., Chem. Eur. J. 24 (2018) 15983,
    doi:10.1002/chem.201803652). Öteki elementler Bondi yarıçapı, yoksa 2.0 Å."""
    from pyscf.data import radii
    r = np.array(radii.VDW, dtype=float) * radii.BOHR
    r[1], r[6], r[7] = 1.20, 1.85, 1.89
    r[8] = 1.52 if alpha >= 0.43 else 1.52 + 1.8 * (0.43 - alpha)
    r[9], r[14], r[15], r[16], r[17] = 1.73, 2.47, 2.12, 2.49, 2.38
    r[35], r[53] = 2.60, 2.74
    return r


def attach(mf, name):
    """SMD'nin elektrostatik kısmını kurar: IEF-PCM, SMD yarıçapları, küre başına 590 nokta.

    CDS terimi geometriye bağlıdır ve SCF'yi etkilemez; motor onu enerji ve gradyana ayrıca ekler
    (bkz. energy_gradient). Dönen: (çözücülü mf, tanımlayıcılar)."""
    mf = mf.PCM()
    return mf, configure(mf.with_solvent, name)


def configure(ws, name):
    """PCM nesnesine SMD'nin yarıçaplarını ve dielektrik sabitini verir; tanımlayıcıları döndürür."""
    from pyscf.data import radii
    desc = descriptors(name)
    ws.method = 'IEF-PCM'
    ws.eps = desc[5]
    ws.eps_optical = desc[0] ** 2 if desc[0] else None
    ws.vdw_scale = 1.0
    ws.radii_table = coulomb_radii_ang(desc[2]) / radii.BOHR
    ws.lebedev_order = 41
    return desc


def cds_au(z, coords_bohr, desc, water, gradient=True):
    """CDS enerjisi (Eh) ve gradyanı (Eh/bohr)."""
    x = np.asarray(coords_bohr, dtype=float).reshape(-1, 3) * BOHR_ANG
    e, g, _ = cds(list(z), x, desc, water, gradient=gradient)
    return e / HARTREE_KCAL, (None if g is None else g * BOHR_ANG / HARTREE_KCAL)
