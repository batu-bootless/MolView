"""Anharmonik titreşim: ikinci mertebe titreşim pertürbasyon kuramı (VPT2) ve Fermi / Darling–Dennison
rezonanslarının değişimsel işlenmesi (GVPT2).

Boyutsuz normal koordinatlar (q_i = √ω_i·Q_i, atomik birimler; enerjiler cm⁻¹):
    V = ½Σω_i q_i² + (1/6)Σφ_ijk q_i q_j q_k + (1/24)Σφ_ijkl q_i q_j q_k q_l,   H = V + ½Σω_i p_i² + Σ_α B_α π_α².
Yarı-diyagonal dördüncü türevler (φ_iijk) yeterlidir; hepsi normal koordinatlar boyunca yer değiştirilmiş
Hessian'ların farklarından gelir. Durumlar, kuantaların bulunduğu modların sıralı demetidir: () taban, (i,) temel,
(i, i) birinci üst ton, (i, j) birleşim.

Kaynaklar: Mills (1972); Martin ve ark. J. Chem. Phys. 103, 2589 (1995); Barone, J. Chem. Phys. 122, 014108 (2005);
Schuurman ve ark. J. Chem. Phys. 120, 11586 (2004) (rezonanssız sıfır nokta enerjisi).
"""
import itertools
import math

import numpy as np

from ..units import AU2CM, BOHR_ANG

AMU_ME = 1822.888486209       # amu → elektron kütlesi
EH_CM = AU2CM * np.sqrt(AMU_ME)     # Eh → cm⁻¹
FERMI_CM, FERMI_K = 200.0, 1.0     # |ω_a + ω_b − ω_c| ve Martin ölçütü (cm⁻¹)
DD_CM, DD_K = 100.0, 10.0          # 1–1 ve 2–2 rezonansları: |ΔE| ve bağlaşım (cm⁻¹); bağlaşım |ΔE|/10'u aşarsa da
R2 = np.sqrt(0.5)
P3 = R2 / 12                       # ⅙·(1/√2)³


# ---------------------------------------------------------------- bakışım

def operations(symbols, coords, tol=2e-4):
    """Molekülü kendine götüren dikgen dönüşümler: [(R, sıra)] — R·x[i] = x[sıra[i]] (kütle merkezi yerine geometrik merkez)."""
    x = np.asarray(coords, dtype=float)
    x = x - x.mean(axis=0)
    kind = np.unique(symbols, return_inverse=True)[1]
    r = np.linalg.norm(x, axis=1)
    i = int(np.argmax(r))
    if r[i] < 1e-6:
        return [(np.eye(3), np.arange(len(x)))]
    cross = np.linalg.norm(np.cross(x[i], x), axis=1)
    cand = []
    if cross.max() < 1e-3 * r[i]:                            # doğrusal: eksen çevresinde yarım dönüş ve uçların değişimi
        e = x[i] / r[i]
        u = np.linalg.svd(e[None])[2][1:]
        for a, b, c in itertools.product((1, -1), repeat=3):
            cand.append(a * np.outer(e, e) + b * np.outer(u[0], u[0]) + c * np.outer(u[1], u[1]))
    else:
        j = int(np.argmax(cross))

        def frame(p, q):
            e1 = p / np.linalg.norm(p)
            e2 = q - (q @ e1) * e1
            e2 = e2 / np.linalg.norm(e2)
            return np.array([e1, e2, np.cross(e1, e2)])
        f, d = frame(x[i], x[j]), x[i] @ x[j]
        for p in np.where((kind == kind[i]) & (np.abs(r - r[i]) < tol))[0]:
            for q in np.where((kind == kind[j]) & (np.abs(r - r[j]) < tol) & (np.abs(x @ x[p] - d) < 2 * tol * r[i]))[0]:
                if q == p:
                    continue
                g = frame(x[p], x[q])
                cand += [g.T @ np.diag([1, 1, s]) @ f for s in (1, -1)]
    out = []
    for m in cand:
        y = x @ m.T
        d = np.linalg.norm(y[:, None] - x[None], axis=2)
        d[kind[:, None] != kind[None]] = 9e9
        p = d.argmin(axis=1)
        if d[np.arange(len(x)), p].max() < tol and len(set(p)) == len(p):
            out.append((m, p))
    return out


def moved(op, v):
    """Atom yer değiştirmelerinin dönüşüm altındaki görüntüsü."""
    m, p = op
    w = np.zeros_like(v)
    w[p] = v @ m.T
    return w


def average(ops, disp, hess, apt=None, tol=1e-3):
    """Yer değiştirmiş geometrinin korunan işlemleri üzerinden ortalama: sayısal gürültünün bakışımı bozan parçası gider."""
    keep = [op for op in ops if np.linalg.norm(moved(op, disp) - disp) <= tol * max(np.linalg.norm(disp), 1e-12)]
    if len(keep) < 2:
        return hess, apt
    im = [image(op, hess, apt) for op in keep]
    return sum(i[0] for i in im) / len(im), None if apt is None else sum(i[1] for i in im) / len(im)


def image_alpha(op, da):
    """Dönüştürülmüş geometrinin kutuplanabilirlik türevleri ∂α/∂R (atom, 3, 3, 3)."""
    m, p = op
    a = np.zeros((len(p), 3, 3, 3))
    a[p] = np.einsum('ab,ibde,cd,fe->iacf', m, np.asarray(da).reshape(len(p), 3, 3, 3), m, m, optimize=True)
    return a


def average_alpha(ops, disp, da, tol=1e-3):
    """∂α/∂R'nin korunan işlemler üzerinden ortalaması (bkz. average)."""
    keep = [op for op in ops if np.linalg.norm(moved(op, disp) - disp) <= tol * max(np.linalg.norm(disp), 1e-12)]
    return np.asarray(da).reshape(-1, 3, 3, 3) if len(keep) < 2 else sum(image_alpha(op, da) for op in keep) / len(keep)


def flips(ops, modes, tol=1e-2):
    """Her mod için +Q'yu −Q'ya götüren bir dönüşüm (yoksa None): eksi yöndeki Hessian artı yöndekinin görüntüsüdür.

    tol: sayısal Hessian'ın gürültüsü modu binde birkaç eğer; yer değiştirme yönü bu yüzden ayrıca bakışımlı kılınır.
    """
    out = []
    for v in modes:                                          # (atom, 3), birim uzunluk
        found = None
        for op in ops:
            if np.linalg.norm(moved(op, v) + v) < tol * np.linalg.norm(v):
                found = op
                break
        out.append(found)
    return out


def image(op, hess, apt=None):
    """Dönüştürülmüş geometrinin Hessian'ı ve dipol türevleri."""
    m, p = op
    n = len(p)
    h = np.zeros((n, 3, n, 3))
    h[np.ix_(p, range(3), p, range(3))] = np.einsum('ab,ibjd,cd->iajc', m, hess.reshape(n, 3, n, 3), m)
    if apt is None:
        return h.reshape(3 * n, 3 * n), None
    a = np.zeros((n, 3, 3))
    a[p] = np.einsum('ab,ibd,cd->iac', m, np.asarray(apt).reshape(n, 3, 3), m)
    return h.reshape(3 * n, 3 * n), a


# ---------------------------------------------------------------- kuvvet alanı

class Field:
    """Boyutsuz normal koordinatlarda anharmonik kuvvet alanı ve dipol yüzeyi (cm⁻¹, e·bohr)."""

    def __init__(self, omega, phi3, quart, zeta=None, rot=(), d1=None, d2=None, d3=None, nonlinear=True):
        """quart[i][j, k] = φ_iijk; zeta[α][i, j]; rot: B_α (cm⁻¹, zeta'nın eksenleriyle); d1[i], d2[i, j], d3[i, j] = μ_i, μ_ij, μ_ijj (…, 3)."""
        self.w, self.f3, self.q4 = np.asarray(omega, float), np.asarray(phi3, float), np.asarray(quart, float)
        self.n = len(self.w)
        self.zeta = np.zeros((0, self.n, self.n)) if zeta is None else np.asarray(zeta, float)
        self.rot, self.nonlinear = np.asarray(rot, float), nonlinear
        self.d1, self.d2, self.d3 = d1, d2, d3
        q = np.einsum('ijj->ij', self.q4)
        self.f4 = 0.5 * (q + q.T)                            # φ_iijj
        self.fermi = self._fermi()
        self.pairs = []                                      # Darling–Dennison ve 1–1 rezonansları: (durum, durum, bağlaşım)
        self._algebra()

    def _fermi(self):
        """Fermi rezonansları {(a, b, c)}: ω_a + ω_b ≈ ω_c, a ≤ b (Martin ölçütü)."""
        out, w = set(), self.w
        for a in range(self.n):
            for b in range(a, self.n):
                for c in range(self.n):
                    d = abs(w[a] + w[b] - w[c])
                    if c in (a, b) or d > FERMI_CM:
                        continue
                    if self.f3[a, b, c] ** 4 / ((256 if a == b else 64) * max(d, 1e-3) ** 3) > FERMI_K:
                        out.add((a, b, c))
        return out

    # ------------------------------------------------ kapalı formüller
    def _inv(self, a, b, c):
        """1/(ω_a + ω_b − ω_c); rezonans terimleri düşülür."""
        if (min(a, b), max(a, b), c) in self.fermi:
            return 0.0
        d = self.w[a] + self.w[b] - self.w[c]
        return 1 / d if abs(d) > 1e-6 else 0.0

    def chi(self):
        """Anharmoniklik sabitleri χ_ij (simetrik dizi)."""
        n, w, f = self.n, self.w, self.f3
        x = np.zeros((n, n))
        for i in range(n):
            s = sum(f[i, i, k] ** 2 * (4 / w[k] + 1 / (2 * w[i] + w[k]) - self._inv(i, i, k)) for k in range(n))
            x[i, i] = (self.f4[i, i] - 0.5 * s) / 16
            for j in range(i):
                s = self.f4[i, j] - sum(f[i, i, k] * f[j, j, k] / w[k] for k in range(n))
                s -= 0.5 * sum(f[i, j, k] ** 2 * (1 / (w[i] + w[j] + w[k]) + self._inv(j, k, i) + self._inv(i, k, j) - self._inv(i, j, k)) for k in range(n))
                c = sum(b * z[i, j] ** 2 for b, z in zip(self.rot, self.zeta)) * (w[i] / w[j] + w[j] / w[i])
                x[i, j] = x[j, i] = s / 4 + c
        return x

    def zero_point(self):
        """Anharmonik sıfır nokta enerjisi; rezonans içermeyen biçim."""
        n, w, f = self.n, self.w, self.f3
        t = np.einsum('iik->k', f)
        e = 0.5 * w.sum() + self.f4.sum() / 32 - (t ** 2 / w).sum() / 32
        e -= (f ** 2 / (w[:, None, None] + w[None, :, None] + w[None, None, :])).sum() / 48
        for b, z in zip(self.rot, self.zeta):
            e += b * sum(z[i, j] ** 2 * (w[i] - w[j]) ** 2 / (4 * w[i] * w[j]) for i in range(n) for j in range(i))
        return e - (0.25 * self.rot.sum() if self.nonlinear else 0.0)

    def level(self, state, chi):
        """Taban durumundan ölçülen (rezonansları çıkarılmış) VPT2 enerjisi."""
        v = np.bincount(np.array(state, dtype=int), minlength=self.n)
        a, b = v + 0.5, np.full(self.n, 0.5)
        up = np.triu(chi)
        return float(self.w @ v + a @ up @ a - b @ up @ b)

    # ------------------------------------------------ durum cebri
    # x = a + a† ile V₃ = P₃ Σ φ_ijk x_i x_j x_k. Normal sıralanınca a†a†a† + 3a†a†a + 3a†aa + aaa ve büzüşme 3 Σ t_i x_i
    # (t_i = Σ_k φ_ikk) kalır. İki kuantlık durumlar Σ D_ab a†_a a†_b|0⟩ biçiminde simetrik D ile tutulur; birim boylu
    # (a, b) durumunun katsayısı N_ab·D_ab'dir (N = 2, a = b için √2). Fermi rezonansı veren öğeler φʳ'de sıfırdır.

    def _algebra(self):
        n, w, f = self.n, self.w, self.f3
        res = np.zeros((n, n, n), dtype=bool)
        for a, b, c in self.fermi:
            res[a, b, c] = res[b, a, c] = True
        self.fr = np.where(res, 0.0, f)                      # φʳ_abc: a + b ↔ c
        self.t = np.einsum('ikk->i', f)
        eye = np.eye(n)
        half = 0.5 * np.einsum('a,bc->abc', self.t, eye)
        self.k2 = 3 * P3 * (self.fr + half + half.transpose(1, 0, 2))        # ⟨ab|V₃|c⟩ = N_ab·k2[a, b, c]
        self.g2 = _inverse(w - w[:, None, None] - w[None, :, None])          # 1/(ω_c − ω_a − ω_b)
        self.nn = np.where(eye > 0, np.sqrt(2), 2.0)
        self.tri = np.triu_indices(n)
        # π_α = Σ S_jk (a†_j a†_k − a_j a_k) + Σ R_jk a†_j a_k
        m = 0.5 * self.zeta * np.sqrt(w[None, None, :] / w[None, :, None])
        self.ps, self.pr = 0.5 * (m + m.transpose(0, 2, 1)), m.transpose(0, 2, 1) - m
        self.rr = np.einsum('x,xji,xjk->ik', self.rot, self.pr, self.pr)
        self.ss = np.einsum('x,xji,xjk->ik', self.rot, self.ps, self.ps)
        self._col = {}

    def _rotor(self, a, b):
        """⟨a|Σ B_α π_α²|b⟩; a ≠ b, ikisi de tek ya da çift kuantlık."""
        if len(a) == 1:
            i, j = a[0], b[0]
            return self.rr[i, j] + 4 * self.ss[i, j]
        (p, m), (r, q) = a, b
        same = self.rr + 4 * self.ss
        v = (m == q) * same[p, r] + (m == r) * same[p, q] + (p == q) * same[m, r] + (p == r) * same[m, q]
        z, s = self.pr, self.ps
        v += self.rot @ (z[:, q, p] * z[:, m, r] + z[:, r, p] * z[:, m, q] + z[:, q, m] * z[:, p, r] + z[:, r, m] * z[:, p, q] + 8 * s[:, p, m] * s[:, r, q])
        return v / np.sqrt((1 + (p == m)) * (1 + (r == q)))

    def second(self, a, b):
        """⟨a|V₄ + Σ B_α π_α²|b⟩; a ≠ b, ikisi de tek ya da çift kuantlık."""
        c = self._rotor(a, b)
        x, y = list(a), list(b)
        for m in a:
            if m in y:
                x.remove(m)
                y.remove(m)
        if len(x) == 1:                                      # (m, …) ↔ (n, …): ½Σ_k φ_mnkk·½… , seyirci mod varsa onun doluluğu da
            m, n = x[0], y[0]
            occ = np.full(self.n, 0.5)
            if len(a) == 2:
                occ[a[0] if a[1] == m else a[1]] += 1
            # ⟨m n q_k²⟩: k ≠ m, n için (2n_k + 1)/2; k = m ya da n için q_m³ öğesi 3·n_üst/(2√2)·…
            occ[m], occ[n] = a.count(m) / 2, b.count(n) / 2
            return c + np.sqrt(a.count(m) * b.count(n)) * (self.q4[:, m, n] @ occ) / 4
        if x[0] == x[1] or y[0] == y[1]:                     # (m, m) ↔ (n, p)
            (m, _), (n, p) = (x, y) if x[0] == x[1] else (y, x)
            f = self.q4[m][n, p]
            return c + (f / 8 if n == p else f / 4 * R2)
        return c

    def _three(self, state):
        """V₃|(p, m)⟩'nin üç kuantlık bölümü: (sıralı anahtar, katsayı, ara durumun enerjisi)."""
        got = self._col.pop(state, None)
        if got is None:
            n, w, (i, j) = self.n, self.w, self.tri
            keys, val, en = [], [], []
            for q in set(state):
                m = state[0] if state[1] == q else state[1]
                v = 3 * P3 * np.sqrt(state.count(q)) * self.fr[i, j, q] * np.where(i == j, 1, 2)
                keys.append(_key(n, m, i, j))
                val.append(v * np.sqrt((1.0 + (i == m)) * (1 + (j == m) + (i == j))))
                en.append(w[m] + w[i] + w[j])
            c = np.arange(n)
            keys.append(_key(n, c, *state))
            val.append(3 * P3 * self.t * np.sqrt(1.0 + (c == state[0]) + (c == state[1])))
            en.append(w + w[list(state)].sum())
            key, first, inv = np.unique(np.concatenate(keys), return_index=True, return_inverse=True)
            got = key, np.bincount(inv.ravel(), np.concatenate(val)), np.concatenate(en)[first]
            if len(self._col) >= 256:
                self._col.pop(next(iter(self._col)))
        self._col[state] = got                               # en son kullanılan sona
        return got

    def coupling(self, a, b):
        """Etkin Hamiltoniyen'in köşegen dışı öğesi (ikinci mertebe Van Vleck); a ≠ b, ikisi de tek ya da çift kuantlık."""
        w, f = self.w, self.f3
        ea, eb = w[list(a)].sum(), w[list(b)].sum()

        def mean(e):
            return 0.5 * (_inverse(ea - e) + _inverse(eb - e))
        t = self.second(a, b)
        # ortak ara durumlardan a'ya da b'ye de üç kuant eklenerek ulaşılanlar: a ∪ b ∪ (kalan)
        extra = list(b)
        for m in a:
            if m in extra:
                extra.remove(m)
        union = list(a) + extra
        lost = list(union)
        for m in b:
            lost.remove(m)                                   # union = b + lost
        occ = np.bincount(union, minlength=self.n)
        base = np.prod([math.factorial(v) for v in occ if v > 1]) / np.sqrt((1 + (len(a) == 2 and a[0] == a[1])) * (1 + (len(b) == 2 and b[0] == b[1])))
        if len(extra) == 1:
            (r,), (p,), (i, j) = extra, lost, self.tri
            eq = i == j
            x, y = f[r, i, j] * _orders(r, i, j), f[p, i, j] * _orders(p, i, j)
            fac = (occ[i] + 1) * (occ[j] + 1 + eq)
            t += P3 ** 2 * base * np.sum(x * y * fac * mean(w[union].sum() + w[i] + w[j]))
        else:
            k = np.arange(self.n)
            x, y = f[extra[0], extra[1]] * _orders(extra[0], extra[1], k), f[lost[0], lost[1]] * _orders(lost[0], lost[1], k)
            t += P3 ** 2 * base * np.sum(x * y * (occ + 1) * mean(w[union].sum() + w))
        if len(a) == 1:
            i, j = a[0], b[0]
            t += 9 * P3 ** 2 * self.t[i] * self.t[j] * mean(0.0)
            return float(t + np.sum(2 * self.k2[:, :, i] * self.k2[:, :, j] * 0.5 * (self.g2[:, :, i] + self.g2[:, :, j])))
        t += self.nn[a] * self.nn[b] * np.sum(self.k2[a] * self.k2[b] * mean(w))
        (ka, xa, en), (kb, xb, _) = self._three(a), self._three(b)
        at = np.minimum(np.searchsorted(kb, ka), len(kb) - 1)
        hit = kb[at] == ka
        return float(t + np.sum(xa[hit] * xb[at[hit]] * mean(en[hit])))

    # ------------------------------------------------ durumlar
    def solve(self):
        """Bir ve iki kuantlık durumlar: [{'state', 'harm', 'vpt2', 'cm', 'mix', 'index'}] artan enerjiyle."""
        n = self.n
        chi = self.chi()
        states = [(i,) for i in range(n)] + [(i, j) for i in range(n) for j in range(i, n)]
        at = {s: k for k, s in enumerate(states)}
        links = []                                           # Fermi bağlaşımları; birleşimlerin ortakları 3–4 kuantlık olabilir
        k = 0
        while k < len(states):
            s = states[k]
            for a, b, c in self.fermi:
                if c in s and len(s) < 4:
                    t = list(s)
                    t.remove(c)
                    t = tuple(sorted((*t, a, b)))
                    if t not in at:
                        at[t] = len(states)
                        states.append(t)
                    na, nb, nc = t.count(a), t.count(b), s.count(c)
                    v = self.f3[a, b, c] * np.sqrt(nc / 2) * (0.25 * np.sqrt(na * (na - 1)) if a == b else 0.5 * np.sqrt(na * nb))
                    links.append((k, at[t], v))
            k += 1
        e = np.array([self.level(s, chi) for s in states])
        h = np.diag(e)
        for k, m, v in links:
            h[k, m] = h[m, k] = v
        self.pairs = []
        harm = np.array([self.w[list(s)].sum() for s in states])
        two = np.array([k for k in range(len(states)) if len(states[k]) <= 2])
        two = two[np.argsort(harm[two])]                     # enerji sırası: yakın durumların ara sonuçları bellekte kalır
        for i, k in enumerate(two):
            for m in two[i + 1:i + 1 + np.searchsorted(harm[two[i + 1:]] - harm[k], DD_CM)]:
                a, b = states[min(k, m)], states[max(k, m)]
                if len(a) != len(b) or (len(a) == 2 and not ((a[0] == a[1]) or (b[0] == b[1]) or set(a) & set(b))):
                    continue                                 # (a b | c d): φ_abcd bilinmiyor
                v = self.coupling(a, b)
                if abs(v) > min(DD_K, 0.1 * abs(harm[k] - harm[m])):      # eş enerjili modlar dahil: karışım değişimsel
                    h[k, m] = h[m, k] = v
                    self.pairs.append((a, b, float(v)))
        self.pairs.sort(key=lambda p: (at[p[0]], at[p[1]]))
        self._col.clear()
        val, vec = np.linalg.eigh(h)
        self.chi_, self.states, self.vec, self.deperturbed = chi, states, vec, e
        # her çözüm, en çok benzediği durumun adını alır (her ad bir kez)
        name, free = {}, set(range(len(states)))
        for k, m in self._names(vec):
            if k not in name and m in free:
                name[k] = m
                free.discard(m)
        out = []
        for k in range(len(states)):
            if k not in name or len(states[name[k]]) > 2:
                continue
            big = [(states[m], float(vec[m, k] ** 2)) for m in np.where(vec[:, k] ** 2 > 0.05)[0]]
            big.sort(key=lambda x: -x[1])
            out.append({'state': states[name[k]], 'harm': float(harm[name[k]]), 'vpt2': float(e[name[k]]), 'cm': float(val[k]), 'mix': big, 'index': k})
        return out

    @staticmethod
    def _names(vec):
        k, m = np.where(np.abs(vec.T) > 1e-3)
        order = np.argsort(-np.abs(vec[m, k]))
        return zip(k[order].tolist(), m[order].tolist())

    # ------------------------------------------------ yoğunluk
    def moments(self, surface=None):
        """Taban durumundan geçiş dipolleri (durum sırasıyla, rezonans karışımı uygulanmış) (n_durum, 3), e·bohr.

        surface: (P_i, P_ij, P_ijj), konuma bağlı başka bir özelliğin (kutuplanabilirlik) türevleri; verilmezse dipol.

        μ = Σ μ_i q_i + ½Σ μ_ij q_i q_j + ½Σ μ_ijj q_i q_j²; dalga fonksiyonları temel geçişler için ikinci, ötekiler için
        birinci mertebeye kadar. Taban: |0⟩ + (Σ g_i a†_i + Σ T_ijk a†a†a†)|0⟩ + …
        """
        n, w, f, t, r = self.n, self.w, self.f3, self.t, R2
        m1, m2, m3 = surface or (self.d1, self.d2, self.d3)
        eye = np.eye(n)
        g = -3 * P3 * t / w
        tt = -P3 * f / (w[:, None, None] + w[None, :, None] + w[None, None, :])
        flat = tt.reshape(n, -1)
        c2 = self.k2 * self.g2                               # |c⟩'nin birinci mertebe iki kuantlık bölümü: D_ab = c2[a, b, c]
        c0 = 3 * P3 * t / w                                  # |c⟩'nin taban durumu bölümü
        over = 18 * flat @ flat.T                            # ⟨a_i T|a_j T⟩
        norm3 = 6 * np.sum(tt ** 2)
        # V₃ ile bir kez karışmış tabanın dipolü: 0, 1 (μ₂) ve 2 kuantlık bölümler
        z1, tr = r * g @ m1, np.einsum('iix->x', m2)
        gm = np.einsum('ax,b->abx', m1, g)
        b2 = r * (3 * np.einsum('mab,mx->abx', tt, m1, optimize=True) + 0.5 * (gm + gm.transpose(1, 0, 2)))
        single = 0.25 * (2 * np.einsum('inx,n->ix', m2, g) + g[:, None] * tr + 6 * np.einsum('mnx,mni->ix', m2, tt, optimize=True))
        # ikinci mertebe: |i⟩ → |a⟩ ve |0⟩ → |ab⟩
        v = 3 * P3 * np.outer(t, c0) + 2 * np.einsum('bca,bci->ai', self.k2, c2, optimize=True) + 18 * P3 * flat @ f.reshape(n, -1).T
        for a in range(n):
            for i in range(n):
                v[a, i] += self.second((a,), (i,)) if a != i else 0.0
        v *= _inverse(w[None, :] - w[:, None]) * (1 - eye)
        for a, b, _ in self.pairs:
            if len(a) == 1:
                v[a[0], b[0]] = v[b[0], a[0]] = 0.0
        x = np.einsum('mna,mnk->ak', self.fr, tt, optimize=True)
        rs = np.einsum('x,xja,xjb->ab', self.rot, self.pr, self.ps)
        tg = np.outer(t, g)
        d = np.einsum('kab->ab', self.q4) / 16 + rs + rs.T
        d += P3 * (3 * self.fr @ g + 1.5 * (tg + tg.T) + 9 * np.einsum('m,mab->ab', t, tt) + 9 * (x + x.T))
        d /= -(w[:, None] + w[None, :])
        one = r * m1 * (1 - 0.5 * (g @ g + norm3) - 0.5 * (c0 ** 2 + 2 * np.einsum('abi,abi->i', c2, c2) + norm3 + np.diag(over)))[:, None]
        one += 0.25 * r * m3.sum(axis=1)                                # ½μ_ijj q_i q_j²
        one += single + 0.25 * c0[:, None] * tr + 0.5 * np.einsum('abi,abx->ix', c2, m2, optimize=True)
        one += r * v.T @ m1 + 2 * r * d @ m1
        one += c0[:, None] * z1 + 2 * np.einsum('abi,abx->ix', c2, b2, optimize=True) + r * (norm3 * m1 + over @ m1)
        two = self.nn[:, :, None] * (0.25 * m2 + b2 - r * c2 @ m1)
        out = np.array([one[s[0]] if len(s) == 1 else two[s] if len(s) == 2 else np.zeros(m1.shape[1]) for s in self.states])
        return self.vec.T @ out


def _inverse(d):
    """1/d; sıfıra yakın paydalar düşülür."""
    d = np.asarray(d, float)
    ok = np.abs(d) > 1e-6
    return np.where(ok, 1 / np.where(ok, d, 1.0), 0.0)


def _key(n, a, b, c):
    """(a, b, c) çokkümesinin sıradan bağımsız tamsayı anahtarı."""
    lo, hi = np.minimum(np.minimum(a, b), c), np.maximum(np.maximum(a, b), c)
    return (lo * n + a + b + c - lo - hi) * n + hi


def _orders(a, b, c):
    """(a, b, c) üçlüsünün farklı sıralanışlarının sayısı: 6, 3 ya da 1."""
    same = np.equal(a, b).astype(int) + np.equal(b, c) + np.equal(a, c)
    return np.where(same == 0, 6, np.where(same == 3, 1, 3))


# ---------------------------------------------------------------- Hessian'lardan alan

def steps(omega_cm, modes, step):
    """Mod başına boyutsuz adım: kütle ağırlıklı step (Å·√amu), en büyük atom yer değiştirmesi 0,04 Å ile sınırlı."""
    w = np.asarray(omega_cm) / EH_CM
    dq = np.sqrt(w) * (step / BOHR_ANG * np.sqrt(AMU_ME))
    cart = np.array([np.linalg.norm(m, axis=1).max() for m in modes]) * BOHR_ANG / np.sqrt(w)        # Å / birim q
    return np.minimum(dq, 0.04 / cart)


def surface(omega_cm, vectors, p0, plus, minus, dq, first=None):
    """Özelliğin (3N, bileşen) kartezyen türevlerinden boyutsuz koordinatlarda P_i, P_ij, P_ijj.

    first: birinci türevler başka düzeydense onlar. plus boşsa özellik doğrusal alınır (P_ij = P_ijj = 0)."""
    s = vectors / np.sqrt(np.asarray(omega_cm, float) / EH_CM)[:, None]

    def dv(a):
        return s @ np.asarray(a, float).reshape(s.shape[1], -1)
    if not len(plus):
        d1 = dv(first if p0 is None else p0)
        z = np.zeros((len(d1), *d1.shape))
        return d1, z, z
    d1, dp, dm = dv(p0), np.array([dv(a) for a in plus]), np.array([dv(a) for a in minus])     # [yer değiştirme][mod, bileşen]
    d2 = (dp - dm) / (2 * dq[:, None, None])
    d3 = ((dp + dm - 2 * d1) / (dq ** 2)[:, None, None]).transpose(1, 0, 2)
    return d1 if first is None else dv(first), 0.5 * (d2 + d2.transpose(1, 0, 2)), d3


def field(omega_cm, vectors, h0, plus, minus, dq, apt0=None, apt_plus=None, apt_minus=None, coords_bohr=None, masses=None, apt=None):
    """vectors: (mod, 3N) birim normal koordinat (Q, bohr·√mₑ) başına kartezyen yer değiştirme; Hessian'lar Eh/bohr².

    apt: birinci dipol türevleri başka düzeydense (melez alan) onlar; h0 ve apt0 yer değiştirmelerle aynı düzeydedir."""
    w = np.asarray(omega_cm, float)
    s = vectors / np.sqrt(w / EH_CM)[:, None]              # ∂x/∂q

    def hq(h):
        return s @ h @ s.T * EH_CM

    base = hq(h0)
    p, m = np.array([hq(h) for h in plus]), np.array([hq(h) for h in minus])
    t = (p - m) / (2 * dq[:, None, None])
    f3 = (t + t.transpose(1, 0, 2) + t.transpose(2, 1, 0)) / 3
    q4 = (p + m - 2 * base) / (dq ** 2)[:, None, None]
    d1 = d2 = d3 = None
    if apt0 is not None and all(a is not None for a in (*apt_plus, *apt_minus)):
        d1, d2, d3 = surface(omega_cm, vectors, apt0, apt_plus, apt_minus, dq, apt)
    rot = rotation(coords_bohr, masses, vectors)
    return Field(w, f3, q4, rot['zeta'], rot['cm'], d1, d2, d3, nonlinear=len(rot['cm']) == 3), rot


def rotation(coords_bohr, masses, vectors):
    """Asal eksenler, dönme sabitleri (cm⁻¹), Coriolis sabitleri ζ^α_ij ve ∂I/∂Q (amu yerine mₑ)."""
    m = np.asarray(masses, float) * AMU_ME
    x = np.asarray(coords_bohr, float)
    x = x - m @ x / m.sum()
    i0 = np.eye(3) * np.einsum('a,ax,ax', m, x, x) - np.einsum('a,ax,ay->xy', m, x, x)
    val, ax = np.linalg.eigh(i0)
    x = x @ ax
    v = vectors.reshape(len(vectors), -1, 3) @ ax             # kartezyen; kütle ağırlıklı: √m·v
    l = v * np.sqrt(m)[:, None]
    zeta = np.einsum('xyz,iay,jaz->xij', _levi(), l, l)
    di = np.array([np.eye(3) * 2 * np.einsum('a,ax,ax', m, x, u) - np.einsum('a,ax,ay->xy', m, x, u) - np.einsum('a,ax,ay->xy', m, u, x) for u in v])
    ok = val > 1e-3 * val.max()
    return {'axes': ax, 'moments': val, 'use': ok, 'cm': 0.5 / val[ok] * EH_CM, 'zeta': zeta[ok], 'zeta_all': zeta, 'dI': di}


def _levi():
    e = np.zeros((3, 3, 3))
    for i, j, k in ((0, 1, 2), (1, 2, 0), (2, 0, 1)):
        e[i, j, k], e[i, k, j] = 1, -1
    return e


def alphas(fld, rot):
    """Titreşim–dönme sabitleri α_r^α (cm⁻¹): B_v = B_e − Σ α_r (v_r + ½); (mod, eksen)."""
    w = fld.w / EH_CM
    val, ok = rot['moments'], np.where(rot['use'])[0]
    out = np.zeros((fld.n, len(ok)))
    f = fld.f3 / EH_CM
    for y, a in enumerate(ok):
        b, di, z = 0.5 / val[a], rot['dI'], rot['zeta_all'][a]
        for r in range(fld.n):
            t = sum(0.75 * di[r][a, c] ** 2 / val[c] for c in ok)
            for s in range(fld.n):
                if s == r:
                    continue
                near = abs(w[r] - w[s]) * EH_CM < 20
                t += z[r, s] ** 2 * ((3 * w[r] + w[s]) / (w[r] + w[s]) if near else (3 * w[r] ** 2 + w[s] ** 2) / (w[r] ** 2 - w[s] ** 2))
            t += sum(0.5 * w[r] * f[r, r, s] * di[s][a, a] / w[s] ** 1.5 for s in range(fld.n))
            out[r, y] = -2 * b * b / w[r] * t
    return out * EH_CM


def intensities(cm, moments, ir_kmmol_unit):
    """km/mol: harmonik sınırda IR_KMMOL·|∂μ/∂Q|² ile aynı; |∂μ/∂Q|² ↔ 2ω|⟨0|μ|1⟩|²."""
    return ir_kmmol_unit * 2 * np.asarray(cm) / EH_CM * AMU_ME * (np.asarray(moments) ** 2).sum(axis=1)


def raman(cm, moments):
    """⟨0|α|n⟩ (bohr³, 9 bileşen) → [(aktivite Å⁴/amu, depolarizasyon)]; harmonik sınırda ∂α/∂Q ile aynı."""
    from .raman import _summary
    f = np.sqrt(2 * np.maximum(np.asarray(cm, float), 0) / EH_CM * AMU_ME) * BOHR_ANG ** 2
    return [_summary(x * np.reshape(m, (3, 3))) for x, m in zip(f, moments)]
