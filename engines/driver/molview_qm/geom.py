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
