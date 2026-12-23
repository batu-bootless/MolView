"""Konformer üretimi ve karşılaştırması (saf geometri; motor çağırmaz).

- Bağ çizgesi kovalent yarıçaplardan, bağ türü uzunluktan kestirilir (tek bağ / çift ya da aromatik).
- Dönebilir bağlar: halka dışı, iki ucu da dallı tek bağlar. Üç eşdeğer atomlu uçlar (CH₃, CF₃, t-Bu)
  yeni konformer üretmediği için atlanır; amit C–N ancak istenirse döner (cis/trans).
- Başlangıçlar: dihedral ızgarası (küçükse eksiksiz, büyükse tohumlu rastgele örnekleme) × halka
  biçimleri (köşe çevirme: halka atomu, komşularını birleştiren eksen çevresinde düzlemin öbür yanına).
- Tekilleştirme: ağır atomlar + heteroatoma bağlı H'ler üzerinde, çizgenin bütün simetri eşdeğer
  eşlemeleri denenerek en küçük RMSD (Kabsch). Ayna eşleri ayrı konformerdir; tek satırda g = 2 ile tutulur.
- Stereokimya: dört bağlı merkezlerin ve çift bağların yönü başlangıçtakiyle aynı kalmayan yapılar elenir.
"""
import itertools
import math

import numpy as np

from .geom import Z_OF
from .props.magnetic import neighbours

PERM_MAX = 5000          # denenecek simetri eşlemesi üst sınırı
R_KCAL = 1.987204259e-3  # kcal/(mol·K)

# Tek bağ yarıçapları (Å): bağ mertebesi kestirimi için
_R1 = {'H': 0.31, 'B': 0.84, 'C': 0.76, 'N': 0.71, 'O': 0.66, 'F': 0.57, 'Si': 1.11, 'P': 1.07, 'S': 1.05, 'Cl': 1.02,
       'Se': 1.20, 'Br': 1.20, 'I': 1.39}


def bond_order(si, sj, d):
    """Pauling bağıntısı: n = exp((r₁ − d)/0,3); yalnız tek/çoklu ayrımı için kullanılır."""
    r = _R1.get(si, 1.3) + _R1.get(sj, 1.3)
    return math.exp((r - d) / 0.3)


# ---------------------------------------------------------------- çizge

class Graph:
    """Atom çizgesi: komşular, simetri sınıfları, halka bağları."""

    def __init__(self, symbols, coords):
        self.symbols = list(symbols)
        self.x = np.asarray(coords, dtype=float)
        self.nb = [sorted(v) for v in neighbours(symbols, coords)]
        self.n = len(self.symbols)
        self.classes = self._classes()
        self.ring_bonds, self.rings = self._rings()

    def edges(self):
        return {(i, j) for i in range(self.n) for j in self.nb[i] if i < j}

    def _classes(self):
        """Simetri sınıfları: komşuluk çevresi aynı olan atomlar aynı sayıyı alır (Morgan inceltmesi)."""
        key = [(Z_OF[s.lower()], len(self.nb[i])) for i, s in enumerate(self.symbols)]
        cls = _rank(key)
        while True:
            new = _rank([(cls[i], tuple(sorted(cls[j] for j in self.nb[i]))) for i in range(self.n)])
            if max(new, default=0) == max(cls, default=0):
                return new
            cls = new

    def _rings(self):
        """Halka bağları ve her halka bağından geçen en kısa halkalar (en çok 12 üyeli)."""
        bonds, rings = set(), {}
        for i, j in sorted(self.edges()):
            path = self._shortest(j, i, skip=(i, j))
            if path is None:
                continue
            bonds.add((i, j))
            if len(path) <= 12:
                rings.setdefault(tuple(sorted(path)), path)
        return bonds, list(rings.values())

    def _shortest(self, a, b, skip):
        prev, layer = {a: None}, [a]
        while layer and b not in prev:
            nxt = []
            for u in layer:
                for v in self.nb[u]:
                    if v in prev or {u, v} == set(skip):
                        continue
                    prev[v] = u
                    nxt.append(v)
            layer = nxt
        if b not in prev:
            return None
        out = [b]
        while prev[out[-1]] is not None:
            out.append(prev[out[-1]])
        return out

    def side(self, i, j):
        """i–j bağı kesilince j tarafında kalan atomlar (j dahil)."""
        seen, stack = {i, j}, [j]
        while stack:
            for v in self.nb[stack.pop()]:
                if v not in seen:
                    seen.add(v)
                    stack.append(v)
        return sorted(seen - {i})

    def order(self, i, j):
        return bond_order(self.symbols[i], self.symbols[j], float(np.linalg.norm(self.x[i] - self.x[j])))

    def same_as(self, coords):
        """Aynı bağlar mı (iyileştirme molekülü bozmuş ya da tepkimeye sokmuş olabilir)?"""
        nb = neighbours(self.symbols, coords)
        return all(sorted(a) == b for a, b in zip(nb, self.nb))


def _rank(keys):
    order = {k: r for r, k in enumerate(sorted(set(keys)))}
    return [order[k] for k in keys]


# ---------------------------------------------------------------- dönebilir bağlar

def _linear(g, i, j):
    """j merkezinde açısı ~180° olan (sp) uç: dihedral tanımsız."""
    for k in g.nb[j]:
        if k != i:
            u, v = g.x[i] - g.x[j], g.x[k] - g.x[j]
            if u @ v / (np.linalg.norm(u) * np.linalg.norm(v)) < -0.985:
                return True
    return False


def _is_amide(g, c, n):
    """C(=O/S)–N: kısmi çift bağ; yalnız cis ve trans."""
    if g.symbols[c] != 'C' or g.symbols[n] != 'N':
        return False
    return any(g.symbols[k] in ('O', 'S') and len(g.nb[k]) == 1 and g.order(c, k) > 1.5 for k in g.nb[c] if k != n)


def _is_carboxyl(g, c, o):
    """Ester ve karboksilik asit C(=O)–O: yalnız düzlemsel biçimler."""
    if g.symbols[c] != 'C' or g.symbols[o] not in ('O', 'S'):
        return False
    return any(g.symbols[k] == 'O' and len(g.nb[k]) == 1 for k in g.nb[c] if k != o)


def _planar(g, i):
    """Üç komşulu düzlemsel (sp²) merkez mi?"""
    if len(g.nb[i]) != 3:
        return False
    a, b, c = (g.x[k] - g.x[i] for k in g.nb[i])
    a, b, c = (v / np.linalg.norm(v) for v in (a, b, c))
    return abs(float(np.cross(a, b) @ c)) < 0.25


def _ref_atom(g, i, j):
    """Dihedral için j'nin (i dışındaki) başvuru komşusu: ağır atom ve küçük numara önce."""
    c = [k for k in g.nb[j] if k != i]
    return min(c, key=lambda k: (g.symbols[k] == 'H', -Z_OF[g.symbols[k].lower()], k))


def rotors(g, amide=False):
    """Dönebilir bağlar: [{bond, atoms (dihedral), values (°), kind}]."""
    out = []
    for i, j in sorted(g.edges()):
        if (i, j) in g.ring_bonds or len(g.nb[i]) < 2 or len(g.nb[j]) < 2:
            continue
        if _linear(g, i, j) or _linear(g, j, i):
            continue
        am = _is_amide(g, i, j) or _is_amide(g, j, i)
        ester = _is_carboxyl(g, i, j) or _is_carboxyl(g, j, i)
        if am and not amide:
            continue
        if not am and not ester and g.order(i, j) >= 1.5:
            continue
        # Üç eşdeğer atomlu uç: 120° dönüş aynı yapıyı verir
        if any(len(g.nb[q]) == 4 and len({g.classes[k] for k in g.nb[q] if k != p}) == 1 for p, q in ((i, j), (j, i))):
            continue
        pi, pj = _planar(g, i), _planar(g, j)
        if am or ester:
            kind, vals = 'planar', (0.0, 180.0)
        elif pi and pj:
            kind, vals = 'sp2-sp2', (0.0, 45.0, 135.0, 180.0, 225.0, 315.0)
        elif pi or pj:
            kind, vals = 'sp2-sp3', (0.0, 60.0, 120.0, 180.0, 240.0, 300.0)
        else:
            kind, vals = 'sp3-sp3', (60.0, 180.0, 300.0)
        # Üstündeki iki komşusu eşdeğer düzlemsel uç (fenil, NO₂, CO₂⁻): 180° dönüş aynı yapı
        two = any(p and len({g.classes[k] for k in g.nb[q] if k != o}) == 1 for p, q, o in ((pi, i, j), (pj, j, i)))
        if two and len(vals) > 2:
            vals = tuple(v for v in vals if v < 180.0)
        elif two:
            continue
        a, d = _ref_atom(g, j, i), _ref_atom(g, i, j)
        out.append({'bond': [i, j], 'atoms': [a, i, j, d], 'values': list(vals), 'kind': kind})
    return out


def dihedral(x, a, b, c, d):
    x = np.asarray(x, dtype=float)
    b1, b2, b3 = x[b] - x[a], x[c] - x[b], x[d] - x[c]
    n1, n2 = np.cross(b1, b2), np.cross(b2, b3)
    return math.degrees(math.atan2(float(np.cross(n1, n2) @ (b2 / np.linalg.norm(b2))), float(n1 @ n2)))


def rotate(x, idx, p, axis, deg):
    """idx atomlarını p'den geçen eksen çevresinde döndürür (Rodrigues); kopya döner."""
    u = axis / np.linalg.norm(axis)
    t = math.radians(deg)
    y = np.array(x, dtype=float)
    v = y[idx] - p
    y[idx] = p + v * math.cos(t) + np.cross(u, v) * math.sin(t) + np.outer(v @ u, u) * (1 - math.cos(t))
    return y


def set_dihedral(g, x, atoms, value):
    a, b, c, d = atoms
    now = dihedral(x, a, b, c, d)
    return rotate(x, g.side(b, c), np.asarray(x)[b], np.asarray(x)[c] - np.asarray(x)[b], value - now)


# ---------------------------------------------------------------- halkalar

def flexible_corners(g):
    """Köşe çevrilebilecek halka atomları: [(komşu a, köşe i, komşu b, halka)]; yalnız tek bağlı dört komşulu köşeler."""
    out = []
    for ring in g.rings:
        n = len(ring)
        if n < 5:
            continue
        rs = set(ring)
        for k, i in enumerate(ring):
            a, b = ring[k - 1], ring[(k + 1) % n]
            if _planar(g, i) or g.order(a, i) >= 1.5 or g.order(i, b) >= 1.5:
                continue
            # Köşe tek bir halkaya ait olmalı (kaynaşık halkada köprübaşı çevrilemez)
            if sum(1 for q in g.nb[i] if (min(i, q), max(i, q)) in g.ring_bonds) != 2:
                continue
            if sum(1 for r in g.rings if i in r and set(r) != rs):
                continue
            out.append((a, i, b, ring))
    return out


def flip_corner(g, x, corner):
    """Köşeyi (dallarıyla birlikte) a–b ekseni çevresinde halka düzleminin öbür yanına geçirir."""
    a, i, b, ring = corner
    x = np.asarray(x, dtype=float)
    axis = x[b] - x[a]
    u = axis / np.linalg.norm(axis)
    rest = np.mean([x[k] for k in ring if k not in (a, i, b)], axis=0)

    def perp(p):
        v = p - x[a]
        return v - (v @ u) * u

    vi, vr = perp(x[i]), perp(rest)
    # Halkanın kalanının düzlemi: köşe bunun uzantısına göre yansıtılır
    ref = -vr / np.linalg.norm(vr)
    ang = math.degrees(math.atan2(float(np.cross(ref, vi) @ u), float(ref @ vi)))
    if abs(ang) < 8.0:
        ang = 25.0 if ang >= 0 else -25.0
    move = {i}
    for q in g.nb[i]:
        if q not in (a, b):
            move.update(g.side(i, q))
    return rotate(x, sorted(move), x[a], axis, -2 * ang)


# ---------------------------------------------------------------- başlangıç yapıları

def clash(g, x, scale=0.62):
    """Bağlı (1–2, 1–3) olmayan iki atom aşırı yakın mı?"""
    if not hasattr(g, '_far'):
        near = np.eye(g.n, dtype=bool)
        for i in range(g.n):
            for j in g.nb[i]:
                near[i, j] = True
                near[i, g.nb[j]] = True
        vdw = np.array([{'H': 1.10, 'C': 1.70, 'N': 1.55, 'O': 1.52, 'F': 1.47}.get(s, 1.85) for s in g.symbols])
        g._far = (~near, vdw[:, None] + vdw[None, :])
    far, rsum = g._far
    d = np.linalg.norm(np.asarray(x)[:, None] - np.asarray(x)[None], axis=2)
    return bool(((d < scale * rsum) & far).any())


def generate(g, rot, corners, limit=200, seed=1):
    """Başlangıç yapıları. Döner: (koordinat listesi, kip, olası dihedral bileşimi sayısı)."""
    rng = np.random.default_rng(int(seed))
    base = g.x
    # Halka biçimleri: girdi + tek köşe ve (altı ya da daha büyük halkada) karşılıklı iki köşe çevrilmiş
    shapes = [base]
    for c in corners:
        shapes.append(flip_corner(g, base, c))
    for c1, c2 in itertools.combinations(corners, 2):
        if c1[3] is c2[3] or c1[3] == c2[3]:
            k = abs(c1[3].index(c1[1]) - c1[3].index(c2[1]))
            if min(k, len(c1[3]) - k) < 2:
                continue            # komşu köşeler birlikte çevrilince eksenler kayar
        shapes.append(flip_corner(g, flip_corner(g, base, c1), c2))
    if len(shapes) > max(1, limit // 2):
        keep = rng.permutation(np.arange(1, len(shapes)))[:max(1, limit // 2) - 1]
        shapes = [base] + [shapes[k] for k in sorted(keep)]
    ntors = int(np.prod([len(r['values']) for r in rot], dtype=float)) if rot else 1
    systematic = ntors * len(shapes) <= limit

    def build(shape, vals):
        x = shape
        for r, v in zip(rot, vals):
            x = set_dihedral(g, x, r['atoms'], v)
        return x

    out = [base]                    # girdi geometrisi her zaman denenir
    clashed = []
    if systematic:
        combos = itertools.product(range(len(shapes)), itertools.product(*[r['values'] for r in rot]))
        for s, vals in combos:
            x = build(shapes[s], vals)
            (clashed if clash(g, x) else out).append(x)
    else:
        seen, tries = set(), 0
        while len(out) < limit and tries < 40 * limit:
            tries += 1
            s = int(rng.integers(len(shapes)))
            pick = tuple(int(rng.integers(len(r['values']))) for r in rot)
            if (s, pick) in seen:
                continue
            seen.add((s, pick))
            x = build(shapes[s], [r['values'][k] for r, k in zip(rot, pick)])
            (clashed if clash(g, x) else out).append(x)
    # Sıkışık moleküllerde çakışanlar da denenir: kuvvet alanı çoğunu açar
    if len(out) < min(limit, 12):
        out += clashed[:min(limit, 12) - len(out)]
    return out[:max(1, limit)], ('systematic' if systematic else 'random'), ntors * len(shapes)


# ---------------------------------------------------------------- stereokimya

PYRAMID = ('P', 'S', 'As', 'Se', 'Te')      # üç bağlı hâlde yönünü koruyan merkezler (azot hızla döner)


def _volume(g, x, i, order):
    """Merkezin yönü: dört komşuda (ilk üç − son) hacmi, üç bağlı piramitte komşu vektörlerinin hacmi."""
    v = [x[k] - x[i] for k in order]
    v = [q / np.linalg.norm(q) for q in v]
    if len(order) == 4:
        return float(np.cross(v[0] - v[3], v[1] - v[3]) @ (v[2] - v[3]))
    return float(np.cross(v[0], v[1]) @ v[2])


def _centres(g, x):
    out = {}
    for i in range(g.n):
        if len(g.nb[i]) == 4 or (len(g.nb[i]) == 3 and g.symbols[i] in PYRAMID):
            vol = _volume(g, x, i, g.nb[i])
            if abs(vol) > 0.1:
                out[i] = vol > 0
    return out


def fixed_double_bonds(g, amide=False):
    """Yönü korunan çift bağlar; amit C–N, döndürülmüyorsa (amide=False) bunlardandır."""
    out = []
    for i, j in sorted(g.edges()):
        if (i, j) in g.ring_bonds or len(g.nb[i]) < 2 or len(g.nb[j]) < 2 or _linear(g, i, j) or _linear(g, j, i):
            continue
        if _is_amide(g, i, j) or _is_amide(g, j, i):
            if amide or not (_planar(g, i) and _planar(g, j)):
                continue
        elif g.order(i, j) < 1.5:
            continue
        out.append((i, j))
    return out


def _cis(x, a, i, j, d):
    """True: aynı yan, False: karşı yan, None: düzlemden çok sapmış."""
    c = math.cos(math.radians(dihedral(x, a, i, j, d)))
    return None if abs(c) < 0.5 else c > 0


def stereo_signs(g, x, amide=False):
    """Dört bağlı merkezlerin (ve piramit P, S, As, Se) yönü ile çift bağların cis/trans yönü."""
    x = np.asarray(x, dtype=float)
    out = {('t', i): s for i, s in _centres(g, x).items()}
    for i, j in fixed_double_bonds(g, amide):
        c = _cis(x, _ref_atom(g, j, i), i, j, _ref_atom(g, i, j))
        if c is not None:
            out[('d', i, j)] = c
    return out


def same_stereo(ref, now):
    return all(now.get(k) == v for k, v in ref.items())


def _parity(a, b):
    """a sırasını b sırasına götüren permütasyon çift mi?"""
    pos = {k: n for n, k in enumerate(a)}
    p = [pos[k] for k in b]
    inv = sum(1 for m in range(len(p)) for n in range(m + 1, len(p)) if p[m] > p[n])
    return inv % 2 == 0


def symmetry_ops(g, match, amide=False):
    """Esnek molekülün simetri işlemleri: atom eşlemeleri ve eşlik (+1: yapı aynı kalır, −1: ayna görüntüsü).

    Bir çizge özeşlemesi ancak bütün merkezlerin yönünü birlikte koruyor (+1) ya da birlikte çeviriyorsa (−1) ve
    çift bağların yönünü bozmuyorsa molekülün işlemidir. −1 eşlikli işlemi olan molekül akiraldir: her
    konformerinin ayna eşi de aynı molekülün eşit enerjili konformeridir."""
    x = g.x
    base = _centres(g, x)
    inside = set(match.idx)
    hs = {i: [k for k in g.nb[i] if k not in inside] for i in match.idx}
    cis = {}
    for i, j in fixed_double_bonds(g, amide):
        for a in g.nb[i]:
            for d in g.nb[j]:
                if a != j and d != i:
                    c = _cis(x, a, i, j, d)
                    cis[(i, j, a, d)] = cis[(j, i, d, a)] = c
    bonds = {k[:2] for k in cis if k[0] < k[1]}
    ops = []
    for p in match.perms:
        m0 = {a: match.idx[p[k]] for k, a in enumerate(match.idx)}
        if any(len(hs[a]) != len(hs[b]) for a, b in m0.items()):
            continue
        for s in (True, False):
            m = dict(m0)
            ok = True
            for i, h in hs.items():
                j = m0[i]
                if (i in base) != (j in base):
                    ok = False
                    break
                hit = not (i in base or h)
                for q in itertools.permutations(hs[j]):
                    m.update(zip(h, q))
                    if i not in base or (_parity(g.nb[j], [m[k] for k in g.nb[i]]) == (base[i] == base[j])) == s:
                        hit = True
                        break
                if not hit:
                    ok = False
                    break
            for i, j in bonds if ok else ():
                if not _fit_double(g, m, hs, cis, i, j):
                    ok = False
                    break
            if ok:
                ops.append((m, 1 if s else -1))
    # CH₃ dönmesi: ağır atomların yerini değiştirmeyen çevrimsel eşleme
    for h in hs.values():
        if len(h) >= 3:
            m = {k: k for k in range(g.n)}
            m.update({h[0]: h[1], h[1]: h[2], h[2]: h[0]})
            ops.append((m, 1))
    return ops


def _fit_double(g, m, hs, cis, i, j):
    """=CH₂ uçlarındaki H eşlemesini çift bağın yönü korunacak biçimde seçer."""
    ends = [list(itertools.permutations([m[k] for k in hs.get(e, [])])) for e in (i, j)]
    for qi in ends[0]:
        for qj in ends[1]:
            t = dict(m)
            t.update(zip(hs.get(i, []), qi))
            t.update(zip(hs.get(j, []), qj))
            if all(cis.get((t[i], t[j], t[a], t[d]), c) == c for (p, q, a, d), c in cis.items() if (p, q) == (i, j)):
                m.update(t)
                return True
    return False


def orbits(keys, ops, image):
    """İşlemlerle birbirine dönüşen öğelerin kümeleri; image(m, k): k öğesinin görüntüsü."""
    par = {k: k for k in keys}

    def find(a):
        while par[a] != a:
            par[a] = par[par[a]]
            a = par[a]
        return a

    for m, _ in ops:
        for k in par:
            q = image(m, k)
            if q in par:
                a, b = find(k), find(q)
                if a != b:
                    par[a] = b
    out = {}
    for k in par:
        out.setdefault(find(k), []).append(k)
    return list(out.values())


# ---------------------------------------------------------------- RMSD ve tekilleştirme

class Matcher:
    """Simetri eşdeğer eşlemelerle RMSD: ağır atomlar + heteroatoma bağlı H'ler."""

    def __init__(self, g):
        self.g = g
        self.idx = [i for i, s in enumerate(g.symbols) if s != 'H' or any(g.symbols[j] not in ('C', 'H') for j in g.nb[i])]
        if len(self.idx) < 3:
            self.idx = list(range(g.n))
        self.perms, self.complete = self._perms()

    def _perms(self):
        """Çizge özeşlemeleri (seçili atomlarda); sayı sınırı aşılırsa eksik kalır."""
        import networkx as nx
        from networkx.algorithms.isomorphism import GraphMatcher, categorical_node_match
        g = self.g
        pos = {a: k for k, a in enumerate(self.idx)}
        G = nx.Graph()
        for a in self.idx:
            G.add_node(a, c=g.classes[a])
        for i, j in g.edges():
            if i in pos and j in pos:
                G.add_edge(i, j)
        seen = {}
        gm = GraphMatcher(G, G, node_match=categorical_node_match('c', None))
        complete = True
        for m in gm.isomorphisms_iter():
            seen[tuple(pos[m[a]] for a in self.idx)] = True
            if len(seen) >= PERM_MAX:
                complete = False
                break
        return np.array(list(seen), dtype=int), complete

    def rmsd(self, a, b, mirror=False):
        """En küçük RMSD (Å); mirror=True: b'nin ayna görüntüsüyle."""
        return self.align(a, b, mirror)[0]

    def align(self, a, b, mirror=False):
        """(RMSD, R, eşleme): b[eşleme]·R, merkezleri çakışık a'ya oturur."""
        A = np.asarray(a, dtype=float)[self.idx]
        B = np.asarray(b, dtype=float)[self.idx]
        A = A - A.mean(0)
        B = B - B.mean(0)
        if mirror:
            B = B * np.array([-1.0, 1.0, 1.0])
        n = len(A)
        s0 = (A * A).sum() + (B * B).sum()
        best = (np.inf, np.eye(3), self.perms[0])
        for k in range(0, len(self.perms), 512):
            P = self.perms[k:k + 512]
            H = np.einsum('pni,nj->pij', B[P], A)
            u, s, vt = np.linalg.svd(H)
            det = np.linalg.det(u) * np.linalg.det(vt)
            s = s.copy()
            s[:, 2] *= np.sign(det)
            ms = np.maximum(0.0, (s0 - 2 * s.sum(1)) / n)
            q = int(np.argmin(ms))
            r = math.sqrt(ms[q])
            if r < best[0]:
                D = np.diag([1.0, 1.0, np.sign(det[q])])
                best = (r, u[q] @ D @ vt[q], P[q])
        return best

    def superpose(self, a, b):
        """b'nin tamamını (bütün atomlar) a üzerine oturtur."""
        a, b = np.asarray(a, dtype=float), np.asarray(b, dtype=float)
        _, R, p = self.align(a, b)
        cb = b[self.idx][p].mean(0)
        return (b - cb) @ R + a[self.idx].mean(0)

    def fingerprint(self, x):
        """Hızlı ön eleme: sıralı uzaklıklar dönmeye, eşlemeye ve aynaya göre değişmez."""
        X = np.asarray(x, dtype=float)[self.idx]
        d = np.linalg.norm(X[:, None] - X[None], axis=2)
        return np.sort(d[np.triu_indices(len(X), 1)])


def dedupe(match, coords, energies, rmsd=0.25, de=0.25):
    """Aynı konformerleri birleştirir (enerji farkı < de kcal/mol ve RMSD < rmsd Å). En düşük enerjili kalır.

    Döner: [{'i': girdi sırası, 'n': birleşen yapı sayısı, 'members': sıraları, 'mirror': ayna eşi bulundu mu}] (enerji sıralı).
    Ayna eşi ayrı satır olmaz; mirror=True ile işaretlenir."""
    order = np.argsort(np.asarray(energies, dtype=float), kind='stable')
    kept = []
    fps = []
    # Üst üste oturtulmuş iki yapıda uzaklıkların karesel ortalama farkı en çok 2·RMSD olabilir: güvenli ön eleme
    cut = 2.0 * rmsd + 1e-6
    for i in order:
        x, e = coords[i], energies[i]
        fp = match.fingerprint(x)
        hit = None
        for k, f in zip(reversed(kept), reversed(fps)):
            if e - energies[k['i']] > de:
                break
            if len(fp) and math.sqrt(float(np.mean((fp - f) ** 2))) > cut:
                continue
            if match.rmsd(coords[k['i']], x) < rmsd:
                hit = k
                break
            if match.rmsd(coords[k['i']], x, mirror=True) < rmsd:
                hit = k
                k['mirror'] = True
                break
        if hit is None:
            kept.append({'i': int(i), 'n': 1, 'members': [int(i)], 'mirror': False})
            fps.append(fp)
        else:
            hit['n'] += 1
            hit['members'].append(int(i))
    return kept


def degeneracy(match, x, achiral, rmsd=0.25):
    """g = 2: molekül akiral (ayna eşi de aynı molekül) ama konformer kendi ayna eşine oturmuyor."""
    return 2 if achiral and match.rmsd(x, x, mirror=True) >= min(rmsd, 0.15) else 1


# ---------------------------------------------------------------- Boltzmann

def boltzmann(energies_kcal, T=298.15, g=None):
    """Ağırlıklar (toplam 1), topluluk ortalama enerjisi, −RT ln Q ve konformasyon entropisi.

    Sıfır noktası en düşük enerjidir: G_topluluk = E_min − RT ln Σ gᵢ e^(−ΔEᵢ/RT)."""
    e = np.asarray(energies_kcal, dtype=float)
    g = np.ones(len(e)) if g is None else np.asarray(g, dtype=float)
    rt = R_KCAL * float(T)
    d = e - e.min()
    f = g * np.exp(-d / rt)
    q = float(f.sum())
    w = f / q
    mean = float(w @ d)
    gconf = -rt * math.log(q)
    return {'weights': w.tolist(), 'mean_kcal': mean, 'dG_conf_kcal': gconf,
            'S_conf_cal': (mean - gconf) / float(T) * 1000.0}
