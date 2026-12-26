"""QTAIM: elektron yoğunluğunun topolojisi.

Yoğunluğun durağan noktaları (∇ρ = 0) molekülün bağ yapısını yoğunluğun kendisinden okur:
çekirdek (3,−3), bağ (3,−1), halka (3,+1) ve kafes (3,+3) kritik noktaları. Her noktada ρ,
Laplasyen ∇²ρ, Hessian özdeğerleri, eliptiklik ve enerji yoğunlukları (G, V, H) verilir;
bağ kritik noktasından iki çekirdeğe inen bağ yolu izlenir.

  R. F. W. Bader, "Atoms in Molecules: A Quantum Theory", Oxford (1990).
  R. F. W. Bader, Chem. Rev. 91, 893 (1991), doi:10.1021/cr00005a013.
  Poincaré–Hopf: n(3,−3) − n(3,−1) + n(3,+1) − n(3,+3) = 1 (yalıtılmış molekül).

Bütün büyüklükler atom birimindedir (uzunluk bohr, yoğunluk e/bohr³).
"""
import numpy as np

from .. import progress

SECOND = [(0, 0), (0, 1), (0, 2), (1, 1), (1, 2), (2, 2)]
TYPES = {(-3): 'nucleus', (-1): 'bond', 1: 'ring', 3: 'cage'}
STEP_MAX = 0.25          # bohr — Newton adımının üst sınırı
TOL_GRAD = 1e-8          # |∇ρ| yakınsama ölçütü (a.u.)
SAME = 0.05              # bohr — bu kadar yakın noktalar aynı sayılır
PATH_STEP = 0.05         # bohr — bağ yolu adımı
PATH_MAX = 2000          # en çok adım
RHO_MIN = 1e-4           # e/bohr³ — bunun altındaki "kritik nokta" boşluktaki sayısal gürültüdür


class Density:
    """Toplam elektron yoğunluğu ve türevleri; noktalar (n, 3) bohr."""

    def __init__(self, mol, dma, dmb):
        self.mol = mol
        self.dm = np.asarray(dma) + np.asarray(dmb)
        self.cart = bool(mol.cart)

    def _ao(self, pts, deriv):
        name = ('GTOval_cart_deriv%d' if self.cart else 'GTOval_sph_deriv%d') % deriv
        return self.mol.eval_gto(name, np.asarray(pts, dtype=float).reshape(-1, 3))

    def rho(self, pts):
        ao = self._ao(pts, 0)
        return np.einsum('gi,ij,gj->g', ao, self.dm, ao)

    def rho_grad(self, pts):
        ao = self._ao(pts, 1)
        c = ao[0] @ self.dm
        rho = np.einsum('gi,gi->g', c, ao[0])
        grad = 2 * np.stack([np.einsum('gi,gi->g', c, ao[1 + k]) for k in range(3)], axis=1)
        return rho, grad

    def rho_grad_hess(self, pts):
        ao = self._ao(pts, 2)
        c = ao[0] @ self.dm
        rho = np.einsum('gi,gi->g', c, ao[0])
        grad = 2 * np.stack([np.einsum('gi,gi->g', c, ao[1 + k]) for k in range(3)], axis=1)
        dc = [ao[1 + k] @ self.dm for k in range(3)]
        n = len(rho)
        hess = np.empty((n, 3, 3))
        for m, (i, j) in enumerate(SECOND):
            v = 2 * (np.einsum('gi,gi->g', c, ao[4 + m]) + np.einsum('gi,gi->g', dc[i], ao[1 + j]))
            hess[:, i, j] = hess[:, j, i] = v
        return rho, grad, hess

    def kinetic(self, pts):
        """Pozitif tanımlı kinetik enerji yoğunluğu G(r) = ½ Σ D_{μν} ∇χ_μ·∇χ_ν."""
        ao = self._ao(pts, 1)
        g = np.zeros(len(ao[0]))
        for k in range(3):
            g += np.einsum('gi,ij,gj->g', ao[1 + k], self.dm, ao[1 + k])
        return 0.5 * g


def _newton(dens, seeds):
    """Her tohumdan ∇ρ = 0 noktasına Newton–Raphson (özdeğer kaydırmalı, güven yarıçaplı)."""
    x = np.array(seeds, dtype=float)
    alive = np.ones(len(x), dtype=bool)
    for _ in range(120):
        if not alive.any():
            break
        idx = np.flatnonzero(alive)
        _, g, h = dens.rho_grad_hess(x[idx])
        done = np.linalg.norm(g, axis=1) < TOL_GRAD
        alive[idx[done]] = False
        run = ~done
        if not run.any():
            continue
        w, v = np.linalg.eigh(h[run])
        gg = np.einsum('nij,ni->nj', v, g[run])
        ws = np.where(np.abs(w) < 1e-6, np.sign(w) * 1e-6 + (w == 0) * 1e-6, w)
        step = -np.einsum('nij,nj->ni', v, gg / ws)
        norm = np.linalg.norm(step, axis=1, keepdims=True)
        step = np.where(norm > STEP_MAX, step * (STEP_MAX / np.maximum(norm, 1e-30)), step)
        x[idx[run]] += step
    return x


def _classify(h):
    w = np.linalg.eigvalsh(h)
    return int(np.sign(w).sum()), w


def _seeds(coords, bonds, rings, cages, extra_pairs=()):
    out = [np.asarray(c, dtype=float) for c in coords]
    out += [0.5 * (coords[i] + coords[j]) for i, j in bonds]
    # Bağ sayılmayan yakın çiftler: hidrojen bağı ve öteki kapalı kabuk etkileşimleri
    out += [0.5 * (coords[i] + coords[j]) for i, j in extra_pairs]
    out += [np.mean([coords[i] for i in r], axis=0) for r in rings]
    out += [np.mean([coords[i] for i in c], axis=0) for c in cages]
    # Bağ orta noktalarının biraz yana kaydırılmışları (halka kritik noktalarını da yakalar)
    for i, j in bonds:
        d = coords[j] - coords[i]
        n = np.linalg.norm(d)
        if n < 1e-9:
            continue
        u = d / n
        perp = np.cross(u, [0.0, 0.0, 1.0])
        if np.linalg.norm(perp) < 1e-6:
            perp = np.cross(u, [0.0, 1.0, 0.0])
        perp /= np.linalg.norm(perp)
        out.append(0.5 * (coords[i] + coords[j]) + 0.3 * perp)
    return np.array(out)


def _bonds(symbols, coords, factor=1.3):
    """Kovalent yarıçaplara göre bağ listesi (bohr)."""
    from ..geom import COVALENT, Z_OF
    from ..units import BOHR_ANG
    def rad(s):
        z = Z_OF.get(str(s).lower(), 0)
        return (COVALENT[z - 1] if 0 < z <= len(COVALENT) else 1.5) / BOHR_ANG
    r = np.array([rad(s) for s in symbols])
    out = []
    for i in range(len(symbols)):
        for j in range(i + 1, len(symbols)):
            if np.linalg.norm(coords[i] - coords[j]) < factor * (r[i] + r[j]):
                out.append((i, j))
    return out


def _close_pairs(coords, bonds, symbols, cut=7.0, limit=4000):
    """Bağ olmayan ama yakın atom çiftleri (bohr): hidrojen bağı, halkalar arası temas."""
    have = {tuple(sorted(b)) for b in bonds}
    out = []
    n = len(coords)
    for i in range(n):
        for j in range(i + 1, n):
            if (i, j) in have:
                continue
            if np.linalg.norm(coords[i] - coords[j]) < cut:
                out.append((i, j))
    out.sort(key=lambda p: np.linalg.norm(coords[p[0]] - coords[p[1]]))
    return out[:limit]


def _rings(n, bonds, limit=12):
    """En küçük halkalar (her bağ için en kısa çevrim)."""
    adj = {i: set() for i in range(n)}
    for i, j in bonds:
        adj[i].add(j)
        adj[j].add(i)
    seen = set()
    rings = []
    for a, b in bonds:
        # a–b bağını kaldırıp a'dan b'ye en kısa yol
        prev = {a: None}
        queue = [a]
        while queue:
            cur = queue.pop(0)
            if cur == b:
                break
            for nb in adj[cur]:
                if (cur == a and nb == b) or (cur == b and nb == a) or nb in prev:
                    continue
                prev[nb] = cur
                queue.append(nb)
        if b not in prev:
            continue
        path = []
        cur = b
        while cur is not None:
            path.append(cur)
            cur = prev[cur]
        if 2 < len(path) <= limit:
            key = tuple(sorted(path))
            if key not in seen:
                seen.add(key)
                rings.append(path)
    return rings


def _path(dens, start, direction, nuclei, step=PATH_STEP):
    """Bağ kritik noktasından yokuş yukarı (RK2) bir çekirdeğe inen yol."""
    pts = [np.array(start, dtype=float)]
    x = np.array(start, dtype=float) + 0.05 * direction
    for _ in range(PATH_MAX):
        _, g = dens.rho_grad(x[None, :])
        n = np.linalg.norm(g[0])
        if n < 1e-12:
            break
        k1 = g[0] / n
        _, g2 = dens.rho_grad((x + 0.5 * step * k1)[None, :])
        n2 = np.linalg.norm(g2[0])
        k2 = g2[0] / n2 if n2 > 1e-12 else k1
        x = x + step * k2
        pts.append(x.copy())
        d = np.linalg.norm(nuclei - x, axis=1)
        if d.min() < 0.15:
            pts.append(nuclei[int(d.argmin())].copy())
            return np.array(pts), int(d.argmin())
    return np.array(pts), -1


def analyze(wfn, symbols=None, want_paths=True, max_atoms=120):
    """Kritik noktalar ve bağ yolları. wfn: props.cubes.Wavefunction."""
    mol = wfn.mol
    dma, dmb = wfn.dms()
    dens = Density(mol, dma, dmb)
    coords = np.asarray(mol.atom_coords(), dtype=float)
    syms = list(symbols) if symbols else [mol.atom_symbol(i) for i in range(mol.natm)]
    if len(syms) > max_atoms:
        return {'warnings': [{'code': 'W_QTAIM', 'msg': f'Topoloji çözümlemesi en çok {max_atoms} atom içindir'}]}
    bonds = _bonds(syms, coords)
    rings = _rings(len(syms), bonds)
    cages = [sum(rings, [])] if len(rings) > 3 else []
    extra = _close_pairs(coords, bonds, syms)
    found = _newton(dens, _seeds(coords, bonds, rings, cages, extra))
    # Tekilleştir ve sınıfla
    keep = []
    for p in found:
        if not np.all(np.isfinite(p)):
            continue
        if any(np.linalg.norm(p - q) < SAME for q in keep):
            continue
        keep.append(p)
    keep = np.array(keep) if keep else np.zeros((0, 3))
    if not len(keep):
        return {'warnings': [{'code': 'W_QTAIM', 'msg': 'Kritik nokta bulunamadı'}]}
    rho, grad, hess = dens.rho_grad_hess(keep)
    # Yakınsamış, anlamlı yoğunluğu olan ve molekülün yakınında kalan noktalar
    near = np.min(np.linalg.norm(keep[:, None, :] - coords[None, :, :], axis=2), axis=1)
    good = (np.linalg.norm(grad, axis=1) < 1e-5) & (rho > RHO_MIN) & (near < 12.0)
    keep, rho, hess = keep[good], rho[good], hess[good]
    if not len(keep):
        return {'warnings': [{'code': 'W_QTAIM', 'msg': 'Kritik nokta bulunamadı'}]}
    gkin = dens.kinetic(keep)
    out = []
    for n in range(len(keep)):
        sig, w = _classify(hess[n])
        lap = float(w.sum())
        v = 0.25 * lap - 2 * float(gkin[n])             # yerel viryal: ¼∇²ρ = 2G + V
        item = {
            'type': TYPES.get(sig, 'degenerate'), 'rank': 3, 'signature': sig,
            'xyz': [float(t) for t in keep[n]],
            'rho': float(rho[n]), 'laplacian': lap,
            'eigenvalues': [float(t) for t in w],
            'G': float(gkin[n]), 'V': v, 'H': float(gkin[n]) + v,
        }
        if sig == -1 and abs(w[1]) > 1e-12:
            item['ellipticity'] = float(w[0] / w[1] - 1.0)
        if sig == -3:
            d = np.linalg.norm(coords - keep[n], axis=1)
            if d.min() < 0.3:
                item['atom'] = int(d.argmin())
        out.append(item)
    paths = []
    if want_paths:
        for item in out:
            if item['type'] != 'bond':
                continue
            p = np.array(item['xyz'])
            _, _, h1 = dens.rho_grad_hess(p[None, :])
            w, v = np.linalg.eigh(h1[0])
            u = v[:, 2]                                   # tek pozitif eğrilik yönü
            ends = []
            line = []
            for s in (1.0, -1.0):
                pts, at = _path(dens, p, s * u, coords)
                ends.append(at)
                line.append(pts if s > 0 else pts[::-1])
            full = np.vstack([line[1][:-1], line[0]])
            length = float(np.linalg.norm(np.diff(full, axis=0), axis=1).sum())
            a, b = ends[1], ends[0]
            item['atoms'] = [a, b]
            if a >= 0 and b >= 0:
                item['path_length'] = length
                item['distance'] = float(np.linalg.norm(coords[a] - coords[b]))
                item['bond_ellipticity_ok'] = True
            paths.append({'atoms': [a, b], 'points': [[float(t) for t in q] for q in full[::4]]})
    counts = {k: sum(1 for x in out if x['type'] == k) for k in ('nucleus', 'bond', 'ring', 'cage')}
    poincare = counts['nucleus'] - counts['bond'] + counts['ring'] - counts['cage']
    res = {'points': out, 'paths': paths, 'counts': counts, 'poincare_hopf': poincare, 'unit': 'au'}
    if poincare != 1:
        w = {'code': 'W_QTAIM_PH', 'msg': f'Poincaré–Hopf toplamı 1 yerine {poincare}: bazı kritik noktalar bulunamamış olabilir'}
        res['warnings'] = [w]
        progress.emit('warn', **w)
    return res
