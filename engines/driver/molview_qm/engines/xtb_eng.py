"""GFN-FF ve GFN1/GFN2 — pakettaki ikili dosya üzerinden (alt süreç).

Gradyan '--grad' ile yazılan 'energy' ve 'gradient' (Turbomole biçimi) dosyalarından okunur.
Büyük sistemlerde motorun kendi iyileştiricisi (--opt) kullanılır; ilerleme xtbopt.log'dan
canlı izlenir.
"""
import os
import re
import subprocess
import time

import numpy as np

from ..errors import QMError
from ..paths import bin_path, child_env
from .base import Engine

EBOHR_DEBYE = 2.541746473
OPT_LEVEL = {'loose': 'loose', 'normal': 'normal', 'tight': 'tight', 'verytight': 'vtight'}
_NUM = r'[-+]?\d+\.\d*(?:[EeDd][-+]?\d+)?'


class XtbEngine(Engine):
    name = 'xtb'
    native_opt = True
    solvent_family = 'tb'

    def __init__(self, ctx, level, mol, solvent=None, options=None):
        super().__init__(ctx, level, mol, solvent, options)
        self.bin = bin_path('xtb')
        if not self.bin:
            raise QMError('E_ENGINE', 'Yarı-ampirik motor pakette bulunamadı')
        self.dir = ctx.path('xtb')
        os.makedirs(self.dir, exist_ok=True)
        m = level['method']
        self.mflags = ['--gfnff'] if m == 'gfnff' else ['--gfn', m[-1]]
        self.stdout_text = ''
        self.e = None

    def _p(self, name):
        return os.path.join(self.dir, name)

    def _write_xyz(self, coords):
        with open(self._p('m.xyz'), 'w', encoding='utf-8') as f:
            f.write(self.mol.with_coords(coords).xyz('molview'))

    def _run(self, extra, coords, live=None):
        for n in ('energy', 'gradient', 'xtbopt.log', 'xtbopt.xyz', 'charges', 'gfnff_charges', 'wbo', '.xtboptok',
                  'NOT_CONVERGED', 'xtbrestart', 'out.txt'):
            try:
                os.remove(self._p(n))
            except OSError:
                pass
        self._write_xyz(coords)
        cmd = [self.bin, 'm.xyz', *self.mflags, '--chrg', str(self.mol.charge), '--uhf', str(self.mol.spin), *extra]
        if self.level['method'] != 'gfnff':
            cmd += ['--etemp', str(float(self.options.get('etemp', 300.0)))]
        if self.solv:
            cmd += ['--' + self.solv['model'], self.solv['engine_name']]
        env = child_env(self.ctx.threads)
        with open(self._p('out.txt'), 'wb') as out:
            p = subprocess.Popen(cmd, cwd=self.dir, stdout=out, stderr=subprocess.STDOUT, env=env)
            wait = 0.01              # küçük moleküller milisaniyeler sürer; bekleme 0,25 sn'ye kadar uzar
            try:
                while p.poll() is None:
                    time.sleep(wait)
                    wait = min(0.25, wait * 1.5)
                    if live:
                        live()
            except BaseException:
                p.kill()
                raise
        if live:
            live()
        with open(self._p('out.txt'), encoding='utf-8', errors='replace') as f:
            self.stdout_text = f.read()
        if p.returncode != 0 and '--opt' not in extra:
            tail = self.stdout_text[-1500:]
            if 'SCF not converged' in tail or 'convergence' in tail.lower():
                raise QMError('E_SCF', 'Yarı-ampirik SCF yakınsamadı', detail=tail)
            raise QMError('E_ENGINE', 'Yarı-ampirik hesap başarısız', detail=tail)
        return p.returncode

    def _read_energy(self):
        try:
            with open(self._p('energy'), encoding='utf-8') as f:
                lines = f.read().split('\n')
            for i, ln in enumerate(lines):
                if ln.strip().startswith('$energy'):
                    return float(lines[i + 1].split()[1].replace('D', 'E'))
        except (OSError, IndexError, ValueError):
            pass
        m = re.findall(r'::\s+total energy\s+(' + _NUM + r')\s+Eh', self.stdout_text)
        if m:
            return float(m[-1].replace('D', 'E'))
        raise QMError('E_ENGINE', 'Yarı-ampirik enerjisi okunamadı', detail=self.stdout_text[-800:])

    def _read_gradient(self):
        n = self.natoms
        try:
            with open(self._p('gradient'), encoding='utf-8') as f:
                lines = [ln for ln in f.read().split('\n') if ln.strip()]
        except OSError as e:
            raise QMError('E_ENGINE', 'Gradyan dosyası okunamadı', detail=e) from e
        # $grad / cycle satırı / n koordinat satırı / n gradyan satırı / $end — son döngü alınır
        start = max(i for i, ln in enumerate(lines) if ln.strip().startswith('cycle'))
        g = [[float(x.replace('D', 'E')) for x in ln.split()[:3]] for ln in lines[start + 1 + n:start + 1 + 2 * n]]
        if len(g) != n:
            raise QMError('E_ENGINE', 'Gradyan dosyası eksik')
        return np.array(g)

    def energy_gradient(self, coords, need_grad=True):
        coords = np.asarray(coords, dtype=float).reshape(-1, 3)
        self._run(['--grad'] if need_grad else [], coords)
        self.coords = coords
        self.e = self._read_energy()
        return self.e, (self._read_gradient() if need_grad else None)

    def optimize(self, conv, maxcycles, on_cycle):
        """Motorun kendi iyileştiricisi. on_cycle(cycle, E, gnorm, coords) her yeni adımda çağrılır."""
        seen = [0]

        def live():
            frames = _read_frames(self._p('xtbopt.log'), self.natoms)
            for k in range(seen[0], len(frames)):
                e, gn, xyz = frames[k]
                on_cycle(k + 1, e, gn, xyz)
            seen[0] = len(frames)

        self._run(['--opt', OPT_LEVEL.get(conv, 'normal'), '--cycles', str(int(maxcycles))], self.coords, live)
        txt = self.stdout_text
        converged = 'GEOMETRY OPTIMIZATION CONVERGED' in txt and 'FAILED TO CONVERGE' not in txt
        frames = _read_frames(self._p('xtbopt.log'), self.natoms)
        final = None
        try:
            final = _read_xyz(self._p('xtbopt.xyz'), self.natoms)
        except (OSError, ValueError, IndexError):
            if frames:
                final = frames[-1][2]
        if final is None:
            raise QMError('E_ENGINE', 'İyileştirme çıktısı okunamadı', detail=txt[-800:])
        return converged, np.asarray(final), len(frames)

    def dipole_au(self):
        txt = self.stdout_text
        m = re.search(r'molecular dipole:.*?full:\s+(' + _NUM + r')\s+(' + _NUM + r')\s+(' + _NUM + r')', txt, re.S)
        if not m:
            m = re.search(r'molecular dipole:.*?q only:\s+(' + _NUM + r')\s+(' + _NUM + r')\s+(' + _NUM + r')', txt, re.S)
        if not m:
            return None
        return np.array([float(m.group(i)) for i in (1, 2, 3)])

    def properties(self):
        txt = self.stdout_text
        out = {'energy': {'total_Eh': self.e}}
        q = _read_column(self._p('gfnff_charges' if self.level['method'] == 'gfnff' else 'charges'))
        if q and len(q) == self.natoms:
            out['charges'] = {'mulliken' if self.level['method'] != 'gfnff' else 'eeq': q}
        m = re.search(r'molecular dipole:.*?full:\s+(' + _NUM + r')\s+(' + _NUM + r')\s+(' + _NUM + r')', txt, re.S)
        if not m:
            m = re.search(r'molecular dipole:.*?q only:\s+(' + _NUM + r')\s+(' + _NUM + r')\s+(' + _NUM + r')', txt, re.S)
        if m:
            out['dipole_D'] = [float(m.group(i)) * EBOHR_DEBYE for i in (1, 2, 3)]
        gs = re.findall(r'::\s+-> Gsolv\s+(' + _NUM + r')\s+Eh', txt)
        if gs:
            out['energy']['solv_Eh'] = float(gs[-1])
        g = re.findall(r'HOMO-LUMO gap\s+(' + _NUM + r')\s+eV', txt)
        if g:
            out['orbitals'] = {'gap_eV': float(g[-1])}
        try:
            with open(self._p('wbo'), encoding='utf-8') as f:
                rows = [ln.split() for ln in f if ln.strip()]
            out['bond_orders'] = {'wiberg': [[int(a) - 1, int(b) - 1, round(float(w), 4)] for a, b, w in rows
                                             if float(w) > 0.1]}
        except (OSError, ValueError):
            pass
        return out


def _read_column(path):
    try:
        with open(path, encoding='utf-8') as f:
            return [float(ln.split()[0]) for ln in f if ln.strip()]
    except (OSError, ValueError, IndexError):
        return None


def _read_xyz(path, n):
    with open(path, encoding='utf-8') as f:
        lines = f.read().split('\n')
    return [[float(v) for v in ln.split()[1:4]] for ln in lines[2:2 + n]]


def _read_frames(path, n):
    """xtbopt.log: ardışık xyz kareleri; açıklama satırı 'energy: E gnorm: G …'."""
    try:
        with open(path, encoding='utf-8', errors='replace') as f:
            lines = f.read().split('\n')
    except OSError:
        return []
    frames = []
    i = 0
    while i + n + 2 <= len(lines):
        if not lines[i].strip().isdigit():
            i += 1
            continue
        com = lines[i + 1]
        try:
            xyz = [[float(v) for v in ln.split()[1:4]] for ln in lines[i + 2:i + 2 + n]]
            if len(xyz) != n or any(len(r) != 3 for r in xyz):
                break
        except ValueError:
            break
        me = re.search(r'energy:\s*(' + _NUM + ')', com)
        mg = re.search(r'gnorm:\s*(' + _NUM + ')', com)
        frames.append((float(me.group(1)) if me else None, float(mg.group(1)) if mg else None, xyz))
        i += n + 2
    return frames

