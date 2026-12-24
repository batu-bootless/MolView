"""Az sayıda pahalı gradyanla iyileştirme: ucuz yüzey + öğrenilen fark.

İstenen düzey ile GFN2 arasındaki D(x) = E(x) − E_GFN2(x) farkı pürüzsüzdür (bağ boylarında küçük kaymalar, yumuşak
burulma düzeltmeleri). Hesaplanan her noktanın D'si ve ∇D'si, atomlar arası uzaklıklar üzerinde Gauss süreciyle öğrenilir;
bir sonraki nokta E_GFN2 + D yüzeyinin (yaklaşık bin kat ucuz) en küçüğüdür. Yakınsama ölçütleri yalnız istenen düzeyin
gerçek gradyanına uygulanır: öğrenilen yüzey yolu kısaltır, varılan noktayı değiştirmez.

Çekirdek k(x, x') = Σ_c σ_c² exp(−|r_c − r'_c|² / 2ℓ_c²); r_c, c sınıfındaki (bağ, açı, yakın temas, uzak çift) uzaklıklar.
Türev gözlemleri: cov(∂D, ∂'D) = k (1/ℓ² − ΔΔᵀ/ℓ⁴), Kartezyene B = ∂r/∂x ile taşınır (Rasmussen & Williams, 2006, §9.4).
"""
import numpy as np

# sınıf → (∂D/∂r'nin beklenen büyüklüğü Eh/bohr, uzunluk ölçeği bohr)
CLASSES = ((0.02, 1.5), (0.008, 2.0), (0.002, 2.5), (0.0005, 6.0))
# Enerji (Eh) ve gradyanın (Eh/bohr) hesap gürültüsü. Izgara tepkisi gradyanda yer almadığından enerji ile gradyan birbirini
# ~10⁻⁵ düzeyinde tutmaz; en küçük nokta gradyanla tanımlı olduğundan enerjiye az güvenilir.
NOISE = (2e-5, 1e-5)
# Modelin kendi yetersizliği: son noktadan uzaklaştıkça (en çok değişen çift, bohr) gözleme bu eğimle daha az güvenilir
DRIFT = (1e-3, 2e-3)
NEAR = 0.3                                                  # bohr: bundan yakında pay uzaklığın karesiyle büyür
LOW, HIGH = np.array([-2.0, -0.6]), np.array([2.0, 1.6])      # log(eğim), log(uzunluk) düzeltmelerinin sınırları
TUNE_ROWS = 1400                 # çekirdek ayarları bu boyuta dek her noktada verinin olabilirliğiyle uyarlanır
MAX_ROWS = 4500
NEAR, FAR = 6.0, 12.0            # bohr: yakın temas sınırı; FAR'dan uzak çiftler öznitelik değildir


def _pairs(symbols, *shapes):
    """(i, j, sınıf): 0 bağ, 1 aynı atoma bağlı iki atom, 2 yakın çift, 3 uzak çift. Birden çok yapı verilirse (tepkimenin
    iki ucu) herhangi birinde bağlı olan çift bağ sayılır."""
    from ..constraints import bonds
    from ..units import BOHR_ANG
    n = len(symbols)
    adj = np.zeros((n, n), dtype=bool)
    for x in shapes:
        for i, j in bonds(symbols, x * BOHR_ANG):
            adj[i, j] = adj[j, i] = True
    two = (adj.astype(int) @ adj.astype(int)) > 0
    i, j = np.triu_indices(n, 1)
    r = np.min([np.linalg.norm(x[i] - x[j], axis=1) for x in shapes], axis=0)
    c = np.where(adj[i, j], 0, np.where(two[i, j], 1, np.where(r < NEAR, 2, 3)))
    keep = (c < 3) | (r < FAR)
    return i[keep], j[keep], c[keep]


class Difference:
    """D(x)'in Gauss süreci. add(x, D, ∇D) ile nokta eklenir (bohr, Eh); value(x) → (D, ∇D)."""

    def __init__(self, symbols, *shapes, noise=1.0):
        self.noise = (NOISE[0], noise * NOISE[1])
        self.i, self.j, c = _pairs(symbols, *shapes)
        self.n = len(symbols)
        self.sets = [np.where(c == k)[0] for k in range(4)]
        self.pts, self.par = [], np.zeros((4, 2))        # log(eğim, uzunluk) düzeltmeleri
        self.focus = (-1,)                                  # aranan bölgeyi gösteren noktalar: payın uzaklığı bunlardan ölçülür
        self.rough = 0.0                                    # log(DRIFT) düzeltmesi

    def features(self, x):
        d = x[self.i] - x[self.j]
        r = np.linalg.norm(d, axis=1)
        return r, d / r[:, None]

    def _bt(self, u, v):
        """Bᵀ yönü: öznitelik türevi v (M,) → Kartezyen (n, 3)."""
        w = u * v[:, None]
        out = np.zeros((self.n, 3))
        np.add.at(out, self.i, w)
        np.add.at(out, self.j, -w)
        return out

    def _dense(self, u):
        m = np.arange(len(u))
        b = np.zeros((self.n, 3, len(u)))
        b[self.i, :, m] = u
        b[self.j, :, m] = -u
        return b.reshape(3 * self.n, len(u))

    def add(self, x, d, g, fit=True):
        f, u = self.features(x)
        self.pts.append({'x': x.copy(), 'd': d, 'g': g.copy(), 'f': f, 'u': u, 'b': self._dense(u)})
        if len(self.pts) > max(3, MAX_ROWS // (3 * self.n + 1)):
            self.pts.pop(0)
        if fit:
            self.fit()

    def _kernels(self, par):
        return [(s, a * np.exp(p[0]), b * np.exp(p[1])) for s, (a, b), p in zip(self.sets, CLASSES, par) if len(s)]

    @staticmethod
    def _block(pa, pb, ks):
        """İki noktanın eşdeğişimleri: (D_a, D_b), (D_a, ∇D_b), (∇D_a, D_b), (∇D_a, ∇D_b)."""
        kee, w, h, joint = 1e-2, np.zeros(len(pa['f'])), np.zeros(len(pa['f'])), []        # 1e-2: sabit terim
        for s, slope, ell in ks:
            d = (pa['f'][s] - pb['f'][s]) / ell
            k = (slope * ell) ** 2 * np.exp(-0.5 * d @ d)
            kee += k
            w[s], h[s] = k * d / ell, k / ell ** 2
            joint.append((k / ell ** 2, pa['b'][:, s] @ d, pb['b'][:, s] @ d))
        blk = (pa['b'] * h) @ pb['b'].T
        for k, u, v in joint:
            blk -= k * np.outer(u, v)
        return kee, pb['b'] @ w, -(pa['b'] @ w), blk

    def _covariance(self, par, rough):
        n, m = len(self.pts), 3 * self.n
        ks = self._kernels(par)
        size = n * (m + 1)
        kk = np.zeros((size, size))
        for a in range(n):
            ra = slice(n + a * m, n + (a + 1) * m)
            for b in range(a + 1):
                rb = slice(n + b * m, n + (b + 1) * m)
                kee, keg, kge, kgg = self._block(self.pts[a], self.pts[b], ks)
                kk[a, b] = kk[b, a] = kee
                kk[a, rb] = kk[rb, a] = keg
                if a != b:
                    kk[b, ra] = kk[ra, b] = kge
                    kk[rb, ra] = kgg.T
                kk[ra, rb] = kgg
        q = np.exp(rough)
        away = np.array([min(np.abs(p['f'] - self.pts[k]['f']).max() for k in self.focus) for p in self.pts])
        away *= away / (away + NEAR)
        kk[np.diag_indices(size)] += np.r_[(self.noise[0] + q * DRIFT[0] * away) ** 2, np.repeat((self.noise[1] + q * DRIFT[1] * away) ** 2, m)]
        return kk

    def fit(self):
        from scipy.linalg import cho_factor, cho_solve
        n = len(self.pts)
        self.d0 = self.pts[-1]['d']
        y = np.r_[[p['d'] - self.d0 for p in self.pts], np.concatenate([p['g'].ravel() for p in self.pts])]

        def solve(par, rough):
            c = cho_factor(self._covariance(par, rough), lower=True, check_finite=False)
            a = cho_solve(c, y, check_finite=False)
            return -0.5 * float(y @ a) - np.log(np.diag(c[0])).sum() - ((par ** 2).sum() + rough ** 2) / (2 * 0.8 ** 2), a     # olabilirlik + önsel
        like, a = solve(self.par, self.rough)
        if len(y) <= TUNE_ROWS:
            for q in np.ndindex(*self.par.shape):
                if not len(self.sets[q[0]]):
                    continue
                for d in (0.4, -0.4):
                    par = self.par.copy()
                    par[q] += d
                    if not LOW[q[1]] <= par[q] <= HIGH[q[1]]:
                        continue
                    v, b = solve(par, self.rough)
                    if v > like:
                        like, a, self.par = v, b, par
                        break
            for d in (0.7, -0.7):
                if n > 2 and -2.2 <= self.rough + d <= 2.2:
                    v, b = solve(self.par, self.rough + d)
                    if v > like:
                        like, a, self.rough = v, b, self.rough + d
                        break
        self.ae, self.ag = a[:n], a[n:].reshape(n, self.n, 3)
        self.v = np.array([((p['u'] * (g[self.i] - g[self.j])).sum(1)) for p, g in zip(self.pts, self.ag)])
        self.f = np.array([p['f'] for p in self.pts])

    def value(self, x):
        f, u = self.features(x)
        d = self.d0 + 1e-2 * self.ae.sum()
        df = np.zeros(len(f))
        for s, slope, ell in self._kernels(self.par):
            dl, v = (f[s] - self.f[:, s]) / ell, self.v[:, s]
            k = (slope * ell) ** 2 * np.exp(-0.5 * (dl * dl).sum(1))
            w = self.ae + (dl * v).sum(1) / ell
            d += k @ w
            df[s] = (k @ v) / ell ** 2 - (k * w) @ dl / ell
        return float(d), self._bt(u, df)
