"""Molekül: atomlar (Å), yük, spin çokluğu; doğrulama ve xyz yazma."""
from .errors import QMError

# Element simgeleri (Z sırası, 1–118)
SYMBOLS = ('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr '
           'Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb '
           'Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf '
           'Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og').split()
Z_OF = {s.lower(): i + 1 for i, s in enumerate(SYMBOLS)}


def norm_symbol(s):
    s = str(s).strip()
    z = Z_OF.get(s.lower())
    if not z:
        raise QMError('E_INPUT', f'Bilinmeyen element: {s}')
    return SYMBOLS[z - 1]


class Molecule:
    def __init__(self, symbols, coords, charge=0, mult=1):
        self.symbols = list(symbols)
        self.coords = [list(map(float, c)) for c in coords]  # Å
        self.charge = int(charge)
        self.mult = int(mult)
        self.validate()

    @classmethod
    def from_job(cls, m):
        atoms = m.get('atoms') or []
        if not atoms:
            raise QMError('E_INPUT', 'Molekülde atom yok')
        if (m.get('units') or 'angstrom') != 'angstrom':
            raise QMError('E_INPUT', 'Koordinatlar ångström olmalı')
        try:
            syms = [norm_symbol(a[0]) for a in atoms]
            xyz = [(float(a[1]), float(a[2]), float(a[3])) for a in atoms]
        except (IndexError, TypeError, ValueError) as e:
            raise QMError('E_INPUT', 'Atom satırı geçersiz') from e
        return cls(syms, xyz, m.get('charge', 0), m.get('mult', 1))

    @property
    def numbers(self):
        return [Z_OF[s.lower()] for s in self.symbols]

    @property
    def nelectron(self):
        return sum(self.numbers) - self.charge

    @property
    def spin(self):  # 2S = çokluk − 1 (pyscf 'spin')
        return self.mult - 1

    def validate(self):
        if len(self.symbols) != len(self.coords):
            raise QMError('E_INPUT', 'Atom ve koordinat sayısı farklı')
        if self.mult < 1:
            raise QMError('E_MULT', 'Spin çokluğu en az 1 olmalı')
        ne = self.nelectron
        if ne < 0:
            raise QMError('E_MULT', 'Yük, elektron sayısından büyük')
        if (ne - self.spin) % 2 != 0 or self.spin > ne:
            raise QMError('E_MULT', f'{ne} elektronla {self.mult} çokluğu olmaz',
                          hint='Çift elektron sayısında tek (1, 3…), tek elektron sayısında çift (2, 4…) çokluk seçin')

    def with_coords(self, coords):
        return Molecule(self.symbols, coords, self.charge, self.mult)

    def atom_string(self):
        return '; '.join(f'{s} {x:.10f} {y:.10f} {z:.10f}' for s, (x, y, z) in zip(self.symbols, self.coords))

    def xyz(self, comment=''):
        lines = [str(len(self.symbols)), comment.replace('\n', ' ')]
        lines += [f'{s:<2} {x:16.10f} {y:16.10f} {z:16.10f}' for s, (x, y, z) in zip(self.symbols, self.coords)]
        return '\n'.join(lines) + '\n'


# Kovalent yarıçaplar (Å; Cordero ve ark., Dalton Trans. 2832 (2008)), H–Cm
COVALENT = [0.31, 0.28, 1.28, 0.96, 0.84, 0.76, 0.71, 0.66, 0.57, 0.58, 1.66, 1.41, 1.21, 1.11, 1.07, 1.05, 1.02, 1.06, 2.03, 1.76, 1.70,
            1.60, 1.53, 1.39, 1.39, 1.32, 1.26, 1.24, 1.32, 1.22, 1.22, 1.20, 1.19, 1.20, 1.20, 1.16, 2.20, 1.95, 1.90, 1.75, 1.64, 1.54,
            1.47, 1.46, 1.42, 1.39, 1.45, 1.44, 1.42, 1.39, 1.39, 1.38, 1.39, 1.40, 2.44, 2.15, 2.07, 2.04, 2.03, 2.01, 1.99, 1.98, 1.98,
            1.96, 1.94, 1.92, 1.92, 1.89, 1.90, 1.87, 1.87, 1.75, 1.70, 1.62, 1.51, 1.44, 1.41, 1.36, 1.36, 1.32, 1.45, 1.46, 1.48, 1.40,
            1.50, 1.50, 2.60, 2.21, 2.15, 2.06, 2.00, 1.96, 1.90, 1.87, 1.80, 1.69]


# s, d ve f öbeği metalleri: bağları iyonik ya da eşgüdümlüdür; katman sınırı bunları keserse uç hidrojenle kapatılmaz
METALS = {3, 11, 12, 19, 20, *range(21, 31), 37, 38, *range(39, 49), 55, 56, *range(57, 81), *range(87, 113)}


def bonds(mol, scale=1.25):
    """Kovalent bağ çiftleri {(i, j), i < j}."""
    import numpy as np
    x = np.asarray(mol.coords, dtype=float)
    r = np.array([COVALENT[z - 1] if z <= len(COVALENT) else 1.7 for z in mol.numbers])
    d = np.linalg.norm(x[:, None] - x[None], axis=2)
    i, j = np.where(np.triu(d < scale * (r[:, None] + r[None]), 1))
    return set(zip(i.tolist(), j.tolist()))


def components(mol, scale=1.25):
    """Kovalent bağlarla bağlı atom kümeleri (0'dan numaralı atom listeleri)."""
    import numpy as np
    n = len(mol.symbols)
    x = np.asarray(mol.coords, dtype=float)
    r = np.array([COVALENT[z - 1] if z <= len(COVALENT) else 1.7 for z in mol.numbers])
    left, out = set(range(n)), []
    while left:
        stack = [min(left)]
        left.discard(stack[0])
        comp = []
        while stack:
            i = stack.pop()
            comp.append(i)
            near = [j for j in left if np.linalg.norm(x[i] - x[j]) < scale * (r[i] + r[j])]
            for j in near:
                left.discard(j)
                stack.append(j)
        out.append(sorted(comp))
    return out


class Fragment(Molecule):
    """Bütün molekülün koordinatlarını taşıyan, yalnız `atoms` atomları gerçek olan parça (ötekiler hayalet)."""
    def __init__(self, symbols, coords, atoms, charge=0, mult=1):
        self.real = sorted(int(i) for i in atoms)
        super().__init__(symbols, coords, charge, mult)

    @property
    def nelectron(self):
        z = self.numbers
        return sum(z[i] for i in self.real) - self.charge

    @property
    def ghosts(self):
        s = set(self.real)
        return [i for i in range(len(self.symbols)) if i not in s]

    def alone(self):
        """Yalnız gerçek atomlarıyla parça."""
        return Molecule([self.symbols[i] for i in self.real], [self.coords[i] for i in self.real], self.charge, self.mult)


def fragments_from(mol, spec):
    """Seçeneklerdeki parça listesi [{atoms: [1'den numaralar], charge, mult}] → [Fragment]; boşsa bağlı kümeler."""
    if not spec:
        comps = components(mol)
        if len(comps) < 2:
            raise QMError('E_INPUT', 'Molekül tek parça; etkileşim enerjisi için parçaları atom seçerek tanımlayın')
        spec = [{'atoms': [i + 1 for i in c]} for c in comps]
    seen, out = set(), []
    n = len(mol.symbols)
    for k, f in enumerate(spec):
        try:
            atoms = sorted({int(i) - 1 for i in f.get('atoms') or []})
            charge, mult = int(f.get('charge') or 0), f.get('mult')
        except (TypeError, ValueError, AttributeError) as e:
            raise QMError('E_INPUT', f'{k + 1}. parçanın tanımı geçersiz') from e
        if not atoms or atoms[0] < 0 or atoms[-1] >= n:
            raise QMError('E_INPUT', f'{k + 1}. parçada geçerli atom yok')
        if seen & set(atoms):
            raise QMError('E_INPUT', 'Bir atom birden çok parçada olamaz')
        seen |= set(atoms)
        ne = sum(mol.numbers[i] for i in atoms) - charge
        out.append(Fragment(mol.symbols, mol.coords, atoms, charge, int(mult) if mult else (1 if ne % 2 == 0 else 2)))
    if len(out) < 2:
        raise QMError('E_INPUT', 'En az iki parça gerekir')
    if len(seen) != n:
        raise QMError('E_INPUT', f'{n - len(seen)} atom hiçbir parçada değil')
    if sum(f.charge for f in out) != mol.charge:
        raise QMError('E_INPUT', f"Parça yüklerinin toplamı ({sum(f.charge for f in out)}) molekülün yüküne ({mol.charge}) eşit değil")
    return out
