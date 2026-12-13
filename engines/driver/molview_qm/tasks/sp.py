"""Tek nokta enerji (ve istenirse kuvvetler)."""
import numpy as np

from .. import engines
from ..job import task
from .common import collect, prepare


@task('sp')
def single_point(ctx, step, mol):
    level = prepare(ctx, step)
    opts = step.get('options') or {}
    eng = engines.make(ctx, level, mol, step.get('solvent'), opts)
    try:
        want_grad = bool(opts.get('forces'))
        e, g = eng.energy_gradient(mol.coords, need_grad=want_grad)
        res = {}
        if want_grad and g is not None:
            res['gradient_EhBohr'] = np.round(g, 10).tolist()
            gn = np.sqrt((g * g).sum(1))
            res['force_rms'] = float(np.sqrt((gn * gn).mean()))
            res['force_max'] = float(gn.max())
        collect(eng, ctx, mol, level, res)
    finally:
        eng.close()
    return res, mol
