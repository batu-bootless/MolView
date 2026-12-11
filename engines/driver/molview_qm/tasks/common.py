"""İş türlerinin ortak yardımcıları: düzey hazırlama, sonuç toplama, dosya yazma."""
import numpy as np

from .. import progress
from ..level import AB_INITIO, label, normalize


def prepare(ctx, step):
    """Adımın düzeyini doğrular; önceki adımla aynı düzeyse yoğunluk okunabilsin diye işaretler."""
    level = normalize(step.get('level'))
    prev = getattr(ctx, 'prev_level', None)
    ctx.prev_level_same = bool(prev) and prev.get('method') == level.get('method') and \
        prev.get('basis') == level.get('basis') and prev.get('xc') == level.get('xc')
    return level


def collect(engine, ctx, mol, level, res, molden=True):
    """Motor özelliklerini, yöntem satırını, son geometriyi ve dosyaları sonuca ekler."""
    props = engine.properties()
    warnings = props.pop('warnings', [])
    res.update(props)
    res['level'] = level
    res['method_label'] = label(level)
    res['natoms'] = len(mol.symbols)
    res['charge'] = mol.charge
    res['mult'] = mol.mult
    files = res.setdefault('files', [])
    with open(ctx.path('final.xyz'), 'w', encoding='utf-8') as f:
        e = (res.get('energy') or {}).get('total_Eh')
        f.write(mol.xyz(f'E={e:.10f}' if e is not None else ''))
    res['geometry'] = 'final.xyz'
    res['atoms'] = [[s, *np.round(c, 8).tolist()] for s, c in zip(mol.symbols, mol.coords)]
    files.append({'name': 'final.xyz', 'kind': 'geometry'})
    progress.emit('file', name='final.xyz', kind='geometry')
    if molden and level['method'] in AB_INITIO and hasattr(engine, 'write_molden'):
        name = engine.write_molden()
        if name:
            res['orbitals_file'] = name
            files.append({'name': name, 'kind': 'orbitals'})
            progress.emit('file', name=name, kind='orbitals')
    for name, kind in engine.files():
        files.append({'name': name, 'kind': kind})
    if warnings:
        res.setdefault('warnings', []).extend(warnings)
        for w in warnings:
            progress.emit('warn', **w)
    if level['method'] in AB_INITIO:
        ctx.prev_chk = ctx.path('chk.h5')
    ctx.prev_level = level
    return res
