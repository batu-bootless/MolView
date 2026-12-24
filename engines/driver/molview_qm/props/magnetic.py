"""Manyetik özellikler: NMR perdeleme (GIAO), J eşleşmesi, duygunluk, EFG, NICS; EPR g ve A tensörleri.

Uyarlanan ve burada yeniden yazılan bölümler (motorun özellik eklentisi bu sürümde hatalı ya da eksik):
- Açık kabuk GIAO yanıtı: α ve β dolu orbital sayıları farklıyken eklenti dizi boyutunda duruyor.
- DFT'de iki elektronlu spin–yörünge: eklentide SSO terimi birikerek üç kez sayılıyor. Burada her iki
  yöntemde de ortalama alan operatörü (SOMF; Neese 2005, J. Chem. Phys. 122, 034107, Eş. 19) kullanılır:
      h_SOMF = h₁ + J[P] − (3/2)(K₁[P] + K₂[P])
- DFT duygunluğunda ızgara blok boyutu denetimi.
- PCM/SMD: tepkime alanının GIAO türevi h¹⁰'a eklenir (alanın kendisi manyetik uyarıya yanıt vermez,
  çünkü birinci mertebe yoğunluk sanaldır). Öteleme değişmezliği testi bu terimi denetler.

Birimler: σ ppm; J Hz; K 10¹⁹ T² J⁻¹ (indirgenmiş eşleşme, SI); χ au ve 10⁻⁶ cm³/mol; EFG au (Eh/(e·a0²));
Δg boyutsuz; A MHz. Manyetik momentler: nükleer g çarpanları (easyspin tablosu), Q: Pyykkö 2008 (barn).
"""

import numpy as np

from ..errors import QMError
from . import ptchg

CHI_CGS = 4.752088          # 1 au duygunluk = 4,7521 × 10⁻⁶ cm³/mol
CQ_MHZ = 234.9647           # 1 au EFG × 1 barn = 234,96 MHz
MHZ_PER_MT = 28.02495       # g = 2,00232 için MHz/mT (JS tarafı g ile ölçekler)
BOHR = 0.529177210903
CPHF_TOL, CPHF_CYCLES = 1e-9, 100

# NMR/EPR'de ölçülen izotop: (kütle no, spin, nükleer g). Listede olmayanlar motorun tablosundan alınır.
ISOTOPE = {'N': (15, 0.5, -0.56637768), 'B': (11, 1.5, 1.7924326)}
# EPR'de azotun doğal izotopu ¹⁴N'dür
ISOTOPE_EPR = {'N': (14, 1.0, 0.40376100)}
# Elektrik dört kutup momenti (barn): Pyykkö, Mol. Phys. 106, 1965 (2008)
QUADRUPOLE = {
    'H': (2, 1.0, 0.00286), 'Li': (7, 1.5, -0.0401), 'Be': (9, 1.5, 0.05288), 'B': (11, 1.5, 0.04059),
    'N': (14, 1.0, 0.02044), 'O': (17, 2.5, -0.02558), 'Na': (23, 1.5, 0.104), 'Mg': (25, 2.5, 0.1994),
    'Al': (27, 2.5, 0.1466), 'S': (33, 1.5, -0.0678), 'Cl': (35, 1.5, -0.08165), 'K': (39, 1.5, 0.0585),
    'Ca': (43, 3.5, -0.0408), 'Sc': (45, 3.5, -0.220), 'Ti': (47, 2.5, 0.302), 'V': (51, 3.5, -0.052),
    'Cr': (53, 1.5, -0.150), 'Mn': (55, 2.5, 0.330), 'Co': (59, 3.5, 0.420), 'Ni': (61, 1.5, 0.162),
    'Cu': (63, 1.5, -0.220), 'Zn': (67, 2.5, 0.150), 'Ga': (69, 1.5, 0.171), 'Ge': (73, 4.5, -0.196),
    'As': (75, 1.5, 0.314), 'Br': (79, 1.5, 0.313), 'Kr': (83, 4.5, 0.259), 'I': (127, 2.5, -0.696),
}


def _nist():
    from pyscf.data import nist
    return nist


def nucleus(sym, epr=False):
    """(kütle no, spin, g) — NMR/EPR'de izlenen izotop; spinsiz çekirdekte g = 0."""
    s = sym.capitalize()
    if epr and s in ISOTOPE_EPR:
        return ISOTOPE_EPR[s]
    if s in ISOTOPE:
        return ISOTOPE[s]
    from pyscf.data.nucprop import ISOTOPE_GYRO
    from pyscf.gto import mole
    m, spin, g = ISOTOPE_GYRO[mole.charge(s)][0]
    return int(m), float(spin), float(g)


# ---------------------------------------------------------------- hazırlık
class Magnetic:
    """Yakınsamış SCF nesnesinden manyetik yanıt. mf çözücülü ve/ya yoğunluk uydurmalı olabilir."""

    def __init__(self, mf):
        self.solvent = getattr(mf, 'with_solvent', None)
        self.mf = mf.undo_solvent() if self.solvent is not None and hasattr(mf, 'undo_solvent') else mf
        self.mol = self.mf.mol
        self.mf.verbose = 0
        self.unrestricted = np.ndim(self.mf.mo_energy) == 2 or isinstance(self.mf.mo_energy, (tuple, list))
        self.dft = hasattr(self.mf, 'xc')
        c, occ, e = self.mf.mo_coeff, self.mf.mo_occ, self.mf.mo_energy
        self.c = [np.asarray(x) for x in c] if self.unrestricted else [np.asarray(c)]
        self.occ = [np.asarray(x) for x in occ] if self.unrestricted else [np.asarray(occ)]
        self.e = [np.asarray(x) for x in e] if self.unrestricted else [np.asarray(e)]
        self._mo10 = None
        self._dm10 = None
        self._somf = None
        self._fast = None

    def _responder(self):
        """Hızlı yanıt çözücüsü; kapsam dışındaki hesaplarda (ör. yoğunluk uydurmasız HF) None."""
        if self._fast is None:
            from ..fast import cphf, mag
            try:
                self._fast = (mag.Responder(self.mf),)
            except cphf.Unsupported:
                self._fast = (None,)
        return self._fast[0]

    # ---- yoğunluklar
    def dms(self):
        dm = self.mf.make_rdm1()
        return np.asarray(dm) if self.unrestricted else np.asarray([dm * .5, dm * .5])

    # ---- yanıt denklemi
    def _vresp(self):
        if self.unrestricted:
            return self.mf.gen_response(hermi=2)
        return self.mf.gen_response(singlet=True, hermi=2)

    def _solve(self, h1, s1):
        """Birinci mertebe orbitaller (sanal bölüm). h1, s1: AO matrisleri; h1 spin başına [ns][x, nao, nao]."""
        fast = self._responder()
        if fast is not None:
            return fast.imaginary(h1, s1)
        ns = len(self.c)
        nset = np.asarray(h1[0]).shape[0]
        orbo = [c[:, o > 0] for c, o in zip(self.c, self.occ)]
        h1mo = [np.einsum('xpq,pi,qj->xij', h1[s], self.c[s], orbo[s], optimize=True) for s in range(ns)]
        if s1 is None:
            s1mo = [np.zeros_like(h) for h in h1mo]
        else:
            s1mo = [np.einsum('xpq,pi,qj->xij', s1, self.c[s], orbo[s], optimize=True) for s in range(ns)]
        shapes = [(h.shape[1], h.shape[2]) for h in h1mo]
        sizes = [a * b for a, b in shapes]
        vresp = self._vresp()
        fac = 1.0 if self.unrestricted else 2.0

        def vind(mo1):
            mo1 = np.asarray(mo1).reshape(-1, sum(sizes))
            n = mo1.shape[0]
            dm1, off = [], 0
            for s in range(ns):
                x = mo1[:, off:off + sizes[s]].reshape(n, *shapes[s])
                off += sizes[s]
                d = np.einsum('pi,xij,qj->xpq', self.c[s], x * fac, orbo[s], optimize=True)
                dm1.append(d - d.transpose(0, 2, 1))
            v = vresp(np.asarray(dm1) if self.unrestricted else dm1[0])
            v = [v[0], v[1]] if self.unrestricted else [v]
            out = [np.einsum('xpq,pi,qj->xij', np.asarray(v[s]).reshape(n, *self.c[s].shape[:1], -1), self.c[s], orbo[s],
                             optimize=True).reshape(n, -1) for s in range(ns)]
            return np.hstack(out).ravel()

        if self.unrestricted:
            from pyscf.scf import ucphf
            mo1, _ = ucphf.solve(vind, self.e, self.occ, tuple(h1mo), tuple(s1mo), CPHF_CYCLES, CPHF_TOL, verbose=0)
            return [np.asarray(m).reshape(nset, *shapes[s]) for s, m in enumerate(mo1)]
        from pyscf.scf import cphf
        mo1, _ = cphf.solve(vind, self.e[0], self.occ[0], h1mo[0], s1mo[0], CPHF_CYCLES, CPHF_TOL, verbose=0)
        return [np.asarray(mo1).reshape(nset, *shapes[0])]

    def _dm1(self, mo1):
        """Spin başına birinci mertebe yoğunluk (sanal bölümün antisimetrik matrisi)."""
        out = []
        for s, x in enumerate(mo1):
            d = np.einsum('pi,xij,qj->xpq', self.c[s], x, self.c[s][:, self.occ[s] > 0], optimize=True)
            out.append(d - d.transpose(0, 2, 1))
        return out

    # ---- manyetik alan uyarısı (GIAO)
    def h10(self):
        """∂F/∂B'nin sanal bölümü (GIAO), spin başına; çözücü tepkime alanı dahil."""
        if self._responder() is not None:
            from ..fast import mag
            h = mag.fock_giao(self.mf)
        else:
            h = self._library_h10()
        for extra in (self._solvent_h10(), self._point_h10()):
            if extra is not None:
                h = [x + extra for x in h]
        s1 = -self.mol.intor_asymmetric('int1e_igovlp', 3)
        return h, s1

    def _library_h10(self):
        mf = self.mf
        if self.unrestricted:
            if self.dft:
                from pyscf.prop.nmr import uks as mod
            else:
                from pyscf.prop.nmr import uhf as mod
        elif self.dft:
            from pyscf.prop.nmr import rks as mod
        else:
            from pyscf.prop.nmr import rhf as mod
        obj = mod.NMR(mf)
        obj.verbose = 0
        obj.chkfile = None
        h = obj.get_fock(mf.make_rdm1())
        return [np.array(h[0]), np.array(h[1])] if self.unrestricted else [np.array(h)]

    def _solvent_h10(self):
        """PCM yüzey yüklerinin potansiyelinin GIAO türevi: V = −Σ q_k (μν|k), Im⟨μg|V|ν⟩ = −Σ c_k (ig μν|k)."""
        sv = self.solvent
        if sv is None:
            return None
        inter, surf = getattr(sv, '_intermediates', None), getattr(sv, 'surface', None)
        if not inter or not surf or 'q_sym' not in inter:
            raise QMError('E_UNSUP', 'Bu çözücü modeliyle manyetik özellik hesaplanamıyor', hint='PCM, C-PCM ya da SMD seçin')
        return self._charge_h10(np.asarray(surf['grid_coords']), np.asarray(inter['q_sym']).ravel(), np.asarray(surf['charge_exp']) ** 2)

    def _point_h10(self):
        """Dış nokta yüklerin ve düzgün alanın potansiyelinin GIAO türevi."""
        pc = ptchg.static(self.mf)
        return None if pc is None else self._charge_h10(pc[0], pc[1])

    def _charge_h10(self, xyz, q, expnt=None):
        """V = −Σ q_k ⟨μ|1/|r − R_k||ν⟩ potansiyelinin GIAO türevinin sanal bölümü; expnt: Gauss yayılmış yüklerin üsleri."""
        from pyscf import gto
        nao = self.mol.nao_nr()
        out = np.zeros((3, nao, nao))
        block = max(20, int(2e8 / (8 * 3 * nao * nao)))
        name = self.mol._add_suffix('int3c2e_ig1')
        for p0 in range(0, len(q), block):
            p1 = min(len(q), p0 + block)
            fake = gto.fakemol_for_charges(xyz[p0:p1], **({} if expnt is None else {'expnt': expnt[p0:p1]}))
            pm = self.mol + fake
            nb = self.mol.nbas
            v = pm.intor(name, comp=3, aosym='s1', shls_slice=(0, nb, 0, nb, nb, nb + fake.nbas))
            out += np.einsum('xijk,k->xij', v, q[p0:p1])
        out = .5 * (out - out.transpose(0, 2, 1))
        return out  # V = −Σ q(μν|k) olduğundan işaret: −(−Σ q ig) = +Σ q ig

    def mo10(self):
        if self._mo10 is None:
            h, s1 = self.h10()
            self._mo10 = self._solve(h, s1)
            self._dm10 = self._dm1(self._mo10)
        return self._mo10

    def dm10(self):
        self.mo10()
        return self._dm10

    # ---- NMR
    def shielding(self, points):
        """Verilen noktalarda (Bohr) perdeleme tensörü (ppm): (toplam, dia, para)."""
        mol = self.mol
        ppm = _nist().ALPHA ** 2 * 1e6
        dm0 = self.dms().sum(0)
        fac = 1.0 if self.unrestricted else 2.0
        dm1 = sum(self.dm10()) * fac
        dia, para = [], []
        for r in points:
            with mol.with_rinv_origin(r):
                h11 = mol.intor('int1e_giao_a11part', comp=9)
                e = np.einsum('xij,ij->x', h11, dm0).reshape(3, 3)
                e = e - np.eye(3) * e.trace()
                e += np.einsum('xij,ij->x', mol.intor('int1e_a01gp', comp=9), dm0).reshape(3, 3)
                h01 = mol.intor_asymmetric('int1e_prinvxp', 3)
            dia.append(e * ppm)
            # antisimetrik dm1 zaten x − xᵀ: ek katsayı 1
            para.append(np.einsum('xji,yij->xy', dm1, h01) * ppm)
        dia, para = np.asarray(dia), np.asarray(para)
        return dia + para, dia, para

    def magnetizability_au(self):
        if self.unrestricted:
            raise QMError('E_UNSUP', 'Manyetik duygunluk yalnız kapalı kabukta hesaplanır')
        if self.solvent is not None:
            raise QMError('E_UNSUP', 'Manyetik duygunluk gaz fazında hesaplanır')
        if self.dft:
            from pyscf.prop.magnetizability import rks as mod
        else:
            from pyscf.prop.magnetizability import rhf as mod
        m = mod.Magnetizability(self.mf)
        m.verbose = 0
        m.chkfile = None
        m.max_cycle_cphf = CPHF_CYCLES
        ni = getattr(self.mf, '_numint', None)
        if ni is None:
            return np.asarray(m.kernel())
        orig = ni.block_loop

        def block_loop(*a, **k):
            k.pop('blksize', None)      # eklentinin verdiği boyut blok katı değil; motor kendisi seçsin
            return orig(*a, **k)

        ni.block_loop = block_loop
        try:
            return np.asarray(m.kernel())
        finally:
            del ni.block_loop

    def couplings(self, pairs, spin_dipole=True, fc_only=False):
        """İndirgenmiş eşleşme tensörleri K (au, α⁴ dahil) çiftler için: dict(fc, sd, pso, dso)."""
        if self.unrestricted:
            raise QMError('E_UNSUP', 'J eşleşmeleri yalnız kapalı kabukta hesaplanır')
        fast = self._responder()
        if fast is not None:
            from ..fast import mag
            return mag.couplings(fast, [tuple(p) for p in pairs], spin_dipole, fc_only)
        from pyscf.prop.ssc import rhf as mod
        obj = mod.SpinSpinCoupling(self.mf)
        obj.verbose = 0
        obj.chkfile = None
        obj.nuc_pair = [tuple(p) for p in pairs]
        obj.max_cycle_cphf = CPHF_CYCLES
        obj.conv_tol = CPHF_TOL
        mf = self.mf
        fc = mod.make_fc(obj, obj.nuc_pair)
        if fc_only:
            return {'fc': fc}
        out = {'fc': fc}
        if spin_dipole:
            out['sd'] = mod.make_fcsd(obj, obj.nuc_pair) - fc
        out['pso'] = mod.make_pso(obj, self.mol, obj.solve_mo1()[0], mf.mo_coeff, mf.mo_occ)
        out['dso'] = mod.make_dso(obj, self.mol, mf.make_rdm1())
        return out

    # ---- EPR
    def somf(self):
        """Ortalama alan spin–yörünge operatörü (sanal bölüm; (α²/4) çarpanı dahil), bileşen başına nao×nao."""
        if self._somf is None:
            if self.mol.has_ecp():
                raise QMError('E_UNSUP', 'Spin–yörünge terimleri tüm elektronlu temel set gerektirir',
                              hint='Çekirdek potansiyeli (ECP) içermeyen bir temel set seçin')
            from ..fast.mag import somf_two_electron
            h = self.mol.intor_asymmetric('int1e_pnucxp', 3)
            h2 = somf_two_electron(self.mol, [c[:, o > 0] for c, o in zip(self.c, self.occ)], 1.0 if self.unrestricted else 2.0)
            self._somf = (h + h2) * _nist().ALPHA ** 2 / 4
        return self._somf

    def g_shift(self):
        """Δg katkıları (3×3): kütle düzeltmesi (RMC), ayar düzeltmesi (GC, etkin yüklerle), yörünge–SOC (OZ)."""
        mol = self.mol
        if mol.has_ecp():
            self.somf()
        from pyscf.prop.gtensor import uhf as g
        obj = g.GTensor(self.mf)
        obj.verbose = 0
        obj.dia_soc2e = False
        dm = self.dms()
        S = mol.spin * .5
        dia = np.asarray(g.dia(obj, dm, None))
        rmc = -float(np.einsum('ij,ji', mol.intor('int1e_kin'), dm[0] - dm[1])) / S * _nist().ALPHA ** 2
        gc = dia - rmc * np.eye(3)
        d = self.dm10()
        oz = -np.einsum('xji,yij->xy', d[0] - d[1], self.somf()) / S / .5
        return {'rmc': rmc * np.eye(3), 'gc': gc, 'oz': oz}

    def hyperfine(self, atoms, isotopes, soc=True):
        """A tensörleri (MHz): dict(fc=skaler, dip=3×3, orb=3×3) her atom için."""
        nist = _nist()
        mol = self.mol
        dm = self.dms()
        spin = dm[0] - dm[1]
        S = mol.spin * .5
        to_mhz = nist.HARTREE2J / nist.PLANCK * 1e-6
        nm = .5 * nist.E_MASS / nist.PROTON_MASS
        d1 = None
        if soc:
            h = self.somf()
            mo1 = self._solve([h, -h], None)
            d1 = sum(self._dm1(mo1))
        out = []
        for a, (_, _, gn) in zip(atoms, isotopes):
            pref = nist.ALPHA ** 2 * (abs(nist.G_ELECTRON) / 2) * gn * nm / (2 * S) * to_mhz
            ao = mol.eval_gto('GTOval', mol.atom_coord(a).reshape(1, 3))[0]
            fc = pref * 8 * np.pi / 3 * float(ao @ spin @ ao)
            dip = pref * np.einsum('xyij,ji->xy', quadrupole_integrals(mol, a), spin)
            orb = np.zeros((3, 3))
            if d1 is not None:
                with mol.with_rinv_origin(mol.atom_coord(a)):
                    pso = -mol.intor_asymmetric('int1e_prinvxp', 3)
                # −⟨⟨h_PSO; h_SOC⟩⟩: sanal yanıtla iz; (α²/4) SOMF içinde, 2·α²... önek pref ile
                orb = pref * 2 * np.einsum('xij,yij->xy', pso, d1)
            out.append({'fc': fc, 'dip': dip, 'orb': orb})
        return out

    # ---- EFG
    def efg(self, atoms):
        """Elektrik alan gradyanı tensörü V (au), çekirdek konumunda (elektron + öteki çekirdekler + dış nokta yükler)."""
        mol = self.mol
        dm = self.dms().sum(0)
        xyz, z = mol.atom_coords(), mol.atom_charges()
        pc = getattr(self.mf, 'point_charges', None)
        if pc is not None:
            xyz, z = np.vstack([xyz, pc[0]]), np.concatenate([z, pc[1]])
        out = []
        for a in atoms:
            el = np.einsum('xyij,ji->xy', quadrupole_integrals(mol, a), dm)
            nuc = np.zeros((3, 3))
            for b in range(len(z)):
                if b != a:
                    d = xyz[b] - xyz[a]
                    r = np.linalg.norm(d)
                    nuc += z[b] * (3 * np.outer(d, d) - r * r * np.eye(3)) / r ** 5
            out.append(nuc - el)
        return out


def quadrupole_integrals(mol, a):
    """⟨μ|(3 r r − r²)/r⁵|ν⟩, izsiz (nokta katkısı 4π/3 δ ile ayıklanmış)."""
    nao = mol.nao_nr()
    with mol.with_rinv_origin(mol.atom_coord(a)):
        h = mol.intor('int1e_ipiprinv', 9).reshape(3, 3, nao, nao) + mol.intor('int1e_iprinvip', 9).reshape(3, 3, nao, nao)
    h = h + h.transpose(0, 1, 3, 2)
    ao = mol.eval_gto('GTOval', mol.atom_coord(a).reshape(1, 3))
    fc = 4 * np.pi / 3 * np.einsum('ip,iq->pq', ao, ao)
    for k in range(3):
        h[k, k] += fc
    return h


# ---------------------------------------------------------------- özetler
def shielding_summary(t):
    """σ_iso ve anizotropi: Δσ = σ₃₃ − (σ₁₁+σ₂₂)/2 (asal bileşenler artan sırada, simetrik bölümden)."""
    t = np.asarray(t, dtype=float)
    w = np.linalg.eigvalsh(.5 * (t + t.T))
    return {'iso': float(np.trace(t) / 3), 'aniso': float(w[2] - .5 * (w[0] + w[1])), 'principal': w.tolist(), 'tensor': t.tolist()}


def efg_summary(sym, v):
    v = np.asarray(v, dtype=float)
    w, ax = np.linalg.eigh(.5 * (v + v.T))
    o = np.argsort(np.abs(w))           # |Vxx| ≤ |Vyy| ≤ |Vzz|
    w, ax = w[o], ax[:, o]
    eta = float((w[0] - w[1]) / w[2]) if abs(w[2]) > 1e-8 else 0.0
    out = {'tensor_au': v.tolist(), 'principal_au': w.tolist(), 'Vzz_au': float(w[2]), 'eta': min(1.0, abs(eta)), 'axis_zz': ax[:, 2].tolist()}
    q = QUADRUPOLE.get(sym.capitalize())
    if q:
        out.update({'isotope': q[0], 'I': q[1], 'Q_barn': q[2], 'CQ_MHz': float(w[2] * q[2] * CQ_MHZ)})
    return out


def g_summary(shift):
    """Toplam g = gₑ + Δg; asal değerler √eig(g gᵀ)."""
    ge = abs(_nist().G_ELECTRON)
    d = sum(np.asarray(v) for v in shift.values())
    g = ge * np.eye(3) + d
    w, ax = np.linalg.eigh(g @ g.T)
    p = np.sqrt(w)
    return {'tensor': g.tolist(), 'principal': p.tolist(), 'axes': ax.T.tolist(), 'iso': float(p.mean()), 'ge': ge,
            'shift_ppm': ((p - ge) * 1e6).tolist(), 'shift_iso_ppm': float((p.mean() - ge) * 1e6),
            'contrib_ppm': {k: float(np.trace(np.asarray(v)) / 3 * 1e6) for k, v in shift.items()}}


def hyperfine_summary(sym, iso, a):
    dip = .5 * (a['dip'] + a['dip'].T)
    orb = a['orb']
    t = a['fc'] * np.eye(3) + dip + .5 * (orb + orb.T)
    w, ax = np.linalg.eigh(t)
    return {'el': sym, 'isotope': iso[0], 'I': iso[1], 'gn': iso[2], 'tensor_MHz': t.tolist(), 'principal_MHz': w.tolist(), 'axes': ax.T.tolist(),
            'iso_MHz': float(np.trace(t) / 3), 'fc_MHz': float(a['fc']), 'dip_MHz': np.linalg.eigvalsh(dip).tolist(),
            'orb_iso_MHz': float(np.trace(orb) / 3)}


def coupling_hz(k_au, gi, gj):
    """İndirgenmiş eşleşme (au) → J (Hz)."""
    nist = _nist()
    unit = nist.HARTREE2J / nist.PLANCK * (.5 * nist.E_MASS / nist.PROTON_MASS) ** 2
    return float(k_au * unit * gi * gj)


def coupling_k_si(k_au):
    """İndirgenmiş eşleşme (au) → K (10¹⁹ T² J⁻¹): K = 4π² J / (h γ_i γ_j)."""
    nist = _nist()
    # J = h γ_i γ_j K / 4π², γ = g μ_N / ħ → K = J h / (g_i g_j μ_N²)
    mu_n = nist.NUC_MAGNETON
    return coupling_hz(k_au, 1.0, 1.0) * nist.PLANCK / mu_n ** 2 * 1e-19


# ---------------------------------------------------------------- halkalar (NICS)
def neighbours(symbols, coords_ang):
    """Kovalent yarıçaplardan bağ çizgesi: her atomun komşu listesi."""
    from pyscf.data import radii

    from ..geom import Z_OF
    x = np.asarray(coords_ang, dtype=float)
    rc = np.array([radii.COVALENT[Z_OF[s.lower()]] * BOHR for s in symbols])
    n = len(symbols)
    return [[j for j in range(n) if j != i and np.linalg.norm(x[i] - x[j]) < 1.25 * (rc[i] + rc[j])] for i in range(n)]


def bond_distances(symbols, coords_ang):
    """Atom çiftleri arasındaki en kısa bağ sayısı; bağlı değilse None."""
    nb = neighbours(symbols, coords_ang)
    out = []
    for i in range(len(nb)):
        d, layer = {i: 0}, [i]
        while layer:
            nxt = []
            for u in layer:
                for v in nb[u]:
                    if v not in d:
                        d[v] = d[u] + 1
                        nxt.append(v)
            layer = nxt
        out.append([d.get(j) for j in range(len(nb))])
    return out


def rings(symbols, coords_ang, max_size=8):
    """En küçük halkalar (3–max_size): atomlar, merkez (Å) ve düzlem normali."""
    x = np.asarray(coords_ang, dtype=float)
    nb = neighbours(symbols, coords_ang)
    n = len(nb)
    found = {}
    for i in range(n):
        for j in nb[i]:
            if j < i:
                continue
            # i–j bağı üstünden en kısa halka: j'den i'ye bu bağ kullanılmadan BFS
            prev, layer = {j: None}, [j]
            while layer and i not in prev:
                nxt = []
                for u in layer:
                    for v in nb[u]:
                        if v in prev or (u == j and v == i):
                            continue
                        prev[v] = u
                        nxt.append(v)
                layer = nxt
            if i in prev:
                ring, u = [], i
                while u is not None:
                    ring.append(u)
                    u = prev[u]
                if 3 <= len(ring) <= max_size:
                    found.setdefault(tuple(sorted(ring)), ring)
    out = []
    for ring in found.values():
        p = x[ring]
        c = p.mean(0)
        _, s, vt = np.linalg.svd(p - c)
        out.append({'atoms': [int(k) for k in ring], 'center': c, 'normal': vt[2],
                    'planarity': float(s[2] / np.sqrt(len(ring)))})
    return sorted(out, key=lambda r: r['atoms'])
