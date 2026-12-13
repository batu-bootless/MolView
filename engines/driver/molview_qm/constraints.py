"""Kısıtlar ve iç koordinatlar: dondurma, sabitleme, tarama.

Arayüzden gelen kısıt listesi (atom numaraları 0'dan başlar):
    [{'type': 'atom'|'xyz'|'distance'|'angle'|'dihedral', 'atoms': [...], 'value': float|None}]
'value' yoksa koordinat başlangıçtaki değerinde dondurulur; varsa o değere getirilip tutulur
(uzaklık Å, açı ve dihedral derece). İyileştiricinin kısıt metnine (1'den başlayan numaralarla)
çevrilir. Burada ayrıca iç koordinat ölçme ve rijit taramada koordinatı değiştirme (bağlantı
grafiğinde son atomun tarafını taşıyarak) yardımcıları bulunur.
"""
import numpy as np

from .errors import QMError

KINDS = {'atom': 1, 'xyz': 1, 'distance': 2, 'angle': 3, 'dihedral': 4}
GEO_NAME = {'distance': 'distance', 'angle': 'angle', 'dihedral': 'dihedral'}

# Kovalent yarıçaplar (Å; Cordero 2008) — bağ grafiği için
_RCOV = {
    'H': 0.31, 'He': 0.28, 'Li': 1.28, 'Be': 0.96, 'B': 0.84, 'C': 0.76, 'N': 0.71, 'O': 0.66, 'F': 0.57, 'Ne': 0.58,
    'Na': 1.66, 'Mg': 1.41, 'Al': 1.21, 'Si': 1.11, 'P': 1.07, 'S': 1.05, 'Cl': 1.02, 'Ar': 1.06, 'K': 2.03,
    'Ca': 1.76, 'Sc': 1.70, 'Ti': 1.60, 'V': 1.53, 'Cr': 1.39, 'Mn': 1.39, 'Fe': 1.32, 'Co': 1.26, 'Ni': 1.24,
    'Cu': 1.32, 'Zn': 1.22, 'Ga': 1.22, 'Ge': 1.20, 'As': 1.19, 'Se': 1.20, 'Br': 1.20, 'Kr': 1.16, 'Rb': 2.20,
    'Sr': 1.95, 'Y': 1.90, 'Zr': 1.75, 'Nb': 1.64, 'Mo': 1.54, 'Tc': 1.47, 'Ru': 1.46, 'Rh': 1.42, 'Pd': 1.39,
    'Ag': 1.45, 'Cd': 1.44, 'In': 1.42, 'Sn': 1.39, 'Sb': 1.39, 'Te': 1.38, 'I': 1.39, 'Xe': 1.40, 'Cs': 2.44,
    'Ba': 2.15, 'La': 2.07, 'Hf': 1.75, 'Ta': 1.70, 'W': 1.62, 'Re': 1.51, 'Os': 1.44, 'Ir': 1.41, 'Pt': 1.36,
    'Au': 1.36, 'Hg': 1.32, 'Tl': 1.45, 'Pb': 1.46, 'Bi': 1.48,
}


def parse(items, natoms):
    """Kısıt listesini doğrular: [{'type', 'atoms' (int, 0..N-1), 'value' (float|None)}]."""
    out = []
    for k, c in enumerate(items or []):
        t = str((c or {}).get('type') or '').lower()
        if t not in KINDS:
            raise QMError('E_INPUT', f'{k + 1}. kısıt: bilinmeyen tür "{t}"')
        atoms = c.get('atoms') or []
        try:
            atoms = [int(a) for a in atoms]
        except (TypeError, ValueError) as e:
            raise QMError('E_INPUT', f'{k + 1}. kısıt: atom numaraları tam sayı olmalı') from e
        if t in ('atom', 'xyz'):
            if not atoms:
                raise QMError('E_INPUT', f'{k + 1}. kısıt: en az bir atom gerekir')
        elif len(atoms) != KINDS[t]:
            raise QMError('E_INPUT', f'{k + 1}. kısıt: {t} için {KINDS[t]} atom gerekir')
        if any(a < 0 or a >= natoms for a in atoms):
            raise QMError('E_INPUT', f'{k + 1}. kısıt: atom numarası 1–{natoms} aralığında olmalı')
        if len(set(atoms)) != len(atoms):
            raise QMError('E_INPUT', f'{k + 1}. kısıt: aynı atom iki kez seçilmiş')
        v = c.get('value')
        if v is not None and v != '':
            try:
                v = float(v)
            except (TypeError, ValueError) as e:
                raise QMError('E_INPUT', f'{k + 1}. kısıt: değer sayı olmalı') from e
            _check_value(t, v, k + 1)
        else:
            v = None
        if t in ('atom', 'xyz') and v is not None:
            raise QMError('E_INPUT', f'{k + 1}. kısıt: atom dondurmada değer verilmez')
        out.append({'type': t, 'atoms': atoms, 'value': v})
    return out


def _check_value(t, v, k):
    if t == 'distance' and not (0.3 <= v <= 30):
        raise QMError('E_INPUT', f'{k}. kısıt: uzaklık 0,3–30 Å arasında olmalı')
    if t == 'angle' and not (0 < v < 180):
        raise QMError('E_INPUT', f'{k}. kısıt: açı 0–180° arasında olmalı (uçlar hariç)')
    if t == 'dihedral' and not (-360 <= v <= 360):
        raise QMError('E_INPUT', f'{k}. kısıt: dihedral −360–360° arasında olmalı')


def to_text(items, scan=None):
    """İyileştiricinin kısıt metni. scan: [(tür, atomlar, başlangıç, bitiş, nokta)] — $scan bloğu."""
    freeze, sets = [], []
    for c in items or []:
        a = ' '.join(str(i + 1) for i in c['atoms'])
        if c['type'] in ('atom', 'xyz'):
            freeze.append(f'xyz {_ranges(c["atoms"])}')
        elif c['value'] is None:
            freeze.append(f'{c["type"]} {a}')
        else:
            sets.append(f'{c["type"]} {a} {c["value"]:.6f}')
    blocks = []
    if freeze:
        blocks.append('$freeze\n' + '\n'.join(freeze))
    if sets:
        blocks.append('$set\n' + '\n'.join(sets))
    if scan:
        blocks.append('$scan\n' + '\n'.join(f'{t} {" ".join(str(i + 1) for i in at)} {s:.6f} {e:.6f} {n}' for t, at, s, e, n in scan))
    return '\n'.join(blocks) + '\n' if blocks else None


def _ranges(atoms):
    """[0,1,2,5] → '1-3,6' (iyileştiricinin atom listesi biçimi)."""
    s = sorted(set(atoms))
    parts, i = [], 0
    while i < len(s):
        j = i
        while j + 1 < len(s) and s[j + 1] == s[j] + 1:
            j += 1
        parts.append(f'{s[i] + 1}' if i == j else f'{s[i] + 1}-{s[j] + 1}')
        i = j + 1
    return ','.join(parts)


# ---------------------------------------------------------------- iç koordinatlar

def measure(x, t, atoms):
    """Uzaklık (Å), açı (°) ya da dihedral (°, −180..180)."""
    x = np.asarray(x, dtype=float).reshape(-1, 3)
    p = [x[i] for i in atoms]
    if t == 'distance':
        return float(np.linalg.norm(p[1] - p[0]))
    if t == 'angle':
        u, v = p[0] - p[1], p[2] - p[1]
        c = np.dot(u, v) / (np.linalg.norm(u) * np.linalg.norm(v))
        return float(np.degrees(np.arccos(np.clip(c, -1.0, 1.0))))
    if t == 'dihedral':
        b0, b1, b2 = p[0] - p[1], p[2] - p[1], p[3] - p[2]
        b1n = b1 / np.linalg.norm(b1)
        v = b0 - np.dot(b0, b1n) * b1n
        w = b2 - np.dot(b2, b1n) * b1n
        return float(np.degrees(np.arctan2(np.dot(np.cross(b1n, v), w), np.dot(v, w))))
    raise QMError('E_INPUT', f'Ölçülemeyen koordinat türü: {t}')


def bonds(symbols, x, scale=1.2):
    x = np.asarray(x, dtype=float).reshape(-1, 3)
    r = np.array([_RCOV.get(s, 1.5) for s in symbols])
    d = np.linalg.norm(x[:, None, :] - x[None, :, :], axis=-1)
    lim = scale * (r[:, None] + r[None, :])
    n = len(symbols)
    return [(i, j) for i in range(n) for j in range(i + 1, n) if d[i, j] < lim[i, j]]


def moving_side(symbols, x, a, b, extra_block=()):
    """a–b bağı kesilince b tarafında kalan atomlar (b dahil). Halkada ya da bağ yoksa yalnız b
    (ve ona bağlı tek değerli hidrojenler)."""
    n = len(symbols)
    adj = [set() for _ in range(n)]
    for i, j in bonds(symbols, x):
        adj[i].add(j)
        adj[j].add(i)
    blocked = {a, *extra_block}
    seen, stack = {b}, [b]
    while stack:
        k = stack.pop()
        for m in adj[k]:
            if m in seen or (k == b and m in blocked):
                continue
            if m in blocked:
                continue
            seen.add(m)
            stack.append(m)
    # Halka: a'ya b dışından da ulaşılabiliyorsa taraf ayrılamaz
    for k in seen:
        if k != b and a in adj[k]:
            hs = {m for m in adj[b] if symbols[m] == 'H' and len(adj[m]) == 1}
            return sorted({b} | hs)
    return sorted(seen)


def _rot(axis, ang):
    axis = axis / np.linalg.norm(axis)
    k = np.array([[0, -axis[2], axis[1]], [axis[2], 0, -axis[0]], [-axis[1], axis[0], 0]])
    return np.eye(3) + np.sin(ang) * k + (1 - np.cos(ang)) * k @ k


def set_value(symbols, x, t, atoms, value):
    """Koordinatı 'value' değerine getirir; son atomun tarafı hareket eder (rijit tarama)."""
    x = np.asarray(x, dtype=float).reshape(-1, 3).copy()
    if t == 'distance':
        i, j = atoms
        side = moving_side(symbols, x, i, j)
        u = x[j] - x[i]
        u /= np.linalg.norm(u)
        x[side] += (value - measure(x, t, atoms)) * u
    elif t == 'angle':
        i, j, k = atoms
        side = moving_side(symbols, x, j, k)
        axis = np.cross(x[i] - x[j], x[k] - x[j])
        if np.linalg.norm(axis) < 1e-8:
            axis = np.cross(x[i] - x[j], [1.0, 0.0, 0.0])
            if np.linalg.norm(axis) < 1e-8:
                axis = np.cross(x[i] - x[j], [0.0, 1.0, 0.0])
        r = _rot(axis, np.radians(value - measure(x, t, atoms)))
        x[side] = (x[side] - x[j]) @ r.T + x[j]
    elif t == 'dihedral':
        i, j, k, l_ = atoms
        side = moving_side(symbols, x, j, k)
        d = value - measure(x, t, atoms)
        r = _rot(x[k] - x[j], np.radians(d))
        x[side] = (x[side] - x[k]) @ r.T + x[k]
    else:
        raise QMError('E_INPUT', f'Taranamayan koordinat türü: {t}')
    return x


def kabsch(ref, mob, weights=None):
    """mob'u ref'e en küçük karelerle çakıştırır; (hizalanmış mob, RMSD Å)."""
    ref = np.asarray(ref, dtype=float)
    mob = np.asarray(mob, dtype=float)
    w = np.ones(len(ref)) if weights is None else np.asarray(weights, dtype=float)
    w = w / w.sum()
    cr = (w[:, None] * ref).sum(0)
    cm = (w[:, None] * mob).sum(0)
    a, b = ref - cr, mob - cm
    h = (w[:, None] * b).T @ a
    u, _s, vt = np.linalg.svd(h)
    dd = np.sign(np.linalg.det(vt.T @ u.T))
    r = vt.T @ np.diag([1, 1, dd]) @ u.T
    out = b @ r.T + cr
    return out, float(np.sqrt((w * ((out - ref) ** 2).sum(1)).sum()))
