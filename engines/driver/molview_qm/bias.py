"""Dinamikte kolektif değişken sapması: metadinamik, şemsiye pencereleri ve uyarlanır sapma kuvveti (ABF).

Değişkenler: uzaklık, açı, dihedral, dönme yarıçapı, koordinasyon sayısı; hepsi çözümsel türevli.
Birimler: uzunluk Å, açı derece, enerji kJ/mol, zaman ps (dosyalarda). Açı yay sabiti kullanıcıdan kJ/mol/rad² alınır.

Metadinamik (Laio, Parrinello 2002; iyi ayarlı: Barducci, Bussi, Parrinello, PRL 100, 020603 (2008)):
    V(s,t) = Σ w_i exp(−½ Σ_d ((s_d − s_d,i)/σ_d)²),   w_i = w0 · exp(−V(s_i)/(kT(γ−1)))
    hills.dat'taki yükseklik w·γ/(γ−1)'dir: tepelerin eksi toplamı doğrudan F(s)'yi verir.
Şemsiye: U = ½ k (s − s0)²; pencereler başlangıç değerine en yakın olandan dışarı doğru, öncekinin son yapısından sürer.
ABF (Darve, Pohorille 2001; Ciccotti, Kapral, Vanden-Eijnden 2005):
    dA/ds = ⟨∇U·v − kT ∇·v⟩_s,   v = M⁻¹∇s / (∇s·M⁻¹∇s)   (v·∇s = 1)
    Aralığın ortalaması sapma kuvveti olarak geri verilir; az örneklenmiş aralıkta 0'dan başlayarak açılır.
"""
import json
import math

import numpy as np

from .errors import QMError
from .units import BOHR_M, HARTREE_J

R_KJ = 0.00831446261815324                       # kJ/mol/K
EH_KJ = HARTREE_J * 6.02214076e23 / 1000.0       # Eh → kJ/mol
TO_AU = BOHR_M * 1e10 / EH_KJ                    # kJ/mol/Å → Eh/Bohr
FROM_AU = 1.0 / TO_AU
DEG = 180.0 / np.pi
NATOMS = {'distance': (2, 2), 'angle': (3, 3), 'dihedral': (4, 4), 'rg': (2, 5000), 'coordination': (1, 2000)}
LABEL = {'distance': 'uzaklik', 'angle': 'aci', 'dihedral': 'dihedral', 'rg': 'rg', 'coordination': 'koordinasyon'}
MAX_WINDOWS = 200


def _cross(a, b):                                # küçük vektörlerde np.cross'tan kat kat hızlı
    a0, a1, a2 = a.tolist()
    b0, b1, b2 = b.tolist()
    return np.array([a1 * b2 - a2 * b1, a2 * b0 - a0 * b2, a0 * b1 - a1 * b0])


def _norm(a):
    return math.sqrt(float(a @ a))


class CV:
    """Tek değişken. value(x) → (s, ds): ds, self.idx atomları için (k, 3) türev."""

    def __init__(self, spec, n, masses, order=0):
        t = str((spec or {}).get('type') or '')
        if t not in NATOMS:
            raise QMError('E_INPUT', f'{order + 1}. değişken: bilinmeyen tür "{t}"')
        a = _atoms(spec.get('atoms'), n, order)
        lo, hi = NATOMS[t]
        if not (lo <= len(a) <= hi):
            raise QMError('E_INPUT', f'{order + 1}. değişken: {lo if lo == hi else f"en az {lo}"} atom gerekir')
        self.type = t
        self.a = np.array(a, dtype=int)
        self.b = None
        self.idx = self.a
        self.r0 = 1.0
        if t == 'coordination':
            b = _atoms(spec.get('atoms2'), n, order)
            if not b or set(a) & set(b):
                raise QMError('E_INPUT', f'{order + 1}. değişken: koordinasyon için ortak atomu olmayan iki grup gerekir')
            self.b = np.array(b, dtype=int)
            self.idx = np.concatenate([self.a, self.b])
            self.r0 = _num(spec.get('r0'), 2.5, 0.5, 20, f'{order + 1}. değişken: kesme uzaklığı')
        self.m = np.asarray(masses, dtype=float)[self.idx]
        self.periodic = t == 'dihedral'
        self.angular = t in ('angle', 'dihedral')
        self.unit = '°' if self.angular else '' if t == 'coordination' else 'Å'
        name = str(spec.get('name') or '').strip()
        self.name = ''.join(c if c.isalnum() or c in '_-' else '_' for c in name)[:40] or f'{LABEL[t]}{order + 1}'

    def wrap(self, d):
        return d - 360.0 * np.round(d / 360.0) if self.periodic else d

    def value(self, x):
        p = x[self.idx]
        t = self.type
        if t == 'distance':
            u = p[1] - p[0]
            r = _norm(u)
            u = u / r
            return r, np.array([-u, u])
        if t == 'angle':
            a, b = p[0] - p[1], p[2] - p[1]
            la, lb = _norm(a), _norm(b)
            a, b = a / la, b / lb
            c = min(1.0, max(-1.0, float(a @ b)))
            s = max(math.sqrt(1 - c * c), 1e-8)
            ga = (a * c - b) / (la * s)
            gb = (b * c - a) / (lb * s)
            return math.acos(c) * DEG, np.array([ga, -ga - gb, gb]) * DEG
        if t == 'dihedral':
            f, g, h = p[0] - p[1], p[1] - p[2], p[3] - p[2]
            a, b = _cross(f, g), _cross(h, g)
            lg = _norm(g)
            aa, bb = a @ a, b @ b
            if aa < 1e-10 or bb < 1e-10:         # üç atom doğrusal: tanımsız, bu adımda kuvvet yok
                return 0.0, np.zeros((4, 3))
            phi = math.atan2(_cross(b, a) @ g / lg, a @ b)
            g1 = -lg / aa * a
            g4 = lg / bb * b
            q = (f @ g) / (aa * lg) * a - (h @ g) / (bb * lg) * b
            return phi * DEG, np.array([g1, -g1 + q, -g4 - q, g4]) * DEG
        if t == 'rg':
            w = self.m / self.m.sum()
            d = p - w @ p
            r = math.sqrt(float(w @ (d * d).sum(1)))
            return r, d * w[:, None] / r
        k = len(self.a)
        d = p[:k, None, :] - p[None, k:, :]
        r = np.sqrt((d * d).sum(-1))
        q5 = (r / self.r0) ** 5
        f = 1.0 / (1.0 + q5 * r / self.r0)       # (1 − (r/r0)⁶) / (1 − (r/r0)¹²)
        g = (-6.0 * q5 / self.r0 * f * f / r)[:, :, None] * d
        return float(f.sum()), np.concatenate([g.sum(1), -g.sum(0)])


def _atoms(v, n, order):
    try:
        a = [int(i) for i in (v or [])]
    except (TypeError, ValueError) as e:
        raise QMError('E_INPUT', f'{order + 1}. değişken: atom numaraları tam sayı olmalı') from e
    if any(i < 0 or i >= n for i in a) or len(set(a)) != len(a):
        raise QMError('E_INPUT', f'{order + 1}. değişken: atom numaraları 1–{n} aralığında ve birbirinden farklı olmalı')
    return a


def _num(v, default, lo, hi, what):
    if v is None or v == '':
        v = default
    try:
        v = float(v)
    except (TypeError, ValueError) as e:
        raise QMError('E_INPUT', f'{what} sayı olmalı') from e
    if v is None or not (lo <= v <= hi):
        raise QMError('E_INPUT', f'{what} {lo:g}–{hi:g} aralığında olmalı')
    return v


def _each(v, n, default, lo, hi, what):
    v = list(v) if isinstance(v, (list, tuple)) else [v] * n
    return [_num(v[i] if i < len(v) else None, default(i), lo, hi, what) for i in range(n)]


class Bias:
    """Sapma: force(x) her kuvvet adımında, after(...) her dış adımda çağrılır."""

    def __init__(self, spec, n, masses, T, dt, x0):
        kind = str((spec or {}).get('kind') or '')
        if kind not in ('metad', 'umbrella', 'abf'):
            raise QMError('E_INPUT', f'Bilinmeyen örnekleme yöntemi: {kind}')
        if not T > 0:
            raise QMError('E_INPUT', 'Sapmalı örnekleme için sıcaklık sıfırdan büyük olmalı')
        L = spec.get('cvs') or []
        if not 1 <= len(L) <= (1 if kind == 'abf' else 2):
            raise QMError('E_INPUT', 'Uyarlanır sapma kuvveti tek değişkenle çalışır' if kind == 'abf' else 'Bir ya da iki kolektif değişken tanımlayın')
        self.kind, self.n, self.T, self.kT, self.dt = kind, n, T, R_KJ * T, dt
        self.masses = np.asarray(masses, dtype=float)
        self.cvs = [CV(c, n, masses, i) for i, c in enumerate(L)]
        if len({c.name for c in self.cvs}) < len(self.cvs):
            for i, c in enumerate(self.cvs):
                c.name = f'{c.name}_{i + 1}'
        D = len(self.cvs)
        self.D = D
        self.P = np.array([360.0 if c.periodic else 0.0 for c in self.cvs])
        self.s, self.ds = self.measure(x0)
        # Duvarlar: değişkeni aralıkta tutar (kopan bağ, uzaklaşan ligand)
        self.walls = []
        for i, c in enumerate(L):
            lo, hi = c.get('lo'), c.get('hi')
            lo = None if lo in (None, '') else _num(lo, 0, -1e4, 1e4, f'{i + 1}. değişken: alt sınır')
            hi = None if hi in (None, '') else _num(hi, 0, -1e4, 1e4, f'{i + 1}. değişken: üst sınır')
            if lo is not None and hi is not None and not hi > lo:
                raise QMError('E_INPUT', f'{i + 1}. değişken: üst sınır alt sınırdan büyük olmalı')
            self.walls.append((lo, hi) if not self.cvs[i].periodic else (None, None))
        self.kwall = [_num(c.get('kwall'), 1000.0, 1, 1e7, f'{i + 1}. değişken: duvar sabiti') / (DEG * DEG if self.cvs[i].angular else 1.0) for i, c in enumerate(L)]
        self.window = 0
        self.windows = None
        self.centers = np.zeros((0, D))
        if kind == 'metad':
            self.sigma = np.array(_each(spec.get('sigma'), D, lambda i: 12.0 if self.cvs[i].angular else 0.3 if self.cvs[i].type == 'coordination' else 0.1, 1e-4, 1e3, 'Tepe genişliği'))
            self.h0 = _num(spec.get('height'), 1.2, 1e-4, 1e3, 'Tepe yüksekliği (kJ/mol)')
            g = spec.get('biasfactor', 10)
            self.gamma = None if g in (None, '', 0, 1, '0', '1') else _num(g, 10, 1.01, 1e4, 'Sapma çarpanı γ')
            self.pace = max(1, int(round(_num(spec.get('pace_fs'), 100.0, dt, 1e6, 'Tepe aralığı (fs)') / dt)))
            self.w = np.zeros(0)
            self.hills = []
        elif kind == 'umbrella':
            C = spec.get('centers') or []
            try:
                C = [[float(v) for v in (c if isinstance(c, (list, tuple)) else [c])] for c in C]
            except (TypeError, ValueError) as e:
                raise QMError('E_INPUT', 'Pencere merkezleri sayı olmalı') from e
            if not 1 <= len(C) <= MAX_WINDOWS or any(len(c) != D or not np.all(np.isfinite(c)) for c in C):
                raise QMError('E_INPUT', f'1–{MAX_WINDOWS} pencere ve her pencerede {D} merkez değeri gerekir')
            self.k = np.array([v / (DEG * DEG if self.cvs[i].angular else 1.0) for i, v in enumerate(_each(spec.get('k'), D, lambda i: 200.0 if self.cvs[i].angular else 2000.0, 1e-3, 1e8, 'Yay sabiti'))])
            self.C = np.array(C)
            d = self.diff(self.C, self.s)
            j = int(np.argmin(((d * d) * self.k).sum(1)))
            # Yakından uzağa: önce yukarı, sonra başlangıç yapısından aşağı
            self.order = list(range(j, len(C))) + list(range(j - 1, -1, -1))
            self.restart = len(C) - j if j > 0 else None
            self.windows = [[] for _ in C]
            self.discard = _num(spec.get('equil'), 0.2, 0, 0.9, 'Dengeleme payı')
        else:
            c = self.cvs[0]
            lo, hi = (-180.0, 180.0) if c.periodic else self.walls[0]
            if lo is None or hi is None:
                raise QMError('E_INPUT', 'Uyarlanır sapma kuvvetinde değişkenin alt ve üst sınırı gerekir')
            if c.type not in ('distance', 'angle', 'dihedral'):
                raise QMError('E_INPUT', 'Uyarlanır sapma kuvveti uzaklık, açı ve dihedral için uygulanmıştır')
            self.lo, self.hi = lo, hi
            self.nb = int(_num(spec.get('bins'), 72 if c.periodic else 50, 5, 2000, 'Aralık sayısı'))
            self.width = (hi - lo) / self.nb
            self.full = _num(spec.get('full'), 200, 1, 1e6, 'Tam sapma için örnek sayısı')
            self.sum = np.zeros(self.nb)
            self.num = np.zeros(self.nb, dtype=int)
        self.rows = []

    # ---- değişkenler
    def measure(self, x):
        q = [c.value(x) for c in self.cvs]
        return np.array([v for v, _ in q]), [g for _, g in q]

    def diff(self, a, b):
        d = np.asarray(a, dtype=float) - b
        for i in range(self.D):
            if self.P[i]:
                d[..., i] -= self.P[i] * np.round(d[..., i] / self.P[i])
        return d

    def potential(self, s):
        """(V, dV/ds) kJ/mol; duvarlar hariç."""
        if self.kind == 'metad':
            if not len(self.w):
                return 0.0, np.zeros(self.D)
            d = self.diff(np.broadcast_to(s, self.centers.shape), self.centers) / self.sigma
            e = self.w * np.exp(-0.5 * (d * d).sum(1))
            return float(e.sum()), -(e[:, None] * d).sum(0) / self.sigma
        if self.kind == 'umbrella':
            d = self.diff(s, self.C[self.order[self.window]])
            return float(0.5 * (self.k * d * d).sum()), self.k * d
        b = self.bin(s[0])
        if b < 0 or not self.num[b]:
            return 0.0, np.zeros(1)
        ramp = np.clip(2.0 * self.num[b] / self.full - 1.0, 0.0, 1.0)
        return 0.0, np.array([-ramp * self.sum[b] / self.num[b]])

    def force(self, x):
        """(V kJ/mol, ∇V Eh/Bohr n×3). Duvarların enerjisi V'ye katılmaz."""
        self.s, self.ds = self.measure(x)
        V, dv = self.potential(self.s)
        dv = np.array(dv, dtype=float)
        for i, (lo, hi) in enumerate(self.walls):
            if lo is not None and self.s[i] < lo:
                dv[i] += self.kwall[i] * (self.s[i] - lo)
            if hi is not None and self.s[i] > hi:
                dv[i] += self.kwall[i] * (self.s[i] - hi)
        g = np.zeros((self.n, 3))
        for i, c in enumerate(self.cvs):
            g[c.idx] += dv[i] * self.ds[i]       # bir değişkende aynı atom iki kez geçmez
        self.V = V
        return V, g * TO_AU

    def bin(self, s):
        if self.cvs[0].periodic:
            s = s - 360.0 * np.floor((s + 180.0) / 360.0)
        b = int(np.floor((s - self.lo) / self.width))
        return b if 0 <= b < self.nb else -1

    def mean_force(self, x, grad):
        """Anlık dA/ds örneği (kJ/mol/birim): ∇U·v − kT ∇·v; ıraksama merkezî farkla."""
        c = self.cvs[0]
        im = 1.0 / c.m

        def field(p):
            y = x.copy()
            y[c.idx] = p
            g = c.value(y)[1]
            return g * im[:, None] / (im @ (g * g).sum(1))
        p = x[c.idx]
        v = field(p)
        h = 1e-4
        div = 0.0
        for i in range(len(p)):
            for q in range(3):
                e = np.zeros_like(p)
                e[i, q] = h
                div += (field(p + e)[i, q] - field(p - e)[i, q]) / (2 * h)
        return float((np.asarray(grad, dtype=float)[c.idx] * FROM_AU * v).sum()) - self.kT * div

    # ---- adım sonrası
    def after(self, k, x, grad):
        """k: toplam adım. Sapma değiştiyse True (kuvvet yenilenmeli)."""
        t = k * self.dt / 1000.0
        if self.kind == 'metad' and k and k % self.pace == 0:
            V, _ = self.potential(self.s)
            w = self.h0 * (np.exp(-V / (self.kT * (self.gamma - 1))) if self.gamma else 1.0)
            self.centers = np.vstack([self.centers, self.s])
            self.w = np.append(self.w, w)
            self.hills.append((t, *self.s, w * (self.gamma / (self.gamma - 1) if self.gamma else 1.0)))
            return True
        if self.kind == 'abf':
            b = self.bin(self.s[0])
            if b >= 0:
                self.sum[b] += self.mean_force(x, grad)
                self.num[b] += 1
        return False

    def sample(self, t_fs):
        """Şemsiye penceresinin değişken dizisi (dengelemeden sonra)."""
        self.windows[self.order[self.window]].append((t_fs / 1000.0, *self.s))

    def record(self, t_fs):
        self.rows.append((t_fs / 1000.0, *self.s, self.V))

    # ---- dosyalar
    def _head(self, fields):
        L = [f'#! FIELDS {" ".join(fields)}']
        for c in self.cvs:
            if c.periodic:
                L += [f'#! SET min_{c.name} -180', f'#! SET max_{c.name} 180']
            if c.unit:
                L.append(f'#! SET unit_{c.name} {c.unit}')
        return L

    def write(self, path):
        """Dosyaları yazar; [{'name', 'kind'}] döndürür."""
        out = []

        def put(name, lines):
            with open(path(name), 'w', encoding='utf-8') as f:
                f.write('\n'.join(lines) + '\n')
            out.append({'name': name, 'kind': 'data'})
        names = [c.name for c in self.cvs]
        row = lambda r: ' '.join(f'{v:.8g}' for v in r)
        put('colvar.dat', self._head(['time', *names] + ([] if self.kind == 'abf' else ['sapma.bias'])) + [row(r[:-1] if self.kind == 'abf' else r) for r in self.rows])
        if self.kind == 'metad':
            sg = [f'{v:.8g}' for v in self.sigma]
            H = self._head(['time', *names, *[f'sigma_{n}' for n in names], 'height'] + (['biasf'] if self.gamma else []))
            H += ['#! SET multivariate false', '#! SET kerneltype gaussian']
            put('hills.dat', H + [' '.join([*(f'{v:.8g}' for v in h[:-1]), *sg, f'{h[-1]:.8g}'] + ([f'{self.gamma:g}'] if self.gamma else [])) for h in self.hills])
        elif self.kind == 'umbrella':
            L = ['# dosya merkez yay_sabiti(kJ/mol/birim²) ilişki_süresi sıcaklık(K); U = ½ k (s − s0)²']
            for i, w in enumerate(self.windows):
                if not w:
                    continue
                name = f'pencere-{i + 1:03d}.dat'
                put(name, self._head(['time', *names]) + [row(r) for r in w])
                L.append(f'{name} {",".join(f"{v:.6g}" for v in self.C[i])} {",".join(f"{v:.8g}" for v in self.k)} 0 {self.T:g}')
            put('pencereler.dat', L)
        else:
            per = 1 if self.cvs[0].periodic else 0
            H = ['# 1', f'# {self.lo:.8g} {self.width:.10g} {self.nb} {per}', '']
            mid = self.lo + (np.arange(self.nb) + 0.5) * self.width
            mean = np.where(self.num > 0, self.sum / np.maximum(1, self.num), 0.0)
            put('abf.grad', H + [f'{a:.8g} {b:.10g}' for a, b in zip(mid, mean)])
            put('abf.count', H + [f'{a:.8g} {b}' for a, b in zip(mid, self.num)])
        return out

    def summary(self):
        r = {'kind': self.kind, 'cvs': [{'name': c.name, 'type': c.type, 'unit': c.unit, 'atoms': c.a.tolist(), **({'atoms2': c.b.tolist(), 'r0': c.r0} if c.b is not None else {}), 'periodic': c.periodic} for c in self.cvs],
             'values': [[round(float(v), 6) for v in q[1:1 + self.D]] for q in self.rows], 'walls': self.walls}
        if self.kind == 'metad':
            r.update(hills=len(self.hills), height=self.h0, sigma=self.sigma.tolist(), biasfactor=self.gamma, pace_fs=self.pace * self.dt,
                     last_height=self.hills[-1][-1] if self.hills else None, bias_kJ=[round(float(q[-1]), 5) for q in self.rows])
        elif self.kind == 'umbrella':
            r.update(centers=self.C.tolist(), k=self.k.tolist(), equil=self.discard, samples=[len(w) for w in self.windows])
        else:
            r.update(lo=self.lo, hi=self.hi, bins=self.nb, full=self.full, sampled=int((self.num > 0).sum()), samples=int(self.num.sum()))
        return json.loads(json.dumps(r))
