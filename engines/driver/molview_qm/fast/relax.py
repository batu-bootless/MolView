"""Kartezyen koordinatta ön koşullu L-BFGS: ucuz yüzeylerde yüzlerce atomun gevşetilmesi.

Düz L-BFGS'nin adım sayısını sert bağlarla yumuşak burulmaların eğrilik oranı (~10³) belirler. Burada başlangıç Hessian'ı
kimyadan kurulur: bağ, açı ve burulmalar için Lindh model kuvvet sabitleri (Lindh ve ark., Chem. Phys. Lett. 241, 423 (1995)),
yakın temaslar için zayıf yaylar. Üstüne L-BFGS güncellemesi gelir; adım sayısı böylece birkaç kat azalır
(ön koşullama: Packwood ve ark., J. Chem. Phys. 144, 164109 (2016)). Yalnız yol kısalır, varılan ölçüt aynıdır."""
import numpy as np
from scipy.linalg import cho_factor, cho_solve

from ..units import BOHR_ANG

K_BOND, K_ANGLE, K_TORSION = 0.45, 0.15, 0.005             # Eh/bohr², Eh/rad², Eh/rad²
K_NEAR = 0.004                                             # yakın temas yayı (Eh/bohr²), 3 Å dolayında söner
FLOOR = 0.0015                                             # Eh/bohr²: hiçbir yön bundan yumuşak sayılmaz
STEP = 0.35                                                # Å: bir atomun tek adımda en çok yolu
REBUILD = 0.6                                              # Å: bu kadar kayınca model Hessian yeniden kurulur
MEMORY = 25
_ROW = np.array([0, *[1] * 2, *[2] * 8, *[3] * 200])
_ALPHA = np.array([[1.0000, 0.3949, 0.3949], [0.3949, 0.2800, 0.2800], [0.3949, 0.2800, 0.2800]])
_REF = np.array([[1.35, 2.10, 2.53], [2.10, 2.87, 3.40], [2.53, 3.40, 3.40]])


def _rows(rows, atoms, vecs, k):
    """Σ k b bᵀ: b yalnız verilen atomlarda sıfırdan farklı."""
    b = vecs * np.sqrt(k)[:, None, None]
    rows.append((np.asarray(atoms), b))


def model_hessian(symbols, x, env):
    """env atomlarının (dizin listesi) model Hessian'ı, Eh/bohr²; x Å. Öteki atomlar yerinde durur."""
    from ..constraints import bonds
    from ..geom import Z_OF
    z = np.array([Z_OF[s.lower()] for s in symbols])
    row = np.minimum(_ROW[z] - 1, 2)
    r = np.asarray(x, dtype=float) / BOHR_ANG
    n = len(z)
    pair = np.array(bonds(symbols, x), dtype=int).reshape(-1, 2)
    d = r[:, None] - r[None]
    dist = np.sqrt((d ** 2).sum(-1))

    def rho(i, j):
        return np.exp(_ALPHA[row[i], row[j]] * (_REF[row[i], row[j]] ** 2 - dist[i, j] ** 2))
    terms = []
    i, j = pair.T
    u = d[i, j] / dist[i, j][:, None]
    _rows(terms, pair, np.stack([u, -u], 1), K_BOND * np.clip(rho(i, j), 0.3, 2.5))
    adj = [[] for _ in range(n)]
    for a, b in pair:
        adj[a].append(b)
        adj[b].append(a)
    ang = np.array([(a, c, b) for c in range(n) for p, a in enumerate(adj[c]) for b in adj[c][p + 1:]], dtype=int).reshape(-1, 3)
    linked = np.zeros((n, n), dtype=bool)
    linked[i, j] = linked[j, i] = True
    if len(ang):
        a, c, b = ang.T
        linked[a, b] = linked[b, a] = True
        u, v = d[a, c] / dist[a, c][:, None], d[b, c] / dist[b, c][:, None]
        cos = np.clip((u * v).sum(1), -1, 1)
        sin = np.sqrt(np.maximum(1 - cos ** 2, 1e-12))
        ok = sin > 0.1
        ga = (cos[:, None] * u - v) / (dist[a, c] * sin)[:, None]
        gb = (cos[:, None] * v - u) / (dist[b, c] * sin)[:, None]
        _rows(terms, ang[ok], np.stack([ga, -ga - gb, gb], 1)[ok], (K_ANGLE * np.clip(rho(a, c) * rho(b, c), 0.3, 2.5))[ok])
    tor = np.array([(a, b, c, e) for b, c in pair for a in adj[b] if a != c for e in adj[c] if e not in (a, b)], dtype=int).reshape(-1, 4)
    if len(tor):
        a, b, c, e = tor.T
        linked[a, e] = linked[e, a] = True
        f, g, h = d[a, b], d[b, c], d[e, c]
        m, q = np.cross(f, g), np.cross(h, g)
        mm, qq, gg = (m ** 2).sum(1), (q ** 2).sum(1), dist[b, c]
        ok = (mm > 0.05 * gg ** 2) & (qq > 0.05 * gg ** 2)
        with np.errstate(all='ignore'):
            ga, ge = -(gg / mm)[:, None] * m, (gg / qq)[:, None] * q
            s1, s2 = ((f * g).sum(1) / (mm * gg))[:, None] * m, ((h * g).sum(1) / (qq * gg))[:, None] * q
        t = np.stack([ga, -ga + s1 - s2, -ge - s1 + s2, ge], 1)
        _rows(terms, tor[ok], t[ok], (K_TORSION * np.clip(rho(a, b) * rho(b, c) * rho(c, e), 0.3, 3.0))[ok])
    p, q = np.where(np.triu((dist < 9.0) & ~linked, 1))
    if len(p):
        u = d[p, q] / dist[p, q][:, None]
        _rows(terms, np.stack([p, q], 1), np.stack([u, -u], 1), K_NEAR * np.minimum(3.0, np.exp(-(dist[p, q] - 5.0) / 1.2)))
    # yalnız env bloğu
    at = -np.ones(n, dtype=int)
    at[env] = np.arange(len(env))
    out = FLOOR * np.eye(3 * len(env))
    for atoms, b in terms:
        w = atoms.shape[1]
        for s in range(w):
            for t in range(w):
                ps, pt = at[atoms[:, s]], at[atoms[:, t]]
                keep = (ps >= 0) & (pt >= 0)
                if not keep.any():
                    continue
                blk = b[keep, s, :, None] * b[keep, t, None, :]
                rr = 3 * ps[keep][:, None, None] + np.arange(3)[None, :, None]
                cc = 3 * pt[keep][:, None, None] + np.arange(3)[None, None, :]
                np.add.at(out, (np.broadcast_to(rr, blk.shape), np.broadcast_to(cc, blk.shape)), blk)
    return out


def minimize(fun, x, env, symbols, gmax, maxcalls=400, state=None, check=None):
    """env atomlarını indirir. fun(x Å) → (E Eh, g Eh/bohr, hepsi). Döner: (x, E, g, çağrı sayısı, yakınsadı mı).

    state (dict): art arda benzer problemlerde öğrenilen eğrilik buradan alınır ve buraya bırakılır.
    check(x, e, g): her kabul edilen noktada çağrılır, True dönerse durulur; verilirse gmax yerine ölçüt odur."""
    env = np.asarray(env, dtype=int)
    x = np.array(x, dtype=float)
    e, g = fun(x)
    calls = 1
    best = (np.abs(g[env]).max(), x, e, g)
    solve, base, mem = (state or {}).get('kept') or (None, None, [])
    shrink = 1.0
    while calls < maxcalls:
        gv = g[env].ravel()
        top = np.abs(gv).max()
        if top < best[0]:
            best = (top, x, e, g)
        if state is not None:
            state['kept'] = (solve, base, mem)
        if check(x, e, g) if check else top < gmax:
            return x, e, g, calls, True
        if solve is None or np.abs(x[env] - base).max() > REBUILD:
            f = cho_factor(model_hessian(symbols, x, env), lower=True)
            solve, base = (lambda v, f=f: cho_solve(f, v)), x[env].copy()
        q, al = gv.copy(), []
        for s, y, rho in reversed(mem):
            a = rho * s.dot(q)
            al.append(a)
            q -= a * y
        q = solve(q)
        if mem:
            s, y, _ = mem[-1]
            q *= np.clip(s.dot(y) / y.dot(solve(y)), 0.2, 5.0)
        for (s, y, rho), a in zip(mem, reversed(al)):
            q += s * (a - rho * y.dot(q))
        step = -q.reshape(-1, 3)
        slope = gv.dot(step.ravel())
        if slope >= 0:                                      # yön aşağı inmiyor: bellek atılır
            mem, step = [], -solve(gv).reshape(-1, 3)
            slope = gv.dot(step.ravel())
        big = np.sqrt((step ** 2).sum(1).max()) * BOHR_ANG
        t = min(1.0, shrink * STEP / big)
        for _ in range(8):
            xn = x.copy()
            xn[env] += t * step * BOHR_ANG
            en, gn = fun(xn)
            calls += 1
            rise = en - e
            if rise <= 1e-4 * t * slope + 1e-9 or calls >= maxcalls:
                break
            t *= float(np.clip(-t * slope / (2 * (rise - t * slope)), 0.1, 0.5))
        else:
            if not mem:
                break
            mem, solve = [], None                           # model bu bölgeye uymuyor: baştan
            continue
        s, y = t * step.ravel(), (gn[env].ravel() - gv)
        if s.dot(y) > 1e-10 * np.sqrt(s.dot(s) * y.dot(y)):
            mem = (mem + [(s, y, 1.0 / s.dot(y))])[-MEMORY:]
        x, e, g = xn, en, gn
    _, x, e, g = best
    return x, e, g, calls, bool(best[0] < gmax)
