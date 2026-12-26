"""Motor sarmalayıcıları: her biri aynı arayüzü (engines.base.Engine) sunar."""
from ..errors import QMError
from ..level import AB_INITIO, CORRELATED, FORCEFIELD, MLPOT, NDDO, TIGHT_BINDING


def make(ctx, level, mol, solvent=None, options=None):
    """Düzeye uygun motoru kurar. Büyük GFN sistemleri ve GFN-FF ikili dosyadaki motorla çalışır."""
    eng = _make(ctx, level, mol, solvent, options)
    eng.portable = True             # aynı tanımla başka süreçte de kurulabilir (molview_qm.pool)
    return eng


def _make(ctx, level, mol, solvent, options):
    m = level['method']
    options = options or {}
    if level.get('oniom'):
        from .oniom_eng import OniomEngine
        return OniomEngine(ctx, level, mol, solvent, options)
    if m in AB_INITIO:
        from .pyscf_eng import PySCFEngine
        return PySCFEngine(ctx, level, mol, solvent, options)
    if m in CORRELATED:
        from .corr_eng import CorrelatedEngine
        return CorrelatedEngine(ctx, level, mol, solvent, options)
    if m in TIGHT_BINDING:
        from ..paths import bin_path
        use_bin = options.get('engine') == 'binary'
        try:
            import tblite.interface  # noqa: F401
        except Exception:  # noqa: BLE001
            use_bin = True
        if use_bin:
            if not bin_path('xtb'):
                raise QMError('E_ENGINE', 'Yarı-ampirik motor pakette bulunamadı')
            from .xtb_eng import XtbEngine
            return XtbEngine(ctx, level, mol, solvent, options)
        from .tblite_eng import TBLiteEngine
        return TBLiteEngine(ctx, level, mol, solvent, options)
    if m in FORCEFIELD:
        from .xtb_eng import XtbEngine
        return XtbEngine(ctx, level, mol, solvent, options)
    if m in MLPOT:
        from .mlpot_eng import MLPotEngine
        return MLPotEngine(ctx, level, mol, solvent, options)
    if m in NDDO:
        from .mopac_eng import MopacEngine
        return MopacEngine(ctx, level, mol, solvent, options)
    raise QMError('E_UNSUP', f'Bilinmeyen yöntem: {m}')
