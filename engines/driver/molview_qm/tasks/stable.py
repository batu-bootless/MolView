"""SCF kararlılık analizi (iç ve dış), kararsızsa daha düşük enerjili çözüme geçiş.

İç kararsızlık: aynı referans türünde (R, U ya da RO) daha düşük enerjili bir çözüm vardır.
Dış kararsızlık: kısıtlı (R) çözüm, spin kısıtı kaldırıldığında (U) kararsızdır — ör. uzamış
bağlar, iki radikal merkezli sistemler. Seeger ve Pople, J. Chem. Phys. 66, 3045 (1977).
"""
from .. import engines, progress
from ..errors import QMError
from ..job import task
from ..level import AB_INITIO
from .common import collect, prepare


@task('stable')
def stability(ctx, step, mol):
    level = prepare(ctx, step)
    if level['method'] not in AB_INITIO:
        raise QMError('E_UNSUP', 'Kararlılık analizi yalnız HF ve DFT ile yapılır', hint='HF ya da DFT yöntemi seçin')
    opts = dict(step.get('options') or {})
    eng = engines.make(ctx, level, mol, step.get('solvent'), opts)
    try:
        eng.energy_gradient(mol.coords, need_grad=False)
        info = eng.stability(external=opts.get('external', True) is not False,
                             follow=opts.get('follow', True) is not False)
        res = {'files': []}
        collect(eng, ctx, mol, dict(level, ref=eng.ref), res)
        res['stability'] = info
        if info.get('switched'):
            w = {'code': 'W_STAB_SWITCH',
                 'msg': f"Kısıtlı çözüm kararsız; kısıtsız (U) çözüme geçildi (ΔE = {(info['final_Eh'] - info['initial_Eh']) * 627.5095:.2f} kcal/mol)"}
            res.setdefault('warnings', []).append(w)
            progress.emit('warn', **w)
    finally:
        eng.close()
    return res, mol
