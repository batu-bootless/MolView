"""Katmanlı hesap (ONIOM): çıkarmalı 2 ya da 3 katman, bağ atomları, mekanik ya da elektronik gömme.

    2 katman:  E = E_düşük(gerçek) + E_yüksek(model) − E_düşük(model)
    3 katman:  E = E_düşük(gerçek) + E_orta(ara) − E_düşük(ara) + E_yüksek(model) − E_orta(model)

Katman sınırında kesilen her bağ, iç parçada bir hidrojenle doldurulur: R_H = R_iç + g (R_dış − R_iç); g, X–H ve X–Y
bağlarının kovalent yarıçaplardan gelen uzunluk oranıdır (Dapprich ve ark., J. Mol. Struct. THEOCHEM 461–462, 1 (1999)).
g sabit olduğundan bağ atomunun gradyanı (1 − g) ve g payıyla iki komşusuna dağılır; Hessian da aynı doğrusal
dönüşümle toplanır. Metalin bağları kesilince bağ atomu konmaz: verici atomun elektron çifti kendisinde kalır.

Elektronik gömme: iç parçanın yüksek düzey hesabı, dıştaki atomların sabit nokta yükleri içinde yapılır; aynı yüklerle iç
parçanın düşük düzey yükleri arasındaki Coulomb terimi çıkarılarak iki kez sayım önlenir (Vreven ve ark., J. Chem. Theory
Comput. 2, 815 (2006)). Sınır atomunun yükü komşularına kaydırılır ki kesilen bağın dibinde yük kalmasın."""
import numpy as np

from .. import geom, progress
from ..errors import QMError
from ..level import label
from ..units import BOHR_ANG
from .base import Engine

NAMES = {'high': 'yüksek', 'mid': 'orta', 'low': 'düşük'}


def g_factor(zi, zo):
    """Bağ atomunun yeri: (r_iç + r_H) / (r_iç + r_dış)."""
    r = geom.COVALENT
    return (r[zi - 1] + r[0]) / (r[zi - 1] + r[zo - 1])


def cut_bonds(mol, inside, bonds=None):
    """Parçanın sınırını geçen kovalent bağlar [(iç, dış)]. Metalin bağları (hem–histidin, fosfat–Mg²⁺) sayılmaz."""
    s = set(inside)
    metal = [z in geom.METALS for z in mol.numbers]
    out = []
    for i, j in sorted(bonds if bonds is not None else geom.bonds(mol)):
        if (i in s) != (j in s) and not metal[i] and not metal[j]:
            out.append((i, j) if i in s else (j, i))
    return out


class Part:
    """Bütün molekülden kesilmiş, uçları hidrojenle doldurulmuş parça. x_parça = T x_bütün."""

    def __init__(self, mol, atoms, charge, mult, name):
        self.atoms = sorted(atoms)
        self.links = cut_bonds(mol, self.atoms)
        z = mol.numbers
        self.g = [g_factor(z[i], z[o]) for i, o in self.links]
        n = len(self.atoms)
        self.t = np.zeros((n + len(self.links), len(z)))
        self.t[np.arange(n), self.atoms] = 1.0
        for k, ((i, o), g) in enumerate(zip(self.links, self.g)):
            self.t[n + k, i], self.t[n + k, o] = 1 - g, g
        symbols = [mol.symbols[i] for i in self.atoms] + ['H'] * len(self.links)
        try:
            self.mol = geom.Molecule(symbols, self.t @ np.asarray(mol.coords), charge, mult)
        except QMError as e:
            raise QMError(e.code, f'{name.capitalize()} katman ({len(self.links)} bağ atomuyla): {e.msg}', hint=e.hint) from e

    def coords(self, x):
        return self.t @ x

    def gradient(self, g):
        return self.t.T @ g

    def hessian(self, h):
        t = np.kron(self.t, np.eye(3))
        return t.T @ h @ t


class OniomEngine(Engine):
    name = 'oniom'

    def __init__(self, ctx, level, mol, solvent=None, options=None):
        super().__init__(ctx, level, mol, solvent, options)
        from . import make
        s = level['oniom']
        n = len(mol.symbols)
        high, mid = sorted({i - 1 for i in s['high']}), sorted({i - 1 for i in s.get('mid') or []})
        if not high or high[0] < 0 or max(high + mid) >= n:
            raise QMError('E_INPUT', 'Yüksek katmanda geçerli atom yok', hint='Katman panelinden en az bir atomu yüksek katmana alın')
        if set(high) & set(mid):
            raise QMError('E_INPUT', 'Bir atom iki katmanda birden olamaz')
        if len(high) + len(mid) >= n:
            raise QMError('E_INPUT', 'Düşük katmanda atom kalmadı', hint='Bütün atomlar üst katmanlardaysa katmanlı hesaba gerek yok; işi tek düzeyde kurun')
        self.spec = s
        self.high_level = {k: v for k, v in level.items() if k != 'oniom'}
        opts = {k: v for k, v in self.options.items() if k not in ('cubes', 'chk_name')}
        plain = dict(opts, properties=[], cubes=None)
        self.embed = s.get('embed') == 'charge'
        q, m = s.get('charge', mol.charge), s.get('mult', mol.mult)
        self.model = Part(mol, high, q, m, NAMES['high'])
        self.charges = self.shifted = None
        parts = []          # (işaret, düzey, parça | None, ad, seçenekler)
        if mid:
            inner = Part(mol, high + mid, s.get('mid_charge', mol.charge), s.get('mid_mult', mol.mult), NAMES['mid'])
            parts += [(1, s['mid_level'], inner, 'mid'), (-1, s['low_level'], inner, 'inter-low')]
        under = s['mid_level'] if mid else s['low_level']
        parts = [(1, s['low_level'], None, 'real')] + parts + [(-1, under, self.model, 'model-low')]
        self.layers = {'high': high, 'mid': mid}
        self.terms = []
        for sign, lv, part, key in parts:
            self.terms.append([sign, make(self._sub(key), lv, part.mol if part else mol, solvent if part is None else None, dict(plain, chk_name=f'{key}.h5')), part, key])
        if self.embed:
            self.shifted, self.wt = self._charges(s.get('charges'))
            opts['point_charges'] = [[*map(float, p), float(w)] for p, w in zip(self.wt @ np.asarray(mol.coords, dtype=float), self.shifted)]
        self.high = make(self._sub('high'), self.high_level, self.model.mol, None, dict(opts, chk_name='chk.h5'))
        self.energies = {}

    def _sub(self, key):
        """Alt motorların dosyaları karışmasın diye ayrı klasör."""
        import copy
        import os
        c = copy.copy(self.ctx)
        c.workdir = self.ctx.path(f'oniom/{key}')
        os.makedirs(c.workdir, exist_ok=True)
        c.prev_chk, c.prev_level_same = None, False
        return c

    # ---- elektronik gömme ----
    def _charges(self, given):
        """(yükler, W): nokta yüklerin yerleri W x. Sınır atomunun yükü modelde olmayan komşularına eşit bölünür."""
        n = len(self.mol.symbols)
        if given:
            q = np.asarray(given, dtype=float)
            if q.shape != (n,) or not np.all(np.isfinite(q)):
                raise QMError('E_INPUT', f'Nokta yük sayısı ({q.size}) atom sayısıyla ({n}) aynı olmalı')
        else:
            low = self.terms[0][1]
            low.energy_gradient(self.mol.coords, need_grad=False)
            c = (low.properties().get('charges') or {})
            q = next((c[k] for k in ('eeq', 'mulliken', 'coulson', 'lowdin') if c.get(k)), None)
            if q is None:
                raise QMError('E_ENGINE', 'Düşük katman atom yükü vermedi', hint='Mekanik gömme seçin ya da yükleri kendiniz verin')
            q = np.asarray(q, dtype=float)
        self.charges = q
        inside = set(self.model.atoms)
        out = q.copy()
        near = {i: set() for i in range(n)}
        for i, j in geom.bonds(self.mol):
            near[i].add(j)
            near[j].add(i)
        border = {o for _, o in self.model.links}
        for o in sorted(border):
            to = sorted(near[o] - inside - border)
            for k in to:
                out[k] += q[o] / len(to)
            out[o] = 0.0
        keep = [i for i in range(n) if i not in inside and i not in border]
        w = np.zeros((len(keep), n))
        w[np.arange(len(keep)), keep] = 1.0
        return out[keep], w

    def _coulomb(self, x, need_grad):
        """Modelin düşük düzey yükleri ile dış nokta yükler arasındaki Coulomb enerjisi (çıkarılacak terim)."""
        qm = self._model_charges()
        a, b = self.model.coords(x) / BOHR_ANG, self.wt @ x / BOHR_ANG
        d = a[:, None] - b[None]
        r = np.linalg.norm(d, axis=2)
        e = qm[:, None] * self.shifted[None] / r
        if not need_grad:
            return float(e.sum()), None
        f = -(e / r ** 2)[..., None] * d
        return float(e.sum()), self.model.gradient(f.sum(1)) - self.wt.T @ f.sum(0)

    def _model_charges(self):
        """Modelin atomları kendi yükünü taşır; bağ atomu, kesilen bağın sınır atomuna bırakılan payı değil, sıfır alır."""
        q = np.zeros(len(self.model.mol.symbols))
        q[:len(self.model.atoms)] = self.charges[self.model.atoms]
        return q

    # ---- arayüz ----
    def energy_gradient(self, coords, need_grad=True):
        x = np.array(coords, dtype=float).reshape(-1, 3)
        self.coords = x
        total, grad = 0.0, np.zeros_like(x) if need_grad else None
        self.energies = {}
        for sign, eng, part, key in self.terms:
            e, g = eng.energy_gradient(part.coords(x) if part else x, need_grad=need_grad)
            self.energies[key] = float(e)
            total += sign * e
            if need_grad:
                grad += sign * (part.gradient(g) if part else g)
        if self.embed:
            self.high.set_point_charges(self.wt @ x, self.shifted)
        e, g = self.high.energy_gradient(self.model.coords(x), need_grad=need_grad)
        self.energies['high'] = float(e)
        total += e
        if need_grad:
            grad += self.model.gradient(g)
        if self.embed:
            c, gc = self._coulomb(x, need_grad)
            self.energies['coulomb'] = c
            total -= c
            if need_grad:
                grad += self.wt.T @ self.high.charge_forces() - gc
        self.e_total = float(total)
        return self.e_total, grad

    def analytic_hessian_reason(self):
        return 'Elektronik gömmede Hessian, analitik gradyanların sayısal türeviyle alınır' if self.embed else None

    def hessian(self):
        """Mekanik gömmede parçaların Hessian'ları aynı çıkarmalı formülle toplanır; dipol türevi modelin yüksek düzeyinden."""
        if self.embed:
            return None
        from ..props import hessian as hess_mod

        def one(eng, x):
            r = eng.hessian() if hasattr(eng, 'hessian') else None
            if r is None:
                progress.emit('status', msg=f'Katman Hessian matrisi hesaplanıyor ({label(eng.level)})')
                r = hess_mod.numeric(eng, x, dipole=True)
            return r
        h = np.zeros((3 * self.natoms,) * 2)
        apt = np.zeros((self.natoms, 3, 3))
        ok = True
        for sign, eng, part in [(s, e, p) for s, e, p, _ in self.terms] + [(1, self.high, self.model)]:
            a, d = one(eng, part.coords(self.coords) if part else self.coords)
            h += sign * (part.hessian(a) if part else a)
            if d is None:
                ok = False
            else:
                d = np.asarray(d, dtype=float)
                apt += sign * (np.tensordot(part.t.T, d, 1) if part else d)
        return h, (apt if ok else None)

    def dipole_au(self):
        out = np.zeros(3)
        for sign, eng in [(t[0], t[1]) for t in self.terms] + [(1, self.high)]:
            d = eng.dipole_au()
            if d is None:
                return None
            out += sign * np.asarray(d, dtype=float)
        return out

    def properties(self):
        p = self.high.properties()
        warnings = p.pop('warnings', [])
        z = self.mol.numbers
        info = {
            'layers': {k: [i + 1 for i in v] for k, v in self.layers.items() if v},
            'levels': {'high': label(self.high_level), **({'mid': label(self.spec['mid_level'])} if self.layers['mid'] else {}), 'low': label(self.spec['low_level'])},
            'embed': 'charge' if self.embed else 'mech',
            'charge': self.model.mol.charge, 'mult': self.model.mol.mult, 'nmodel': len(self.model.mol.symbols),
            'links': [{'inner': i + 1, 'outer': o + 1, 'g': round(g, 5)} for (i, o), g in zip(self.model.links, self.model.g)],
            'energies_Eh': dict(self.energies),
        }
        if self.embed:
            info['npoint'] = int(len(self.shifted))
            info['charge_sum'] = float(self.shifted.sum())
        # Atoma bağlı özellikler modelin numaralarını taşır; bütün moleküle yalnız atom yükleri geri yazılır
        out = {'energy': {'total_Eh': self.e_total}, 'oniom': info}
        for k in ('orbitals', 'spin_square', 'S2', 'nbasis', 'scf', 'reference'):
            if k in p:
                out[k] = p[k]
        q = {}
        for name, v in (p.get('charges') or {}).items():
            if isinstance(v, (list, tuple)) and len(v) == len(self.model.mol.symbols):
                q[name] = [float(v[self.model.atoms.index(i)]) if i in self.model.atoms else None for i in range(len(z))]
        if q:
            info['model_charges'] = q
        d = self.dipole_au()
        if d is not None and self.mol.charge == 0:
            out['dipole_D'] = [float(v) * 2.541746473 for v in d]
        double = [(i, o) for i, o in self.model.links if _short(self.mol, i, o)]
        if double:
            warnings.append({'code': 'W_LINK', 'msg': 'Katman sınırı çoklu bir bağı kesiyor ('
                             + ', '.join(f'{i + 1}–{o + 1}' for i, o in double) + '); sınırı tek bağdan geçirin'})
        if warnings:
            out['warnings'] = warnings
        return out

    def slim(self):
        for e in [t[1] for t in self.terms] + [self.high]:
            if hasattr(e, 'slim'):
                e.slim()

    def close(self):
        for e in [t[1] for t in self.terms] + [self.high]:
            e.close()


def _short(mol, i, j):
    """Uzunluğundan çoklu olduğu anlaşılan bağ (tek bağ uzunluğunun %92'sinden kısa)."""
    z = mol.numbers
    if 1 in (z[i], z[j]):
        return False
    d = np.linalg.norm(np.subtract(mol.coords[i], mol.coords[j]))
    return d < 0.92 * (geom.COVALENT[z[i] - 1] + geom.COVALENT[z[j] - 1])

