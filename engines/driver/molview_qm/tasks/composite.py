"""Bileşik yüksek doğruluk tarifi: geometri + frekans (DFT) → HF/CBS → korelasyon/CBS → ısıl düzeltmeler.

E = HF/CBS + ΔE_kor/CBS. Korelasyon iki yoldan alınır:
  'ccsdt'  : CCSD(T), iki temel setten X⁻³ ekstrapolasyonu (DT ya da TQ)
  'mp2'    : MP2/CBS(TQ) + [CCSD(T) − MP2] farkı küçük sette (DZ ya da TZ)
Bütün korelasyon hesapları donmuş çekirdeklidir. Adı bilinen bileşik yöntemlerin (G4 vb.) aynısı değildir.
"""
from .. import engines, progress
from ..errors import QMError
from ..geom import Molecule
from ..job import task
from ..props import cbs
from ..units import HARTREE_KCAL
from .common import prepare
from .freq import frequencies
from .opt import optimize

DEFAULT_LEVEL = {'method': 'dft', 'xc': 'b3lyp', 'disp': 'd3bj', 'basis': 'def2-tzvp', 'grid': 4, 'scf': {'conv': 'tight'}}
SCHEMES = {'dt': ('tz', 'qz', 'ccsdt', 'dz', 'tz'), 'tq': ('tz', 'qz', 'ccsdt', 'tz', 'qz'),
           'mp2-d': ('tz', 'qz', 'mp2', 'dz', None), 'mp2-t': ('tz', 'qz', 'mp2', 'tz', None)}
SECOND_ROW = {'Al', 'Si', 'P', 'S', 'Cl', 'Ar'}


def basis_name(card, aug, symbols):
    """cc-pVXZ; Al–Ar içeren moleküllerde sıkı d fonksiyonlu cc-pV(X+d)Z."""
    c = card[0].upper()
    body = f'cc-pV({c}+d)Z' if set(symbols) & SECOND_ROW else f'cc-pV{c}Z'
    return ('aug-' if aug else '') + body


class Ladder:
    """Bir türün (molekül ya da atom) HF ve korelasyon enerjileri; aynı düzey iki kez hesaplanmaz."""

    def __init__(self, ctx, mol, aug, symbols, name):
        self.ctx, self.mol, self.aug, self.symbols, self.name = ctx, mol, aug, symbols, name
        self.hf, self.mp2, self.cc, self.diag = {}, {}, {}, {}

    def _run(self, method, card):
        ctx = self.ctx
        b = basis_name(card, self.aug, self.symbols)
        lab = {'hf': 'HF', 'mp2': 'MP2', 'ccsd(t)': 'CCSD(T)'}[method]
        progress.emit('status', msg=f'{self.name}: {lab}/{b} hesaplanıyor')
        ctx.prev_level_same = False
        from ..level import normalize
        lv = normalize({'method': method, 'basis': b, 'scf': {'conv': 'tight'}})
        eng = engines.make(ctx, lv, self.mol, None, {'chk_name': 'cbs.h5', 'properties': [], 'corr_density': False})
        try:
            eng.energy_gradient(self.mol.coords, need_grad=False)
            self.hf[card] = float(eng.e_scf)
            c = getattr(eng, 'corr', None)
            if c:
                if method == 'ccsd(t)':
                    self.cc[card] = float(c['E_corr_Eh'])
                    if c.get('T1') is not None:
                        self.diag['T1'] = max(self.diag.get('T1') or 0.0, c['T1'])
                    self.diag['frozen'] = c['frozen']
                self.mp2[card] = float(c.get('E_mp2_corr_Eh', c['E_corr_Eh']))
            if self.mol.mult > 1 and hasattr(eng.mf, 'spin_square'):
                self.diag['S2'] = float(eng.mf.spin_square()[0])
            self.diag['nbasis'] = max(self.diag.get('nbasis') or 0, int(eng.mf.mol.nao_nr()))
        finally:
            eng.close()

    def run(self, scheme):
        h1, h2, kind, c1, c2 = SCHEMES[scheme]
        plan = {}
        if kind == 'ccsdt':
            plan = {c1: 'ccsd(t)', c2: 'ccsd(t)'}
        else:
            plan = {h1: 'mp2', h2: 'mp2', c1: 'ccsd(t)'}
        for card in (h1, h2):
            plan.setdefault(card, 'hf')
        for card in sorted(plan, key=lambda q: cbs.CARD[q]):
            self._run(plan[card], card)
        x, y = cbs.CARD[h1], cbs.CARD[h2]
        out = {'E_hf_cbs_Eh': cbs.hf_cbs(self.hf[h1], self.hf[h2], x, y)}
        if kind == 'ccsdt':
            out['E_corr_cbs_Eh'] = cbs.corr_cbs(self.cc[c1], self.cc[c2], cbs.CARD[c1], cbs.CARD[c2])
        else:
            m = cbs.corr_cbs(self.mp2[h1], self.mp2[h2], x, y)
            out['E_mp2_cbs_Eh'] = m
            out['delta_ccsdt_Eh'] = self.cc[c1] - self.mp2[c1]
            out['E_corr_cbs_Eh'] = m + out['delta_ccsdt_Eh']
        out['E_Eh'] = out['E_hf_cbs_Eh'] + out['E_corr_cbs_Eh']
        out['steps'] = [{'basis': basis_name(c, self.aug, self.symbols), 'E_hf_Eh': self.hf[c], 'E_mp2_corr_Eh': self.mp2.get(c),
                         'E_ccsdt_corr_Eh': self.cc.get(c)} for c in sorted(self.hf, key=lambda q: cbs.CARD[q])]
        out.update(self.diag)
        return out


@task('composite')
def composite(ctx, step, mol):
    if step.get('solvent'):
        raise QMError('E_UNSUP', 'Bileşik enerji gaz fazında hesaplanır', hint='Çözücüyü kapatın')
    opts = dict(step.get('options') or {})
    scheme = str(opts.get('scheme') or 'dt')
    if scheme not in SCHEMES:
        raise QMError('E_INPUT', f'Bilinmeyen bileşik tarif: {scheme}')
    aug = bool(opts.get('aug'))
    glevel = step.get('level') or DEFAULT_LEVEL
    if glevel.get('method') not in ('hf', 'dft', 'mp2'):
        raise QMError('E_UNSUP', 'Geometri ve frekans HF, DFT ya da MP2 ile hesaplanmalı')
    level = prepare(ctx, {'level': glevel})
    # Isıl düzeltmeler oluşum entalpisi için 298,15 K ve 1 atm'de alınır
    keep = ('freq_scale', 'zpe_scale', 'qrrho', 'qrrho_enthalpy', 'qrrho_freq0', 'symmetry_number', 'temperature', 'pressure', 'properties')
    fopts = {k: opts[k] for k in keep if k in opts}
    if opts.get('optimize', True) is not False and len(mol.symbols) > 1:
        o, mol = optimize(ctx, {'type': 'opt', 'level': glevel, 'options': {'convergence': opts.get('convergence') or 'tight', 'properties': []}}, mol)
        geo = {'optimized': True, 'cycles': o.get('cycles')}
    else:
        geo = {'optimized': False}
    res, mol = frequencies(ctx, {'type': 'freq', 'level': glevel, 'options': fopts}, mol)
    lad = Ladder(ctx, mol, aug, mol.symbols, 'Molekül')
    m = lad.run(scheme)
    out = {'scheme': scheme, 'aug': aug, 'geometry_level': res.get('method_label'), **geo, 'molecule': m, 'E_Eh': m['E_Eh']}
    warns = []
    th = res.get('thermo') or {}
    e_dft = th.get('E0')
    if e_dft is not None:
        d = m['E_Eh'] - e_dft
        out['E_geometry_Eh'] = e_dft
        for k in ('E0', 'E_0K', 'U', 'H', 'G'):
            if th.get(k) is not None:
                th[k] = float(th[k] + d)
        for k, src in (('ZPE_Eh', 'ZPE'), ('E_0K_Eh', 'E_0K'), ('H_Eh', 'H'), ('G_Eh', 'G')):
            out[k] = th.get(src)
        out['T'], out['P_atm'] = th.get('T'), th.get('P_atm')
    if th.get('n_imag_excluded'):
        warns.append({'code': 'W_CBS_IMAG', 'msg': 'Geometri minimum değil (sanal frekans var); bileşik enerji bu yapı için geçerlidir, oluşum entalpisi verilmedi'})
    if (m.get('T1') or 0) > (0.03 if mol.mult > 1 else 0.02):
        warns.append({'code': 'W_T1', 'msg': 'T1 tanısı yüksek: tek belirleyicili bileşik tarif bu molekülde güvenilir olmayabilir'})
    s = (mol.mult - 1) / 2
    if m.get('S2') is not None and m['S2'] - s * (s + 1) > 0.1:
        warns.append({'code': 'W_SPIN', 'msg': f"Spin kirliliği var (⟨S²⟩ = {m['S2']:.2f}); açık kabuklu bileşik enerjinin hatası artar".replace('.', ',', 1)})
    if opts.get('atomization', True) is not False and not th.get('n_imag_excluded') and e_dft is not None:
        missing = sorted({q for q in mol.symbols if q not in cbs.ATOMS})
        if missing:
            warns.append({'code': 'W_CBS_ATOM', 'msg': f"Oluşum entalpisi verilmedi: {', '.join(missing)} için atom verisi yok (H–Ar desteklenir)"})
        elif mol.charge:
            warns.append({'code': 'W_CBS_ATOM', 'msg': 'Oluşum entalpisi yalnız yüksüz moleküller için verilir'})
        else:
            out.update(_atomize(ctx, mol, aug, scheme, m, th))
    for w in warns:
        res.setdefault('warnings', []).append(w)
        progress.emit('warn', **w)
    res['composite'] = out
    res['energy'] = dict(res.get('energy') or {}, total_Eh=m['E_Eh'], geometry_Eh=e_dft)
    res['composite_level'] = level
    lab = {'dt': 'CCSD(T)/CBS(D,T)', 'tq': 'CCSD(T)/CBS(T,Q)', 'mp2-d': 'MP2/CBS(T,Q) + ΔCCSD(T)/DZ', 'mp2-t': 'MP2/CBS(T,Q) + ΔCCSD(T)/TZ'}[scheme]
    out['label'] = lab + (' (aug)' if aug else '')
    res['method_label'] = f"{out['label']} // {res.get('method_label', '')}"
    return res, mol


def _atomize(ctx, mol, aug, scheme, m, th):
    atoms, e = {}, {}
    for el in sorted(set(mol.symbols)):
        mult, h0, dh, so = cbs.ATOMS[el]
        r = Ladder(ctx, Molecule([el], [[0.0, 0.0, 0.0]], 0, mult), aug, mol.symbols, f'{el} atomu').run(scheme)
        e[el] = r['E_Eh'] + so / 1000.0
        atoms[el] = {'E_Eh': r['E_Eh'], 'so_Eh': so / 1000.0, 'count': mol.symbols.count(el), 'dHf0_kcal': h0, 'dH298_kcal': dh, 'S2': r.get('S2')}
    # Isıl düzeltme 298,15 K'de olmalı; başka sıcaklık seçilmişse yeniden hesaplanır
    if abs((th.get('T') or 0) - 298.15) < 1e-6:
        dh_mol = (th['H'] - th['E_0K']) * HARTREE_KCAL
    else:
        dh_mol = None
    f = cbs.formation(mol.symbols, e, th['E_0K'], dh_mol if dh_mol is not None else 0.0)
    if dh_mol is None:
        f['dHf298_kcal'] = None
    return {'atoms': atoms, **f}
