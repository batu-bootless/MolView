"""Etkileşim enerjisi ve temel set çakışma hatası (BSSE): counterpoise düzeltmesi.

Boys ve Bernardi, Mol. Phys. 19, 553 (1970). Her parça, bütün sistemin temel setinde (öteki parçaların atomları
hayalet) ve kendi temel setinde hesaplanır:
    ΔE(düzeltilmemiş) = E(AB) − Σ E_i(kendi seti)      ΔE(CP) = E(AB) − Σ E_i(bütün set)
    BSSE = ΔE(CP) − ΔE(düzeltilmemiş) ≥ 0 (pratikte)
İsteğe bağlı: parçaların gevşemesi (bozunma enerjisi) ve CP düzeltilmiş yüzeyde geometri iyileştirme
(E_CP = E(AB) + Σ [E_i(kendi) − E_i(bütün)]; Simon, Duran ve Dannenberg, J. Chem. Phys. 105, 11024 (1996)).
"""
import numpy as np

from .. import engines, optimizer, progress
from ..errors import QMError
from ..geom import Fragment, fragments_from
from ..job import task
from ..level import BASIS_SET
from ..units import HARTREE_KCAL
from .common import collect, prepare


class _Set:
    """Bütün sistem ve parçaların motorları; aynı geometride enerji ve (istenirse) gradyan."""

    def __init__(self, ctx, level, mol, frags, opts):
        plain = {'properties': [], 'corr_density': False}
        self.mol, self.frags = mol, frags
        self.full = engines.make(ctx, level, mol, None, opts)
        self.ghost, self.own = [], []
        for k, f in enumerate(frags):
            self.ghost.append(engines.make(ctx, level, f, None, dict(plain, ghosts=f.ghosts, chk_name=f'frag{k + 1}g.h5')))
            self.own.append(engines.make(ctx, level, f.alone(), None, dict(plain, chk_name=f'frag{k + 1}.h5')))

    def run(self, x, grad=False, say=True):
        x = np.asarray(x, dtype=float).reshape(-1, 3)

        def one(eng, xx, what):
            if say:
                progress.emit('status', msg=what)
            eng.ctx.prev_level_same = False
            return eng.energy_gradient(xx, need_grad=grad)
        e, g = one(self.full, x, 'Bütün sistem hesaplanıyor')
        eg, eo = [], []
        gt = None if not grad else np.array(g)
        n = len(self.frags)
        for k, f in enumerate(self.frags):
            a, ga = one(self.ghost[k], x, f'Parça {k + 1}/{n}: bütün temel sette')
            b, gb = one(self.own[k], x[f.real], f'Parça {k + 1}/{n}: kendi temel setinde')
            eg.append(float(a))
            eo.append(float(b))
            if grad:
                gt -= ga
                gt[f.real] += gb
        return float(e), eg, eo, gt

    def energy_gradient(self, coords, need_grad=True):
        """CP düzeltilmiş yüzey (iyileştirici bu arayüzü kullanır)."""
        e, eg, eo, g = self.run(coords, grad=need_grad, say=False)
        return e + sum(eo) - sum(eg), g

    def close(self):
        for q in [self.full, *self.ghost, *self.own]:
            q.close()


@task('bsse')
def bsse(ctx, step, mol):
    level = prepare(ctx, step)
    if level['method'] not in BASIS_SET:
        raise QMError('E_UNSUP', 'BSSE yalnız temel set kullanan yöntemlerde (HF, DFT, MP2, CCSD…) tanımlıdır')
    if step.get('solvent'):
        raise QMError('E_UNSUP', 'BSSE hesabı gaz fazında yapılır', hint='Çözücüyü kapatın')
    opts = dict(step.get('options') or {})
    frags = fragments_from(mol, opts.get('fragments'))
    if (level.get('ref') == 'r') and any(f.mult > 1 for f in frags):
        raise QMError('E_MULT', 'Açık kabuklu parça R referansla hesaplanamaz', hint='Referansı otomatik ya da U yapın')
    res = {'files': []}
    s = _Set(ctx, level, mol, frags, opts)
    try:
        if opts.get('optimize'):
            conv = opts.get('convergence') or 'normal'
            if conv not in optimizer.CRITERIA:
                raise QMError('E_INPUT', f'Bilinmeyen yakınsama düzeyi: {conv}')
            traj = optimizer.Trajectory(ctx, mol)
            ok, final, cycles, energies = optimizer.run_smart(
                s, ctx, mol, conv, max(1, min(2000, int(opts.get('maxcycles') or 200))), traj=traj, method=level['method'])
            mol = mol.with_coords(final.tolist())
            res.update(converged=bool(ok), cycles=int(cycles), optimizer='internal', convergence=conv, trajectory=traj.name, opt_energies_Eh=energies)
            res['files'].append({'name': traj.name, 'kind': 'trajectory'})
        e, eg, eo, _ = s.run(mol.coords)
        raw, cp = e - sum(eo), e - sum(eg)
        out = {'optimized': bool(opts.get('optimize')), 'E_complex_Eh': e, 'dE_raw_kcal': raw * HARTREE_KCAL, 'dE_cp_kcal': cp * HARTREE_KCAL,
               'bsse_kcal': (cp - raw) * HARTREE_KCAL, 'fragments': []}
        for k, f in enumerate(frags):
            out['fragments'].append({'atoms': [i + 1 for i in f.real], 'charge': f.charge, 'mult': f.mult, 'E_full_Eh': eg[k], 'E_own_Eh': eo[k],
                                     'bsse_kcal': (eo[k] - eg[k]) * HARTREE_KCAL,
                                     'nbasis_own': int(s.own[k].mf.mol.nao_nr()), 'nbasis_full': int(s.ghost[k].mf.mol.nao_nr())})
        if opts.get('relax'):
            tot = 0.0
            for k, f in enumerate(frags):
                f = Fragment(mol.symbols, mol.coords, f.real, f.charge, f.mult)
                alone = f.alone()
                er = eo[k]
                if len(alone.symbols) > 1:
                    progress.emit('status', msg=f'Parça {k + 1}/{len(frags)} tek başına iyileştiriliyor')
                    ok, _, _, en = optimizer.run_smart(
                        s.own[k], ctx, alone, opts.get('convergence') or 'normal', 200, emit=False, preopt=False, method=level['method'])
                    er = float(en[-1])
                    out['fragments'][k]['relaxed'] = bool(ok)
                out['fragments'][k]['E_relaxed_Eh'] = er
                d = (eo[k] - er) * HARTREE_KCAL
                out['fragments'][k]['deformation_kcal'] = d
                tot += d
            out['deformation_kcal'] = tot
            out['binding_cp_kcal'] = out['dE_cp_kcal'] + tot
        collect(s.full, ctx, mol, level, res)
        res['bsse'] = out
        if res.get('converged') is False:
            raise QMError('E_OPT', f"İyileştirme {res['cycles']} döngüde yakınsamadı",
                          hint='Son geometriden sürdürün ya da döngü sınırını artırın', partial=res)
    finally:
        s.close()
    return res, mol
