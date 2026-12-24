"""Korelasyonlu yöntemler: MP2, RI-MP2, SCS-MP2, CCSD, CCSD(T) ve çift melez fonksiyoneller.

Referans RHF (kapalı kabuk) ya da UHF'dir. Donmuş çekirdek varsayılandır ('auto': element başına yaygın
çekirdek sayıları; ECP'nin yerini aldığı elektronlar düşülür). MP2, CCSD ve CCSD(T)'nin gradyanları
analitiktir; RI-MP2 ve SCS-MP2 yalnız enerji verir (SCS katsayıları 6/5 ve 1/3: Grimme, J. Chem. Phys. 118,
9095 (2003)). Örtük çözücüde korelasyon, HF'nin tepki alanında kutuplanmış orbitalleriyle alınır.

Yük, bağ mertebesi gibi analizler referans HF yoğunluğundandır; dipol korelasyonlu yoğunluktan verilir.

Çift melezler (B2PLYP ve benzerleri; Grimme, J. Chem. Phys. 124, 034108 (2006)): SCF, tam değişim oranı yüksek melez
fonksiyonelle yapılır; bu orbitallerden ölçekli RI-MP2 korelasyonu eklenir. Yalnız enerji verir; özellikler SCF yoğunluğundandır.
"""
import sys

import numpy as np

from .. import progress
from ..errors import QMError
from ..level import CORR_GRADIENT, DOUBLE_HYBRID, METHOD_LABEL
from .pyscf_eng import PySCFEngine

SCS = (6.0 / 5.0, 1.0 / 3.0)   # karşıt spin, aynı spin çarpanları (Grimme)
T1_WARN = {'r': 0.02, 'u': 0.03}
NAO_DENSITY = 500              # bundan büyük temel sette dipol kendiliğinden korelasyonlu yoğunluktan alınmaz


class CorrelatedEngine(PySCFEngine):
    name = 'pyscf-corr'

    def __init__(self, ctx, level, mol, solvent=None, options=None):
        super().__init__(ctx, level, mol, solvent, options)
        self.method = level['method']
        self.hybrid = DOUBLE_HYBRID.get(self.method)
        self.corr = None       # son geometrinin korelasyon özeti
        self._obj = None
        self._rdm = None
        self._mu = None

    # ---- donmuş çekirdek ----
    def frozen(self, pmol):
        from pyscf.data.elements import chemcore
        fc = self.level.get('fc', 'auto')
        n = int(chemcore(pmol)) if fc == 'auto' else int(fc)
        na, nb = pmol.nelec
        if fc != 'auto' and n >= min(na, nb) and n > 0:
            raise QMError('E_INPUT', f'Donmuş çekirdek orbital sayısı ({n}) dolu orbital sayısından küçük olmalı')
        return min(n, max(0, min(na, nb)))

    def _base_scf(self):
        mf = self._base_mf()
        if getattr(mf, 'mo_coeff', None) is None:
            raise QMError('E_INTERNAL', 'Referans orbitaller yok')
        return mf

    # ---- enerji ve gradyan ----
    def energy_gradient(self, coords, need_grad=True):
        if need_grad:
            self._require_gradient()
        super().energy_gradient(coords, need_grad=False)
        self._rdm = self._mu = None
        mf = self._base_scf()
        pmol = mf.mol
        nel = pmol.nelectron
        nfc = self.frozen(pmol)
        nact = nel - 2 * nfc
        mo_occ = np.asarray(mf.mo_occ)
        nmo = mo_occ.shape[-1]
        info = {'method': METHOD_LABEL[self.method], 'reference': ('U' if self.ref == 'u' else 'R') + ('KS' if self.hybrid else 'HF'), 'frozen': nfc,
                'nel': int(nact), 'nmo': int(nmo), 'E_ref_Eh': self.e_scf}
        self._obj = None
        if nact < 2 or nmo <= (nel + 1) // 2:
            # Tek değerlik elektronu (H atomu) ya da boş orbital yok: korelasyon enerjisi sıfır
            info['E_corr_Eh'] = 0.0
            self.corr = info
            self.e_total = self.e_scf + self.e_disp + self.e_cds
            return self.e_total, (self._hf_gradient() if need_grad else None)
        try:
            if self.hybrid or self.method in ('mp2', 'ri-mp2', 'scs-mp2'):
                e = self._mp2(mf, nfc, info)
            else:
                e = None if need_grad else self._fast_ccsd(mf, nfc, info)
                e = self._ccsd(mf, nfc, info, need_grad or bool(self.options.get('keep_integrals'))) if e is None else e
        except MemoryError as ex:
            raise QMError('E_MEM', detail=ex) from ex
        info['E_corr_Eh'] = float(e)
        self.corr = info
        self.e_total = self.e_scf + self.e_disp + self.e_cds + float(e)
        grad = None
        if need_grad:
            try:
                grad = self._gradient(mf)
            except MemoryError as ex:
                raise QMError('E_MEM', detail=ex) from ex
        return self.e_total, grad

    def _require_gradient(self):
        lab = METHOD_LABEL[self.method]
        if self.method not in CORR_GRADIENT:
            raise QMError('E_UNSUP', f'{lab} yalnız enerji verir; kuvvet ve iyileştirme sunulmaz',
                          hint='İyileştirme ve frekans için MP2 ya da DFT seçin, sonra bu yöntemle tek nokta hesaplayın')
        if self.solv:
            raise QMError('E_UNSUP', f'{lab} gradyanı çözücüde sunulmuyor',
                          hint='Geometriyi gaz fazında ya da DFT ile iyileştirin; çözücüde tek nokta hesaplayın')
        if self.field is not None:
            raise QMError('E_UNSUP', f'{lab} gradyanı dış elektrik alanında sunulmuyor')
        if self.points is not None:
            raise QMError('E_UNSUP', f'{lab} gradyanı dış nokta yüklerle sunulmuyor')
        if self.level['scf']['smearing'] > 0:
            raise QMError('E_UNSUP', f'{lab} Fermi bulanıklaştırmasıyla kullanılamaz', hint='Bulanıklaştırmayı kapatın')

    def _hf_gradient(self):
        g = self._base_scf().nuc_grad_method()
        g.verbose = 0
        return np.asarray(g.kernel()).reshape(-1, 3)

    def _mp2(self, mf, nfc, info):
        if self.level['scf']['smearing'] > 0:
            raise QMError('E_UNSUP', 'Korelasyonlu yöntemler Fermi bulanıklaştırmasıyla kullanılamaz', hint='Bulanıklaştırmayı kapatın')
        progress.emit('status', msg=f'{METHOD_LABEL[self.method]} korelasyon enerjisi hesaplanıyor')
        if self.method == 'mp2' and not self.level.get('df'):
            from pyscf import mp
            o = mp.MP2(mf, frozen=nfc or None)
            o.verbose = 3
            o.stdout = sys.stderr
            o.max_memory = self.ctx.mem_mb
            o.kernel()
            ss, os_ = float(o.e_corr_ss), float(o.e_corr_os)
            self._obj = o
        else:
            o = self._ri(mf, nfc)
            ss, os_ = _ri_components(o)
            self._obj = o
            info['ri'] = True
            info['auxbasis'] = o.aux_name
        info.update(E_ss_Eh=ss, E_os_Eh=os_, E_mp2_corr_Eh=ss + os_)
        if self.hybrid or self.method == 'scs-mp2':
            cos, css = self.hybrid[2] if self.hybrid else SCS
            info['scs'] = {'os': cos, 'ss': css}
            return cos * os_ + css * ss
        return ss + os_

    def _ri(self, mf, nfc):
        if self.ref == 'u':
            from pyscf.mp.dfump2_native import DFUMP2 as cls
        else:
            from pyscf.mp.dfmp2_native import DFRMP2 as cls
        from .. import auxset
        from ..fast.cc import auxiliary
        aux = auxiliary(self.level['basis'], self.mol.symbols)
        fit = aux[0] if aux else auxset.make(self.mol.symbols, self.basis, self.ecp, relativistic=True)
        o = cls(mf, frozen=nfc or None, auxbasis={**fit, **{'GHOST-' + s: b for s, b in fit.items()}} if self.ghosts else fit)
        o.aux_name = aux and aux[1]
        o.verbose = 3
        o.stdout = sys.stderr
        o.max_memory = self.ctx.mem_mb
        return o

    def _fast_ccsd(self, mf, nfc, info):
        """Kapalı kabuk enerjisi kendi çekirdeğimizle (fast.cc); kapsam dışıysa None.

        Referans enerjisi ve orbitaller tam integrallidir; yalnız korelasyon integralleri uydurulur. Genlikler sonradan
        gerekiyorsa (EOM, yoğunluk) kitaplığın yolu kullanılır."""
        from pyscf import df

        from ..fast import cc as fcc
        nmo = mf.mo_coeff.shape[-1]
        o = self.options
        if (self.level.get('exact') or self.ref == 'u' or np.ndim(mf.mo_occ) != 1 or self.level['scf']['smearing'] > 0 or o.get('keep_integrals') or o.get('corr_density')
                or self.level.get('rel') not in (None, '', 'none') or nmo - nfc < fcc.MIN_ACTIVE or (nfc == 0 and max(self.mol.numbers) > 2)):
            return None
        aux = fcc.auxiliary(self.level['basis'], self.mol.symbols)
        if aux is None:
            return None
        pmol, nocc = mf.mol, mf.mol.nelectron // 2
        with_df = df.DF(pmol, {**aux[0], **{'GHOST-' + s: b for s, b in aux[0].items()}})
        with_df.max_memory, with_df.verbose = 0.5 * self.ctx.mem_mb, 0
        nv = nmo - nocc
        if 8e-6 * pmol.nao_nr() ** 2 * 3 * pmol.nao_nr() > 0.5 * self.ctx.mem_mb or 4e-6 * (nocc * nv) ** 2 * 14 > 0.5 * self.ctx.mem_mb:
            return None
        progress.emit('status', msg='CCSD genlikleri hesaplanıyor')
        ints = fcc.Integrals(with_df, mf.mo_coeff[:, nfc:], mf.mo_energy[nfc:], nocc - nfc)
        with_df.reset()
        tight = self.level['scf']['conv'] in ('tight', 'verytight')
        o = fcc.RCCSD(ints, self.ctx.mem_mb, 1e-7, 5e-6 if tight else 1e-5,
                      callback=lambda k, e: progress.emit('status', msg=f'CCSD yinelemesi {k}: E_kor = {e:.6f} Eh'))
        e = o.kernel()
        if not o.converged:
            return None
        info.update(E_mp2_corr_Eh=float(o.emp2), E_ccsd_corr_Eh=float(e), integrals='df', auxbasis=aux[1])
        info['T1'], info['D1'] = _t1_diagnostics(o)
        if self.method == 'ccsd(t)':
            last = [0.0]

            def step(x):
                if x - last[0] >= 0.1:
                    last[0] = x
                    progress.emit('status', msg=f'Üçlü uyarılma düzeltmesi (T): %{100 * x:.0f}')
            progress.emit('status', msg='Üçlü uyarılma düzeltmesi (T) hesaplanıyor')
            info['E_t_Eh'] = fcc.triples(ints, o.t1, o.t2, self.ctx.mem_mb, step)
            e += info['E_t_Eh']
        return e

    def _ccsd(self, mf, nfc, info, need_amplitudes=True):
        from pyscf import cc
        if self.level['scf']['smearing'] > 0:
            raise QMError('E_UNSUP', 'Korelasyonlu yöntemler Fermi bulanıklaştırmasıyla kullanılamaz', hint='Bulanıklaştırmayı kapatın')
        progress.emit('status', msg='CCSD genlikleri hesaplanıyor')
        o = cc.CCSD(mf, frozen=nfc or None)
        o.verbose = 4
        o.stdout = sys.stderr
        o.max_memory = self.ctx.mem_mb
        tight = self.level['scf']['conv'] in ('tight', 'verytight')
        o.conv_tol = 1e-9 if tight else 1e-8                    # enerji 1e-7 Eh'ye çok önce iner; yoğunluk ve gradyan genlik ister
        o.conv_tol_normt = 1e-7 if tight else 1e-6 if need_amplitudes else 1e-5
        o.max_cycle = 100

        def cb(env):
            if 'eccsd' in env and 'istep' in env:
                progress.emit('status', msg=f"CCSD yinelemesi {int(env['istep']) + 1}: E_kor = {float(env['eccsd']):.6f} Eh")
        o.callback = cb
        eris = o.ao2mo()
        o.kernel(eris=eris)
        self._eris = eris if self.options.get('keep_integrals') else None
        if not o.converged:
            raise QMError('E_SCF', f'CCSD genlikleri {o.max_cycle} yinelemede yakınsamadı',
                          hint='Seviye kaydırma ya da daha iyi bir başlangıç geometrisi deneyin; çok başvurulu sistemlerde CASSCF kullanın')
        self._obj = o
        info['E_mp2_corr_Eh'] = float(o.emp2)
        info['E_ccsd_corr_Eh'] = float(o.e_corr)
        t1, d1 = _t1_diagnostics(o)
        info['T1'], info['D1'] = t1, d1
        e = float(o.e_corr)
        if self.method == 'ccsd(t)':
            progress.emit('status', msg='Üçlü uyarılma düzeltmesi (T) hesaplanıyor')
            et = float(o.ccsd_t(eris=eris))
            info['E_t_Eh'] = et
            e += et
        return e

    def _gradient(self, mf):
        o = self._obj
        progress.emit('status', msg=f'{METHOD_LABEL[self.method]} gradyanı hesaplanıyor')
        if self.method == 'mp2' and info_ri(self.corr):
            raise QMError('E_UNSUP', 'RI-MP2 gradyanı sunulmuyor', hint='RI kapalıyken MP2 gradyanı analitiktir')
        if self.method == 'ccsd(t)':
            if self.ref == 'u':
                from pyscf.grad import uccsd_t as gmod
            else:
                from pyscf.grad import ccsd_t as gmod
            g = gmod.Gradients(o)
        else:
            g = o.nuc_grad_method()
        g.verbose = 0
        return np.asarray(g.kernel()).reshape(-1, 3)

    # ---- korelasyonlu yoğunluk ----
    def correlated_dm(self):
        """(dm AO [toplam], ad) — MP2: gevşetilmiş yoğunluk; CCSD ve CCSD(T): CCSD yoğunluğu (Λ denklemleri)."""
        if self._rdm is not None:
            return self._rdm
        if self._obj is None or self.hybrid:
            return None
        mf = self._base_scf()
        if self.method in ('mp2', 'ri-mp2', 'scs-mp2'):
            o = self._obj if info_ri(self.corr) else self._ri(mf, self.corr['frozen'])
            if self.method == 'scs-mp2':
                o.ps, o.pt = SCS  # motorda ps karşıt, pt aynı spin çarpanıdır
            relaxed = not self.solv
            progress.emit('status', msg='Korelasyonlu yoğunluk hesaplanıyor')
            dm = np.asarray(o.make_rdm1(relaxed=relaxed, ao_repr=True))
            name = f"{METHOD_LABEL[self.method]} ({'gevşetilmiş' if relaxed else 'gevşetilmemiş'})"
        else:
            progress.emit('status', msg='Korelasyonlu yoğunluk hesaplanıyor')
            dm = np.asarray(self._obj.make_rdm1(ao_repr=True))
            name = 'CCSD'
        if dm.ndim == 3:
            dm = dm[0] + dm[1]
        self._rdm = (dm, name)
        return self._rdm

    def dipole_au(self):
        r = self.correlated_dm()
        if r is None:
            return super().dipole_au()
        mf = self.mf
        return np.asarray(mf.dip_moment(mf.mol, r[0], unit='AU', origin=(0.0, 0.0, 0.0), verbose=0), dtype=float)

    def properties(self):
        out = super().properties()
        info = dict(self.corr or {})
        en = out.setdefault('energy', {})
        en['scf_Eh'] = self.e_scf
        en['corr_Eh'] = info.get('E_corr_Eh')
        en['total_Eh'] = self.e_total
        warns = out.setdefault('warnings', [])
        want = self.options.get('corr_density')
        if want is None:
            want = self.method in ('mp2', 'ri-mp2', 'scs-mp2') and out.get('nbasis', 0) <= NAO_DENSITY
        info['population_density'] = 'DFT' if self.hybrid else 'HF'
        if want and self._obj is not None and not self.hybrid:
            try:
                dm, name = self.correlated_dm()
                from ..props import multipoles as mp
                mf = self.mf
                center = mp.charge_center(mf.mol)
                out['dipole_ref_D'] = out.get('dipole_D')
                out['dipole_D'] = [float(x) for x in mf.dip_moment(mf.mol, dm, unit='Debye', origin=center, verbose=0)]
                info['density'] = name
                info['natocc'] = _natural_occupations(dm, mf.get_ovlp())
            except MemoryError:
                raise
            except Exception as e:  # noqa: BLE001 — yoğunluk alınamazsa enerji yine geçerli
                warns.append({'code': 'W_PROP', 'msg': 'Korelasyonlu yoğunluk hesaplanamadı; dipol HF yoğunluğundan', 'detail': str(e)[:200]})
        t1 = info.get('T1')
        if t1 is not None and t1 > T1_WARN['u' if self.ref == 'u' else 'r']:
            lim = T1_WARN['u' if self.ref == 'u' else 'r']
            v, ref = f'{t1:.3f}'.replace('.', ','), f'{lim:.2f}'.replace('.', ',')
            warns.append({'code': 'W_T1', 'msg': f'T1 tanısı {v} (> {ref}): tek belirleyicili başlangıç yetersiz olabilir; CASSCF/NEVPT2 ile denetleyin'})
        out['correlation'] = info
        if not warns:
            out.pop('warnings', None)
        return out

    # ---- sunulmayanlar ----
    def analytic_hessian_reason(self):
        return 'Korelasyonlu yöntemlerde Hessian, analitik gradyanların sayısal türeviyle alınır'

    def hessian(self):
        return None

    def stability(self, *a, **k):
        raise QMError('E_UNSUP', 'Kararlılık analizi yalnız HF ve DFT ile yapılır', hint='HF ya da DFT yöntemi seçin')


def info_ri(info):
    return bool((info or {}).get('ri'))


def _ri_components(o):
    """RI-MP2'nin aynı ve karşıt spin bileşenleri (integraller bir kez hesaplanır)."""
    ps, pt = o.ps, o.pt
    try:
        o.ps, o.pt = 1.0, 0.0
        os_ = float(o.calculate_energy())
        o.ps, o.pt = 0.0, 1.0
        ss = float(o.calculate_energy())
    finally:
        o.ps, o.pt = ps, pt
    o.e_corr = ss + os_
    return ss, os_


def _t1_diagnostics(o):
    """T1 (Lee ve Taylor 1989) ve D1 (Janssen ve Nielsen 1998) tanıları; açık kabukta etkin T1."""
    t1 = o.t1
    if isinstance(t1, (tuple, list)):
        a, b = (np.asarray(x) for x in t1)
        n = a.shape[0] + b.shape[0]
        return (float(np.sqrt((np.vdot(a, a) + np.vdot(b, b)) / n)) if n else None), None
    t1 = np.asarray(t1)
    n = t1.shape[0]
    d1 = float(np.sqrt(np.linalg.eigvalsh(t1 @ t1.T)[-1])) if t1.size else None
    return float(np.linalg.norm(t1) / np.sqrt(2 * n)), d1


def _natural_occupations(dm, s):
    """Doğal orbital dolulukları (büyükten küçüğe)."""
    w, v = np.linalg.eigh(s)
    sh = (v * np.sqrt(np.maximum(w, 0))) @ v.T
    n = np.linalg.eigvalsh(sh @ dm @ sh)[::-1]
    return [round(float(x), 6) for x in n if x > 1e-4 or x < -1e-4][:200]
