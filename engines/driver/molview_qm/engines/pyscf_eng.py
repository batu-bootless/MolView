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
from .. import progress
from ..errors import QMError
from ..level import SCF_CONV, xc_name
from .base import Engine

EH_EV = 27.211386245988  # CODATA 2018
K_EH = 3.166811563e-6     # Boltzmann, Eh/K


class PySCFEngine(Engine):
    name = 'pyscf'

    def __init__(self, ctx, level, mol, solvent=None, options=None):
        super().__init__(ctx, level, mol, solvent, options)
        if self.solvent:
            raise QMError('E_UNSUP', 'Çözücü modeli bu sürümde yalnızca gaz fazı için hazır')
        self.basis, self.ecp = basis_mod.resolve(mol.symbols, level['basis'], level.get('ecp'), level.get('custom_basis'))
        ref = level.get('ref', 'auto')
        if ref == 'auto':
            ref = 'r' if mol.spin == 0 else 'u'
        if ref == 'r' and mol.spin != 0:
            raise QMError('E_MULT', 'Kısıtlı (R) referans yalnızca kapalı kabukta kullanılır',
                          hint='Açık kabuk için U ya da RO referans seçin')
        self.ref = ref
        self.mf = None
        self._dm = None
        self._ncalc = 0
        self.e_scf = self.e_disp = self.e_total = None
        self.g_disp = None

    # ---- kurulum ----
    def _pmol(self, coords):
        from pyscf import gto
        m = gto.Mole()
        m.stdout = sys.stderr
        m.verbose = 4 if self._ncalc == 0 else 3
        m.atom = [[s, tuple(c)] for s, c in zip(self.mol.symbols, coords)]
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

    def _mf(self, pmol, shift=None, newton=False):
        from pyscf import dft, scf
        lv = self.level
        s = lv['scf']
        if lv['method'] == 'hf':
            mf = {'r': scf.RHF, 'u': scf.UHF, 'ro': scf.ROHF}[self.ref](pmol)
        else:
            mf = {'r': dft.RKS, 'u': dft.UKS, 'ro': dft.ROKS}[self.ref](pmol)
            mf.xc = xc_name(lv['xc'])
            mf.grids.level = lv['grid']
            if getattr(mf, 'nlc', None) is not None and mf._numint.libxc.is_nlc(mf.xc):
                mf.nlcgrids.level = max(1, lv['grid'] - 2)
        mf.stdout = sys.stderr
        mf.verbose = pmol.verbose
        mf.max_memory = self.ctx.mem_mb
        mf.conv_tol = SCF_CONV[s['conv']]
        mf.conv_tol_grad = np.sqrt(mf.conv_tol)
        mf.max_cycle = s['maxcycle']
        mf.level_shift = s['levelshift'] if shift is None else shift
        if s['damp']:
            mf.damp = s['damp']
        if lv['guess'] in ('atom', 'minao', 'huckel'):
            mf.init_guess = lv['guess']
        if lv.get('df'):
            mf = mf.density_fit()
        if s['smearing'] > 0:
            from pyscf.scf import addons
            mf = addons.smearing(mf, sigma=s['smearing'] * K_EH, method='fermi')
        if s['soscf'] or newton:
            mf = mf.newton()
        mf.chkfile = self.ctx.path('chk.h5')
        mf.callback = self._callback
        return mf

    def _callback(self, env):
        e = env.get('e_tot')
        last = env.get('last_hf_e')
        progress.emit('scf', calc=self._ncalc, iter=int(env.get('cycle', 0)) + 1, E=e,
                      dE=(e - last) if (e is not None and last is not None) else None,
                      ddm=env.get('norm_ddm'), gnorm=env.get('norm_gorb'))

    def _guess(self, mf):
        if self._dm is not None:
            return self._dm
        g = self.level['guess']
        prev = getattr(self.ctx, 'prev_chk', None)
        if g in ('read', 'auto') and prev and os.path.isfile(prev) and getattr(self.ctx, 'prev_level_same', False):
            try:
                return mf.from_chk(prev)
            except Exception:  # noqa: BLE001 — okunamazsa olağan tahmin
                if g == 'read':
                    progress.emit('warn', code='W_GUESS', msg='Önceki hesabın yoğunluğu okunamadı; olağan ilk tahmin kullanıldı')
        if g == 'mix':
            return self._mix_guess(mf)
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
        coords = np.asarray(coords, dtype=float).reshape(-1, 3)
        pmol = self._pmol(coords)
        mf = self._mf(pmol)
        dm0 = self._guess(mf)
        try:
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
        self.coords = coords
        self.e_scf = float(mf.e_tot)
        self.e_disp, self.g_disp = disp_mod.compute(self.level, pmol)
        self.e_total = self.e_scf + self.e_disp
        grad = None
        if need_grad:
            if self.level['scf']['smearing'] > 0 and self._ncalc == 1:
                progress.emit('warn', code='W_SMEAR_GRAD',
                              msg='Fermi bulanıklaştırmalı gradyan entropi terimini içermez; iyileştirme yaklaşık olur')
            base = mf.undo_soscf() if hasattr(mf, 'undo_soscf') and type(mf).__name__.startswith('SecondOrder') else mf
            try:
                g = base.nuc_grad_method()
                g.verbose = 0
                grad = np.asarray(g.kernel()).reshape(-1, 3) + self.g_disp
            except MemoryError as e:
                raise QMError('E_MEM', detail=e) from e
        return self.e_total, grad

    # ---- özellikler ----
    def properties(self):
        mf = self.mf
        if mf is None:
            return {}
        pmol = mf.mol
        out = {
            'energy': {'total_Eh': self.e_total, 'scf_Eh': self.e_scf, 'disp_Eh': self.e_disp},
            'nbasis': int(pmol.nao_nr()),
            'nelectron': int(pmol.nelectron),
            'reference': {'r': 'R', 'u': 'U', 'ro': 'RO'}[self.ref],
            'scf_cycles': int(getattr(mf, 'cycles', 0) or 0),
        }
        summ = getattr(mf, 'scf_summary', {}) or {}
        comp = {k: float(summ[k]) for k in ('nuc', 'e1', 'e2', 'coul', 'exc') if k in summ}
        if comp:
            out['energy']['components'] = comp
        out['orbitals'] = _orbitals(mf)
        dm = mf.make_rdm1()
        dmt = dm if np.ndim(dm) == 2 else dm[0] + dm[1]
        z = pmol.atom_charges()
        center = np.einsum('i,ix->x', z, pmol.atom_coords()) / z.sum()
        mu = mf.dip_moment(pmol, dm, unit='Debye', origin=center, verbose=0)
        out['dipole_D'] = [float(x) for x in mu]
        out['dipole_origin'] = 'nuclear_charge_center'
        q, spin = _mulliken(mf, dm)
        out['charges'] = {'mulliken': q, 'lowdin': _lowdin(pmol, dmt)}
        if spin is not None:
            out['spin_density'] = {'mulliken': spin}
        if self.ref == 'u':
            ss, mult = mf.spin_square()
            s = pmol.spin / 2
            out['s2'] = {'value': float(ss), 'exact': s * (s + 1), 'mult_eff': float(mult)}
            if ss - s * (s + 1) > 0.1:
                out.setdefault('warnings', []).append(
                    {'code': 'W_SPIN', 'msg': f'Spin kirlenmesi: ⟨S²⟩ = {ss:.3f} (beklenen {s * (s + 1):.3f})'})
        return out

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


def _mulliken(mf, dm):
    pmol = mf.mol
    s = mf.get_ovlp()
    if np.ndim(dm) == 3:
        pop = np.einsum('ij,ji->i', dm[0] + dm[1], s)
        spop = np.einsum('ij,ji->i', dm[0] - dm[1], s)
    else:
        pop = np.einsum('ij,ji->i', dm, s)
        spop = None
    q = pmol.atom_charges().astype(float).copy()
    spin = np.zeros(pmol.natm)
    for i, (_, _, p0, p1) in enumerate(pmol.aoslice_by_atom()):
        q[i] -= pop[p0:p1].sum()
        if spop is not None:
            spin[i] = spop[p0:p1].sum()
    return [float(x) for x in q], ([float(x) for x in spin] if spop is not None else None)


def _lowdin(pmol, dm):
    from scipy.linalg import sqrtm
    s = pmol.intor_symmetric('int1e_ovlp')
    s12 = np.real(sqrtm(s))
    pop = np.diag(s12 @ dm @ s12)
    q = pmol.atom_charges().astype(float).copy()
    for i, (_, _, p0, p1) in enumerate(pmol.aoslice_by_atom()):
        q[i] -= pop[p0:p1].sum()
    return [float(x) for x in q]

