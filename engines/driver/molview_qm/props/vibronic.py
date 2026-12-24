"""Vibronik spektrum: iki harmonik yüzey arasında Franck–Condon ve Herzberg–Teller geçişleri.

Koordinatlar kütle ağırlıklı normal koordinatlar (atomik birimler); son durumun koordinatı Q' = J·Q + K
(J: Duschinsky matrisi, K: kayma), geçiş dipolü başlangıç koordinatında μ(Q) = μ₀ + Σ_k μ_k Q_k.
- lineshape: sıcaklığa bağlı bant biçimi, C(t) = Tr[e^{−βH_i} e^{iH_i t} μ e^{−iH_f t} μ]/Z'nin kapalı Gauss integrali;
  bütün kuantalar ve bütün modlar eksiksiz içerilir.
- Sticks: 0 K'de tek tek geçişler ⟨0|μ|v'⟩; örtüşmeler iki terimli yinelemeyle (Doktorov/Ruhoff biçimi).
"""
import numpy as np

EH_CM = 219474.63136320
AU_FS = 0.02418884326586
KB_EH = 3.166811563e-6


def duschinsky(vec_i, x_i, vec_f, x_f, masses_me):
    """vec: (mod, N, 3) normal koordinat başına kartezyen yer değiştirme; x: bohr. Dönen: J, K, det J (dikgenleştirmeden önce).

    x_f önce x_i'nin üstüne (kütle ağırlıklı) döndürülür; J en yakın dikgen matrise yuvarlanır.
    """
    m = np.asarray(masses_me, float)
    a, b = x_i - m @ x_i / m.sum(), x_f - m @ x_f / m.sum()
    u, _, vt = np.linalg.svd(np.einsum('a,ax,ay->xy', m, b, a))
    r = u @ np.diag([1, 1, np.sign(np.linalg.det(u @ vt))]) @ vt            # b·r ≈ a
    b, vf = b @ r, np.asarray(vec_f) @ r
    li = (np.asarray(vec_i) * m[None, :, None]).reshape(len(vec_i), -1)       # L·√m = v·m
    j = vf.reshape(len(vf), -1) @ li.T
    k = (vf * m[None, :, None]).reshape(len(vf), -1) @ (a - b).ravel()
    u, s, vt = np.linalg.svd(j)
    return u @ vt, k, float(np.prod(s)), r


def _trace(w0, w1, j, k, beta, t, mu0, mu1):
    """C(t)'nin elektronik enerji farkı dışındaki tamamı; t dizisi eşit aralıklı ve 0'dan başlar."""
    n = len(w0)
    tau = np.full((len(t), 1), np.inf) if np.isinf(beta) else (beta - 1j * t)[:, None]
    if np.isinf(beta):
        ci, di, occ = np.tile(w0 + 0j, (len(t), 1)), np.tile(w0 + 0j, (len(t), 1)), np.ones(len(t), complex)
    else:
        e = np.exp(-w0 * tau)
        ci, di = w0 * (1 - e) / (1 + e), w0 * (1 + e) / (1 - e)
        occ = np.prod((1 - np.exp(-beta * w0)) ** 2 / (1 - e * e), axis=1)
    ch, sh = np.cos(0.5 * w1 * t[:, None]) + 0j, 1j * np.sin(0.5 * w1 * t[:, None])
    bc, bd = np.einsum('ia,ta,ja->tij', j, ci, j), np.einsum('ia,ta,ja->tij', j, di, j)
    eye = np.arange(n)
    a1, a2 = ch[:, :, None] * bc, (sh / w1)[:, :, None] * bd
    a1[:, eye, eye] += w1 * sh
    a2[:, eye, eye] += ch
    s1, l1 = np.linalg.slogdet(a1)
    s2, l2 = np.linalg.slogdet(a2)
    # Karekökün dalı: hızlı dönen e^{iΣω't} ayrıldıktan sonra evre sürekli izlenir
    phase = np.unwrap(np.angle(s1 * s2 / occ * np.exp(-1j * w1.sum() * t)))
    amp = 0.5 * (np.log(w0).sum() - l1 - l2 + np.log(np.abs(occ)))
    y = np.linalg.solve(a1, (w1 * sh * k)[:, :, None])[:, :, 0]               # (B + c)⁻¹ c K
    c = np.exp(amp - 0.5j * phase + 0.5j * (w0.sum() - w1.sum()) * t - np.einsum('i,tij,tj->t', k, bc, y))
    f = np.full(len(t), mu0 @ mu0, dtype=complex)
    if mu1 is not None and np.abs(mu1).max() > 0:
        m = -y @ j                                                            # ⟨Q⟩
        up = np.linalg.solve(a1, ch[:, :, None] * j) - np.linalg.solve(a2, (sh / w1)[:, :, None] * j)
        g = mu1 @ mu1.T
        f += 2 * m @ (mu1 @ mu0) + np.einsum('ta,ab,tb->t', m, g, m) + 0.5 * np.einsum('ab,ia,tib->t', g, j, up)
    return c * f


def lineshape(w0, w1, j, k, de, grid, mu0, mu1=None, temperature=0.0, sigma=None, gamma=0.0, emission=False):
    """Σ|⟨f|μ|i⟩|²·δ(ω − ΔE) (a.b.², enerji başına 1/Eh) grid (Eh) üzerinde; sigma, gamma: Gauss ve Lorentz genişlikleri (Eh)."""
    beta = np.inf if temperature < 1e-3 else 1 / (KB_EH * temperature)
    top = 1.0 / np.sqrt(0.5 * sigma ** 2 / 23 + (0.5 * gamma / 23) ** 2) if not gamma else min(np.sqrt(46) / sigma, 23 / gamma)
    zero = 0.5 * (w1.sum() - w0.sum())
    x = (de - grid) if emission else (grid - de)
    span = max(np.abs(x - zero).max(), 4 * max(w0.max(), w1.max()), 0.5 * float(np.sum(w1 ** 2 * k ** 2)) * 1.5) * 1.3
    n = int(np.ceil(top * span / np.pi)) + 1
    t = np.arange(n) * (np.pi / span)
    c = np.concatenate([_block(w0, w1, j, k, beta, t, mu0, mu1)])
    c = c * np.exp(-0.5 * (sigma * t) ** 2 - gamma * t)
    c[0] *= 0.5
    out = np.empty(len(x))
    for p in range(0, len(x), 256):
        out[p:p + 256] = np.real(np.exp(1j * np.outer(x[p:p + 256], t)) @ c)
    return out * (t[1] - t[0]) / np.pi


def _block(w0, w1, j, k, beta, t, mu0, mu1):
    """Bellek için dilim dilim; evre dilimler arasında bir noktanın çakışmasıyla sürekli kalır."""
    step = max(64, int(2e7 / len(w0) ** 2))
    out, sign = [], 1.0
    for p in range(0, len(t), step):
        q = slice(max(0, p - 1), min(len(t), p + step))
        c = _trace_from(w0, w1, j, k, beta, t[q], mu0, mu1)
        if p:
            sign = np.sign(np.real(out[-1][-1] * np.conj(c[0]))) or 1.0
            c = c[1:] * sign
        out.append(c)
    return np.concatenate(out)


def _trace_from(w0, w1, j, k, beta, t, mu0, mu1):
    c = _trace(w0, w1, j, k, beta, t, mu0, mu1)
    return -c if t[0] == 0 and c[0].real < 0 else c


class Sticks:
    """0 K: |başlangıç, v=0⟩ durumundan son yüzeyin titreşim durumlarına genlikler."""

    def __init__(self, w0, w1, j, k, mu0, mu1=None):
        self.w1, self.n = w1, len(w1)
        w = (j * w0) @ j.T
        r = np.sqrt(w1)
        g = w / np.outer(r, r)
        inv = np.linalg.inv(np.eye(self.n) + g)
        self.a = inv @ (np.eye(self.n) - g)
        self.b = inv @ (np.sqrt(2) * (w @ k) / r)
        s = w + np.diag(w1)
        ld = 0.25 * (np.log(w0).sum() + np.log(w1).sum()) + 0.5 * self.n * np.log(2) - 0.5 * np.linalg.slogdet(s)[1]
        self.c = {(): float(np.exp(ld - 0.5 * k @ (w - w @ np.linalg.solve(s, w)) @ k))}
        self.mu0, self.mu1 = mu0, None
        if mu1 is not None and np.abs(mu1).max() > 0:        # Q = Jᵀ(Q' − K); son koordinatlardaki katsayılar
            m = j @ mu1
            self.mu0 = mu0 - k @ m
            self.mu1 = m / np.sqrt(2 * w1)[:, None]

    def fc(self, v):
        """⟨v|0⟩; v: (mod, kuant) çiftleri, moda göre sıralı."""
        if v in self.c:
            return self.c[v]
        i, q = v[-1]
        low = v[:-1] + (((i, q - 1),) if q > 1 else ())
        x = self.b[i] * self.fc(low)
        for p, (l, m) in enumerate(low):
            x += self.a[i, l] * np.sqrt(m) * self.fc(low[:p] + (((l, m - 1),) if m > 1 else ()) + low[p + 1:])
        self.c[v] = x = float(x / np.sqrt(q))
        return x

    def moment(self, v):
        m = self.mu0 * self.fc(v)
        if self.mu1 is not None:
            d = dict(v)
            for l in range(self.n):
                if np.abs(self.mu1[l]).max() < 1e-9:
                    continue
                q = d.get(l, 0)
                x = np.sqrt(q + 1) * self.fc(tuple(sorted({**d, l: q + 1}.items())))
                if q:
                    e = {**d, l: q - 1}
                    x += np.sqrt(q) * self.fc(tuple(sorted((a, b) for a, b in e.items() if b)))
                m = m + self.mu1[l] * x
        return m

    def run(self, total, keep=400, cut=1e-7, quanta=25, limit=120000):
        """En şiddetli geçişler: [(v, |μ|²)] ve yakalanan pay. Durumlar toplam kuant sayısına göre katman katman üretilir."""
        layer, out, seen, got = [()], [], 0, 0.0
        ref = max(float(total), 1e-300)
        for n in range(quanta + 1):
            val = [(v, float((self.moment(v) ** 2).sum()), self.fc(v) ** 2) for v in layer]
            seen += len(val)
            got += sum(x[1] for x in val)
            out += [x for x in val if x[1] > cut * ref]
            out = sorted(out, key=lambda x: -x[1])[:keep]
            if got > 0.9995 * ref or seen > limit:
                break
            grow = sorted((x for x in val if max(x[1] / ref, x[2]) > cut / (n + 1) or n < 2), key=lambda x: -max(x[1] / ref, x[2]))[:4000]
            nxt = set()
            for v, _, _ in grow:
                last = v[-1][0] if v else 0
                for i in range(last, self.n):                # her durum bir kez: yalnız son moda ya da sonrakilere eklenir
                    nxt.add(v[:-1] + ((i, v[-1][1] + 1),) if v and i == last else v + ((i, 1),))
            layer = sorted(nxt)
            if not layer:
                break
        return [(v, y) for v, y, _ in out], got / ref


def total_strength(w0, j, k, mu0, mu1, temperature=0.0):
    """Σ_f |⟨f|μ|i⟩|² = ⟨|μ|²⟩_i."""
    x = float(mu0 @ mu0)
    if mu1 is not None:
        n = 0.0 if temperature < 1e-3 else 1 / np.expm1(w0 / (KB_EH * temperature))
        x += float(((mu1 ** 2).sum(axis=1) * (0.5 + n) / w0).sum())
    return x


def reverse(j, k, mu0, mu1):
    """Son yüzeyden başlangıca: Q = Jᵀ·Q' − Jᵀ·K; μ son koordinatlarda."""
    if mu1 is None:
        return j.T, -j.T @ k, mu0, None
    m = j @ mu1
    return j.T, -j.T @ k, mu0 - k @ m, m
