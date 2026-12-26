"""Hartree–Fock ve DFT motoru.

Her geometride molekül yeniden kurulur, SCF bir önceki yoğunluktan başlar (iyileştirmede hız),
dispersiyon ayrı hesaplanıp eklenir. SCF yakınsamazsa bir kez seviye kaydırma + ikinci derece
SCF ile yeniden denenir; yine olmazsa E_SCF.
"""
import os
import sys

import numpy as np

from .. import basis as basis_mod
from .. import disp as disp_mod
from .. import linfix, progress, xcfix
from ..errors import QMError
from ..level import SCF_CONV, functional, scf_xc, xc_name
from ..props import ptchg
from .base import Engine

EH_EV = 27.211386245988  # CODATA 2018
K_EH = 3.166811563e-6     # Boltzmann, Eh/K

FIELD_GRAD = 1e-7            # alana göre ikinci fark gradyanın son basamaklarını ister


class PySCFEngine(Engine):
    name = 'pyscf'
    solvent_family = 'ab_initio'

    def __init__(self, ctx, level, mol, solvent=None, options=None):
        super().__init__(ctx, level, mol, solvent, options)
        xcfix.install()
        linfix.install()
        self.basis, self.ecp = basis_mod.resolve(mol.symbols, level['basis'], level.get('ecp'), level.get('basis_text'))
        if level.get('rel') == 'x2c' and self.ecp:
            raise QMError('E_INPUT', 'Göreli X2C Hamiltonyeni çekirdek potansiyeliyle (ECP) birlikte kullanılamaz',
                          hint='Tüm elektronlu bir temel set (ör. x2c-SVPall, x2c-TZVPall) seçin')
        ghosts = self.options.get('ghosts') or ()
        self.ghosts = frozenset(int(i) for i in ghosts)  # yalnız temel fonksiyonu olan (çekirdeksiz) atomlar
        ref = level.get('ref', 'auto')
        if ref == 'auto':
            ref = 'r' if mol.spin == 0 else 'u'
        if ref == 'r' and mol.spin != 0:
            raise QMError('E_MULT', 'Kısıtlı (R) referans yalnızca kapalı kabukta kullanılır',
                          hint='Açık kabuk için U ya da RO referans seçin')
        self.ref = ref
        self.mf = None
        self._dm = self._dm_own = self._donor = None
        self._done = None           # son biten SCF'nin koşulları: aynı geometri yeniden istenirse SCF tekrarlanmaz
        self._iter0 = 0
        self.follow = 0             # > 1: düzgün yörüngede (dinamik) ilk yoğunluk bu kadar önceki adımdan öngörülür
        self._past = []
        self._ncalc = 0
        self.e_scf = self.e_disp = self.e_total = None
        self.g_disp = None
        self.e_cds = 0.0
        self._smd_desc = None
        self.field = _field_vector(self.options.get('field'))
        self.points = ptchg.parse(self.options.get('point_charges'))        # sabit dış nokta yükler: (yer Bohr, yük)
        self._point_grad = None
        if self.points is not None and self.solv:
            raise QMError('E_UNSUP', 'Dış nokta yükler örtük çözücüyle birlikte kullanılamaz', hint='Çözücüyü kapatın ya da yükleri kaldırın')

    # ---- kurulum ----
    def _pmol(self, coords):
        from pyscf import gto
        m = gto.Mole()
        m.stdout = sys.stderr
        m.verbose = 4 if self._ncalc == 0 else 3
        m.atom = [['GHOST-' + s if i in self.ghosts else s, tuple(c)] for i, (s, c) in enumerate(zip(self.mol.symbols, coords))]
        m.unit = 'Angstrom'
        m.basis = self.basis
        if self.ecp:
            m.ecp = self.ecp
        m.charge = self.mol.charge
        m.spin = self.mol.spin
        m.max_memory = self.ctx.mem_mb
        m.symmetry = False
        m.cart = bool(self.level.get('cart', False))
        try:
            m.build()
        except RuntimeError as e:
            # pyscf, elektron sayısı / spin uyumsuzluğunu burada bildirir
            raise QMError('E_MULT', 'Yük ve çokluk bu temel set/ECP ile uyumsuz', detail=e) from e
        return m

    def _mf(self, pmol, shift=None, newton=False, df=False):
        from pyscf import dft, scf
        lv = {**self.level, 'df': True} if df else self.level
        s = lv['scf']
        xc = scf_xc(lv)
        if xc is None:  # HF ve HF referanslı korelasyonlu yöntemler
            mf = {'r': scf.RHF, 'u': scf.UHF, 'ro': scf.ROHF}[self.ref](pmol)
        else:
            mf = {'r': dft.RKS, 'u': dft.UKS, 'ro': dft.ROKS}[self.ref](pmol)
            mf.xc = xc
            mf.grids.level = lv['grid']
            if getattr(mf, 'nlc', None) is not None and mf._numint.libxc.is_nlc(mf.xc):
                mf.nlcgrids.level = max(1, lv['grid'] - 2)
        mf.stdout = sys.stderr
        mf.verbose = pmol.verbose
        mf.max_memory = self.ctx.mem_mb
        mf.conv_tol = SCF_CONV[s['conv']]
        mf.conv_tol_grad = self.options.get('conv_grad') or np.sqrt(mf.conv_tol)
        mf.max_cycle = s['maxcycle']
        mf.level_shift = s['levelshift'] if shift is None else shift
        if s['damp']:
            mf.damp = s['damp']
        if lv['guess'] in ('atom', 'minao', 'huckel'):
            mf.init_guess = lv['guess']
        if lv.get('rel') == 'x2c':
            mf = mf.sfx2c1e()
        if lv.get('df'):
            mf = mf.density_fit(auxbasis=self._auxbasis(pmol))
        from ..fast import scf as fast_scf
        fast_scf.speed_up(mf)
        if self._donor is not None:
            self._borrow(mf)
        if self.solv:
            mf = self._attach_solvent(mf)
        if s['smearing'] > 0:
            from pyscf.scf import addons
            mf = addons.smearing(mf, sigma=s['smearing'] * K_EH, method='fermi')
        if s['soscf'] or newton:
            mf = mf.newton()
        mf.chkfile = self.ctx.path(self.options.get('chk_name') or 'chk.h5')
        mf.callback = self._callback
        if self.field is not None:
            _apply_field(mf, pmol, self.field)
        if self.points is not None:
            ptchg.apply(mf, pmol, self.points)
        return mf

    def adopt(self, donor, coords):
        """Aynı geometri ve temel sette bitmiş hesabın yoğunluğunu, üç merkezli integrallerini ve ızgarasını kullan."""
        m = getattr(donor, 'mf', None)
        if m is None or donor.ref != self.ref or donor.coords is None or donor.coords.shape != np.shape(coords) \
                or np.abs(donor.coords - np.asarray(coords)).max() > 1e-9 or self.ghosts != donor.ghosts:
            return
        self._dm = donor._dm
        self._donor = donor

    def _borrow(self, mf):
        d = self._donor.mf
        self._donor = None
        wd, wo = getattr(mf, 'with_df', None), getattr(d, 'with_df', None)
        if d.mol.nao_nr() != mf.mol.nao_nr():
            return
        ready = wo is not None and (wo._cderi is not None or getattr(wo, '_sparse', None) is not None)
        if wd is not None and type(wo) is type(wd) and ready and wo.auxbasis == wd.auxbasis:
            wd._cderi, wd.auxmol, wd._rsh_df = wo._cderi, wo.auxmol, {}
            wd._sparse = getattr(wo, '_sparse', None)
            for k, r in wo._rsh_df.items():                 # uzun erimli tensör kendi molekül nesnesini ister
                r = r.copy()
                r.mol = wd.mol
                wd._rsh_df[k] = r
        g = getattr(d, 'grids', None)
        if g is not None and getattr(mf, 'grids', None) is not None and g.coords is not None and g.level == mf.grids.level:
            mf.grids = g

    def _auxbasis(self, pmol):
        """Yoğunluk uydurma yardımcı seti (auxset). Hayalet atom, elementinin setini alır: parçanın enerjisi bütün
        sisteminkiyle aynı uydurmayla hesaplansın."""
        from .. import auxset
        aux = auxset.make(self.mol.symbols, self.basis, self.ecp, relativistic=self.level.get('rel') == 'x2c')
        return {**aux, **{'GHOST-' + s: b for s, b in aux.items()}} if self.ghosts else aux

    def _attach_solvent(self, mf):
        sv = self.solv
        m = sv['model']
        if m in ('pcm', 'cpcm'):
            mf = mf.PCM()
            mf.with_solvent.method = 'IEF-PCM' if m == 'pcm' else 'C-PCM'
            mf.with_solvent.eps = sv['eps']
        elif m == 'smd':
            from ..props import smd_cds
            mf, self._smd_desc = smd_cds.attach(mf, sv['name'])
        elif m == 'ddcosmo':
            mf = mf.DDCOSMO()
            mf.with_solvent.eps = sv['eps']
        mf.with_solvent.stdout = sys.stderr
        mf.with_solvent.verbose = 0
        if m != 'ddcosmo':
            from ..fast import pcm
            pcm.speed_up(mf.with_solvent)
        return mf

    def _callback(self, env):
        e = env.get('e_tot')
        last = env.get('last_hf_e')
        progress.emit('scf', calc=self._ncalc, iter=self._iter0 + int(env.get('cycle', 0)) + 1, E=e,
                      dE=(e - last) if (e is not None and last is not None) else None,
                      ddm=env.get('norm_ddm'), gnorm=env.get('norm_gorb'))

    def _coarse_scf(self, mf, dm0):
        """Ucuz ön yakınsama: DFT'de seyrek ızgarada, yoğunluk uydurması kapalıysa ayrıca uydurmalı J/K ile.

        Son yakınsama her zaman istenen düzeyde yapılır; burası yalnız iyi bir başlangıç yoğunluğu verir."""
        lv, s = self.level, self.level['scf']
        nao = mf.mol.nao_nr()
        dft = scf_xc(lv) is not None
        exact = not lv.get('df')
        if s['smearing'] > 0 or s['soscf'] or s['levelshift'] or s['damp'] or lv['guess'] == 'mix' or self.field is not None:
            return dm0
        if lv.get('rel') == 'x2c' or self.ghosts or nao < 60 or not (dft or exact):
            return dm0
        if not exact:
            # Izgara değerleri belleğe sığıyorsa sıkı ızgarada SCF adımı zaten ucuz: ön aşama kazandırmaz
            pts = {0: 1e4, 1: 4500, 2: 7500, 3: 1.2e4, 4: 2e4, 5: 3e4}.get(lv['grid'], 4e4) * mf.mol.natm
            if 0.6 * nao * 4 * 8 * pts < 0.3e6 * self.ctx.mem_mb:
                return dm0
        old = {k: getattr(mf, k) for k in ('grids', 'conv_tol', 'conv_tol_grad', 'max_cycle', 'chkfile') if hasattr(mf, k)}
        m = mf
        if exact:
            if mf.mol.nao_nr() > 1500:
                return dm0
            m = self._mf(mf.mol, df=True)
        try:
            if dft:
                from pyscf.dft import gen_grid
                g = gen_grid.Grids(mf.mol)
                g.level = max(0, min(1, lv['grid'] - 1))
                g.prune = old['grids'].prune
                g.verbose = 0
                m.grids = g
            # Uydurmalı HF döngüsü tam integralli döngüden onlarca kat ucuz: sonuna dek yakınsatılır, geriye 1-2 pahalı adım kalır
            cheap = exact and not dft
            m.conv_tol, m.conv_tol_grad, m.max_cycle, m.chkfile = 1e-9 if cheap else 1e-4, 1e-5 if cheap else 1e-2, min(60 if cheap else 30, s['maxcycle']), None
            m.kernel(dm0=dm0)
            if not m.converged:
                return dm0
            self._iter0 = int(getattr(m, 'cycles', 0) or 0)
            return m.make_rdm1()
        finally:
            if m is mf:
                for k, v in old.items():
                    setattr(mf, k, v)
                mf.converged = False
                if hasattr(getattr(mf, '_numint', None), 'release'):
                    mf._numint.release()

    def _moved_guess(self, mf):
        """Önceki geometrinin dolu orbitalleri, yeni örtüşmede yeniden dikleştirilmiş (Löwdin)."""
        old = self._base_mf()
        c, occ = np.asarray(old.mo_coeff), np.asarray(old.mo_occ)
        s_old, s_new = old.mol.intor_symmetric('int1e_ovlp'), mf.mol.intor_symmetric('int1e_ovlp')
        if s_old.shape != s_new.shape or c.shape[-2] != len(s_new):
            return self._dm
        w, u = np.linalg.eigh(s_old)
        v, t = np.linalg.eigh(s_new)
        if w.min() < 1e-7 or v.min() < 1e-7:
            return self._dm
        half = (t / np.sqrt(v)) @ t.T                               # S^-1/2, yeni geometri
        y = (u * np.sqrt(w)) @ u.T @ c                              # dikgen tabanda orbitaller
        if self.follow > 1:
            y = self._predict(y, occ)
        return mf.make_rdm1(half @ y, occ)

    def _predict(self, y, occ):
        """Önceki adımların dikgen tabandaki yoğunluklarından polinom öngörü; özvektörleri yeniden dolu/boş ayrılır."""
        ys, occs = (y[None], occ[None]) if y.ndim == 2 else (y, occ)
        if any(np.any(np.diff(o) > 0) or len(np.unique(o[o > 0])) > 1 for o in occs):
            return y
        self._past = [*self._past, [a[:, o > 0] for a, o in zip(ys, occs)]][-self.follow:]
        k = len(self._past)
        if k < 2 or len({tuple(a.shape for a in p) for p in self._past}) > 1:
            return y
        weight = {2: (-1, 2), 3: (1, -3, 3), 4: (-1, 4, -6, 4)}[k]
        out = []
        for s in range(len(ys)):
            p = sum(f * (a[s] @ a[s].T) for f, a in zip(weight, self._past))
            out.append(np.linalg.eigh(p)[1][:, ::-1])
        return np.asarray(out[0] if y.ndim == 2 else out)

    def _guess(self, mf):
        if self._dm is not None:
            if self.mf is not None and self.level['scf']['smearing'] == 0 and self._dm is self._dm_own:
                return self._moved_guess(mf)
            return self._dm
        g = self.level['guess']
        prev = getattr(self.ctx, 'prev_chk', None)
        if g in ('read', 'auto') and prev and os.path.isfile(prev) and getattr(self.ctx, 'prev_level_same', False):
            try:
                return mf.from_chk(prev)
            except Exception:  # noqa: BLE001 — okunamazsa olağan tahmin
                if g == 'read':
                    progress.emit('warn', code='W_GUESS', msg='Önceki hesabın yoğunluğu okunamadı; olağan ilk tahmin kullanıldı')
        if g == 'read':
            dm = self._file_guess(mf)
            if dm is not None:
                return dm
        if g == 'mix':
            return self._mix_guess(mf)
        return None

    def _file_guess(self, mf, name='start.h5'):
        """Seçilen hesabın orbitalleri (start.h5): geometri taşınır, temel set farklıysa izdüşürülür."""
        path = self.ctx.path(name)
        if not os.path.isfile(path):
            return None
        try:
            from pyscf import gto
            from ..props.cubes import Wavefunction
            w = Wavefunction.from_chk(path)
            old, new = w.mol, mf.mol
            if [old.atom_pure_symbol(i) for i in range(old.natm)] != [new.atom_pure_symbol(i) for i in range(new.natm)]:
                raise ValueError('atomlar farklı')
            old = old.set_geom_(new.atom_coords(), unit='Bohr', inplace=False)
            cross = gto.intor_cross('int1e_ovlp', new, old)
            s = new.intor_symmetric('int1e_ovlp')
            pinv = np.linalg.pinv(s, rcond=1e-9, hermitian=True)
            spins = [(c, o > 0.5) for c, o in zip(w.mo_coeff, w.mo_occ)] if w.unrestricted \
                else [(w.mo_coeff, w.mo_occ > 0.5), (w.mo_coeff, w.mo_occ > 1.5)]
            if [int(o.sum()) for _, o in spins] != list(new.nelec):
                raise ValueError('elektron sayısı farklı')
            dms = []
            for c, o in spins:
                c = pinv @ (cross @ c[:, o])
                e, v = np.linalg.eigh(c.T @ s @ c)
                if len(e) and e.min() < 1e-4:
                    raise ValueError('izdüşüm tekil')
                c = c @ (v / np.sqrt(e))
                dms.append(c @ c.T)
            return np.array(dms) if self.ref != 'r' else dms[0] + dms[1]
        except Exception as e:  # noqa: BLE001 — okunamazsa olağan tahmin
            progress.emit('warn', code='W_GUESS', msg='Seçilen hesabın orbitalleri kullanılamadı; olağan ilk tahminle başlandı', detail=str(e)[:200])
            return None

    def _mix_guess(self, mf):
        """HOMO–LUMO karıştırma (α spin): kapalı kabuk simetrisini bozar, kırık simetri çözümüne götürür."""
        if self.ref != 'u':
            progress.emit('warn', code='W_GUESS', msg='Karıştırmalı ilk tahmin yalnızca U referansta anlamlı; atlandı')
            return None
        dm0 = mf.get_init_guess()
        f = mf.get_fock(dm=dm0)
        e, c = mf.eig(f, mf.get_ovlp())
        occ = mf.get_occ(e, c)
        ca = c[0].copy()
        nocc = int((occ[0] > 0).sum())
        if 0 < nocc < ca.shape[1]:
            h, lu = ca[:, nocc - 1].copy(), ca[:, nocc].copy()
            ca[:, nocc - 1] = (h + lu) / np.sqrt(2)
            ca[:, nocc] = (lu - h) / np.sqrt(2)
        return mf.make_rdm1((ca, c[1]), occ)

    # ---- hesap ----
    def energy_gradient(self, coords, need_grad=True):
        coords = np.array(coords, dtype=float).reshape(-1, 3)        # kopya: çağıran diziyi yerinde değiştirebilir
        state = (repr(self.level), repr(self.field), self.ref, self.solv is None, None if self.points is None else (self.points[0].tobytes(), self.points[1].tobytes()))
        if self._done == state and self._dm is self._dm_own and self.mf.converged and coords.shape == self.coords.shape \
                and np.abs(coords - self.coords).max() < 1e-10:
            return self._scf_result(self.mf, coords, need_grad)
        self._done = None
        mf = self._run_scf(coords)
        out = self._scf_result(mf, coords, need_grad)
        self._done = state
        return out

    def set_point_charges(self, xyz_ang, q):
        """Dış nokta yüklerin yerini değiştirir (katmanlı hesapta çevre de hareket eder)."""
        self.points = ptchg.parse(np.column_stack([np.asarray(xyz_ang, dtype=float), q]))

    def charge_forces(self):
        """Son gradyan hesabında dE/dR (Eh/Bohr), nokta yük başına."""
        return self._point_grad

    def slim(self):
        """Büyük dizileri bırakır; yoğunluk ve orbitaller kalır (çok sayıda motor aynı anda bellekte tutulurken)."""
        if self.mf is not None:
            if getattr(self.mf, 'with_df', None) is not None:
                self.mf.with_df.reset()
            if getattr(self.mf, 'grids', None) is not None:
                self.mf.grids.reset()
        self._done = None

    def _run_scf(self, coords):
        pmol = self._pmol(coords)
        mf = self._mf(pmol)
        dm0 = self._guess(mf)
        self._iter0 = 0
        try:
            from ..fast import scf as fast_scf
            fast_scf.prepare(mf)
            if self._dm is None or self._dm is self._dm_own:      # dışarıdan verilen yoğunluk olduğu gibi kullanılır
                dm0 = self._coarse_scf(mf, dm0)
            mf.kernel(dm0=dm0)
        except MemoryError as e:
            raise QMError('E_MEM', detail=e) from e
        if not mf.converged and not self.level['scf']['retry']:
            raise QMError('E_SCF', f'SCF {mf.max_cycle} döngüde yakınsamadı',
                          hint='Seviye kaydırma ya da ikinci derece SCF açın; daha küçük temel setten başlayın')
        if not mf.converged:
            progress.emit('warn', code='W_SCF_RETRY',
                          msg='SCF yakınsamadı; seviye kaydırma ve ikinci derece yöntemle yeniden deneniyor')
            dm = mf.make_rdm1()
            mf = self._mf(pmol, shift=max(0.3, self.level['scf']['levelshift']), newton=True)
            mf.max_cycle = max(100, self.level['scf']['maxcycle'])
            mf.kernel(dm0=dm)
            if not mf.converged:
                raise QMError('E_SCF', f'SCF {mf.max_cycle} döngüde yakınsamadı',
                              hint='Daha küçük temel setle ön hesap yapıp yoğunluğu okuyun ya da Fermi bulanıklaştırma deneyin')
        self._ncalc += 1
        self.mf = mf
        self._dm = mf.make_rdm1()
        self._dm_own = self._dm
        self._scf_cycles = self._iter0 + int(getattr(mf, 'cycles', 0) or 0)
        if hasattr(getattr(mf, '_numint', None), 'release'):
            mf._numint.release()                    # ızgaradaki temel fonksiyonu değerleri yalnız SCF'de gerekir
        return mf

    def _scf_result(self, mf, coords, need_grad):
        pmol = mf.mol
        self.coords = coords
        self.e_scf = float(mf.e_tot)
        self.e_disp, self.g_disp = disp_mod.compute(self.level, pmol)
        self.e_cds, g_cds = self._cds(pmol, need_grad)
        self.e_total = self.e_scf + self.e_disp + self.e_cds
        grad = None
        if need_grad:
            if self.level['scf']['smearing'] > 0 and self._ncalc == 1:
                progress.emit('warn', code='W_SMEAR_GRAD',
                              msg='Fermi bulanıklaştırmalı gradyan entropi terimini içermez; iyileştirme yaklaşık olur')
            base = mf.undo_soscf() if hasattr(mf, 'undo_soscf') and type(mf).__name__.startswith('SecondOrder') else mf
            try:
                grad = self._scf_gradient(base) + self.g_disp
                if g_cds is not None:
                    grad = grad + g_cds
                grad = grad + self.external_gradient(self._dm)
            except MemoryError as e:
                raise QMError('E_MEM', detail=e) from e
        return self.e_total, grad

    def external_gradient(self, dm):
        """Dış alan ve nokta yük terimlerinin gradyanı; dm: durumun (gevşemiş) yoğunluğu."""
        g = 0.0
        if self.field is not None:
            g = g + _field_gradient(self.mf.mol, dm, self.field)
        if self.points is not None:
            p, self._point_grad = ptchg.gradient(self.mf.mol, dm, self.points)
            g = g + p
        return g

    @staticmethod
    def _scf_gradient(base):
        """SCF enerjisinin gradyanı: kapsamdaysa hızlı çekirdekler (fast/grad.py), değilse kitaplık."""
        from ..fast import cphf
        from ..fast import grad as fast_grad
        try:
            return fast_grad.kernel(base)
        except cphf.Unsupported:
            g = base.nuc_grad_method()
            g.verbose = 0
            return np.asarray(g.kernel()).reshape(-1, 3)

    def _cds(self, pmol, need_grad):
        """SMD'nin boşluk–dağılım–çözücü yapısı (CDS) terimi: (E Eh, dE/dR Eh/bohr | None)."""
        desc = self._smd_desc
        if not desc:
            return 0.0, None
        from ..props import smd_cds
        water = str(self.solv.get('name') or '').strip().lower() == 'water'
        e, g = smd_cds.cds_au(pmol.atom_charges(), pmol.atom_coords(unit='B'), desc, water, gradient=need_grad)
        return float(e), g

    # ---- özellikler ----
    def properties(self):
        mf = self.mf
        if mf is None:
            return {}
        from ..props import population as pop
        pmol = mf.mol
        want = wanted_properties(self.options)
        out = {
            'energy': {'total_Eh': self.e_total, 'scf_Eh': self.e_scf, 'disp_Eh': self.e_disp},
            'nbasis': int(pmol.nao_nr()),
            'nelectron': int(pmol.nelectron),
            'reference': {'r': 'R', 'u': 'U', 'ro': 'RO'}[self.ref],
            'scf_cycles': int(getattr(self, '_scf_cycles', None) or getattr(mf, 'cycles', 0) or 0),
        }
        warnings = []
        summ = getattr(mf, 'scf_summary', {}) or {}
        comp = {k: float(summ[k]) for k in ('nuc', 'e1', 'e2', 'coul', 'exc', 'e_solvent') if k in summ}
        if self._smd_desc:
            comp['e_cds'] = float(self.e_cds)
            out['energy']['cds_Eh'] = float(self.e_cds)
        if comp:
            out['energy']['components'] = comp
        if 'e_solvent' in summ:
            out['energy']['solv_Eh'] = float(summ['e_solvent']) + float(self.e_cds or 0.0)
        if self.field is not None:
            out['field_au'] = self.field.tolist()
        if self.points is not None:
            out['point_charges'] = {'n': int(len(self.points[1])), 'sum': float(self.points[1].sum())}
        out['orbitals'] = _orbitals(mf)
        s = mf.get_ovlp()
        dma, dmb = pop.spin_dms(mf)
        dmt = dma + dmb
        open_shell = self.ref != 'r'
        from ..props import multipoles as mp
        center = mp.charge_center(pmol)
        mu = mf.dip_moment(pmol, dmt, unit='Debye', origin=center, verbose=0)
        out['dipole_D'] = [float(x) for x in mu]
        out['dipole_origin'] = 'nuclear_charge_center'
        charges, spins = {}, {}
        q, sp = pop.mulliken(pmol, s, dma, dmb)
        charges['mulliken'], spins['mulliken'] = q, sp
        q, sp = pop.lowdin(pmol, s, dma, dmb)
        charges['lowdin'], spins['lowdin'] = q, sp

        def guarded(name, fn):
            try:
                return fn()
            except MemoryError:
                raise
            except Exception as e:  # noqa: BLE001 — bir analiz başarısızsa diğerleri yine verilir
                warnings.append({'code': 'W_PROP', 'msg': f'{name} hesaplanamadı', 'detail': str(e)[:200]})
                return None

        if want & {'hirshfeld', 'cm5'}:
            qh = guarded('Hirshfeld yükleri', lambda: self.hirshfeld_charges(dmt))
            if qh is not None:
                charges['hirshfeld'] = qh
                if 'cm5' in want:
                    q5 = guarded('CM5 yükleri', lambda: pop.cm5(pmol, qh))
                    if q5 is not None:
                        charges['cm5'] = q5
        c_nao = None
        if want & {'npa', 'wiberg'}:
            c_nao = guarded('Doğal atomik orbitaller', lambda: pop.nao_basis(pmol, dmt, s))
            if c_nao is not None:
                qn, spn, pa_n, pb_n = pop.npa(pmol, s, dma, dmb, c_nao)
                if 'npa' in want:
                    charges['npa'], spins['npa'] = qn, spn
                if 'wiberg' in want:
                    w = pop.wiberg_nao(pmol, pa_n, pb_n)
                    out.setdefault('bond_orders', {})['wiberg'] = pop.bond_list(w)
                    out.setdefault('valence', {})['wiberg'] = [float(x) for x in w.sum(1)]
        if 'iao' in want:
            r = guarded('IAO yükleri', lambda: pop.iao_charges(mf, s))
            if r is not None:
                charges['iao'] = r[0]
                if r[1] is not None:
                    spins['iao'] = r[1]
        if 'mayer' in want:
            m = pop.mayer(pmol, s, dma, dmb)
            out.setdefault('bond_orders', {})['mayer'] = pop.bond_list(m)
            out.setdefault('valence', {})['mayer'] = [float(x) for x in m.sum(1)]
        esp_want = [k for k in ('mk', 'chelpg', 'resp') if k in want]
        if esp_want:
            from ..props import esp as esp_mod
            mu_au = np.asarray(mf.dip_moment(pmol, dmt, unit='AU', origin=center, verbose=0))
            r = guarded('ESP yükleri', lambda: esp_mod.esp_charges(
                pmol, dmt, self.mol.symbols, self.coords, esp_want, center,
                dipole_constraint=bool(self.options.get('esp_dipole_constraint')), dipole_au=mu_au))
            if r:
                for k, v in r.items():
                    charges[k] = v.pop('charges')
                out['esp_fit'] = r
        out['charges'] = {k: [float(x) for x in v] for k, v in charges.items()}
        if open_shell:
            out['spin_density'] = {k: [float(x) for x in v] for k, v in spins.items() if v is not None}
        if 'multipoles' in want:
            r = guarded('Çok kutuplar', lambda: mp.moments(pmol, dmt, center))
            if r:
                out['multipoles'] = r
        if 'orbital_character' in want:
            r = guarded('Orbital karakteri', lambda: pop.orbital_character(mf, s))
            if r:
                out['orbitals']['character'] = r
        if 'ibo' in want:
            r = guarded('Yerelleşmiş bağ orbitalleri', lambda: pop.ibo_analysis(mf, s))
            if r:
                out['ibo'] = r
        if 'volume' in want:
            from ..props import volume as vol
            progress.emit('status', msg='Moleküler hacim hesaplanıyor')
            r = guarded('Moleküler hacim', lambda: vol.molecular_volume(pmol, dmt))
            if r:
                out['volume'] = r
        if self.ref == 'u':
            ss, mult = mf.spin_square()
            s_ = pmol.spin / 2
            out['s2'] = {'value': float(ss), 'exact': s_ * (s_ + 1), 'mult_eff': float(mult)}
            if ss - s_ * (s_ + 1) > 0.1:
                warnings.append({'code': 'W_SPIN', 'msg': f'Spin kirlenmesi: ⟨S²⟩ = {ss:.3f} (beklenen {s_ * (s_ + 1):.3f})'})
        if warnings:
            out['warnings'] = warnings
        return out

    def hirshfeld_charges(self, dmt=None):
        from ..props import population as pop
        mf = self.mf
        if dmt is None:
            a, b = pop.spin_dms(mf)
            dmt = a + b
        return [float(x) for x in pop.hirshfeld(mf.mol, dmt)]

    def wavefunction(self):
        from ..props.cubes import Wavefunction
        return Wavefunction.from_mf(self._base_mf()) if self.mf is not None else None

    def dump_wavefunction(self, name='wfn.h5'):
        """Son geometrideki orbitalleri ayrı dosyaya yazar (küp üretimi için; chk.h5 sayısal
        Hessian'da kaydırılmış geometrilerle değişebilir)."""
        w = self.wavefunction()
        if w is None:
            return None
        try:
            w.dump(self.ctx.path(name), float(self.e_total or 0.0))
        except Exception as e:  # noqa: BLE001
            progress.emit('warn', code='W_WFN', msg='Dalga işlevi dosyası yazılamadı', detail=str(e)[:200])
            return None
        return name

    def stability(self, external=True, follow=True, max_iter=5):
        """SCF kararlılık analizi; kararsızsa daha düşük enerjili çözüme geçer.

        İç kararsızlık: aynı referansta yeni yörünge ile SCF yeniden. Dış kararsızlık R→U: kapalı
        kabuk çözümü kırık spinli çözüme geçer (follow). U→G kararsızlığı yalnız bildirilir."""
        if self.mf is None:
            raise QMError('E_INTERNAL', 'Kararlılık analizinden önce SCF çalışmalı')
        log = {'initial_Eh': self.e_scf, 'steps': []}

        def internal(mf):
            from ..fast import cphf, resp
            try:
                return resp.internal_stability(mf)[:2]
            except cphf.Unsupported:
                mo, _, ok, _ = mf.stability(internal=True, external=False, return_status=True, verbose=0)
                return bool(ok), mo

        def external_r(mf):
            from ..fast import cphf, resp
            try:
                return resp.restricted_to_unrestricted(mf)[:2]
            except cphf.Unsupported:
                _, mo, _, ok = mf.stability(internal=False, external=True, return_status=True, verbose=0)
                return bool(ok), mo

        def internal_loop():
            for it in range(max_iter):
                mf = self._base_mf()
                ok_i, mo_i = internal(mf)
                if ok_i:
                    return True
                if not follow:
                    return False
                e_old = float(mf.e_tot)
                dm = mf.make_rdm1(mo_i, mf.mo_occ)
                self._dm = dm
                self.energy_gradient(self.coords, need_grad=False)
                log['steps'].append({'kind': 'internal', 'ref': self.ref.upper(), 'E_before': e_old, 'E_after': self.e_scf})
            return internal(self._base_mf())[0]

        stable_int = internal_loop()
        stable_ext = None
        if external:
            mf = self._base_mf()
            if self.ref == 'r':
                ok_e, mo_e = external_r(mf)
                stable_ext = bool(ok_e)
                if not ok_e and follow:
                    e_old = float(mf.e_tot)
                    occ = np.asarray(mf.mo_occ)
                    occ_a = (occ > 0).astype(float)
                    ca, cb = mo_e
                    dm_u = np.array([(ca * occ_a) @ ca.T, (cb * occ_a) @ cb.T])
                    self.ref = 'u'
                    self._dm = dm_u
                    self.energy_gradient(self.coords, need_grad=False)
                    log['steps'].append({'kind': 'external', 'ref': 'R→U', 'E_before': e_old, 'E_after': self.e_scf})
                    log['switched'] = 'R→U'
                    stable_int = internal_loop()
            elif self.ref == 'u':
                stable_ext = self._spin_flip_stable(mf)
        log.update({'internal_stable': bool(stable_int), 'external_stable': stable_ext,
                    'final_Eh': self.e_scf, 'reference': self.ref.upper()})
        return log

    @staticmethod
    def _spin_flip_stable(mf):
        """U→G kararlılığı; kitaplığın işlemcisiyle, DFT çekirdeği yanıt ızgarasında."""
        from pyscf.scf import stability

        from ..fast import cphf, resp
        m = mf.copy()
        if getattr(mf, 'grids', None) is not None:
            m.grids = cphf.response_grid(mf)
        _, _, hop, diag = stability._gen_hop_uhf_external(m)
        e = resp.lowest(lambda v: np.array([hop(x) for x in v]), diag, nstart=3)[0]
        return bool(e[0] > -resp.STAB_EPS)

    def _base_mf(self):
        mf = self.mf
        if hasattr(mf, 'undo_soscf') and type(mf).__name__.startswith('SecondOrder'):
            mf = mf.undo_soscf()
        return mf

    def dipole_au(self):
        if self.mf is None:
            return None
        mf = self.mf
        mu = mf.dip_moment(mf.mol, mf.make_rdm1(), unit='AU', origin=(0.0, 0.0, 0.0), verbose=0)
        return np.asarray(mu, dtype=float)

    def _polobj(self):
        if self.mf is None:
            raise QMError('E_INTERNAL', 'Kutuplanabilirlikten önce SCF çalışmalı')
        if self.ref == 'ro':
            raise QMError('E_UNSUP', 'Kutuplanabilirlik RO referansta hesaplanamıyor', hint='U referans seçin')
        mf = self._base_mf()
        if self.ref == 'u':
            from pyscf.prop.polarizability import uhf as mod
        else:
            from pyscf.prop.polarizability import rhf as mod
        pol = mod.Polarizability(mf)
        pol.stdout = sys.stderr
        pol.verbose = 0
        pol.max_cycle_cphf = 100
        pol.conv_tol = 1e-10
        return mod, pol

    def polarizability_au(self):
        """Statik dipol kutuplanabilirliği (Bohr³), birleşik pertürbasyonlu yanıt denklemiyle."""
        if self.mf is None:
            return None
        return self._alpha(0.0)

    def _alpha(self, omega):
        from ..fast import cphf, resp
        try:
            if self.ref == 'ro':
                raise cphf.Unsupported('RO')
            return resp.polarizability(self._base_mf(), (omega,))[0]
        except cphf.Unsupported:
            mod, pol = self._polobj()
            a = mod.polarizability_with_freq(pol, freq=omega) if omega else pol.polarizability()
            return np.asarray(a, dtype=float)

    def polarizability_freq_au(self, omega):
        """Frekansa bağlı kutuplanabilirlik α(ω) (Bohr³); ω Eh cinsinden."""
        return self._alpha(float(omega))

    def optical_rotation_au(self, omegas):
        """β(ω) tensörleri (au): başlangıç noktasından bağımsız (GIAO) optik dönme yanıtı."""
        from ..fast import cphf, resp
        from ..props.magnetic import Magnetic
        mf = self._base_mf()
        try:
            h1, s1 = Magnetic(mf).h10()
            return resp.optical_rotation(mf, h1, s1, [float(w) for w in omegas])
        except cphf.Unsupported as e:
            if 'geçiş' in str(e):
                raise QMError('E_INPUT', 'Dalga boylarından biri bir elektronik geçişle çakışıyor', hint='Soğurma bandından uzak bir dalga boyu seçin') from e
            raise QMError('E_UNSUP', 'Bu düzeyde optik dönme hesaplanamıyor', hint='Yoğunluk uydurmasını (RI) açın; GGA ya da melez bir fonksiyonel seçin') from e

    def scattering_au(self, omega, optical=False, origin=(0.0, 0.0, 0.0)):
        """Raman (α) ve istenirse Raman optik etkinliği (G', A) tensörleri ω'da: 9 ya da 45 sayı (fast.resp.scattering)."""
        from ..fast import cphf, resp
        from ..props.magnetic import Magnetic
        mf = self._base_mf()
        try:
            h1, s1 = Magnetic(mf).h10() if optical else (None, None)
            t = resp.scattering(mf, float(omega), h1, s1, origin)
        except cphf.Unsupported as e:
            if 'geçiş' in str(e):
                raise QMError('E_INPUT', 'Lazer dalga boyu bir elektronik geçişle çakışıyor', hint='Soğurma bandından uzak bir dalga boyu seçin') from e
            raise QMError('E_UNSUP', 'Bu düzeyde lazer dalga boyuna bağlı Raman ve ROA hesaplanamıyor',
                          hint='Yoğunluk uydurmasını (RI) açın; GGA ya da melez bir fonksiyonel seçin') from e
        return np.concatenate([np.asarray(x).ravel() for x in t if x is not None])

    def with_field(self, field, name='field.h5'):
        """Aynı geometride, dış alanlı ve sıkı yakınsamalı yeni motor; integraller ve ızgara paylaşılır."""
        o = {k: v for k, v in self.options.items() if k not in ('properties', 'cubes')}
        o.update(field=[float(x) for x in field], chk_name=name, conv_grad=FIELD_GRAD)
        lv = dict(self.level, ref=self.ref, scf=dict(self.level['scf'], conv='verytight'))
        eng = PySCFEngine(self.ctx, lv, self.mol.with_coords(np.asarray(self.coords).tolist()), self.solvent, o)
        eng.adopt(self, self.coords)
        return eng

    def hyperpolarizability_au(self):
        """Statik birinci hiperkutuplanabilirlik β (au); yalnız HF'de tam (DFT çekirdeği türevsiz)."""
        _, pol = self._polobj()
        return np.asarray(pol.hyper_polarizability(), dtype=float)

    def analytic_hessian_reason(self):
        """Analitik Hessian kullanılamıyorsa nedeni (Türkçe), kullanılabiliyorsa None."""
        lv = self.level
        if self.ref == 'ro':
            return 'Kısıtlı açık kabuk (RO) referansta analitik Hessian yok'
        if lv['scf']['smearing'] > 0:
            return 'Fermi bulanıklaştırmada analitik Hessian yok'
        if self.solv and self.solv['model'] == 'ddcosmo':
            return 'ddCOSMO çözücü modelinde Hessian, analitik gradyanların sayısal türeviyle alınır'
        if self.solv and not lv.get('df'):
            return 'Çözücülü analitik Hessian yoğunluk uydurması ister; analitik gradyanların sayısal türevi alınır'
        if (self.field is not None or self.points is not None) and not lv.get('df'):
            return 'Dış alanda ve nokta yüklerle analitik Hessian yoğunluk uydurması ister; analitik gradyanların sayısal türevi alınır'
        if lv['method'] == 'dft':
            from pyscf.dft import libxc
            if libxc.is_nlc(xc_name(lv['xc'])) or functional_builtin(lv['xc']) == 'vv10':
                return 'Yerel olmayan korelasyonlu (VV10) fonksiyonelde analitik Hessian yok'
        return None

    def hessian(self):
        """Analitik Hessian + aynı CPHF yanıtından atomik kutup tensörü (APT); dispersiyon sayısal."""
        if self.mf is None or self.analytic_hessian_reason():
            return None
        mf = self._base_mf()
        from ..fast import cphf
        from ..fast import hess as fast_hess
        cap = {}
        try:
            try:
                h4, cap['mo1'] = fast_hess.kernel(mf, progress=lambda _stage, f: progress.emit(
                    'hess', done=round(float(f), 3), total=1, analytic=True))
            except cphf.Unsupported:
                if self.solv or self.field is not None or self.points is not None:
                    return None
                h4 = self._library_hessian(mf, cap)
        except MemoryError as e:
            raise QMError('E_MEM', detail=e) from e
        from ..props.vib import as_matrix
        h = as_matrix(h4)
        h = h + self._disp_hessian() + self._cds_hessian()
        apt = None
        if 'mo1' in cap:
            try:
                apt = _apt(mf, cap['mo1'])
            except Exception as e:  # noqa: BLE001 — APT alınamazsa IR yoğunlukları sayısal yoldan
                progress.emit('warn', code='W_APT', msg='Dipol türevleri analitik alınamadı', detail=str(e)[:200])
        self.aat = self._axial(cap.get('mo1')) if self.want_axial else None
        return h, apt

    want_axial, aat = False, None                    # VCD: frekans adımı ister, Hessian hesaplanırken alınır

    def _axial(self, mo1):
        """Atomik eksenel tensörler (VCD); manyetik yanıt NMR'dekiyle aynı."""
        from ..props import vcd
        from ..props.magnetic import Magnetic
        if mo1 is None:
            return None
        progress.emit('status', msg='Manyetik dipol türevleri (VCD)')
        mag = Magnetic(self._base_mf())
        return vcd.axial_tensors(mag, mo1 if mag.unrestricted else [mo1])

    @staticmethod
    def _library_hessian(mf, cap):
        hobj = mf.Hessian()
        hobj.stdout = sys.stderr
        hobj.verbose = 3
        orig = hobj.solve_mo1

        def solve_mo1(*a, **k):
            r = orig(*a, **k)
            cap['mo1'] = r[0]
            return r

        hobj.solve_mo1 = solve_mo1
        return hobj.kernel()

    def _cds_hessian(self):
        """SMD'nin CDS teriminin ikinci türevi: ucuz analitik gradyanının sayısal türevi."""
        if not self._smd_desc:
            return 0.0
        from ..props.hessian import numeric_from_gradient
        pm = self.mf.mol
        return numeric_from_gradient(
            lambda x: self._cds(pm.set_geom_(x, unit='Angstrom', inplace=False), True)[1], self.coords)

    def _disp_hessian(self):
        n3 = 3 * self.natoms
        if not self.e_disp and not np.any(self.g_disp):
            return np.zeros((n3, n3))
        from ..props.hessian import numeric_from_gradient
        pm = self.mf.mol

        def grad(x):
            return disp_mod.compute(self.level, pm.set_geom_(x, unit='Angstrom', inplace=False))[1]

        return numeric_from_gradient(grad, self.coords)

    def write_molden(self, name='orbitals.molden'):
        if self.mf is None:
            return None
        from pyscf.tools import molden
        p = self.ctx.path(name)
        try:
            molden.from_scf(self.mf, p)
        except Exception as e:  # noqa: BLE001 — molden yazılamazsa sonuç yine geçerli
            progress.emit('warn', code='W_MOLDEN', msg='Orbital dosyası yazılamadı', detail=str(e)[:200])
            return None
        return name

    def files(self):
        out = []
        if os.path.isfile(self.ctx.path('chk.h5')):
            out.append(('chk.h5', 'checkpoint'))
        return out


def functional_builtin(xc):
    return functional(xc)['builtin']


def _apt(mf, moao1):
    """APT[A, x, t] = ∂μ_t/∂R_Ax (e): çekirdek yükü + yoğunluk ve orbital yanıtı terimleri.

    Hessian'ın çözdüğü birinci mertebe orbital yanıtı (CPHF/CPKS) yeniden kullanılır; ayrı bir
    yanıt hesabı gerekmez. Bellek için atom atom toplanır."""
    mol = mf.mol
    nao = mol.nao_nr()
    irp = mol.intor('int1e_irp').reshape(3, 3, nao, nao).swapaxes(0, 1)
    int_r = mol.intor_symmetric('int1e_r')
    s = mf.get_ovlp()
    dm = mf.make_rdm1()
    unrestricted = np.ndim(dm) == 3
    dmt = dm[0] + dm[1] if unrestricted else dm
    aos = mol.aoslice_by_atom()
    natm = mol.natm
    de = np.zeros((natm, 3, 3))
    for a in range(natm):
        de[a] = np.eye(3) * mol.atom_charge(a)
        p0, p1 = aos[a][2], aos[a][3]
        de[a] += 2 * np.einsum('xtuv,uv->xt', irp[:, :, :, p0:p1], dmt[:, p0:p1])
    if unrestricted:
        spins = [(mf.mo_coeff[k], mf.mo_occ[k], moao1[k], 2.0) for k in (0, 1)]
    else:
        spins = [(mf.mo_coeff, mf.mo_occ, moao1, 4.0)]
    for c, occ, m1, fac in spins:
        h1 = np.einsum('tuv,up,vi->tpi', int_r, c, c[:, occ > 0], optimize=True)
        cs = c.T @ s
        for a in range(natm):
            u = np.einsum('pv,xvi->xpi', cs, np.asarray(m1[a]))
            de[a] -= fac * np.einsum('tpi,xpi->xt', h1, u)
    return de


def _orb_block(e, occ):
    e = np.asarray(e, dtype=float)
    occ = np.asarray(occ, dtype=float)
    occd = np.where(occ > 1e-6)[0]
    virt = np.where(occ <= 1e-6)[0]
    homo = int(occd.max()) if len(occd) else None
    lumo = int(virt.min()) if len(virt) else None
    return {'eps_Eh': e.tolist(), 'occ': occ.tolist(), 'homo': homo, 'lumo': lumo}


def _orbitals(mf):
    e, occ = mf.mo_energy, mf.mo_occ
    if np.ndim(e) == 2:
        a, b = _orb_block(e[0], occ[0]), _orb_block(e[1], occ[1])
        homos = [x['eps_Eh'][x['homo']] for x in (a, b) if x['homo'] is not None]
        lumos = [x['eps_Eh'][x['lumo']] for x in (a, b) if x['lumo'] is not None]
        res = {'spin': 'unrestricted', 'alpha': a, 'beta': b}
    else:
        a = _orb_block(e, occ)
        homos = [a['eps_Eh'][a['homo']]] if a['homo'] is not None else []
        lumos = [a['eps_Eh'][a['lumo']]] if a['lumo'] is not None else []
        res = {'spin': 'restricted', **a}
    if homos:
        res['homo_eV'] = max(homos) * EH_EV
    if lumos:
        res['lumo_eV'] = min(lumos) * EH_EV
    if homos and lumos:
        res['gap_eV'] = res['lumo_eV'] - res['homo_eV']
    return res


DEFAULT_PROPERTIES = frozenset({'mulliken', 'lowdin', 'mayer', 'multipoles', 'orbital_character'})
KNOWN_PROPERTIES = frozenset({'mulliken', 'lowdin', 'hirshfeld', 'cm5', 'npa', 'iao', 'mk', 'chelpg', 'resp',
                              'mayer', 'wiberg', 'ibo', 'multipoles', 'orbital_character', 'volume', 'cdft',
                              'qtaim', 'cubes'})


def wanted_properties(options):
    """Adım seçeneklerindeki 'properties' listesi; verilmemişse ucuz varsayılanlar."""
    p = (options or {}).get('properties')
    if p is None:
        return set(DEFAULT_PROPERTIES)
    if not isinstance(p, (list, tuple)):
        raise QMError('E_INPUT', 'Özellik listesi geçersiz')
    bad = [x for x in p if x not in KNOWN_PROPERTIES]
    if bad:
        raise QMError('E_INPUT', f'Bilinmeyen özellik: {bad[0]}')
    return set(p) | {'mulliken', 'lowdin'}


FIELD_MAX_AU = 0.05


def _field_vector(f):
    """Dış elektrik alanı (atomik birim, Eh/(e·a0)); yoksa None."""
    if f in (None, '', [], (0, 0, 0)):
        return None
    try:
        v = np.asarray(f, dtype=float).reshape(3)
    except (TypeError, ValueError) as e:
        raise QMError('E_INPUT', 'Elektrik alanı üç bileşenli olmalı (x, y, z; atomik birim)') from e
    if not np.all(np.isfinite(v)) or np.linalg.norm(v) > FIELD_MAX_AU:
        raise QMError('E_INPUT', f'Elektrik alanı en çok {FIELD_MAX_AU} au olabilir')
    return v if np.any(v) else None


def _apply_field(mf, pmol, field):
    """H' = H − μ·F: elektronlara +F·r, çekirdeklere −Z F·R (kökene göre; köken 0)."""
    h0 = mf.get_hcore
    with pmol.with_common_orig((0.0, 0.0, 0.0)):
        r = pmol.intor_symmetric('int1e_r', comp=3)
    hf = np.einsum('x,xij->ij', field, r)
    e_nf = -float(np.einsum('i,ix,x->', pmol.atom_charges(), pmol.atom_coords(), field))
    mf.get_hcore = lambda mol=None: h0(mol) + hf if mol is not None else h0() + hf
    mf.energy_nuc = lambda *a, **k: pmol.energy_nuc() + e_nf
    mf.uniform_field = np.asarray(field, float)


def _field_gradient(pmol, dm, field):
    """Alan teriminin gradyana katkısı (gradyan kodu çekirdek Hamiltonyenini molekül
    integrallerinden kurduğu için ayrıca eklenir): dE/dR_Ax = −Σ_t F_t ∂μ_t/∂R_Ax|_HF."""
    nao = pmol.nao_nr()
    irp = pmol.intor('int1e_irp').reshape(3, 3, nao, nao).swapaxes(0, 1)
    dmt = dm if np.ndim(dm) == 2 else dm[0] + dm[1]
    g = np.zeros((pmol.natm, 3))
    for a, (_, _, p0, p1) in enumerate(pmol.aoslice_by_atom()):
        dmu = pmol.atom_charge(a) * np.eye(3) + 2 * np.einsum('xtuv,uv->xt', irp[:, :, :, p0:p1], dmt[:, p0:p1])
        g[a] = -dmu @ field
    return g
