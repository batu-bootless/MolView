"""Hacim verisi (.cube): molekül orbitalleri, elektron ve spin yoğunluğu, elektrostatik potansiyel.

Bütün küpler aynı ızgarada üretilir (aynı köken, aralık, nokta sayısı); böylece ESP yoğunluk
yüzeyine boyanabilir ve küpler arasında aritmetik yapılabilir. 'esp_mapped' ESP'yi yalnız
yoğunluğun 1e-4 … 1e-2 e/bohr³ olduğu kabukta hesaplar (0.001 yüzeyine boyamak için yeterli;
kabuk dışı 0 yazılır) — tam ızgaradan çok daha hızlıdır.
Biçim: Gaussian küp dosyası (bohr; z en hızlı değişen eksen; satırda 6 değer).
"""
import json
import os
import re

import numpy as np

from .. import progress
from ..errors import QMError

SPACING = {'coarse': 0.40, 'medium': 0.25, 'fine': 0.15}         # bohr
MAX_POINTS = {'coarse': 300000, 'medium': 1200000, 'fine': 3500000}
MARGIN = 6.0                                                         # bohr
SHELL = (1e-4, 1e-2)
BATCH = 8000
ITEM_RE = re.compile(r'^(?:(a|b):)?(homo|lumo)([+-]\d{1,3})?$|^(?:(a|b):)?mo:(\d{1,5})$|'
                     r'^(density|density_a|density_b|spin|esp|esp_mapped|lap|elf|rdg|signl2|cavity|shield:\d{1,4})$')
FIELDS = ('lap', 'elf', 'rdg', 'signl2')
CUSTOM_POINTS = 5000000
MAX_ITEMS = 24


class Grid:
    def __init__(self, origin, spacing, n):
        self.origin = np.asarray(origin, dtype=float)
        self.h = float(spacing)
        self.n = tuple(int(x) for x in n)

    @property
    def size(self):
        return int(np.prod(self.n))

    def points(self):
        ax = [self.origin[k] + self.h * np.arange(self.n[k]) for k in range(3)]
        gx, gy, gz = np.meshgrid(*ax, indexing='ij')
        return np.stack([gx.ravel(), gy.ravel(), gz.ravel()], axis=1)

    def to_dict(self):
        return {'origin_bohr': self.origin.tolist(), 'spacing_bohr': self.h, 'n': list(self.n)}


def make_grid(mol, quality='medium', margin=MARGIN):
    """quality: 'coarse' | 'medium' | 'fine' ya da {'spacing', 'margin'} (bohr)."""
    if isinstance(quality, dict):
        try:
            h, margin = float(quality['spacing']), float(quality.get('margin') or MARGIN)
        except (KeyError, TypeError, ValueError) as e:
            raise QMError('E_INPUT', 'Izgara aralığı ve kenar payı sayı olmalı') from e
        if not (0.03 <= h <= 1.5 and 1.0 <= margin <= 20.0):
            raise QMError('E_INPUT', 'Izgara aralığı 0,03–1,5 bohr, kenar payı 1–20 bohr olmalı')
        ext = np.ptp(mol.atom_coords(), axis=0) + 2 * margin
        n = np.ceil(ext / h).astype(int) + 1
        if np.prod(n.astype(float)) > CUSTOM_POINTS:
            raise QMError('E_INPUT', f'Bu ızgara {np.prod(n.astype(float)) / 1e6:.0f} milyon nokta ister (sınır {CUSTOM_POINTS // 10 ** 6} milyon)',
                          hint='Aralığı büyütün ya da kenar payını küçültün')
        return Grid(mol.atom_coords().min(0) - margin, h, n)
    if quality not in SPACING:
        raise QMError('E_INPUT', f'Bilinmeyen ızgara çözünürlüğü: {quality}')
    xyz = mol.atom_coords()
    lo = xyz.min(0) - margin
    ext = xyz.max(0) - xyz.min(0) + 2 * margin
    h = SPACING[quality]
    n = np.ceil(ext / h).astype(int) + 1
    if np.prod(n) > MAX_POINTS[quality]:
        h *= (np.prod(n) / MAX_POINTS[quality]) ** (1 / 3)
        n = np.ceil(ext / h).astype(int) + 1
    return Grid(lo, h, n)


def write_cube(path, mol, grid, values, title, what):
    vals = np.asarray(values, dtype=float).reshape(grid.n)
    with open(path, 'w', encoding='ascii') as f:
        f.write(f'{_ascii(title)[:70]}\n{_ascii(what)[:70]}\n')
        o = grid.origin
        f.write(f'{mol.natm:5d}{o[0]:12.6f}{o[1]:12.6f}{o[2]:12.6f}\n')
        for k in range(3):
            v = [0.0, 0.0, 0.0]
            v[k] = grid.h
            f.write(f'{grid.n[k]:5d}{v[0]:12.6f}{v[1]:12.6f}{v[2]:12.6f}\n')
        z = mol.atom_charges()
        num = [_znuc(mol, i) for i in range(mol.natm)]  # gerçek atom numarası; yük sütunu ECP'de etkin yük
        for i, c in enumerate(mol.atom_coords()):
            f.write(f'{num[i]:5d}{float(z[i]):12.6f}{c[0]:12.6f}{c[1]:12.6f}{c[2]:12.6f}\n')
        nz = grid.n[2]
        for ix in range(grid.n[0]):
            for iy in range(grid.n[1]):
                row = vals[ix, iy]
                for p0 in range(0, nz, 6):
                    f.write(''.join(f' {x:12.5E}' for x in row[p0:p0 + 6]) + '\n')


_TR = str.maketrans({'ğ': 'g', 'Ğ': 'G', 'ı': 'i', 'İ': 'I', 'ş': 's', 'Ş': 'S', 'ç': 'c', 'Ç': 'C',
                     'ö': 'o', 'Ö': 'O', 'ü': 'u', 'Ü': 'U', 'ω': 'w', 'α': 'a', 'β': 'b', '·': ' ', '–': '-'})


def _ascii(t):
    """Küp başlıkları ASCII olmalı (okuyucuların çoğu başka kodlamayı tanımaz)."""
    return str(t).translate(_TR).encode('ascii', 'replace').decode('ascii')


def _znuc(mol, i):
    from pyscf.data.elements import charge
    return charge(mol.atom_pure_symbol(i))


class Wavefunction:
    """Küp üretimi için gereken veriler: mol, orbitaller, doluluklar, enerjiler."""

    def __init__(self, mol, mo_coeff, mo_occ, mo_energy):
        self.mol = mol
        self.mo_coeff = np.asarray(mo_coeff)
        self.mo_occ = np.asarray(mo_occ)
        self.mo_energy = np.asarray(mo_energy)
        self.dm1 = None             # manyetik alana birinci mertebe yanıt (3, nao, nao); yalnız NMR hesabında

    @property
    def unrestricted(self):
        return self.mo_occ.ndim == 2

    def dms(self):
        c, o = self.mo_coeff, self.mo_occ
        if self.unrestricted:
            return [(c[k] * o[k]) @ c[k].T for k in (0, 1)]
        ca = (c * np.minimum(o, 1.0)) @ c.T
        cb = (c * np.clip(o - 1.0, 0.0, 1.0)) @ c.T
        return [ca, cb]

    @classmethod
    def from_mf(cls, mf):
        return cls(mf.mol, mf.mo_coeff, mf.mo_occ, mf.mo_energy)

    @classmethod
    def from_chk(cls, path):
        from pyscf.scf import chkfile
        mol, rec = chkfile.load_scf(path)
        mol.verbose = 0
        return cls(mol, rec['mo_coeff'], rec['mo_occ'], rec['mo_energy'])

    def dump(self, path, e_tot=0.0):
        from pyscf.scf import chkfile
        if os.path.exists(path):
            os.remove(path)
        chkfile.dump_scf(self.mol, path, e_tot, self.mo_energy, self.mo_coeff, self.mo_occ)


def resolve_orbital(wfn, item):
    """'homo', 'lumo+1', 'a:homo-2', 'b:mo:7' → (spin indeksi | None, MO indeksi, etiket)."""
    m = ITEM_RE.match(item)
    if not m or not (m.group(2) or m.group(5)):
        raise QMError('E_INPUT', f'Geçersiz orbital: {item}')
    if m.group(2):
        spin, ref, off = m.group(1), m.group(2), int(m.group(3) or 0)
    else:
        spin, ref, off = m.group(4), None, int(m.group(5))
    k = None
    if wfn.unrestricted:
        k = 1 if spin == 'b' else 0
        occ = wfn.mo_occ[k]
    else:
        occ = wfn.mo_occ
    nmo = len(occ)
    if ref is None:
        idx = off
    else:
        occd = np.where(occ > 1e-6)[0]
        homo = int(occd.max()) if len(occd) else -1
        idx = homo + off if ref == 'homo' else homo + 1 + off
    if not 0 <= idx < nmo:
        raise QMError('E_INPUT', f'Orbital aralık dışında: {item}')
    sp = '' if k is None else ('α ' if k == 0 else 'β ')
    return k, idx, f'{sp}MO {idx + 1}'


def _file_name(item):
    return 'cube-' + item.replace(':', '_').replace('+', 'p').replace('-', 'm') + '.cube'


def _nucleus(wfn, item):
    k = int(item[7:]) - 1
    if not 0 <= k < wfn.mol.natm:
        raise QMError('E_INPUT', f'Atom yok: {item[7:]}')
    if wfn.dm1 is None:
        raise QMError('E_INPUT', 'Perdeleme yoğunluğu için NMR hesabı gerekir', hint='İş türünü NMR seçip hesabı yeniden çalıştırın')
    if wfn.mol.atom_nelec_core(k):
        raise QMError('E_UNSUP', 'Çekirdek potansiyelli (ECP) atomun perdeleme yoğunluğu hesaplanmaz')
    return wfn.mol.atom_coord(k)


def cavity_file(wfn, path_fn, solvent=None):
    """Çözücü kovuğunun yüzey noktaları → cavity.json: konum ve normal (Å), alan (Å²), atom, görünür yüzey yükü (e).

    solvent: hesabın çözücü modeli (solvent.resolve çıktısı); yoksa suyun dielektrik sabitiyle C-PCM kovuğu."""
    from pyscf.solvent import pcm as lib_pcm
    from ..fast import pcm
    from ..units import BOHR_ANG
    sv = solvent or {'model': 'cpcm', 'eps': 78.3553}
    ws = lib_pcm.PCM(wfn.mol)
    if sv['model'] == 'smd':
        from . import smd_cds
        smd_cds.configure(ws, sv['name'])
    else:
        ws.method = 'IEF-PCM' if sv['model'] == 'pcm' else 'C-PCM'
        ws.eps = sv['eps']
    ws.verbose = 0
    pcm.speed_up(ws)
    dm = sum(wfn.dms())
    ws.build()
    ws._get_vind(dm)                                            # noqa: SLF001
    sf, q = ws.surface, np.asarray(ws._intermediates['q_sym'])  # noqa: SLF001
    area = np.asarray(sf['area']) * BOHR_ANG ** 2
    x, nv = np.asarray(sf['grid_coords']) * BOHR_ANG, np.asarray(sf['norm_vec'])
    atom = np.empty(len(x), int)
    for a, (p0, p1) in enumerate(sf['gslice_by_atom']):
        atom[p0:p1] = a
    out = {'schema': 1, 'model': sv['model'] if solvent else 'default', 'eps': float(ws.eps), 'n': len(x), 'area_A2': float(area.sum()),
           'volume_A3': float((np.einsum('ij,ij->i', x - x.mean(0), nv) * area).sum() / 3), 'q_total': float(q.sum()),
           'area_atom_A2': np.bincount(atom, area, wfn.mol.natm).round(4).tolist(),
           'points': x.round(4).tolist(), 'normals': nv.round(4).tolist(), 'area': area.round(5).tolist(),
           'atom': atom.tolist(), 'q': q.round(6).tolist()}
    with open(path_fn('cavity.json'), 'w', encoding='utf-8') as f:
        json.dump(out, f, separators=(',', ':'))
    progress.emit('file', name='cavity.json', kind='cavity')
    return {'name': 'cavity.json', 'item': 'cavity', 'kind': 'cavity', 'label': 'cavity',
            **{k: out[k] for k in ('model', 'eps', 'n', 'area_A2', 'volume_A3', 'q_total')}}


def generate(wfn, items, quality, path_fn, title='MolView', solvent=None):
    """İstenen küpleri yazar; [{name, item, kind, label, min, max, grid}] döndürür."""
    from ..props import esp as esp_mod, fields
    from pyscf.dft import numint
    items = [str(x).strip() for x in (items or []) if str(x).strip()]
    if not items:
        raise QMError('E_INPUT', 'Üretilecek küp seçilmedi')
    if len(items) > MAX_ITEMS:
        raise QMError('E_INPUT', f'Bir seferde en çok {MAX_ITEMS} küp üretilir')
    for it in items:
        if not ITEM_RE.match(it):
            raise QMError('E_INPUT', f'Geçersiz küp isteği: {it}')
    mol = wfn.mol
    cavity = 'cavity' in items
    items = [it for it in items if it != 'cavity']
    head = [cavity_file(wfn, path_fn, solvent)] if cavity else []
    if not items:
        return head
    grid = make_grid(mol, quality)
    pts = grid.points()
    npts = len(pts)
    dma, dmb = wfn.dms()
    dmt = dma + dmb
    out = []
    need_rho = any(it in ('density', 'esp_mapped') for it in items)
    shield = {it: _nucleus(wfn, it) for it in items if it.startswith('shield:')}
    plain = {'density', 'density_a', 'density_b', 'spin', 'esp', 'esp_mapped', *FIELDS, *shield}
    orb_items = [it for it in items if it not in plain]
    extra = {it: np.empty(npts) for it in items if it in ('density_a', 'density_b', *FIELDS, *shield)}
    want = [it for it in FIELDS if it in extra]
    resolved = [(it, *resolve_orbital(wfn, it)) for it in orb_items]
    orb_vals = {it: np.empty(npts) for it, *_ in resolved}
    rho = np.empty(npts) if need_rho else None
    spin = np.empty(npts) if 'spin' in items else None
    total = (npts + BATCH - 1) // BATCH
    for b, p0 in enumerate(range(0, npts, BATCH)):
        ao = mol.eval_gto('GTOval', pts[p0:p0 + BATCH])
        for it, k, idx, _ in resolved:
            c = wfn.mo_coeff[k] if k is not None else wfn.mo_coeff
            orb_vals[it][p0:p0 + BATCH] = ao @ c[:, idx]
        if rho is not None:
            rho[p0:p0 + BATCH] = numint.eval_rho(mol, ao, dmt)
        if spin is not None:
            spin[p0:p0 + BATCH] = numint.eval_rho(mol, ao, dma - dmb)
        for it, dm in (('density_a', dma), ('density_b', dmb)):
            if it in extra:
                extra[it][p0:p0 + BATCH] = numint.eval_rho(mol, ao, dm)
        if want:
            for it, v in fields.density_fields(mol, dma, dmb, pts[p0:p0 + BATCH], want).items():
                extra[it][p0:p0 + BATCH] = v
        for it, r in shield.items():
            extra[it][p0:p0 + BATCH] = fields.shielding_density(mol, dmt, wfn.dm1, pts[p0:p0 + BATCH], r)
        if b % 20 == 0:
            progress.emit('cube', done=b + 1, total=total, what='grid')
    vals = {**orb_vals, **extra}
    if rho is not None:
        vals['density'] = rho
    if spin is not None:
        vals['spin'] = spin
    if 'esp' in items:
        progress.emit('status', msg='Elektrostatik potansiyel hesaplanıyor (tam ızgara)')
        vals['esp'] = esp_mod.potential(mol, dmt, pts)
    if 'esp_mapped' in items:
        progress.emit('status', msg='Elektrostatik potansiyel yoğunluk yüzeyi çevresinde hesaplanıyor')
        v = np.zeros(npts)
        sel = (rho > SHELL[0]) & (rho < SHELL[1])
        if np.any(sel):
            v[sel] = esp_mod.potential(mol, dmt, pts[sel])
        vals['esp_mapped'] = v
    labels = {it: lab for it, _, _, lab in resolved}
    kinds = {k: k for k in ('density', 'spin', 'esp', 'esp_mapped', *FIELDS)}
    kinds.update({'density_a': 'density', 'density_b': 'density', **{it: 'shield' for it in shield}})
    whats = {'density': 'Elektron yogunlugu (e/bohr^3)', 'spin': 'Spin yogunlugu (e/bohr^3)',
             'esp': 'Elektrostatik potansiyel (Eh/e)', 'esp_mapped': 'ESP, yogunluk kabugunda (Eh/e)',
             'density_a': 'Alfa yogunlugu (e/bohr^3)', 'density_b': 'Beta yogunlugu (e/bohr^3)',
             'lap': 'Yogunlugun Laplasyeni (e/bohr^5)', 'elf': 'Elektron yerlesim islevi ELF',
             'rdg': 'Indirgenmis yogunluk gradyani', 'signl2': 'Isaret(lambda2) x yogunluk (e/bohr^3)',
             **{it: f'NMR perdeleme yogunlugu, atom {it[7:]} (ppm/bohr^3)' for it in shield}}
    for it in items:
        name = _file_name(it)
        v = vals[it]
        kind = kinds.get(it, 'orbital')
        write_cube(path_fn(name), mol, grid, v, title, whats.get(it, f'Molekul orbitali {labels.get(it, it)}'))
        entry = {'name': name, 'item': it, 'kind': kind, 'label': labels.get(it, it),
                 'min': float(v.min()), 'max': float(v.max()), 'grid': grid.to_dict()}
        if kind == 'orbital':
            k, idx = next((kk, ii) for x, kk, ii, _ in resolved if x == it)
            e = wfn.mo_energy[k][idx] if k is not None else wfn.mo_energy[idx]
            o = wfn.mo_occ[k][idx] if k is not None else wfn.mo_occ[idx]
            entry.update({'index': int(idx), 'spin': None if k is None else ('a' if k == 0 else 'b'),
                          'eps_Eh': float(e), 'occ': float(o)})
        if kind == 'esp_mapped':
            sel = v != 0
            if np.any(sel):
                entry['min'], entry['max'] = float(v[sel].min()), float(v[sel].max())
        out.append(entry)
        progress.emit('file', name=name, kind='cube')
    return head + out
