"""Geometri iyileştirme (minimum). Küçük ve orta sistemlerde iç koordinatlı iyileştirici,
büyük sistemlerde (ya da istenirse) motorun kendi iyileştiricisi kullanılır."""
from .. import constraints as C, engines, oniom_opt, optimizer, progress
from ..errors import QMError
from ..job import task
from ..level import TIGHT_BINDING
from .common import collect, prepare

NATIVE_ABOVE = 200  # bu atom sayısının üstünde motorun kendi iyileştiricisi


@task('opt')
def optimize(ctx, step, mol):
    level = prepare(ctx, step)
    opts = dict(step.get('options') or {})
    conv = opts.get('convergence') or 'normal'
    if conv not in optimizer.CRITERIA:
        raise QMError('E_INPUT', f'Bilinmeyen yakınsama düzeyi: {conv}')
    maxcycles = max(1, min(2000, int(opts.get('maxcycles') or 200)))
    which = opts.get('optimizer') or 'auto'
    n = len(mol.symbols)
    fixed = C.parse(opts.get('constraints'), n)
    ctext = C.to_text(fixed) if fixed else opts.get('constraints_text')
    native = which == 'native' or (which == 'auto' and n > NATIVE_ABOVE and not ctext)
    if native and level['method'] in TIGHT_BINDING:
        opts['engine'] = 'binary'  # kütüphane arabiriminin kendi iyileştiricisi yok
    eng = engines.make(ctx, level, mol, step.get('solvent'), opts)
    if native and not eng.native_opt:
        native = False
    traj = optimizer.Trajectory(ctx, mol)
    try:
        if level.get('oniom') and which != 'cartesian' and oniom_opt.usable(eng, len({i for c in fixed if c['type'] in ('atom', 'xyz') for i in c['atoms']})):
            converged, final, cycles, energies = oniom_opt.run(eng, ctx, mol, conv, maxcycles, fixed, traj)
            which = 'micro'
        elif native:
            converged, final, cycles, energies = optimizer.run_native(eng, ctx, mol, conv, maxcycles, traj)
        else:
            converged, final, cycles, energies = optimizer.run_smart(
                eng, ctx, mol, conv, maxcycles, constraints=ctext, traj=traj, preopt=opts.get('preopt') is not False, fixed=fixed)
        mol = mol.with_coords(final.tolist())
        # Son geometrideki özellikler (motor son adımı zaten hesapladıysa aynı geometride yeniden hesap ucuzdur)
        eng.energy_gradient(mol.coords, need_grad=False)
        res = {'converged': bool(converged), 'cycles': int(cycles), 'optimizer': 'micro' if which == 'micro' else 'native' if native else 'internal',
               'convergence': conv, 'trajectory': traj.name, 'opt_energies_Eh': energies,
               'files': [{'name': traj.name, 'kind': 'trajectory'}]}
        if fixed:
            res['constraints'] = [{**c, 'final': C.measure(final, c['type'], c['atoms']) if c['type'] not in ('atom', 'xyz') else None}
                                  for c in fixed]
        progress.emit('file', name=traj.name, kind='trajectory')
        collect(eng, ctx, mol, level, res)
    finally:
        eng.close()
    if not converged:
        raise QMError('E_OPT', f'İyileştirme {cycles} döngüde yakınsamadı',
                      hint='Son geometriden sürdürün ya da döngü sınırını artırın', partial=res)
    return res, mol
