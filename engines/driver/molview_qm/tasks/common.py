"""İş türlerinin ortak yardımcıları: düzey hazırlama, sonuç toplama, dosya yazma."""
import numpy as np

from .. import engines, progress
from ..errors import QMError
from ..level import AB_INITIO, BASIS_SET, ONIOM_TASKS, label, normalize
from ..units import HARTREE_KCAL


def prepare(ctx, step):
    """Adımın düzeyini doğrular; önceki adımla aynı düzeyse yoğunluk okunabilsin diye işaretler."""
    level = normalize(step.get('level'))
    if level.get('oniom') and step.get('type') not in ONIOM_TASKS:
        raise QMError('E_UNSUP', 'Bu iş türü katmanlı (ONIOM) hesapla yapılmaz', hint='Tek nokta, iyileştirme, frekans, tarama, geçiş durumu, yol ya da dinamik seçin')
    if step.get('type') in ('opt', 'ts', 'td') and 'scf' in level:
        # Sıkı iyileştirme, gevşek SCF'nin gradyanda bıraktığı titreşimin (~10⁻⁵) altına inemez; bir ek döngü onu ~30 kat düşürür
        want = (step.get('options') or {}).get('convergence')
        if want in ('tight', 'verytight') and level['scf']['conv'] in ('loose', 'normal'):
            level['scf'] = dict(level['scf'], conv='tight')
    prev = getattr(ctx, 'prev_level', None)
    ctx.prev_level_same = bool(prev) and prev.get('method') == level.get('method') and \
        prev.get('basis') == level.get('basis') and prev.get('xc') == level.get('xc')
    return level


def solvation_energy(engine, ctx, mol, level, res):
    """Çözücülü hesapta aynı geometride gaz fazı tek nokta: ΔG_çöz = E(çözücü) − E(gaz).

    Elektrostatik modellerde (PCM, C-PCM, ddCOSMO, COSMO) değer yalnız kutuplanma katkısıdır; SMD,
    ALPB ve GBSA boşluk–dağılım–yapı (CDS) terimlerini de içerir."""
    info = engine.solvent_info()
    if not info:
        return
    res['solvent'] = info
    e_solv = (res.get('energy') or {}).get('total_Eh')
    if e_solv is None or engine.options.get('solvation_energy') is False:
        return
    progress.emit('status', msg='Çözme enerjisi için gaz fazında tek nokta hesaplanıyor')
    gas = engines.make(ctx, level, mol, None, dict(engine.options, chk_name='gas.h5', properties=[], cubes=None))
    try:
        if hasattr(gas, 'adopt') and hasattr(engine, 'adopt'):
            gas.adopt(engine, mol.coords)
        e_gas, _ = gas.energy_gradient(mol.coords, need_grad=False)
    finally:
        gas.close()
    d = float(e_solv - e_gas)
    res['energy']['gas_Eh'] = float(e_gas)
    res['solvation'] = {'dG_Eh': d, 'dG_kcal': d * HARTREE_KCAL,
                        'kind': 'total' if info['model'] in ('smd', 'alpb', 'gbsa') else 'electrostatic'}


def collect(engine, ctx, mol, level, res, molden=True, gas_reference=True):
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
    if molden and level['method'] in BASIS_SET and hasattr(engine, 'write_molden'):
        name = engine.write_molden()
        if name:
            res['orbitals_file'] = name
            files.append({'name': name, 'kind': 'orbitals'})
            progress.emit('file', name=name, kind='orbitals')
    if level['method'] in BASIS_SET and hasattr(engine, 'dump_wavefunction'):
        name = engine.dump_wavefunction()
        if name:
            res['wavefunction_file'] = name
            files.append({'name': name, 'kind': 'wavefunction'})
    extra_properties(engine, ctx, mol, level, res)
    for name, kind in engine.files():
        files.append({'name': name, 'kind': kind})
    if warnings:
        res.setdefault('warnings', []).extend(warnings)
        for w in warnings:
            progress.emit('warn', **w)
    if level['method'] in BASIS_SET:
        ctx.prev_chk = ctx.path('chk.h5')
    if gas_reference and engine.solvent_info():
        solvation_energy(engine, ctx, mol, level, res)
    ctx.prev_level = level
    return res


def extra_properties(engine, ctx, mol, level, res):
    """Ek analizler: istenen hacim verisi (küpler) ve kavramsal DFT tanımlayıcıları."""
    opts = engine.options or {}
    want = set(opts.get('properties') or [])
    cubes = opts.get('cubes')
    if (cubes or 'cubes' in want) and level['method'] in BASIS_SET:
        from ..props import cubes as cube_mod
        items = cubes or ['homo', 'lumo', 'density', 'esp_mapped']
        res['cubes'] = cube_mod.generate(engine.wavefunction(), items, opts.get('cube_grid') or 'medium', ctx.path,
                                         title=f"MolView {res.get('method_label', '')}")
        for c in res['cubes']:
            res.setdefault('files', []).append({'name': c['name'], 'kind': 'cube'})
    if 'qtaim' in want:
        if level['method'] not in BASIS_SET or not hasattr(engine, 'wavefunction'):
            w = {'code': 'W_QTAIM', 'msg': 'Yoğunluk topolojisi yalnız dalga işlevi veren yöntemlerle (HF, DFT) hesaplanır'}
            res.setdefault('warnings', []).append(w)
            progress.emit('warn', **w)
        else:
            from ..props import qtaim as qtaim_mod
            wfn = engine.wavefunction()
            if wfn is None:
                w = {'code': 'W_QTAIM', 'msg': 'Yoğunluk topolojisi için dalga işlevi bulunamadı'}
                res.setdefault('warnings', []).append(w)
                progress.emit('warn', **w)
            else:
                r = qtaim_mod.analyze(wfn, mol.symbols)
                for w in r.pop('warnings', []):
                    res.setdefault('warnings', []).append(w)
                if r.get('points'):
                    res['qtaim'] = r
    if 'cdft' in want:
        if level['method'] not in AB_INITIO:
            w = {'code': 'W_CDFT', 'msg': 'Kavramsal DFT tanımlayıcıları yalnız HF ve DFT ile hesaplanır'}
            res.setdefault('warnings', []).append(w)
            progress.emit('warn', **w)
            return
        from ..props import cdft
        e0 = (res.get('energy') or {}).get('total_Eh')
        q0 = (res.get('charges') or {}).get('hirshfeld')
        if q0 is None:
            q0 = engine.hirshfeld_charges()
        r = cdft.descriptors(ctx, level, mol, engine.solvent, opts, e0, q0, res.get('orbitals'))
        for w in r.pop('warnings', []):
            res.setdefault('warnings', []).append(w)
            progress.emit('warn', **w)
        res['cdft'] = r
