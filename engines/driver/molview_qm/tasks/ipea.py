"""İyonlaşma enerjileri ve elektron ilgileri: EOM-IP-CCSD, EOM-EA-CCSD; ΔSCF ve orbital enerjisiyle karşılaştırma.

Stanton ve Gauss, J. Chem. Phys. 101, 8938 (1994); Nooijen ve Bartlett, J. Chem. Phys. 102, 3629 (1995).
Değerler dikeydir (geometri sabit). Tek delik/tek parçacık ağırlığı (|R₁|²) 1'e yakınsa durum bir orbitalden elektron
çıkarılmasına (ya da eklenmesine) karşılık gelir; düşükse çok elektronlu (uydu) durumdur.
"""
import numpy as np

from .. import engines, progress
from ..errors import QMError
from ..geom import Molecule
from ..job import task
from .common import collect, prepare

EH_EV = 27.211386245988


@task('ipea')
def ipea(ctx, step, mol):
    level = prepare(ctx, step)
    if level['method'] not in ('ccsd', 'ccsd(t)'):
        raise QMError('E_UNSUP', 'İyonlaşma enerjileri ve elektron ilgileri CCSD düzeyinde hesaplanır', hint='Yöntemi CCSD seçin')
    if step.get('solvent'):
        raise QMError('E_UNSUP', 'EOM-CCSD iyonlaşma enerjileri gaz fazında hesaplanır', hint='Çözücüyü kapatın')
    opts = dict(step.get('options') or {})
    nip, nea = _count(opts.get('nip'), 5), _count(opts.get('nea'), 1)
    if nip + nea == 0:
        raise QMError('E_INPUT', 'En az bir iyonlaşma enerjisi ya da elektron ilgisi isteyin')
    lv = dict(level, method='ccsd')
    eng = engines.make(ctx, lv, mol, None, dict(opts, keep_integrals=True, corr_density=False))
    try:
        eng.energy_gradient(mol.coords, need_grad=False)
        if eng._obj is None:
            raise QMError('E_INPUT', 'Tek elektronlu sistemde EOM-CCSD tanımsız; iyonlaşma enerjisi −ε(HOMO)\'dur')
        out = {'method': 'EOM-CCSD', 'ip': [], 'ea': []}
        for kind, n in (('ip', nip), ('ea', nea)):
            if n:
                progress.emit('status', msg='İyonlaşma enerjileri (EOM-IP-CCSD) hesaplanıyor' if kind == 'ip' else 'Elektron ilgileri (EOM-EA-CCSD) hesaplanıyor')
                out[kind] = _roots(eng, kind, n)
        e_neutral = eng.e_scf
        out['delta'] = {}
        if opts.get('delta', True) is not False:
            for kind, want, dq in (('ip', nip, 1), ('ea', nea, -1)):
                if want:
                    out['delta'][kind] = _delta_scf(ctx, lv, mol, dq, e_neutral)
        res = {}
        collect(eng, ctx, mol, lv, res)
        res['ipea'] = out
        warns = [r for r in out['ip'] + out['ea'] if not r['converged']]
        if warns:
            w = {'code': 'W_EOM', 'msg': f'{len(warns)} durum tam yakınsamadı; değerleri yaklaşıktır'}
            res.setdefault('warnings', []).append(w)
            progress.emit('warn', **w)
    finally:
        eng.close()
    return res, mol


def _count(v, default):
    try:
        n = int(default if v in (None, '') else v)
    except (TypeError, ValueError) as e:
        raise QMError('E_INPUT', 'Durum sayısı geçersiz') from e
    if not 0 <= n <= 30:
        raise QMError('E_INPUT', 'Durum sayısı 0–30 aralığında olmalı')
    return n


def _roots(eng, kind, n):
    from pyscf.cc import eom_rccsd, eom_uccsd
    cc = eng._obj
    u = eng.ref == 'u'
    mod = eom_uccsd if u else eom_rccsd
    eom = (mod.EOMIP if kind == 'ip' else mod.EOMEA)(cc)
    eom.verbose = 3
    eom.max_cycle = 120
    eom.conv_tol = 1e-7
    nmo, nocc = cc.nmo, cc.nocc
    # Uzayın boyutu: tek delik (parçacık) sayısı kadar "ana" durum istenebilir
    if u:
        lim = sum(nocc) if kind == 'ip' else sum(nmo) - sum(nocc)
    else:
        lim = nocc if kind == 'ip' else nmo - nocc
    n = max(1, min(n, lim))
    e, v = eom.kernel(nroots=n, koopmans=True, eris=eng._eris)
    e = np.atleast_1d(np.asarray(e, dtype=float))
    v = [v] if n == 1 and np.ndim(v[0]) == 0 else list(v)
    conv = np.atleast_1d(getattr(eom, 'converged', True))
    nfc = eng.corr['frozen']
    eps = eng.mf.mo_energy
    out = []
    for k in range(len(e)):
        amp = eom.vector_to_amplitudes(np.asarray(v[k]), nmo, nocc)
        r1, r2 = amp[0], amp[1]
        if u:
            one = [np.asarray(x) for x in r1]
        else:
            one = [np.asarray(r1)]
        w1 = sum(float(np.vdot(x, x).real) for x in one)
        tot = w1 + (sum(float(np.vdot(x, x).real) for x in r2) if u else _norm_r2(np.asarray(r2), kind))
        comp = []
        for sp, x in enumerate(one):
            no = nocc[sp] if u else nocc
            for i in np.argsort(-np.abs(x))[:3]:
                share = float(abs(x[i]) ** 2 / w1) if w1 > 0 else 0.0
                if share > 0.05:
                    mo = int(i) + nfc + (no if kind == 'ea' else 0)
                    en = eps[sp][mo] if u else eps[mo]
                    comp.append({'mo': mo + 1, 'spin': ('α' if sp == 0 else 'β') if u else None, 'share': round(share, 4),
                                 'koopmans_eV': float(-en * EH_EV)})
        comp.sort(key=lambda q: -q['share'])
        val = float(e[k] * EH_EV)
        out.append({'E_eV': val if kind == 'ip' else -val, 'weight': round(w1 / tot, 4) if tot else None, 'orbitals': comp[:3],
                    'converged': bool(conv[k]) if k < len(conv) else True})
    out.sort(key=lambda q: q['E_eV'] if kind == 'ip' else -q['E_eV'])
    return out


def _norm_r2(r2, kind):
    """Spin uyarlı r2'nin normu: 2|r|² − r·r^T (kapalı kabuk IP: ijb, EA: jab)."""
    t = r2.transpose(1, 0, 2) if kind == 'ip' else r2.transpose(0, 2, 1)
    return float(2 * np.vdot(r2, r2).real - np.vdot(r2, t).real)


def _delta_scf(ctx, level, mol, dq, e0):
    """Dikey ΔSCF: iyonun HF enerjisi (iki olası çokluktan düşük olanı)."""
    best = None
    for m in (mol.mult - 1, mol.mult + 1):
        if m < 1:
            continue
        try:
            ion = Molecule(mol.symbols, mol.coords, mol.charge + dq, m)
        except QMError:
            continue
        progress.emit('status', msg=f"ΔSCF: {'katyon' if dq > 0 else 'anyon'} hesaplanıyor (çokluk {m})")
        ctx.prev_level_same = False
        lv = dict(level, method='hf', ref='auto')
        eng = engines.make(ctx, lv, ion, None, {'chk_name': 'ion.h5', 'properties': []})
        try:
            e, _ = eng.energy_gradient(ion.coords, need_grad=False)
        except QMError as err:
            if err.code == 'E_CANCEL':
                raise
            continue
        finally:
            eng.close()
        if best is None or e < best[0]:
            best = (e, m)
    if best is None:
        return None
    return {'E_eV': float((best[0] - e0) * EH_EV) * (1 if dq > 0 else -1), 'mult': best[1]}
