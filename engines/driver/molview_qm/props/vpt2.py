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

import numpy as np

from ..units import AU2CM, BOHR_ANG

AMU_ME = 1822.888486209       # amu → elektron kütlesi
EH_CM = AU2CM * np.sqrt(AMU_ME)     # Eh → cm⁻¹
FERMI_CM, FERMI_K = 200.0, 1.0     # |ω_a + ω_b − ω_c| ve Martin ölçütü (cm⁻¹)
DD_CM, DD_K = 100.0, 10.0          # 1–1 ve 2–2 rezonansları: |ΔE| ve bağlaşım (cm⁻¹); bağlaşım |ΔE|/10'u aşarsa da
R2 = np.sqrt(0.5)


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
        i, j, k = np.indices(self.f3.shape)
        keep = (i <= j) & (j <= k) & (np.abs(self.f3) > 1e-2)
        self.terms = [(a, b, c, float(self.f3[a, b, c]) * (1 / 6 if a == c else 0.5 if a == b or b == c else 1.0)) for a, b, c in zip(i[keep].tolist(), j[keep].tolist(), k[keep].tolist())]
        self._col, self._ang = {}, {}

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
    @staticmethod
    def _ladder(vec, i, sign):
        """√2·q_i (sign = 1) ya da √2·p_i/i (sign = −1) uygulanmış durum sözlüğü."""
        out = {}
        for s, c in vec.items():
            m = s.count(i)
            up = tuple(sorted(s + (i,)))
            out[up] = out.get(up, 0) + c * np.sqrt(m + 1)
            if m:
                k = s.index(i)
                dn = s[:k] + s[k + 1:]
                out[dn] = out.get(dn, 0) + sign * c * np.sqrt(m)
        return out

    def _resonant(self, a, b):
        """a ve b durumları bir Fermi rezonansının iki yanı mı (biri c'yi verip a + b'yi alıyor)."""
        a, b = list(a), list(b)
        for x in a[:]:
            if x in b:
                a.remove(x)
                b.remove(x)
        if len(a) > len(b):
            a, b = b, a
        return len(a) == 1 and len(b) == 2 and (min(b), max(b), a[0]) in self.fermi

    def cubic(self, state):
        """V₃|durum⟩, rezonans bağlaşımları hariç."""
        if state not in self._col:
            out = {}
            q1 = {k: self._ladder({state: 1.0}, k, 1) for k in range(self.n)}
            q2 = {}
            for a, b, c, f in self.terms:
                if (b, c) not in q2:
                    q2[b, c] = self._ladder(q1[c], b, 1)
                for s, x in self._ladder(q2[b, c], a, 1).items():
                    out[s] = out.get(s, 0) + f * x * R2 / 2
            self._col[state] = {s: x for s, x in out.items() if abs(x) > 1e-9 and not self._resonant(s, state)}
        return self._col[state]

    def _angular(self, state):
        """[π_α|durum⟩]."""
        if state not in self._ang:
            w, res = self.w, []
            for z in self.zeta:
                out = {}
                for j in range(self.n):
                    pj = None
                    for k in range(self.n):
                        if abs(z[j, k]) < 1e-6:
                            continue
                        for s, x in self._ladder(self._ladder({state: 1.0}, k, -1), j, 1).items():
                            out[s] = out.get(s, 0) + 0.5 * z[j, k] * np.sqrt(w[k] / w[j]) * x
                res.append(out)
            self._ang[state] = res
        return self._ang[state]

    def second(self, a, b):
        """⟨a|V₄ + Σ B_α π_α²|b⟩; a ≠ b, en çok iki kuantlık durumlar."""
        c = sum(r * _dot(x, y) for r, x, y in zip(self.rot, self._angular(a), self._angular(b)))
        x, y = list(a), list(b)
        for m in a:
            if m in y:
                x.remove(m)
                y.remove(m)
        rest = [m for m in a if m not in x] if len(x) < len(a) else []
        if len(x) == 1 and len(y) == 1:                      # (m, …) ↔ (n, …): ½Σ_k φ_mnkk·½… , seyirci mod varsa onun doluluğu da
            m, n = x[0], y[0]
            occ = np.zeros(self.n)
            for k in rest:
                occ[k] += 1
            amp = np.sqrt((a.count(m)) * (b.count(n)) * 1.0)
            # ⟨m n q_k²⟩: k ≠ m, n için (2n_k + 1)/2; k = m ya da n için q_m³ öğesi 3·n_üst/(2√2)·…
            v = 0.0
            for k in range(self.n):
                f = self.q4[k][m, n]
                if k in (m, n):
                    v += f / 6 * 3 * (a.count(m) if k == m else b.count(n)) * 0.5 * 0.5
                else:
                    v += f / 2 * (occ[k] + 0.5) * 0.5
            return c + amp * v
        lo, hi = sorted((x, y), key=len)
        if not lo and len(hi) == 2:                          # yalnız () ↔ (m, n)
            m, n = hi
            t = sum(self.q4[k][m, n] for k in range(self.n)) / 8
            return c + (t * R2 if m == n else t)
        if len(x) == 2 and len(y) == 2 and (x[0] == x[1] or y[0] == y[1]):    # (m, m) ↔ (n, p)
            (m, _), (n, p) = (x, y) if x[0] == x[1] else (y, x)
            f = self.q4[m][n, p]
            return c + (f / 8 if n == p else f / 4 * np.sqrt(2) / 2 / 1.0)
        return c

    def coupling(self, a, b):
        """Etkin Hamiltoniyen'in köşegen dışı öğesi (ikinci mertebe Van Vleck)."""
        w, va, vb = self.w, self.cubic(a), self.cubic(b)
        ea, eb = w[list(a)].sum(), w[list(b)].sum()
        t = self.second(a, b)
        for s, x in va.items():
            y = vb.get(s)
            if y:
                e = w[list(s)].sum()
                t += 0.5 * x * y * (_safe(ea - e) + _safe(eb - e))
        return t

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
        for k in range(len(states)):
            for m in np.where((np.abs(harm - harm[k]) < DD_CM) & (np.arange(len(states)) > k))[0]:
                a, b = states[k], states[m]
                if len(a) != len(b) or len(a) > 2 or (len(a) == 2 and not ((a[0] == a[1]) or (b[0] == b[1]) or set(a) & set(b))):
                    continue                                 # (a b | c d): φ_abcd bilinmiyor
                v = self.coupling(a, b)
                if abs(v) > min(DD_K, 0.1 * abs(harm[k] - harm[m])):      # eş enerjili modlar dahil: karışım değişimsel
                    h[k, m] = h[m, k] = v
                    self.pairs.append((a, b, float(v)))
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
            big = [(states[m], float(vec[m, k] ** 2)) for m in np.argsort(-vec[:, k] ** 2) if vec[m, k] ** 2 > 0.05]
            out.append({'state': states[name[k]], 'harm': float(harm[name[k]]), 'vpt2': float(e[name[k]]), 'cm': float(val[k]), 'mix': big, 'index': k})
        return out

    @staticmethod
    def _names(vec):
        k, m = np.where(np.abs(vec.T) > 1e-3)
        order = np.argsort(-np.abs(vec[m, k]))
        return zip(k[order].tolist(), m[order].tolist())

    # ------------------------------------------------ yoğunluk
    def _apply_dipole(self, vec, order):
        """μ₁ (order 1) ya da μ₂ (order 2) uygulanmış durum sözlüğü; değerler 3'lü vektör."""
        out = {}
        for i in range(self.n):
            one = self._ladder(vec, i, 1)
            if order == 1:
                for s, x in one.items():
                    out[s] = out.get(s, 0) + x * R2 * self.d1[i]
                continue
            for j in range(self.n):
                if np.abs(self.d2[i, j]).max() < 1e-9:
                    continue
                for s, x in self._ladder(one, j, 1).items():
                    out[s] = out.get(s, 0) + 0.25 * x * self.d2[i, j]
        return out

    def _first(self, state):
        """Birinci mertebe dalga fonksiyonu: V₃'ün karıştırdığı durumlar."""
        w = self.w
        e = w[list(state)].sum()
        return {s: x * _safe(e - w[list(s)].sum()) for s, x in self.cubic(state).items()}

    def _order2(self, state, targets):
        """İkinci mertebe katsayılar, yalnız targets üzerinde."""
        w, c1 = self.w, self._first(state)
        e, out = w[list(state)].sum(), {}
        skip = {frozenset((a, b)) for a, b, _ in self.pairs}
        for t in targets:
            d = e - w[list(t)].sum()
            if t == state or abs(d) < 1e-6 or frozenset((t, state)) in skip:
                continue
            v = self.second(t, state)
            col = self.cubic(t)
            small, big = (c1, col) if len(c1) < len(col) else (col, c1)
            v += sum(x * big[s] for s, x in small.items() if s in big)
            out[t] = v / d
        return out

    def moments(self):
        """Taban durumundan geçiş dipolleri (durum sırasıyla, rezonans karışımı uygulanmış) (n_durum, 3), e·bohr."""
        n, gs = self.n, ()
        g1 = self._first(gs)
        mu1g, mu2g = self._apply_dipole({gs: 1.0}, 1), self._apply_dipole({gs: 1.0}, 2)
        mu1g1, mu2g1 = self._apply_dipole(g1, 1), self._apply_dipole(g1, 2)
        two = [(a, b) for a in range(n) for b in range(a, n)]
        g2 = self._order2(gs, two)
        mu1g2 = self._apply_dipole(g2, 1)
        ng = 0.5 * sum(x * x for x in g1.values())
        zero, out = np.zeros(3), []
        for s in self.states:
            if len(s) > 2:
                m = zero
            elif len(s) == 2:
                c = self._first(s)
                m = mu2g.get(s, zero) + mu1g1.get(s, zero) + sum((x * mu1g.get(t, zero) for t, x in c.items()), zero)
            else:
                i = s[0]
                c = self._first(s)
                m = mu1g[s] * (1 - ng - 0.5 * sum(x * x for x in c.values()))
                m = m + 0.25 * R2 * self.d3[i].sum(axis=0)           # ½μ_ijj q_i q_j²
                m = m + sum((x * mu2g.get(t, zero) for t, x in c.items()), zero) + mu2g1.get(s, zero)
                m = m + sum((x * mu1g[t] for t, x in self._order2(s, [(a,) for a in range(n)]).items()), zero)
                m = m + mu1g2.get(s, zero) + sum((x * mu1g1.get(t, zero) for t, x in c.items()), zero)
            out.append(m)
        return self.vec.T @ np.array(out)


def _dot(a, b):
    if len(a) > len(b):
        a, b = b, a
    return sum(x * b[s] for s, x in a.items() if s in b)


def _safe(d):
    return 1 / d if abs(d) > 1e-6 else 0.0


# ---------------------------------------------------------------- Hessian'lardan alan

def steps(omega_cm, modes, step):
    """Mod başına boyutsuz adım: kütle ağırlıklı step (Å·√amu), en büyük atom yer değiştirmesi 0,04 Å ile sınırlı."""
    w = np.asarray(omega_cm) / EH_CM
    dq = np.sqrt(w) * (step / BOHR_ANG * np.sqrt(AMU_ME))
    cart = np.array([np.linalg.norm(m, axis=1).max() for m in modes]) * BOHR_ANG / np.sqrt(w)        # Å / birim q
    return np.minimum(dq, 0.04 / cart)




def field(omega_cm, vectors, h0, plus, minus, dq, apt0=None, apt_plus=None, apt_minus=None, coords_bohr=None, masses=None):
    """vectors: (mod, 3N) birim normal koordinat (Q, bohr·√mₑ) başına kartezyen yer değiştirme; Hessian'lar Eh/bohr²."""
    w = np.asarray(omega_cm, float)
    n = len(w)
    s = vectors / np.sqrt(w / EH_CM)[:, None]              # ∂x/∂q

    def hq(h):
        return s @ h @ s.T * EH_CM

    def dv(a):
        return s @ np.asarray(a, float).reshape(-1, 3)
    base = hq(h0)
    p, m = np.array([hq(h) for h in plus]), np.array([hq(h) for h in minus])
    t = (p - m) / (2 * dq[:, None, None])
    f3 = (t + t.transpose(1, 0, 2) + t.transpose(2, 1, 0)) / 3
    q4 = (p + m - 2 * base) / (dq ** 2)[:, None, None]
    d1 = d2 = d3 = None
    if apt0 is not None and all(a is not None for a in (*apt_plus, *apt_minus)):
        d1, dp, dm = dv(apt0), np.array([dv(a) for a in apt_plus]), np.array([dv(a) for a in apt_minus])     # [yer değiştirme][mod, 3]
        d2 = (dp - dm) / (2 * dq[:, None, None])
        d2 = 0.5 * (d2 + d2.transpose(1, 0, 2))
        d3 = ((dp + dm - 2 * d1) / (dq ** 2)[:, None, None]).transpose(1, 0, 2)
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
