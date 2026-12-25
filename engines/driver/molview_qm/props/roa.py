"""Lazer dalga boyuna bağlı Raman ve Raman optik etkinliği (ROA).

Dipol kutuplanabilirliği α(ω), elektrik–manyetik dipol tensörü G'(ω) ve elektrik dipol–dört kutup tensörü A(ω)
her atomun yer değiştirmesine göre sayısal türetilir (merkezi fark). Son atomun türevleri hesaplanmaz: molekül
bir bütün olarak ötelenince α değişmez, G' ve A bilinen biçimde değişir (translation).

Değişmezler (α̃, G̃: izin üçte biri; türevler normal koordinata göre), Barron, Hecht ve Blanch, Mol. Phys. 102, 731 (2004):
  β(α)² = ½(3 α:α − tr²α),  β(G')² = ½(3 α:G' − trα trG'),  β(A)² = ½ω α_αβ ε_αγδ A_γ,δβ
  Raman aktivitesi S = 45 α̃² + 7 β(α)²
  geri saçılma (180°)  ΔS = (24 β(G')² + 8 β(A)²) / c
  ileri saçılma (0°)   ΔS = 4 (45 α̃G̃ + β(G')² − β(A)²) / c
  dik saçılma (90°, depolarize) ΔS = (12 β(G')² − 4 β(A)²) / c
ΔS = I(sağ) − I(sol) dairesel polarize saçılmanın farkıdır; S ile aynı birimde, 10⁻⁴ Å⁴/amu olarak verilir.
"""
import time

import numpy as np

from .. import pool, progress
from ..errors import QMError
from ..units import BOHR_ANG
from .raman import _summary

STEP_ANG = 0.005
C_AU = 137.035999084
HC_NM_EH = 45.56335252767                 # λ (nm) = 45.5634 / ω (Eh)
LEVI = np.zeros((3, 3, 3))
for _i, _j, _k in ((0, 1, 2), (1, 2, 0), (2, 0, 1)):
    LEVI[_i, _j, _k], LEVI[_i, _k, _j] = 1.0, -1.0


def split(t):
    """… × 9 ya da … × 45 → (α, G', A); G' ve A yoksa None."""
    t = np.asarray(t, dtype=float)
    s = t.shape[:-1]
    if t.shape[-1] == 9:
        return t.reshape(*s, 3, 3), None, None
    return t[..., :9].reshape(*s, 3, 3), t[..., 9:18].reshape(*s, 3, 3), t[..., 18:].reshape(*s, 3, 3, 3)


def translation(t, omega):
    """Molekül x, y, z boyunca ötelenince tensörlerin değişimi (3 × 9 ya da 3 × 45); başlangıç noktası sabit."""
    a, g, _ = split(t)
    out = np.zeros((3, np.size(t)))
    if g is not None:
        d = np.eye(3)
        out[:, 9:18] = (-.5 * omega * np.einsum('bmd,ad->mab', LEVI, a)).reshape(3, 9)
        out[:, 18:] = (1.5 * np.einsum('mb,ac->mabc', d, a) + 1.5 * np.einsum('mc,ab->mabc', d, a)
                       - np.einsum('am,bc->mabc', a, d)).reshape(3, 27)
    return out


def derivatives(engine, coords_ang, omega, optical, step_ang=STEP_ANG):
    """∂(α, G', A)/∂R: (N, 3, 9 ya da 45), au. Uzun hesaplarda noktalar ayrı süreçlere dağıtılır."""
    x0 = np.asarray(coords_ang, dtype=float).reshape(-1, 3)
    origin = (x0.mean(0) / BOHR_ANG).tolist()
    n = 3 * (len(x0) - 1)
    points = [x0]
    for k in range(n):
        for sgn in (1.0, -1.0):
            x = x0.copy().ravel()
            x[k] += sgn * step_ang
            points.append(x.reshape(-1, 3))
    out, done = [None] * len(points), [0]
    progress.emit('raman', done=0, total=len(points))

    def tick():
        done[0] += 1
        progress.emit('raman', done=done[0], total=len(points))

    def one(k):
        engine.energy_gradient(points[k], need_grad=False)
        out[k] = engine.scattering_au(omega, optical, origin)
        tick()
    t = 0.0
    for k in range(min(2, len(points))):
        t = time.time()
        one(k)
        t = time.time() - t
    p = pool.open_for(engine, len(points) - 2, t, heavy=True)
    if p is not None:
        def got(k, r):
            if not isinstance(r, QMError):
                out[k + 2] = np.array(r['t'], dtype=float)
                tick()
        try:
            p.map([{'cmd': 'scatter', 'x': x.tolist(), 'omega': omega, 'optical': optical, 'origin': origin} for x in points[2:]], got)
        except pool.Broken:
            pass
        finally:
            p.close()
    for k in range(len(points)):
        if out[k] is None:
            one(k)
    d = np.zeros((len(x0), 3, len(out[0])))
    d[:-1] = np.array([out[2 * k + 1] - out[2 * k + 2] for k in range(n)]).reshape(-1, 3, len(out[0])) / (2 * step_ang / BOHR_ANG)
    d[-1] = translation(out[0], omega) - d[:-1].sum(0)
    return d


def invariants(t, omega):
    """Bir modun türevleri (∂/∂Q, au) → (αG', β(G')², β(A)²), au."""
    a, g, q = split(t)
    return (np.trace(a) * np.trace(g) / 9, .5 * (3 * (a * g).sum() - np.trace(a) * np.trace(g)),
            .5 * omega * np.einsum('ab,acd,cdb->', a, LEVI, q))


def activities(d, norm_mode, freqs, omega):
    """Mod başına (Raman aktivitesi, depolarizasyon, [αG', β(G')², β(A)²] 10⁻⁴ Å⁴/amu ya da None); sanal modlarda None."""
    act, dep, inv = [], [], []
    for q, w in zip(norm_mode, freqs):
        if w < 0:
            act.append(None)
            dep.append(None)
            inv.append(None)
            continue
        t = np.einsum('nx,nxp->p', q, d)
        s = _summary(t[:9].reshape(3, 3) * BOHR_ANG ** 2)
        act.append(s[0])
        dep.append(s[1])
        inv.append([float(v) * BOHR_ANG ** 4 / C_AU * 1e4 for v in invariants(t, omega)] if d.shape[2] > 9 else None)
    return act, dep, inv


def backscatter(inv):
    return None if inv is None else 24 * inv[1] + 8 * inv[2]
