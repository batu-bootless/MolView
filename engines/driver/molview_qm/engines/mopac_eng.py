"""NDDO yarı-ampirik yöntemler (PM7, PM6, PM6-D3H4, AM1, PM3, RM1) — pakettaki ikili üzerinden.

Enerji, yaygın programlardaki gibi oluşum ısısıdır (ΔHf, Eh'e çevrilmiş). Gradyan için kartezyen
koordinatlar iyileştirme bayrağı 1 ile yazılır ve '1SCF GRADIENTS' kullanılır; sonuçlar .aux
dosyasından okunur.
"""
import os
import re
import subprocess
import time

import numpy as np

from ..errors import QMError
from ..paths import bin_path, child_env
from ..units import BOHR_ANG, DEBYE_AU
from .base import Engine

KCAL_EH = 627.509474  # kcal/mol per Eh
EH_EV = 27.211386245988
KEYWORD = {'pm7': 'PM7', 'pm6': 'PM6', 'pm6-d3h4': 'PM6-D3H4', 'am1': 'AM1', 'pm3': 'PM3', 'rm1': 'RM1'}
MULT_KW = {2: 'DOUBLET', 3: 'TRIPLET', 4: 'QUARTET', 5: 'QUINTET', 6: 'SEXTET', 7: 'SEPTET', 8: 'OCTET', 9: 'NONET'}
GNORM = {'loose': 2.0, 'normal': 1.0, 'tight': 0.1, 'verytight': 0.01}
_NUM = r'[-+]?\d+\.\d*(?:[EeDd][-+]?\d+)?'


class MopacEngine(Engine):
    name = 'mopac'
    native_opt = True
    solvent_family = 'nddo'

    def __init__(self, ctx, level, mol, solvent=None, options=None):
        super().__init__(ctx, level, mol, solvent, options)
        self.bin = bin_path('mopac')
        if not self.bin:
            raise QMError('E_ENGINE', 'NDDO yarı-ampirik motoru pakette bulunamadı')
        self.dir = ctx.path('mopac')
        os.makedirs(self.dir, exist_ok=True)
        self.aux = {}
        self.out_text = ''

    def _p(self, n):
        return os.path.join(self.dir, n)

    def _keywords(self, extra):
        kw = [KEYWORD[self.level['method']], f'CHARGE={self.mol.charge}']
        if self.mol.mult > 1:
            kw += ['UHF', MULT_KW.get(self.mol.mult, '')]
        if self.solv:
            kw.append(f"EPS={self.solv['eps']:.4f}")
        kw += ['AUX(PRECISION=9)', f'THREADS={self.ctx.threads}', *extra]
        return ' '.join(k for k in kw if k)

    def _run(self, extra, coords, live=None):
        for n in ('w.out', 'w.aux', 'w.arc', 'w.end', 'w.log'):
            try:
                os.remove(self._p(n))
            except OSError:
                pass
        lines = [self._keywords(extra), 'molview', '']
        lines += [f'{s:<2} {x:.10f} 1 {y:.10f} 1 {z:.10f} 1' for s, (x, y, z) in zip(self.mol.symbols, coords)]
        with open(self._p('w.mop'), 'w', encoding='utf-8') as f:
            f.write('\n'.join(lines) + '\n')
        env = child_env(self.ctx.threads)
        p = subprocess.Popen([self.bin, 'w.mop'], cwd=self.dir, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT,
                             env=env)
        try:
            while p.poll() is None:
                time.sleep(0.25)
                if live:
                    live()
        except BaseException:
            p.kill()
            raise
        if live:
            live()
        try:
            with open(self._p('w.out'), encoding='utf-8', errors='replace') as f:
                self.out_text = f.read()
        except OSError:
            self.out_text = ''
        self.aux = _read_aux(self._p('w.aux'))
        if 'PARAMETERS FOR SOME ELEMENTS ARE MISSING' in self.out_text.upper():
            raise QMError('E_UNSUP', 'Bu yöntem moleküldeki bir elementi kapsamıyor', detail=self.out_text[-1500:],
                          hint='PM7 ya da PM6 bütün ana grup ve geçiş metallerini kapsar')
        if 'HEAT_OF_FORMATION:KCAL/MOL' not in self.aux:
            tail = self.out_text[-1500:]
            if 'SCF' in tail and ('NOT ACHIEVED' in tail or 'FAILED' in tail.upper()):
                raise QMError('E_SCF', 'NDDO SCF yakınsamadı', detail=tail)
            if 'ODD NUMBER' in tail or 'IMPOSSIBLE' in tail.upper():
                raise QMError('E_MULT', 'Yük ve çokluk uyumsuz', detail=tail)
            if 'NOT AVAILABLE' in tail.upper() or 'NOT PARAMETERIZED' in tail.upper():
                raise QMError('E_UNSUP', 'Bu yöntem moleküldeki bir elementi kapsamıyor', detail=tail,
                              hint='PM7 ya da PM6 bütün ana grup ve geçiş metallerini kapsar')
            raise QMError('E_ENGINE', 'NDDO hesabı başarısız', detail=tail)

    def energy_gradient(self, coords, need_grad=True):
        coords = np.asarray(coords, dtype=float).reshape(-1, 3)
        self._run(['1SCF', 'BONDS', 'GRADIENTS'] if need_grad else ['1SCF', 'BONDS'], coords)
        self.coords = coords
        e = self.aux['HEAT_OF_FORMATION:KCAL/MOL'] / KCAL_EH
        g = None
        if need_grad:
            gk = np.asarray(self.aux.get('GRADIENTS:KCAL/MOL/ANGSTROM', []), dtype=float)
            if gk.size != 3 * self.natoms:
                raise QMError('E_ENGINE', 'NDDO gradyanı okunamadı')
            g = gk.reshape(-1, 3) / KCAL_EH * BOHR_ANG  # kcal/mol/Å → Eh/Bohr
        return e, g

    def optimize(self, conv, maxcycles, on_cycle):
        seen = [0]
        rx = re.compile(r'CYCLE:\s+(\d+).*?GRAD\.:\s+(' + _NUM + r')\s+HEAT:\s*(' + _NUM + ')')

        def live():
            try:
                with open(self._p('w.out'), encoding='utf-8', errors='replace') as f:
                    txt = f.read()
            except OSError:
                return
            rows = rx.findall(txt)
            for k in range(seen[0], len(rows)):
                c, gn, h = rows[k]
                on_cycle(int(c), float(h) / KCAL_EH, float(gn) / KCAL_EH * BOHR_ANG, None)
            seen[0] = len(rows)

        extra = [f'GNORM={GNORM.get(conv, 1.0)}', f'CYCLES={int(maxcycles)}']
        if conv in ('tight', 'verytight'):
            extra.append('LET')
        self._run(extra, self.coords, live)
        xyz = np.asarray(self.aux.get('ATOM_X_OPT:ANGSTROMS', []), dtype=float)
        if xyz.size != 3 * self.natoms:
            raise QMError('E_ENGINE', 'İyileştirilmiş geometri okunamadı')
        txt = self.out_text
        up = txt.upper()
        converged = 'IS LESS THAN CUTOFF' in up and not any(
            k in up for k in ('EXCESS NUMBER OF OPTIMIZATION CYCLES', 'COULD NOT BE COMPLETED', 'LINE MINIMIZATION FAILED'))
        return converged, xyz.reshape(-1, 3), seen[0]

    def dipole_au(self):
        dv = self.aux.get('DIP_VEC:DEBYE') if self.aux else None
        if dv is None or len(dv) != 3:
            return None
        return np.asarray(dv, dtype=float) * DEBYE_AU

    def properties(self):
        a = self.aux
        if not a:
            return {}
        hof = a.get('HEAT_OF_FORMATION:KCAL/MOL')
        out = {'energy': {'total_Eh': hof / KCAL_EH if hof is not None else None, 'hof_kcal': hof}}
        ev = np.asarray(a.get('EIGENVALUES', []), dtype=float)
        occ = np.asarray(a.get('MOLECULAR_ORBITAL_OCCUPANCIES', []), dtype=float)
        if ev.size and occ.size == ev.size:
            filled = np.where(occ > 1e-3)[0]
            empty = np.where(occ <= 1e-3)[0]
            orbs = {'spin': 'restricted', 'eps_Eh': (ev / EH_EV).tolist(), 'occ': occ.tolist(),
                    'homo': int(filled.max()) if len(filled) else None,
                    'lumo': int(empty.min()) if len(empty) else None}
            if orbs['homo'] is not None:
                orbs['homo_eV'] = float(ev[orbs['homo']])
            if orbs['lumo'] is not None:
                orbs['lumo_eV'] = float(ev[orbs['lumo']])
            if 'homo_eV' in orbs and 'lumo_eV' in orbs:
                orbs['gap_eV'] = orbs['lumo_eV'] - orbs['homo_eV']
            out['orbitals'] = orbs
        elif self.mol.mult > 1:
            # UHF'de α/β özdeğerleri ayrı anahtarlarla gelir
            ea = np.asarray(a.get('ALPHA_EIGENVALUES', []), dtype=float)
            eb = np.asarray(a.get('BETA_EIGENVALUES', []), dtype=float)
            if ea.size:
                out['orbitals'] = {'spin': 'unrestricted', 'alpha': {'eps_Eh': (ea / EH_EV).tolist()},
                                   'beta': {'eps_Eh': (eb / EH_EV).tolist()}}
        dv = a.get('DIP_VEC:DEBYE')
        if dv is not None and len(dv) == 3:
            out['dipole_D'] = [float(x) for x in dv]
        bo = _bond_orders(a.get('BOND_ORDERS'), self.natoms)
        if bo is not None:
            out['bond_orders'] = {'wiberg': bo[0]}
            out['valence'] = {'wiberg': bo[1]}
        q = a.get('ATOM_CHARGES')
        if q is not None and len(q) == self.natoms:
            out['charges'] = {'mulliken': [float(x) for x in q]}
        if 'IONIZATION_POTENTIAL:EV' in a:
            out['ionization_potential_eV'] = a['IONIZATION_POTENTIAL:EV']
        if 'POINT_GROUP' in a:
            out['point_group'] = a['POINT_GROUP']
        return out


def _num(s):
    return float(s.replace('D', 'E').replace('d', 'e'))


def _bond_orders(vals, n):
    """Alt üçgen (köşegen dahil) bağ derecesi dizisinden çift listesi ve atom değerlikleri."""
    if not vals or len(vals) != n * (n + 1) // 2:
        return None
    try:
        v = [float(x) for x in vals]
    except (TypeError, ValueError):
        return None
    pairs, val = [], [0.0] * n
    k = 0
    for i in range(n):
        for j in range(i + 1):
            if i == j:
                val[i] = v[k]
            elif v[k] > 0.1:
                pairs.append([j, i, round(v[k], 4)])
            k += 1
    pairs.sort()
    return pairs, val


def _read_aux(path):
    """KEY=değer ve KEY[n]= başlıklı dizi bloklarını okur (sayılar D üslü olabilir)."""
    try:
        with open(path, encoding='utf-8', errors='replace') as f:
            lines = f.read().split('\n')
    except OSError:
        return {}
    out = {}
    i = 0
    hdr = re.compile(r'^\s*([A-Z_:/]+)\[(\d+)\]=\s*(.*)$')
    kv = re.compile(r'^\s*([A-Z_:/]+)=\s*(.*)$')
    while i < len(lines):
        ln = lines[i]
        m = hdr.match(ln)
        if m:
            key, n = m.group(1), int(m.group(2))
            vals = []
            rest = m.group(3).split()
            j = i + 1
            vals += rest
            while len(vals) < n and j < len(lines) and not hdr.match(lines[j]) and not kv.match(lines[j]):
                if not lines[j].lstrip().startswith('#'):  # açıklama satırı (ör. "# Lower half triangle only")
                    vals += lines[j].split()
                j += 1
            try:
                out[key] = [_num(v) for v in vals[:n]]
            except ValueError:
                out[key] = vals[:n]
            i = j
            continue
        m = kv.match(ln)
        if m:
            key, v = m.group(1), m.group(2).strip().strip('"')
            try:
                out[key] = _num(v)
            except ValueError:
                out[key] = v
        i += 1
    return out
