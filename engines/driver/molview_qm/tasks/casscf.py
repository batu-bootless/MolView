"""Çok başvurulu hesap: CASCI / CASSCF (durum ortalaması), isteğe bağlı geometri iyileştirme ve NEVPT2."""
from .. import optimizer, progress
from ..errors import QMError
from ..job import task
from ..level import AB_INITIO
from .common import collect, prepare


@task('casscf')
def casscf(ctx, step, mol):
    from ..engines.cas_eng import CasEngine
    level = prepare(ctx, step)
    if level['method'] not in AB_INITIO:
        raise QMError('E_UNSUP', 'Başlangıç orbitalleri HF ya da DFT ile hesaplanmalı', hint='Yöntemi HF seçin')
    opts = dict(step.get('options') or {})
    eng = CasEngine(ctx, level, mol, step.get('solvent'), opts)
    res = {'files': []}
    traj = None
    try:
        if opts.get('optimize'):
            conv = opts.get('convergence') or 'normal'
            if conv not in optimizer.CRITERIA:
                raise QMError('E_INPUT', f'Bilinmeyen yakınsama düzeyi: {conv}')
            if eng.nevpt2:
                w = {'code': 'W_NEVPT2_OPT', 'msg': 'Geometri CASSCF düzeyinde iyileştirilir; NEVPT2 son geometride eklenir'}
                res.setdefault('warnings', []).append(w)
                progress.emit('warn', **w)
            traj = optimizer.Trajectory(ctx, mol)
            ok, final, cycles, energies = optimizer.run_smart(
                eng, ctx, mol, conv, max(1, min(2000, int(opts.get('maxcycles') or 200))), traj=traj, preopt=False, method='hf')
            mol = mol.with_coords(final.tolist())
            res.update(converged=bool(ok), cycles=int(cycles), optimizer='internal', convergence=conv, trajectory=traj.name, opt_energies_Eh=energies)
            res['files'].append({'name': traj.name, 'kind': 'trajectory'})
        eng.energy_gradient(mol.coords, need_grad=False)
        if eng.nevpt2:
            eng.add_nevpt2()
            eng.e_total = eng.cas['states'][eng.root]['E_nevpt2_Eh']
        collect(eng, ctx, mol, level, res, gas_reference=False)
        c = eng.cas
        c['label'] = eng.label()
        c['nevpt2'] = eng.nevpt2
        res['casscf'] = c
        res['energy']['casscf_Eh'] = c['states'][eng.root]['E_Eh']
        res['method_label'] = f"{'NEVPT2/' if eng.nevpt2 else ''}{eng.label()}/{res['method_label'].split('/', 1)[-1]}"
        lab = eng.label()
        act = [x for x in c['natocc']]
        dead = [i + 1 for i, x in enumerate(act) if x > 1.99 or x < 0.01]
        if dead and len(dead) < len(act):
            w = {'code': 'W_CAS_OCC', 'msg': f"{lab}: {len(dead)} aktif orbitalin doluluğu 2'ye ya da 0'a çok yakın; aktif uzay daraltılabilir"}
            res.setdefault('warnings', []).append(w)
            progress.emit('warn', **w)
        if traj is not None and not res['converged']:
            raise QMError('E_OPT', f"İyileştirme {res['cycles']} döngüde yakınsamadı",
                          hint='Son geometriden sürdürün ya da döngü sınırını artırın', partial=res)
    finally:
        eng.close()
    return res, mol
