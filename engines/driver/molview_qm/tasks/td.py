"""Uyarılmış durumlar: CIS / TDHF / TDA / TDDFT, EOM-EE-CCSD, ADC(2) ve ADC(3).

Çıktı (res['excited']): durum listesi — uyarılma enerjisi (eV, nm), osilatör şiddeti (uzunluk ve hız
ayarı), rotasyonel şiddet (uzunluk ve hız ayarı, 10⁻⁴⁰ cgs), baskın orbital geçişleri; isteğe bağlı
doğal geçiş orbitalleri (NTO, .molden), fark yoğunluğu Δρ ve geçiş yoğunluğu küpleri.

Rotasyonel şiddet: R = Im(⟨0|μ|n⟩·⟨n|m|0⟩). Motorun transition_magnetic_dipole() değeri
−⟨0|r×∇|n⟩ olduğundan (bağımsız ızgara integraliyle doğrulandı) R_uzunluk = −½ d·m (au),
R_hız = −½ (d_v/ω)·m. Uzunluk ayarı başlangıç noktasına bağlıdır (yük merkezi); hız ayarı bağlı
değildir. 1 au = 471.44 × 10⁻⁴⁰ erg·esu·cm/G.

Fark yoğunluğu (gevşetilmemiş): ΔD = Σσ [Cv(XᵀX+YᵀY)Cvᵀ − Co(XXᵀ+YYᵀ)Coᵀ]; kısıtlı tekli durumda
X ile Y'nin normu ½ olduğundan iki spin katkısı 2× ile alınır (∫Δρ = 0, taşınan yük 1 e).
Geçiş yoğunluğu: ρ₀ₙ(r) = 2 Σ (X+Y)ᵢₐ φᵢ(r)φₐ(r) (kısıtlı tekli, ‖X‖² − ‖Y‖² = ½; ∫ρ₀ₙ r = ⟨0|r|n⟩).

Uyarılmış durum iyileştirmesi (opt_root): TDA/TDDFT analitik gradyanı (fast/tdgrad.py); durum
her adımda geçiş yoğunluğu örtüşmesiyle izlenir. Bitince dikey emisyon ve Stokes kayması verilir.
Konik kesişim (meci [i, j]): enerji farkı cezalı en küçükleme (Levine, Coe, Martínez 2008),
F = ½(Eᵢ+Eⱼ) + σ ΔE²/(ΔE+α), σ = 3.5, α = 0.02 Eh.
"""
import numpy as np

from .. import engines, optimizer, pool, progress
from ..errors import QMError
from ..job import task
from ..level import AB_INITIO
from ..units import HARTREE_EV
from .common import collect, prepare

HC_NM_EV = 1239.84198
R_CGS40 = 471.44                     # 1 au rotasyonel şiddet = 471.44 × 10⁻⁴⁰ cgs
KINDS = ('auto', 'tda', 'tddft', 'eom-ccsd', 'adc2', 'adc3')
LABELS = {'tda': 'TDA', 'tddft': 'TDDFT', 'cis': 'CIS', 'tdhf': 'TDHF',
          'eom-ccsd': 'EOM-CCSD', 'adc2': 'ADC(2)', 'adc3': 'ADC(3)'}
MAX_STATES = 50
MAX_STATES_CORR = 10
MAX_NAO_EOM = 250
MAX_NAO_ADC = 400
MECI_SIGMA, MECI_ALPHA = 3.5, 0.02
TD_CONV = 1e-7                       # Davidson kalıntı eşiği (motor varsayılanı 1e-5)
TD_CONV_FAST = 1e-5                  # hızlı çarpımda (tek duyarlık); enerji hatası kalıntının karesiyle gider


def _opts(step):
    o = dict(step.get('options') or {})
    kind = str(o.get('kind') or 'auto').lower()
    if kind not in KINDS:
        raise QMError('E_INPUT', f'Bilinmeyen uyarılmış durum yöntemi: {kind}')
    spin = str(o.get('spin') or 'singlet').lower()
    if spin not in ('singlet', 'triplet', 'both'):
        raise QMError('E_INPUT', f'Bilinmeyen spin seçimi: {spin}')
    try:
        n = 10 if o.get('nstates') in (None, '') else int(o['nstates'])
    except (TypeError, ValueError) as e:
        raise QMError('E_INPUT', 'Durum sayısı geçersiz') from e
    lim = MAX_STATES_CORR if kind in ('eom-ccsd', 'adc2', 'adc3') else MAX_STATES
    if not 1 <= n <= lim:
        raise QMError('E_INPUT', f'Durum sayısı 1 ile {lim} arasında olmalı')
    if o.get('soc'):
        if kind not in ('auto', 'tda'):
            raise QMError('E_UNSUP', 'Spin–yörünge eşleşmesi TDA (HF ile CIS) durumlarıyla hesaplanır', hint='Uyarılmış durum yöntemi olarak TDA seçin')
        kind, spin = 'tda', 'both'
    o.update(kind=kind, spin=spin, nstates=n)
    return o


def _int_list(v, name, lo, hi):
    if v in (None, '', []):
        return []
    if not isinstance(v, (list, tuple)):
        v = [v]
    out = []
    for x in v:
        try:
            k = int(x)
        except (TypeError, ValueError) as e:
            raise QMError('E_INPUT', f'{name}: geçersiz durum numarası') from e
        if not lo <= k <= hi:
            raise QMError('E_INPUT', f'{name}: {k}. durum yok (1–{hi})')
        if k not in out:
            out.append(k)
    return out


# ---------------------------------------------------------------- TDA / TDDFT
def _speed_up(td, kernel=None):
    """Hızlı A·X çarpımını bağlar; kapsam dışındaki hesaplarda kitaplığın yolu kalır. → ortak çekirdek | None"""
    from ..fast import cphf
    from ..fast import td as fast_td
    try:
        k = fast_td.speed_up(td, kernel)
    except cphf.Unsupported:
        return None
    td.conv_tol = TD_CONV_FAST
    return k


def _td_object(mf, method, kind, singlet=True, nstates=10, noneq=True):
    import sys
    if kind == 'tda':
        td = mf.TDA()
    else:
        td = mf.TDHF() if method == 'hf' else mf.TDDFT()
    td.nstates = nstates
    td.conv_tol = TD_CONV
    td.stdout = sys.stderr
    td.verbose = 3
    td.max_memory = mf.max_memory
    if hasattr(td, 'singlet'):
        td.singlet = bool(singlet)
    ws = getattr(td, 'with_solvent', None)
    if ws is not None and noneq:
        try:
            ws.equilibrium_solvation = False
        except Exception:  # noqa: BLE001 — model dengesiz çözmeyi bilmiyorsa dengeli kalır
            pass
    return td


def _xy(td, n):
    """n. durumun (X, Y) çiftini spin bloklarının listesi olarak verir: [(Xσ, Yσ), …]."""
    x, y = td.xy[n]
    if isinstance(x, tuple) or (isinstance(x, list) and len(x) == 2 and np.ndim(x[0]) == 2):
        ys = y if isinstance(y, (tuple, list)) and np.ndim(y[0]) == 2 else (np.zeros_like(x[0]), np.zeros_like(x[1]))
        return [(np.asarray(x[0]), np.asarray(ys[0])), (np.asarray(x[1]), np.asarray(ys[1]))]
    y = np.zeros_like(x) if (y is None or np.ndim(y) == 0) else y
    return [(np.asarray(x), np.asarray(y))]


def _orb_split(mf):
    c, occ = mf.mo_coeff, mf.mo_occ
    if np.ndim(occ) == 2 or isinstance(c, tuple) or (np.ndim(c) == 3):
        return [(c[s][:, occ[s] > 0], c[s][:, occ[s] == 0], int((occ[s] > 0).sum())) for s in (0, 1)]
    return [(c[:, occ > 0], c[:, occ == 0], int((occ > 0).sum()))]


def _transitions(blocks, noccs, restricted, top=6, thresh=0.05):
    rows = []
    tot = 0.0
    for (x, y) in blocks:
        tot += float((x * x - y * y).sum())
    tot = tot or 1.0
    for s, (x, y) in enumerate(blocks):
        w = (x * x - y * y) / tot
        idx = np.argsort(-np.abs(w), axis=None)[:top * 2]
        nocc = noccs[s]
        for k in idx:
            i, a = np.unravel_index(k, w.shape)
            if abs(w[i, a]) < thresh:
                break
            rows.append({'from': int(i + 1), 'to': int(nocc + a + 1), 'spin': None if restricted else ('a', 'b')[s],
                         'weight': round(float(w[i, a]) * 100, 2), 'coef': round(float(x[i, a]), 5)})
    rows.sort(key=lambda r: -abs(r['weight']))
    return rows[:top]


def _tdscf_states(td, mf, spin_label, restricted):
    e = np.asarray(td.e, dtype=float)
    triplet = spin_label == 'triplet'
    n = len(e)
    zeros = np.zeros((n, 3))

    def safe(fn, *a, **k):
        try:
            return np.asarray(fn(*a, **k), dtype=float)
        except Exception:  # noqa: BLE001 — bazı başvurularda (ör. çözücüyle) tanımsız
            return None
    if triplet:
        d = vd = m = zeros
        f_len = f_vel = np.zeros(n)
    else:
        d = safe(td.transition_dipole)
        vd = safe(td.transition_velocity_dipole)
        m = safe(td.transition_magnetic_dipole)
        f_len = safe(td.oscillator_strength, gauge='length')
        f_vel = safe(td.oscillator_strength, gauge='velocity')
    orbs = _orb_split(mf)
    noccs = [o[2] for o in orbs]
    states = []
    for k in range(n):
        ev = float(e[k] * HARTREE_EV)
        st = {'spin': spin_label, 'E_Eh': float(e[k]), 'E_eV': ev, 'nm': HC_NM_EV / ev if ev > 0 else None,
              'f': None if f_len is None else float(f_len[k]), 'f_vel': None if f_vel is None else float(f_vel[k])}
        if d is not None:
            st['tdm_au'] = np.round(d[k], 6).tolist()
        if d is not None and m is not None:
            st['R_length'] = float(-0.5 * d[k] @ m[k] * R_CGS40)
        if vd is not None and m is not None and e[k] > 0:
            st['R_velocity'] = float(-0.5 * (vd[k] / e[k]) @ m[k] * R_CGS40)
        try:
            st['transitions'] = _transitions(_xy(td, k), noccs, restricted)
        except Exception:  # noqa: BLE001
            st['transitions'] = []
        states.append(st)
    return states


# ---------------------------------------------------------------- NTO ve küpler
def _nto(td, mf, pmol, k, path, quality=None, title='MolView'):
    """k. durum (0 tabanlı) için NTO'ları hesaplar, .molden yazar; quality verilirse ana delik ve parçacık
    NTO'larının küplerini de yazar → (dosya adı, ağırlıklar, {hole, particle} | None)."""
    from pyscf.tools import molden
    (x, _y), = _xy(td, k)
    co, cv, nocc = _orb_split(mf)[0]
    t = x / (np.linalg.norm(x) or 1.0)
    u, s, vt = np.linalg.svd(t, full_matrices=True)
    w = s * s
    npair = int(min(len(w), 10))
    occ_nto = co @ u[:, :npair]
    vir_nto = cv @ vt.T[:, :npair]
    # Dolu NTO'lar ağırlığa göre artan (en önemlisi en son, HOMO gibi); boşlar azalan (en önemlisi ilk, LUMO gibi)
    order = np.arange(npair)[::-1]
    coeff = np.hstack([occ_nto[:, order], vir_nto])
    ene = np.concatenate([-w[:npair][order], w[:npair]])
    occn = np.concatenate([np.full(npair, 2.0), np.zeros(npair)])
    name = f'nto-S{k + 1}.molden'
    molden.from_mo(pmol, path(name), coeff, ene=ene, occ=occn)
    cubes = None
    if quality:
        from ..props import cubes as cube_mod
        grid = cube_mod.make_grid(pmol, quality)
        pts = grid.points()
        vals = np.empty((len(pts), 2))
        pair = np.stack([occ_nto[:, 0], vir_nto[:, 0]], axis=1)
        for p0 in range(0, len(pts), cube_mod.BATCH):
            vals[p0:p0 + cube_mod.BATCH] = pmol.eval_gto('GTOval', pts[p0:p0 + cube_mod.BATCH]) @ pair
        cubes = {}
        for j, what in enumerate(('hole', 'particle')):
            cname = f'nto-S{k + 1}-{what}.cube'
            cube_mod.write_cube(path(cname), pmol, grid, vals[:, j], title,
                                f"S{k + 1} {'delik' if what == 'hole' else 'parcacik'} NTO (agirlik {w[0]:.3f})")
            cubes[what] = cname
            progress.emit('file', name=cname, kind='cube')
    return name, [round(float(v), 5) for v in w[:npair]], cubes


def _density_cubes(td, mf, pmol, states, quality, path, title, restricted):
    from ..props import cubes as cube_mod
    grid = cube_mod.make_grid(pmol, quality)
    pts = grid.points()
    npts = len(pts)
    orbs = _orb_split(mf)
    out = []
    for k in states:
        blocks = _xy(td, k - 1)
        fac = 2.0 if restricted else 1.0
        dd = np.zeros((pmol.nao, pmol.nao))
        for (x, y), (co, cv, _) in zip(blocks, orbs):
            dd += fac * (cv @ (x.T @ x + y.T @ y) @ cv.T - co @ (x @ x.T + y @ y.T) @ co.T)
        drho = np.empty(npts)
        trho = np.empty(npts) if restricted else None
        for p0 in range(0, npts, cube_mod.BATCH):
            ao = pmol.eval_gto('GTOval', pts[p0:p0 + cube_mod.BATCH])
            drho[p0:p0 + cube_mod.BATCH] = np.einsum('pi,ij,pj->p', ao, dd, ao, optimize=True)
            if trho is not None:
                (x, y), = blocks
                co, cv, _ = orbs[0]
                po, pv = ao @ co, ao @ cv
                trho[p0:p0 + cube_mod.BATCH] = 2.0 * np.einsum('pi,ia,pa->p', po, x + y, pv, optimize=True)
        for what, vals, label in (('diff', drho, f'S{k} fark yogunlugu (e/bohr^3)'),
                                  ('trans', trho, f'S{k} gecis yogunlugu (e/bohr^3)')):
            if vals is None:
                continue
            name = f'td-{what}-S{k}.cube'
            cube_mod.write_cube(path(name), pmol, grid, vals, title, label)
            out.append({'name': name, 'state': k, 'kind': 'diff_density' if what == 'diff' else 'transition_density',
                        'min': float(vals.min()), 'max': float(vals.max()), 'grid': grid.to_dict()})
            progress.emit('file', name=name, kind='cube')
    return out


# ---------------------------------------------------------------- korelasyonlu yöntemler
def _correlated(mf, kind, spin, nstates, restricted):
    pmol = mf.mol
    states = []
    if kind == 'eom-ccsd':
        if not restricted:
            raise QMError('E_UNSUP', 'EOM-CCSD yalnız kapalı kabuk (kısıtlı) referansta sunulur',
                          hint='Açık kabuk için ADC(2) ya da TDA/TDDFT seçin')
        if pmol.nao > MAX_NAO_EOM:
            raise QMError('E_UNSUP', f'EOM-CCSD için temel fonksiyon sayısı en çok {MAX_NAO_EOM} (şu an {pmol.nao})',
                          hint='Daha küçük temel set ya da ADC(2) seçin')
        from pyscf import cc
        from pyscf.cc import eom_rccsd
        progress.emit('status', msg='Taban durum CCSD hesaplanıyor')
        mycc = cc.CCSD(mf)
        mycc.verbose = 0
        mycc.kernel()
        if not mycc.converged:
            raise QMError('E_SCF', 'CCSD genlikleri yakınsamadı')
        if spin in ('singlet', 'both'):
            progress.emit('status', msg='EOM-CCSD tekli durumlar hesaplanıyor')
            eom = eom_rccsd.EOMEESinglet(mycc)
            eom.verbose = 0
            e, _ = eom.kernel(nroots=nstates)
            e = np.atleast_1d(np.asarray(e, dtype=float))
            try:
                f = np.atleast_1d(np.asarray(eom.oscillator_strength(), dtype=float))
            except Exception:  # noqa: BLE001
                f = [None] * len(e)
            for k, ek in enumerate(e):
                states.append(_corr_state('singlet', ek, f[k]))
        if spin in ('triplet', 'both'):
            progress.emit('status', msg='EOM-CCSD üçlü durumlar hesaplanıyor')
            e, _ = mycc.eomee_ccsd_triplet(nroots=nstates)
            for ek in np.atleast_1d(np.asarray(e, dtype=float)):
                states.append(_corr_state('triplet', ek, 0.0))
        return states, {'E_ccsd_Eh': float(mycc.e_tot)}
    # ADC
    if pmol.nao > MAX_NAO_ADC:
        raise QMError('E_UNSUP', f'ADC için temel fonksiyon sayısı en çok {MAX_NAO_ADC} (şu an {pmol.nao})')
    if spin == 'triplet' and restricted:
        raise QMError('E_UNSUP', 'ADC ile üçlü durumlar kapalı kabukta ayrıca hesaplanmaz',
                      hint='Üçlü durumlar için TDA/TDDFT ya da EOM-CCSD seçin')
    from pyscf import adc
    progress.emit('status', msg=f'{LABELS[kind]} hesaplanıyor')
    a = adc.ADC(mf)
    a.verbose = 0
    a.method = 'adc(2)' if kind == 'adc2' else 'adc(3)'
    a.method_type = 'ee'
    r = a.kernel(nroots=nstates)
    e = np.atleast_1d(np.asarray(r[0], dtype=float))
    f = np.atleast_1d(np.asarray(r[2], dtype=float)) if len(r) > 2 and r[2] is not None else [None] * len(e)
    lab = 'singlet' if restricted else 'unrestricted'
    for k, ek in enumerate(e):
        states.append(_corr_state(lab, ek, f[k]))
    return states, {}


def _corr_state(spin, e, f):
    ev = float(e * HARTREE_EV)
    return {'spin': spin, 'E_Eh': float(e), 'E_eV': ev, 'nm': HC_NM_EV / ev if ev > 0 else None,
            'f': None if f is None else float(f), 'f_vel': None, 'transitions': []}


# ---------------------------------------------------------------- uyarılmış durum motoru
def meci_penalty(e_i, e_j, sigma=MECI_SIGMA, alpha=MECI_ALPHA):
    """Ceza işlevi ve kısmi türevleri: (F, ∂F/∂Eᵢ, ∂F/∂Eⱼ)."""
    de = e_j - e_i
    f = 0.5 * (e_i + e_j) + sigma * de * de / (de + alpha)
    pref = sigma * (de * de + 2 * alpha * de) / (de + alpha) ** 2
    return f, 0.5 - pref, 0.5 + pref


class ExcitedEngine:
    """Taban motoru sarar; energy_gradient uyarılmış durumun (ya da MECI ceza işlevinin) değerini verir."""

    def __init__(self, base, method, kind, root, nstates, pair=None):
        self.base = base
        self.method = method
        self.kind = kind
        self.root = root            # izlenen durum (1 tabanlı)
        self.nstates = nstates
        self.pair = pair            # MECI: (i, j), 0 = taban durum
        self._tprev = None
        self._guess = None
        self._at = None             # (koordinat, durum sayısı, e0, td): aynı geometride yeniden çözülmez
        self.last = {}
        self.swaps = 0

    def _tden(self, td, k, mf):
        (x, y), = _xy(td, k)
        co, cv, _ = _orb_split(mf)[0]
        return co @ (x + y) @ cv.T

    def _track(self, td, mf, want):
        if self._tprev is None:
            return want
        s = mf.get_ovlp()
        prev = s @ self._tprev @ s
        best, val = want, -1.0
        for k in range(len(td.e)):
            t = self._tden(td, k, mf)
            ov = abs(float((prev * t).sum())) / \
                ((np.linalg.norm(t) * np.linalg.norm(self._tprev)) or 1.0)
            if ov > val:
                best, val = k + 1, ov
        if best != want:
            self.swaps += 1
            progress.emit('warn', code='W_TD_SWAP', msg=f'Durum sırası değişti: izlenen durum artık S{best}')
        return best

    def _excited(self, coords, root, need_grad):
        # Ara adımlarda izlenen durum ve üstündeki iki durum yeter (sıra değişimi için); enerji çağrısı hepsini verir
        n = max(min(self.nstates, root + 2) if need_grad else self.nstates, root + 1)
        if self._at and self._at[1] >= n and np.shape(coords) == self._at[0].shape and np.abs(coords - self._at[0]).max() < 1e-10:
            _, _, e0, td = self._at
        else:
            self._at = None
            e0, _ = self.base.energy_gradient(coords, need_grad=False)
            mf = self.base._base_mf()
            td = _td_object(mf, self.method, self.kind, True, n, noneq=False)
            td.verbose = 0
            td.fast = _speed_up(td)
            td.kernel(x0=self._start(td, mf))
            self._remember(td, mf)
            if not all(td.converged):
                progress.emit('warn', code='W_TD_CONV', msg='Uyarılmış durum vektörleri tam yakınsamadı')
            root = self._track(td, mf, root)
            self._tprev = self._tden(td, root - 1, mf)
            self._at = (np.array(coords, dtype=float), n, e0, td)
        e = e0 + float(td.e[root - 1])
        g = None
        if need_grad:
            g = self._gradient(td, root)
        return e, g, e0, td, root

    def _gradient(self, td, root):
        from ..fast import cphf, tdgrad
        try:
            if td.fast is None:
                raise cphf.Unsupported('hızlı çekirdek yok')
            g = tdgrad.kernel(td, root, td.fast)
            g = g + self.base.external_gradient(td.relaxed_dm)
        except cphf.Unsupported as e:
            if self.base.field is not None or self.base.points is not None:
                raise QMError('E_UNSUP', 'Bu yöntemde uyarılmış durum gradyanı dış alan ya da nokta yüklerle hesaplanamaz', detail=str(e)) from e
            tg = td.nuc_grad_method()
            tg.verbose = 0
            g = np.asarray(tg.kernel(state=root)).reshape(-1, 3)
        return g + self.base.g_disp

    def _remember(self, td, mf):
        """Geçiş yoğunlukları (AO); sonraki geometride başlangıç vektörü olur."""
        co, cv, _ = _orb_split(mf)[0]
        self._guess = [tuple(co @ v @ cv.T for v in _xy(td, k)[0]) for k in range(len(td.e))]

    def _start(self, td, mf):
        if not self._guess or td.fast is None or len(self._guess) < td.nstates:      # eksik başlangıç: baştan
            return None
        co, cv, _ = _orb_split(mf)[0]
        s = mf.get_ovlp()
        lo, rv = co.T @ s, s @ cv
        if self._guess[0][0].shape != s.shape:
            return None
        x, y = [np.array([lo @ g[k] @ rv for g in self._guess]).reshape(len(self._guess), -1) for k in (0, 1)]
        if np.abs(y).max() == 0:
            return x / np.linalg.norm(x, axis=1)[:, None]
        return x, y

    def energy_gradient(self, coords, need_grad=True):
        if self.pair is None:
            e, g, e0, td, self.root = self._excited(coords, self.root, need_grad)
            self.last = {'E0': e0, 'omega': float(td.e[self.root - 1]), 'td': td}
            return e, g
        i, j = self.pair
        e_j, g_j, e0, td, rj = self._excited(coords, j, need_grad)
        self.pair = (i, rj) if i else (0, rj)
        if i == 0:
            e_i = e0
            g_i = None
            if need_grad:
                g_i = self.base._scf_gradient(self.base._base_mf()).reshape(-1, 3) + self.base.external_gradient(self.base._dm) + self.base.g_disp
        else:
            e_i = e0 + float(td.e[i - 1])
            g_i = None
            if need_grad:
                g_i = self._gradient(td, i)
        f, di, dj = meci_penalty(e_i, e_j)
        g = di * g_i + dj * g_j if need_grad else None
        self.last = {'E_i': e_i, 'E_j': e_j, 'gap': e_j - e_i}
        return f, g

    def close(self):
        self.base.close()


class StateEngine(ExcitedEngine):
    """Tek durumun enerji, gradyan ve taban–durum geçiş dipolü; durum, ilk hesaplanan geometridekiyle (sabit başvuru)
    eşleştirilir, dipolün işareti de ona göre seçilir. Sayısal türevlerde ve süreç havuzunda kullanılır."""

    def __init__(self, base, method, kind, root, nstates):
        super().__init__(base, method, kind, root, nstates)
        self.ref = None
        self.ctx, self.level, self.mol, self.solvent, self.options = base.ctx, base.level, base.mol, None, base.options

    def _track(self, td, mf, want):
        self._tprev = self.ref if self.ref is not None else self._tden(td, want - 1, mf)
        with progress.muted():
            root = super()._track(td, mf, want)
        if self.ref is None:
            self.ref = self._tprev
        s = mf.get_ovlp()
        self.sign = -1.0 if float(((s @ self.ref @ s) * self._tden(td, root - 1, mf)).sum()) < 0 else 1.0
        return root

    def dipole_au(self):
        """Geçiş dipolü (a.b.), başvurudaki işaretle."""
        return self.sign * np.asarray(self.last['td'].transition_dipole(), float).reshape(-1, 3)[self.root - 1]

    @property
    def mf(self):
        return self.base.mf

    def describe(self):
        d = pool.describe(self.base)
        if d is None or self.ref is None:
            return None
        return dict(d, state={'method': self.method, 'kind': self.kind, 'root': self.root, 'nstates': self.nstates, 'ref': self.ref.tolist()})

    @classmethod
    def restore(cls, base, d):
        e = cls(base, d['method'], d['kind'], d['root'], d['nstates'])
        e.ref = np.array(d['ref'])
        return e


def _grad_level(level):
    lv = dict(level)
    if lv.get('df') and lv.get('rel') == 'x2c':
        lv['df'] = False
        progress.emit('warn', code='W_TD_DF', msg='Uyarılmış durum gradyanı yoğunluk uydurmasız hesaplanır (daha yavaş)')
    return lv


def _opt_excited(ctx, step, mol, level, o, kind):
    if step.get('solvent') and (step['solvent'].get('model') not in (None, '', 'none', 'gas')):
        raise QMError('E_UNSUP', 'Çözücüde uyarılmış durum iyileştirmesi bu motorda yok',
                      hint='İyileştirmeyi gaz fazında yapıp son geometride çözücülü uyarılma hesaplayın')
    if kind not in ('tda', 'tddft'):
        raise QMError('E_UNSUP', 'Uyarılmış durum iyileştirmesi yalnız TDA ve TDDFT ile yapılır')
    conv = o.get('convergence') or 'normal'
    if conv not in optimizer.CRITERIA:
        raise QMError('E_INPUT', f'Bilinmeyen yakınsama düzeyi: {conv}')
    maxcycles = max(1, min(500, int(o.get('maxcycles') or 100)))
    lv = _grad_level(level)
    base = engines.make(ctx, lv, mol, None, dict(o, properties=[], cubes=None))
    if base.ref != 'r':
        base.close()
        raise QMError('E_UNSUP', 'Uyarılmış durum iyileştirmesi kapalı kabuk referansta sunulur')
    meci = o.get('meci')
    pair = None
    if meci:
        if not isinstance(meci, (list, tuple)) or len(meci) != 2:
            base.close()
            raise QMError('E_INPUT', 'Konik kesişim için iki durum verilmeli')
        a, b = sorted(int(x) for x in meci)
        if a < 0 or b < 1 or a == b or b > o['nstates']:
            base.close()
            raise QMError('E_INPUT', 'Konik kesişim durumları geçersiz')
        pair = (a, b)
        root = b
    else:
        root = int(o['opt_root'])
    eng = ExcitedEngine(base, level['method'], kind, root, o['nstates'], pair)
    traj = optimizer.Trajectory(ctx, mol, name='td-opt.xyz')
    try:
        # Başlangıç geometrisinde soğurma (Stokes kayması için)
        eng.energy_gradient(mol.coords, need_grad=False)
        start = dict(eng.last)
        progress.emit('status', msg='Uyarılmış durum geometrisi iyileştiriliyor' if not pair else 'Konik kesişim aranıyor')
        converged, final, cycles, energies = (
            optimizer.run_internal(eng, ctx, mol, conv, maxcycles, traj=traj) if pair else
            optimizer.run_smart(eng, ctx, mol, conv, maxcycles, traj=traj, preopt=False, method=level['method']))
        newmol = mol.with_coords(final.tolist())
        e_fin, _ = eng.energy_gradient(newmol.coords, need_grad=False)
        fin = dict(eng.last)
        out = {'converged': bool(converged), 'cycles': int(cycles), 'trajectory': traj.name,
               'opt_energies_Eh': energies, 'state_swaps': eng.swaps}
        if pair:
            out.update({'kind': 'meci', 'states': list(eng.pair), 'E_i_Eh': fin['E_i'], 'E_j_Eh': fin['E_j'],
                        'gap_eV': fin['gap'] * HARTREE_EV, 'sigma': MECI_SIGMA, 'alpha_Eh': MECI_ALPHA})
            if fin['gap'] * HARTREE_EV > 0.1:
                progress.emit('warn', code='W_MECI_GAP', msg=f"Son enerji farkı {fin['gap'] * HARTREE_EV:.3f} eV; kesişim tam bulunamadı")
            if pair[0] == 0:
                progress.emit('warn', code='W_MECI_S0', msg='Taban durumla kesişim doğrusal yanıt yönteminde yaklaşık topolojidedir')
        else:
            em = fin['omega'] * HARTREE_EV
            ab = start['omega'] * HARTREE_EV
            out.update({'kind': 'opt', 'root': eng.root, 'E_exc_Eh': e_fin, 'E_ground_Eh': fin['E0'],
                        'emission_eV': em, 'emission_nm': HC_NM_EV / em if em > 0 else None,
                        'absorption_eV': ab, 'absorption_nm': HC_NM_EV / ab if ab > 0 else None,
                        'stokes_eV': ab - em, 'stokes_cm': (ab - em) * 8065.54429,
                        'adiabatic_eV': (e_fin - start['E0']) * HARTREE_EV})
            td = fin['td']
            try:
                f = np.asarray(td.oscillator_strength(gauge='length'), dtype=float)
                out['emission_f'] = float(f[eng.root - 1])
            except Exception:  # noqa: BLE001
                pass
        progress.emit('file', name=traj.name, kind='trajectory')
    finally:
        eng.close()
    return out, newmol, converged


# ---------------------------------------------------------------- görev
@task('td')
def excited_states(ctx, step, mol):
    level = prepare(ctx, step)
    if level['method'] not in AB_INITIO:
        raise QMError('E_UNSUP', 'Uyarılmış durumlar HF ve DFT düzeyinde hesaplanır',
                      hint='Yöntem olarak HF ya da bir DFT fonksiyoneli seçin')
    o = _opts(step)
    kind = o['kind']
    method = level['method']
    if kind == 'auto':
        kind = 'tddft'
    if kind in ('eom-ccsd', 'adc2', 'adc3') and method != 'hf':
        raise QMError('E_UNSUP', f'{LABELS[kind]} Hartree–Fock referansı gerektirir', hint='Yöntem olarak HF seçin')
    if o.get('opt_root') not in (None, '', 0):
        o['opt_root'] = _int_list(o['opt_root'], 'İyileştirilecek durum', 1, o['nstates'])[0]
    else:
        o['opt_root'] = None
    res = {}
    converged = True
    if o.get('opt_root') or o.get('meci'):
        res['excited_opt'], mol, converged = _opt_excited(ctx, step, mol, level, o, kind)
    eng = engines.make(ctx, level, mol, step.get('solvent'), o)
    try:
        eng.energy_gradient(mol.coords, need_grad=False)
        mf = eng._base_mf()
        restricted = eng.ref == 'r'
        if eng.ref == 'ro':
            raise QMError('E_UNSUP', 'Uyarılmış durumlar RO referansta hesaplanmaz', hint='U referans seçin')
        if o.get('soc') and not restricted:
            raise QMError('E_UNSUP', 'Spin–yörünge eşleşmesi kapalı kabuk (kısıtlı) referans ister')
        spin = o['spin'] if restricted else 'unrestricted'
        if not restricted and o['spin'] == 'triplet':
            progress.emit('warn', code='W_TD_SPIN', msg='Açık kabukta durumlar spin karışık (U) hesaplanır; tekli/üçlü ayrımı yapılmaz')
        pmol = mf.mol
        info = {'kind': kind, 'method_label': _label(kind, method), 'nstates': o['nstates'], 'spin': spin,
                'reference': eng.ref.upper(), 'nao': int(pmol.nao)}
        solv = eng.solvent_info()
        if kind in ('eom-ccsd', 'adc2', 'adc3'):
            if solv:
                progress.emit('warn', code='W_TD_SOLV', msg=f'{LABELS[kind]} çözücüsüz (gaz fazı) uyarılmalarla verilir')
            states, extra = _correlated(mf, kind, o['spin'], o['nstates'], restricted)
            info.update(extra)
            tds = {}
        else:
            states, tds, shared = [], {}, None
            spins = ['singlet', 'triplet'] if (restricted and spin == 'both') else [spin]
            for sp in spins:
                progress.emit('status', msg=f"{LABELS[kind]}: {o['nstates']} {_spin_tr(sp)} durum hesaplanıyor")
                td = _td_object(mf, method, kind, sp != 'triplet', o['nstates'], noneq=True)
                shared = _speed_up(td, shared)
                td.kernel()
                if not all(np.atleast_1d(td.converged)):
                    progress.emit('warn', code='W_TD_CONV', msg='Bazı uyarılmış durum vektörleri yakınsamadı')
                tds[sp] = td
                states.extend(_tdscf_states(td, mf, sp, restricted))
            if solv:
                ws = getattr(next(iter(tds.values())), 'with_solvent', None)
                info['solvent_nonequilibrium'] = bool(ws is not None and getattr(ws, 'equilibrium_solvation', True) is False)
        # Sıralama ve numaralandırma: her spin için ayrı (S1, S2… / T1, T2…), liste enerjiye göre
        counters = {}
        order = sorted(range(len(states)), key=lambda k: states[k]['E_Eh'])
        states = [states[k] for k in order]
        for st in states:
            tag = {'singlet': 'S', 'triplet': 'T'}.get(st['spin'], 'E')
            counters[tag] = counters.get(tag, 0) + 1
            st['n'] = counters[tag]
            st['label'] = f"{tag}{st['n']}"
            progress.emit('td', state=st['label'], E_eV=st['E_eV'], f=st['f'])
        info['states'] = states
        info['negative'] = sum(1 for s in states if s['E_Eh'] <= 0)
        if info['negative']:
            progress.emit('warn', code='W_TD_NEG', msg='Negatif uyarılma enerjisi: taban durum kararsız olabilir (kararlılık analizi yapın)')
        if o.get('soc'):
            progress.emit('status', msg='Spin–yörünge eşleşmesi hesaplanıyor')
            from ..props import soc
            info['soc'] = soc.run(mf, tds['singlet'], tds['triplet'])
        # NTO ve küpler (kısıtlı tekli TDA/TDDFT)
        files = res.setdefault('files', [])
        tds_s = tds.get('singlet')
        if tds_s is not None:
            nn = max(0, min(int(o.get('nto_states', 5) or 0), len(tds_s.e)))
            ntos = []
            q = (o.get('cube_grid') or 'medium') if o.get('nto_cubes', True) else None
            if nn:
                progress.emit('status', msg='Doğal geçiş orbitalleri hesaplanıyor')
            for k in range(nn):
                name, w, nc = _nto(tds_s, mf, pmol, k, ctx.path, q, f"MolView {info['method_label']}")
                ent = {'state': f'S{k + 1}', 'name': name, 'weights': w}
                if nc:
                    ent['cubes'] = nc
                    files.extend({'name': v, 'kind': 'cube'} for v in nc.values())
                ntos.append(ent)
                files.append({'name': name, 'kind': 'orbitals'})
                progress.emit('file', name=name, kind='orbitals')
            if ntos:
                info['nto'] = ntos
        dens = _int_list(o.get('density_states'), 'Yoğunluk küpü', 1, o['nstates'])
        if dens:
            td_for = tds_s if tds_s is not None else tds.get('unrestricted')
            if td_for is None:
                progress.emit('warn', code='W_TD_CUBE', msg='Yoğunluk küpleri yalnız TDA/TDDFT tekli ya da açık kabuk durumlarında üretilir')
            else:
                progress.emit('status', msg='Fark ve geçiş yoğunluğu küpleri yazılıyor')
                cubes = _density_cubes(td_for, mf, pmol, dens, o.get('cube_grid') or 'medium', ctx.path,
                                       f"MolView {info['method_label']}", restricted)
                info['cubes'] = cubes
                files.extend({'name': c['name'], 'kind': 'cube'} for c in cubes)
        res['excited'] = info
        collect(eng, ctx, mol, level, res)
    finally:
        eng.close()
    if not converged:
        raise QMError('E_OPT', 'Uyarılmış durum iyileştirmesi yakınsamadı',
                      hint='Döngü sınırını artırın ya da son geometriden sürdürün', partial=res)
    return res, mol


def _label(kind, method):
    if kind == 'tda' and method == 'hf':
        return 'CIS'
    if kind == 'tddft' and method == 'hf':
        return 'TDHF'
    return LABELS[kind]


def _spin_tr(sp):
    return {'singlet': 'tekli', 'triplet': 'üçlü'}.get(sp, '')
