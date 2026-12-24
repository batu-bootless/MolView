"""Çok başvurulu yöntemler: CASCI, CASSCF (durum ortalamalı) ve NEVPT2.

Başlangıç orbitalleri HF ya da DFT'den (veya önceki bir hesabın dalga işlevinden) gelir. Aktif uzay dört yoldan
seçilir: HOMO–LUMO penceresi, orbital listesi, atomik değerlik orbitallerine izdüşüm (AVAS: Sayfutyarova ve ark.,
J. Chem. Theory Comput. 13, 4063 (2017)) ve düzlemsel moleküllerde π orbitalleri; U referansta doğal orbitaller
(UNO). Sonuç orbitalleri doğal orbitallerdir; CI katsayıları da bu tabanda verilir.

NEVPT2: Angeli ve ark., J. Chem. Phys. 114, 10252 (2001); güçlü daraltılmış biçim, bütün elektronlar ilişkilidir.
"""
import math
import re
import sys

import numpy as np

from .. import progress
from ..errors import QMError
from ..fast import cas as fast_cas
from .pyscf_eng import PySCFEngine

EH_EV = 27.211386245988
MAX_ACTIVE = 16
MAX_STATES = 20
TIED = 1e-4        # bundan az ayrılan doğal doluluklar eşit sayılır
CI_TOL = 0.05
AVAS_THRESHOLD = 0.2
LABEL_RE = re.compile(r'^(?:(\d{1,4})\s+)?([A-Z][a-z]?)\s+([1-7])([spdf])([xyz0-9^+\-]{0,8})$')


def determinants(ncas, na, nb):
    return math.comb(ncas, na) * math.comb(ncas, nb)


def spin_states(ncas, nel, spin):
    """Toplam spini S = spin/2 olan durumların sayısı (Weyl formülü): istenebilecek en çok kök."""
    a, b = (nel - spin) // 2, (nel + spin) // 2
    if a < 0 or b > ncas:
        return 0
    return (spin + 1) * math.comb(ncas + 1, a) * math.comb(ncas + 1, b + 1) // (ncas + 1)


class CasEngine(PySCFEngine):
    """energy_gradient(...) seçilen durumun CASSCF (ya da NEVPT2) enerjisini verir; gradyan CASSCF'indir."""
    name = 'pyscf-cas'

    def __init__(self, ctx, level, mol, solvent=None, options=None):
        ref = level.get('ref', 'auto')
        if ref == 'auto':
            level = dict(level, ref='r' if mol.spin == 0 else 'ro')
        super().__init__(ctx, level, mol, solvent, options)
        o = self.options
        self.kind = str(o.get('kind') or 'casscf')
        if self.kind not in ('casscf', 'casci'):
            raise QMError('E_INPUT', f'Bilinmeyen çok başvurulu yöntem: {self.kind}')
        self.select = str(o.get('select') or 'window')
        if self.select not in ('window', 'list', 'avas', 'pi', 'uno'):
            raise QMError('E_INPUT', f'Bilinmeyen aktif uzay seçimi: {self.select}')
        if self.select == 'uno' and self.ref != 'u':
            raise QMError('E_INPUT', 'Doğal orbitallerden (UNO) seçim U referans gerektirir', hint='Referansı U yapın')
        self.nstates = _int(o.get('nstates'), 1, 1, MAX_STATES, 'Durum sayısı')
        self.root = _int(o.get('root'), 1, 1, self.nstates, 'İzlenecek durum') - 1
        w = o.get('weights') or []
        if w:
            w = [float(x) for x in w]
            if len(w) != self.nstates or min(w) < 0 or sum(w) <= 0:
                raise QMError('E_INPUT', 'Durum ağırlıkları durum sayısı kadar ve negatif olmayan sayılar olmalı')
            w = [x / sum(w) for x in w]
        else:
            w = [1.0 / self.nstates] * self.nstates
        self.weights = w
        self.nevpt2 = bool(o.get('nevpt2'))
        self.maxcycle = _int(o.get('cas_maxcycle'), 100, 1, 500, 'En çok makro yineleme')
        self.ncas = self.nelecas = None
        self.cas = None
        self._mo = self._mo_mol = None
        self._start = None
        self._read_start(o.get('start'))

    # ---- önceki hesabın orbitalleri ----
    def _read_start(self, name):
        if not name:
            return
        import os
        from ..props.cubes import Wavefunction
        p = self.ctx.path(str(name))
        if not os.path.isfile(p):
            raise QMError('E_INPUT', 'Başlangıç orbitallerinin dosyası bulunamadı', hint='Önceki hesabı yeniden çalıştırın')
        w = Wavefunction.from_chk(p)
        if w.unrestricted:
            raise QMError('E_INPUT', 'Başlangıç orbitalleri U referanstan; aktif uzay listesi R ya da RO referans gerektirir',
                          hint='Kısıtlı (R/RO) referansla bir tek nokta hesabı yapın ya da UNO seçimini kullanın')
        if [w.mol.atom_pure_symbol(i) for i in range(w.mol.natm)] != list(self.mol.symbols):
            raise QMError('E_INPUT', 'Başlangıç orbitalleri başka bir moleküle ait')
        self._start = w

    # ---- aktif uzay ----
    def _reference(self, mf):
        """(mo, occ, energy) kısıtlı başlangıç orbitalleri; U referansta doğal orbitaller."""
        if self.ref != 'u':
            return np.asarray(mf.mo_coeff), np.asarray(mf.mo_occ), np.asarray(mf.mo_energy)
        s = mf.get_ovlp()
        dm = mf.make_rdm1()
        dm = dm[0] + dm[1]
        w, v = np.linalg.eigh(s)
        keep = w > 1e-9
        x = v[:, keep] / np.sqrt(w[keep])
        sx = s @ x
        n, u = np.linalg.eigh(sx.T @ dm @ sx)
        order = np.argsort(-n)
        c = x @ u[:, order]
        f = np.asarray(mf.get_fock())
        f = 0.5 * (f[0] + f[1])
        return c, n[order], np.einsum('pi,pq,qi->i', c, f, c)

    def _active(self, mf):
        """Aktif uzay → (ncas, (na, nb), sıralı başlangıç orbitalleri, seçim açıklaması)."""
        pmol = mf.mol
        mo, occ, ene = self._reference(mf)
        nelec = pmol.nelectron
        spin = pmol.spin
        o = self.options
        picked = None
        if self._start is not None and self.select in ('window', 'list'):
            mo, occ, ene = self._start_orbitals(pmol, mo, occ, ene)
        if self.select in ('avas', 'pi'):
            ncas, nel, mo, picked = self._project(mf, mo, occ, ene)
        elif self.select == 'uno':
            lo, hi = 0.02, 1.98
            idx = [i for i, n in enumerate(occ) if lo < n < hi]
            if not idx:
                raise QMError('E_INPUT', 'Doğal orbital doluluklarında kesirli değer yok (0,02–1,98); aktif uzay boş',
                              hint='Kırık simetrili ya da açık kabuklu bir U çözümü gerekir')
            ncas = len(idx)
            nel = nelec - 2 * sum(1 for i, n in enumerate(occ) if n >= hi)
            mo = _reorder(mo, idx, (nelec - nel) // 2)
            picked = [int(i) + 1 for i in idx]
        elif self.select == 'list':
            idx = sorted({_int(x, None, 1, mo.shape[1], 'Orbital numarası') - 1 for x in (o.get('orbitals') or [])})
            if not idx:
                raise QMError('E_INPUT', 'Aktif orbital seçilmedi')
            ncas = len(idx)
            nel = o.get('nelecas')
            nel = int(round(sum(occ[i] for i in idx))) if nel in (None, '') else _int(nel, None, 1, 2 * ncas, 'Aktif elektron sayısı')
            if (nelec - nel) % 2:
                raise QMError('E_INPUT', f'{nelec} elektronlu sistemde {nel} aktif elektron olamaz: kalan elektronlar çift olmalı')
            mo = _reorder(mo, idx, (nelec - nel) // 2)
            picked = [i + 1 for i in idx]
        else:
            ncas = _int(o.get('ncas'), None, 1, MAX_ACTIVE, 'Aktif orbital sayısı')
            nel = _int(o.get('nelecas'), None, 1, 2 * ncas, 'Aktif elektron sayısı')
            if (nelec - nel) % 2:
                raise QMError('E_INPUT', f'{nelec} elektronlu sistemde {nel} aktif elektron olamaz: kalan elektronlar çift olmalı')
            nc = (nelec - nel) // 2
            picked = list(range(nc + 1, nc + ncas + 1))
        self._check_space(pmol, mo, ncas, nel, spin)
        na = (nel + spin) // 2
        return ncas, (na, nel - na), mo, picked

    def _check_space(self, pmol, mo, ncas, nel, spin):
        nc2 = pmol.nelectron - nel
        if ncas > MAX_ACTIVE:
            raise QMError('E_INPUT', f'Aktif uzay en çok {MAX_ACTIVE} orbital olabilir ({ncas} seçildi)', hint='Daha az orbital seçin ya da eşiği yükseltin')
        if nel < spin or nel > 2 * ncas - spin or nc2 < 0:
            raise QMError('E_INPUT', f'{ncas} orbitalde {nel} elektron ve {spin + 1} çokluğu bağdaşmıyor')
        if nel == 2 * ncas:
            raise QMError('E_INPUT', 'Aktif uzayda boş orbital yok', hint='En az bir boş orbital ekleyin')
        if nc2 // 2 + ncas > mo.shape[1]:
            raise QMError('E_INPUT', 'Temel set bu aktif uzay için küçük')
        nd = determinants(ncas, (nel + spin) // 2, nel - (nel + spin) // 2)
        need = nd * 8 * (6 + 2 * self.nstates) / 1e6
        if need > self.ctx.mem_mb:
            raise QMError('E_MEM', f'({nel},{ncas}) aktif uzayında {nd} determinant var; yaklaşık {need / 1000:.1f} GB bellek gerekir'.replace('.', ','),
                          hint='Aktif uzayı küçültün ya da Ayarlar › Hesap motorları\'nda belleği artırın')
        ns = spin_states(ncas, nel, spin)
        if self.nstates > ns:
            raise QMError('E_INPUT', f'Bu aktif uzayda {spin + 1} çokluğunda en çok {ns} durum var')

    def _start_orbitals(self, pmol, mo, occ, ene):
        w = self._start
        same = w.mol.nao_nr() == pmol.nao_nr() and w.mol.ao_labels() == pmol.ao_labels()
        if not same:
            raise QMError('E_INPUT', 'Başlangıç orbitalleri başka bir temel sette', hint='Aynı temel setle hesaplayın')
        c = np.asarray(w.mo_coeff)
        return _orthonormal(c, pmol.intor_symmetric('int1e_ovlp')), np.asarray(w.mo_occ), np.asarray(w.mo_energy)

    def _project(self, mf, mo, occ, ene):
        """AVAS: dolu ve boş orbitaller, hedef atomik orbital uzayına izdüşümlerine göre döndürülüp ayrılır."""
        import scipy.linalg
        from pyscf import gto
        pmol = mf.mol
        ref = gto.Mole()
        ref.atom = [[pmol.atom_pure_symbol(i), tuple(pmol.atom_coord(i))] for i in range(pmol.natm)]
        ref.unit, ref.basis, ref.verbose, ref.spin, ref.charge = 'Bohr', 'minao', 0, None, 0
        try:
            ref.build(parse_arg=False)
        except Exception as e:  # noqa: BLE001
            raise QMError('E_UNSUP', 'Bu elementler için başvuru atomik orbitalleri yok', detail=e) from e
        labels = ref.ao_labels(fmt=False)
        if self.select == 'pi':
            t = _pi_columns(ref, labels)
        else:
            want = [str(x).strip() for x in (self.options.get('avas') or []) if str(x).strip()]
            t = _label_columns(labels, want)
        thr = float(self.options.get('avas_threshold') or AVAS_THRESHOLD)
        if not 0.01 <= thr <= 0.95:
            raise QMError('E_INPUT', 'İzdüşüm eşiği 0,01–0,95 aralığında olmalı')
        s2 = t.T @ ref.intor_symmetric('int1e_ovlp') @ t
        s21 = t.T @ gto.intor_cross('int1e_ovlp', ref, pmol) @ mo
        sa = s21.T @ scipy.linalg.solve(s2, s21, assume_a='pos')
        docc = [i for i, n in enumerate(occ) if n > 1.5]
        socc = [i for i, n in enumerate(occ) if 0.5 <= n <= 1.5]
        virt = [i for i, n in enumerate(occ) if n < 0.5]

        def split(idx):
            if not idx:
                return np.zeros((mo.shape[0], 0)), np.zeros((mo.shape[0], 0))
            w, u = np.linalg.eigh(sa[np.ix_(idx, idx)])
            c = mo[:, idx] @ u
            inn = w >= thr
            e = np.asarray(ene)[idx]
            return self._canonical(c[:, inn], u[:, inn], e), self._canonical(c[:, ~inn], u[:, ~inn], e)
        occ_in, occ_out = split(docc)
        vir_in, vir_out = split(virt)
        s_in = mo[:, socc]
        ncas = occ_in.shape[1] + len(socc) + vir_in.shape[1]
        nel = 2 * occ_in.shape[1] + len(socc)
        if ncas == 0 or nel == 0 or vir_in.shape[1] + len(socc) == 0:
            raise QMError('E_INPUT', 'İzdüşüm aktif uzay oluşturmadı', hint='Eşiği düşürün ya da başka orbital etiketleri seçin')
        return ncas, nel, np.hstack([occ_out, occ_in, s_in, vir_in, vir_out]), None

    @staticmethod
    def _canonical(c, u, e):
        """Alt uzay içinde Fock köşegen olacak biçimde sıralar."""
        if c.shape[1] == 0:
            return c
        w, v = np.linalg.eigh((u.T * e) @ u)
        return c @ v

    # ---- hesap ----
    def energy_gradient(self, coords, need_grad=True):
        from pyscf import mcscf
        if self.level['scf']['smearing'] > 0:
            raise QMError('E_UNSUP', 'Çok başvurulu yöntemler Fermi bulanıklaştırmasıyla kullanılamaz', hint='Bulanıklaştırmayı kapatın')
        if need_grad:
            self._require_gradient()
        super().energy_gradient(coords, need_grad=False)
        mf = self._base_mf()
        pmol = mf.mol
        first = self._mo is None
        if first:
            self.ncas, self.nelecas, mo, self.picked = self._active(mf)
        ncore = (pmol.nelectron - sum(self.nelecas)) // 2
        self.ncore = ncore
        base = self._restricted(mf)
        progress.emit('status', msg=f"{self.label()} hesaplanıyor")
        spin = pmol.spin
        ss = spin / 2 * (spin / 2 + 1)
        cls = mcscf.CASSCF if self.kind == 'casscf' else mcscf.CASCI
        mc = cls(base, self.ncas, self.nelecas)
        self._setup(mc, ss)
        if not first:
            mo = mcscf.project_init_guess(mc, self._mo, prev_mol=self._mo_mol) if self.kind == 'casscf' else self._mo_for_casci(mf)
        if self.kind == 'casscf':
            mc.max_cycle_macro = self.maxcycle
            mc.conv_tol = 1e-9 if self.level['scf']['conv'] in ('tight', 'verytight') or need_grad or self.nevpt2 else 1e-8
            if self.nevpt2:  # tedirgeme düzeltmesi orbitallere birinci dereceden bağlıdır
                mc.conv_tol_grad = 1e-5
            if self.nstates > 1:
                mc = mcscf.state_average_(mc, self.weights)
                self._setup(mc, ss)

            def cb(env):
                e = env.get('e_tot')
                if 'imacro' in env and e is not None:
                    progress.emit('status', msg=f"CASSCF makro yineleme {int(env['imacro'])}: E = {float(np.mean(e)):.6f} Eh")
            mc.callback = cb
            fast_cas.speed_up(mc, self.ctx.mem_mb)
        try:
            mc.kernel(mo)
        except MemoryError as e:
            raise QMError('E_MEM', detail=e) from e
        conv = bool(np.all(mc.converged))
        if not conv and self.kind == 'casscf':
            raise QMError('E_SCF', f'CASSCF {self.maxcycle} makro yinelemede yakınsamadı',
                          hint='Aktif uzayı gözden geçirin; önce küçük temel setle yakınsatıp orbitalleri başlangıç olarak kullanın')
        self.mc = mc
        self._mo, self._mo_mol = np.asarray(mc.mo_coeff), pmol
        self._finish(mc, base, ss)
        st = self.cas['states'][self.root]
        self.e_total = float(st['E_Eh'])
        grad = None
        if need_grad:
            g = mc.nuc_grad_method()
            g.verbose = 0
            grad = np.asarray(g.kernel(state=self.root) if self.nstates > 1 else g.kernel()).reshape(-1, 3)
        return self.e_total, grad

    def _require_gradient(self):
        if self.kind != 'casscf':
            raise QMError('E_UNSUP', 'Geometri iyileştirme yalnız CASSCF ile yapılır', hint='CASCI yerine CASSCF seçin')
        if self.solv or self.field is not None:
            raise QMError('E_UNSUP', 'CASSCF gradyanı çözücüde ve dış alanda sunulmuyor', hint='İyileştirmeyi gaz fazında yapın')
        if self.level.get('rel') == 'x2c' and self.nstates > 1:
            raise QMError('E_UNSUP', 'Durum ortalamalı CASSCF gradyanı X2C ile sunulmuyor')

    def _setup(self, mc, ss):
        mc.stdout = sys.stderr
        mc.verbose = 4
        mc.max_memory = self.ctx.mem_mb
        mc.fcisolver.max_memory = self.ctx.mem_mb
        mc.fcisolver.conv_tol = 1e-10
        mc.fcisolver.max_cycle = 200
        if self.kind == 'casci':
            mc.fcisolver.nroots = self.nstates
        if sum(self.nelecas) > 1:
            mc.fix_spin_(shift=self._spin_shift(), ss=ss)

    def _spin_shift(self):
        """Başka spinli durumların ceza terimi (Eh): çok durumda, istenen en yüksek kökün üstüne itecek kadar büyük olmalı."""
        return 0.2 if self.nstates == 1 else 2.0

    def _mo_for_casci(self, mf):
        raise QMError('E_UNSUP', 'CASCI yalnız tek geometride hesaplanır')

    def _restricted(self, mf):
        """CASSCF'in integralleri için kısıtlı HF nesnesi (aynı yoğunluk uydurma, X2C, çözücü ve alan ayarıyla)."""
        saved_ref, saved_level = self.ref, self.level
        try:
            self.ref = 'r' if mf.mol.spin == 0 else 'ro'
            self.level = dict(self.level, method='hf', scf=dict(self.level['scf'], soscf=False))
            solv, self.solv = self.solv, None
            base = self._mf(mf.mol)
        finally:
            self.ref, self.level = saved_ref, saved_level
            self.solv = solv
        base.callback = None
        base.chkfile = None
        mo, occ, ene = self._reference(mf)
        n = mf.mol.nelectron
        base.mo_coeff, base.mo_energy = mo, ene
        base.mo_occ = np.array([2.0 if i < (n - mf.mol.spin) // 2 else 1.0 if i < (n + mf.mol.spin) // 2 else 0.0 for i in range(mo.shape[1])])
        base.e_tot, base.converged = self.e_scf, True
        return base

    def _finish(self, mc, base, ss):
        """Doğal orbital tabanında son CASCI: durum enerjileri, CI katsayıları, doluluklar, geçiş momentleri, NEVPT2."""
        from pyscf import mcscf
        from pyscf.fci import addons as fci_addons
        from pyscf.fci import spin_op
        ncore, ncas, nel = self.ncore, self.ncas, self.nelecas
        cis = mc.ci if self.nstates > 1 else [mc.ci]
        w = self.weights
        dm1 = sum(wi * np.asarray(_solver(mc).make_rdm1(c, ncas, nel)) for wi, c in zip(w, cis))
        n, u = np.linalg.eigh(dm1)
        order = np.argsort(-n)
        u, no = u[:, order], n[order]
        if np.any(np.diff(-no) < TIED):                     # eşit doluluklarda (durum ortalaması) sıra ve yön orbital enerjisinden
            f = np.asarray(mc.get_fock(ci=cis[0], casdm1=dm1))
            ca = np.asarray(mc.mo_coeff)[:, ncore:ncore + ncas] @ u
            f = ca.T @ f @ ca
            i = 0
            while i < ncas:
                j = i + 1
                while j < ncas and no[j - 1] - no[j] < TIED:
                    j += 1
                u[:, i:j] = u[:, i:j] @ np.linalg.eigh(f[i:j, i:j])[1]
                i = j
        for k in range(u.shape[1]):  # işaret: en büyük katsayı pozitif
            if u[np.argmax(np.abs(u[:, k])), k] < 0:
                u[:, k] *= -1
        mo = np.array(mc.mo_coeff)
        act = slice(ncore, ncore + ncas)
        mo[:, act] = mo[:, act] @ u
        mc2 = mcscf.CASCI(base, ncas, nel)
        mc2.stdout, mc2.verbose, mc2.max_memory = sys.stderr, 3, self.ctx.mem_mb
        mc2.fcisolver.nroots = self.nstates
        mc2.fcisolver.conv_tol = 1e-11
        mc2.fcisolver.max_cycle = 300
        if sum(nel) > 1:
            mc2.fix_spin_(shift=self._spin_shift(), ss=ss)
        mc2.canonicalization = False
        ci0 = None
        mc2.kernel(mo, ci0)
        es = np.atleast_1d(mc2.e_tot)
        ci = mc2.ci if self.nstates > 1 else [mc2.ci]
        natocc = [float(x) for x in n[order]]
        states = []
        occs = []
        for k in range(self.nstates):
            c = np.asarray(ci[k])
            d = np.asarray(_solver(mc2).make_rdm1(c, ncas, nel))
            s2 = float(spin_op.spin_square(c, ncas, nel)[0]) if sum(nel) > 1 else 0.75
            conf = [[_occ_string(ncas, a, b), round(float(x), 5)] for x, a, b in fci_addons.large_ci(c, ncas, nel, tol=CI_TOL, return_strs=False)]
            conf.sort(key=lambda q: -abs(q[1]))
            if abs(s2 - ss) > 1e-3 and sum(nel) > 1:
                raise QMError('E_SCF', f'İstenen spinde {self.nstates} durum ayrıştırılamadı (⟨S²⟩ = {s2:.3f})', hint='Durum sayısını azaltın')
            states.append({'E_Eh': float(es[k]), 'dE_eV': float((es[k] - es[0]) * EH_EV), 'S2': round(s2, 6), 'weight': w[k],
                           'ci': conf[:12], 'occ': [round(float(x), 5) for x in np.diag(d)]})
            occs.append(d)
        self._mc2, self._mo_nat = mc2, mo
        self._transition(mc2, mo, ci, states)
        self._dm_act = occs
        self.cas = {'kind': self.kind, 'ncas': ncas, 'nelecas': int(sum(nel)), 'nelec_ab': [int(x) for x in nel], 'ncore': ncore,
                    'select': self.select, 'picked': self.picked, 'natocc': [round(x, 6) for x in natocc], 'states': states,
                    'root': self.root + 1, 'determinants': determinants(ncas, *nel), 'E_ref_Eh': self.e_scf,
                    'cycles': None, 'state_average': self.nstates > 1 and self.kind == 'casscf'}
        self._mo_occ = np.zeros(mo.shape[1])
        self._mo_occ[:ncore] = 2
        self._mo_occ[act] = natocc
        f = np.asarray(mc2.get_fock(mo_coeff=mo, ci=ci[0], casdm1=dm_rot(dm1, u)))
        self._mo_ene = np.einsum('pi,pq,qi->i', mo, f, mo)

    def _transition(self, mc2, mo, ci, states):
        """Taban durumdan geçiş dipolleri ve osilatör şiddetleri (uzunluk ayarı)."""
        if len(states) < 2:
            return
        pmol = mc2.mol
        c = mo[:, self.ncore:self.ncore + self.ncas]
        with pmol.with_common_orig((0.0, 0.0, 0.0)):
            r = np.einsum('pi,xpq,qj->xij', c, pmol.intor_symmetric('int1e_r', comp=3), c, optimize=True)
        for k in range(1, len(states)):
            t = np.asarray(_solver(mc2).trans_rdm1(ci[0], ci[k], self.ncas, self.nelecas))
            mu = np.einsum('xij,ij->x', r, t)
            de = states[k]['E_Eh'] - states[0]['E_Eh']
            states[k]['mu_au'] = [round(float(x), 6) for x in mu]
            states[k]['f'] = float(2.0 / 3.0 * max(de, 0.0) * (mu @ mu))

    def add_nevpt2(self):
        """Her durum için NEVPT2 düzeltmesi (tek tek; öteki durumlar arasında karışım yok)."""
        from pyscf import mrpt
        st = self.cas['states']
        for k, s in enumerate(st):
            progress.emit('status', msg=f'NEVPT2 düzeltmesi hesaplanıyor: durum {k + 1}/{len(st)}')
            pt = mrpt.NEVPT(self._mc2, root=k)
            pt.verbose, pt.stdout, pt.max_memory = 3, sys.stderr, self.ctx.mem_mb
            try:
                s['E_nevpt2_corr_Eh'] = float(pt.kernel())
            except MemoryError as e:
                raise QMError('E_MEM', detail=e) from e
            s['E_nevpt2_Eh'] = s['E_Eh'] + s['E_nevpt2_corr_Eh']
        for s in st:
            s['dE_nevpt2_eV'] = (s['E_nevpt2_Eh'] - st[0]['E_nevpt2_Eh']) * EH_EV
            if s.get('mu_au'):
                s['f_nevpt2'] = float(2.0 / 3.0 * max(s['E_nevpt2_Eh'] - st[0]['E_nevpt2_Eh'], 0.0) * sum(x * x for x in s['mu_au']))

    def label(self):
        n = f'({sum(self.nelecas)},{self.ncas})' if self.ncas else ''
        sa = f'SA{self.nstates}-' if self.nstates > 1 and self.kind == 'casscf' else ''
        return f"{sa}{'CASSCF' if self.kind == 'casscf' else 'CASCI'}{n}"

    # ---- sonuç ----
    def _state_dm(self, k):
        d = self._dm_act[k]
        c = self._mo_nat
        a = c[:, self.ncore:self.ncore + self.ncas]
        core = c[:, :self.ncore]
        return 2.0 * core @ core.T + a @ d @ a.T

    def dipole_au(self):
        if self.cas is None:
            return None
        mf = self.mf
        return np.asarray(mf.dip_moment(mf.mol, self._state_dm(self.root), unit='AU', origin=(0.0, 0.0, 0.0), verbose=0), dtype=float)

    def properties(self):
        from types import SimpleNamespace
        from ..props import multipoles as mp
        from ..props import population as pop
        mf = self._base_mf()
        pmol = mf.mol
        s = mf.get_ovlp()
        center = mp.charge_center(pmol)
        for k, st in enumerate(self.cas['states']):
            mu = mf.dip_moment(pmol, self._state_dm(k), unit='Debye', origin=center, verbose=0)
            st['dipole_D'] = [float(x) for x in mu]
        dm = self._state_dm(self.root)
        q, _ = pop.mulliken(pmol, s, dm / 2, dm / 2)
        ql, _ = pop.lowdin(pmol, s, dm / 2, dm / 2)
        ncore, ncas = self.ncore, self.ncas
        fake = SimpleNamespace(mol=pmol, mo_coeff=self._mo_nat, mo_occ=self._mo_occ)
        ch = pop.orbital_character(fake, s, window=max(10, ncas))
        homo = ncore + (sum(self.nelecas) + 1) // 2 - 1
        e, occ = self._mo_ene, self._mo_occ
        out = {
            'energy': {'total_Eh': self.e_total, 'scf_Eh': self.e_scf},
            'nbasis': int(pmol.nao_nr()), 'nelectron': int(pmol.nelectron), 'reference': {'r': 'R', 'u': 'U', 'ro': 'RO'}[self.ref],
            'orbitals': {'spin': 'restricted', 'eps_Eh': e.tolist(), 'occ': occ.tolist(), 'homo': homo, 'lumo': homo + 1 if homo + 1 < len(occ) else None,
                         'natural': True, 'active': [ncore, ncore + ncas], 'character': ch},
            'dipole_D': self.cas['states'][self.root]['dipole_D'], 'dipole_origin': 'nuclear_charge_center',
            'charges': {'mulliken': [float(x) for x in q], 'lowdin': [float(x) for x in ql]},
        }
        return out

    def wavefunction(self):
        from ..props.cubes import Wavefunction
        return Wavefunction(self.mf.mol, self._mo_nat, self._mo_occ, self._mo_ene) if self.cas else None

    def write_molden(self, name='orbitals.molden'):
        from pyscf.tools import molden
        try:
            molden.from_mo(self.mf.mol, self.ctx.path(name), self._mo_nat, occ=self._mo_occ, ene=self._mo_ene)
        except Exception as e:  # noqa: BLE001
            progress.emit('warn', code='W_MOLDEN', msg='Orbital dosyası yazılamadı', detail=str(e)[:200])
            return None
        return name

    def analytic_hessian_reason(self):
        return 'CASSCF düzeyinde Hessian, analitik gradyanların sayısal türeviyle alınır'

    def hessian(self):
        return None


def dm_rot(dm, u):
    return u.T @ dm @ u


def _solver(mc):
    """Durum ortalamalı çözücünün tek durumlu işlevlerine erişim (rdm, geçiş yoğunluğu)."""
    from pyscf.fci import direct_spin1
    return direct_spin1.FCISolver(mc.mol)


def _int(v, default, lo, hi, name):
    try:
        x = int(default if v in (None, '') else v)
    except (TypeError, ValueError) as e:
        raise QMError('E_INPUT', f'{name} geçersiz') from e
    if (lo is not None and x < lo) or (hi is not None and x > hi):
        raise QMError('E_INPUT', f'{name} {lo}–{hi} aralığında olmalı')
    return x


def _reorder(mo, idx, ncore):
    """Seçilen orbitalleri çekirdek bloğunun ardına alır; kalanlar enerji sırasını korur."""
    s = set(idx)
    rest = [i for i in range(mo.shape[1]) if i not in s]
    return mo[:, rest[:ncore] + list(idx) + rest[ncore:]]


def _orthonormal(c, s):
    w, v = np.linalg.eigh(c.T @ s @ c)
    return c @ (v / np.sqrt(w)) @ v.T


def _occ_string(ncas, a, b):
    a, b = set(int(i) for i in a), set(int(i) for i in b)
    return ''.join('2' if i in a and i in b else 'u' if i in a else 'd' if i in b else '0' for i in range(ncas))


def _label_columns(labels, want):
    """'Fe 3d', 'C 2pz', '1 N 2p' (atom numarası 1'den) etiketlerine uyan başvuru orbitallerinin seçme matrisi."""
    if not want:
        raise QMError('E_INPUT', 'İzdüşüm için atomik orbital etiketi yazın (ör. Fe 3d)')
    cols = []
    for w in want:
        m = LABEL_RE.match(w)
        if not m:
            raise QMError('E_INPUT', f'Orbital etiketi anlaşılamadı: {w}', hint='Örnekler: "Fe 3d", "N 2p", "3 O 2pz" (3. atom)')
        at, el, n, l, comp = m.groups()
        hit = [i for i, (ia, sym, nl, c) in enumerate(labels)
               if sym == el and nl == f'{n}{l}' and (not comp or c == comp) and (at is None or ia == int(at) - 1)]
        if not hit:
            raise QMError('E_INPUT', f'"{w}" etiketine uyan atomik orbital yok')
        cols += hit
    cols = sorted(set(cols))
    t = np.zeros((len(labels), len(cols)))
    t[cols, range(len(cols))] = 1
    return t


def _pi_columns(ref, labels):
    """Düzlemsel iskelette her ağır atomun düzleme dik p orbitali."""
    sym = [ref.atom_pure_symbol(i) for i in range(ref.natm)]
    x = ref.atom_coords()
    heavy = [i for i, s in enumerate(sym) if s not in ('H', 'He')]
    if len(heavy) < 2:
        raise QMError('E_INPUT', 'π orbitali seçimi en az iki ağır atom gerektirir')
    pts = x if len(x) >= 3 else x[heavy]
    d = pts - pts.mean(0)
    _, sv, vt = np.linalg.svd(d)
    if len(sv) < 3 or sv[1] < 1e-3:
        raise QMError('E_INPUT', 'Doğrusal yapıda π düzlemi tanımsız', hint='Etiketle seçin (ör. "N 2p")')
    if abs(d @ vt[2]).max() > 0.3:
        raise QMError('E_INPUT', 'π orbitali seçimi düzlemsel moleküller içindir', hint='Etiketle ya da orbital listesiyle seçin')
    nrm = vt[2]
    cols = []
    for a in heavy:
        shells = {}
        for i, (ia, _, nl, c) in enumerate(labels):
            if ia == a and nl.endswith('p') and c in ('x', 'y', 'z'):
                shells.setdefault(nl, {})[c] = i
        if not shells:
            continue
        nl = max(shells, key=lambda q: int(q[:-1]))  # değerlik p kabuğu
        v = np.zeros(len(labels))
        for k, c in enumerate('xyz'):
            v[shells[nl][c]] = nrm[k]
        cols.append(v)
    if not cols:
        raise QMError('E_INPUT', 'π sisteminde p orbitali bulunamadı')
    return np.array(cols).T
