"""EPR: g tensörü, aşırı ince yapı (A) tensörleri ve dört kutup eşleşmesi (açık kabuk, U referans).

g = gₑ + Δg_RMC + Δg_GC + Δg_OZ/SOC (GIAO; ayar düzeltmesinde etkin çekirdek yükleri, yörünge payında
ortalama alan spin–yörünge operatörü). A = Fermi değme + spin–dipol + yörünge (spin–yörünge) payı, MHz.
S ≥ 1 için sıfır alan yarılması (D) hesaplanmaz.
"""
from .. import progress
from ..errors import QMError
from ..geom import Z_OF
from ..job import task
from ..props import magnetic as mag
from .common import collect, prepare
from .nmr import atom_list, check_level, efg_block, run_scf, warn


@task('epr')
def epr(ctx, step, mol):
    level = prepare(ctx, step)
    opts = dict(step.get('options') or {})
    check_level(level, 'EPR')
    if mol.spin < 1:
        raise QMError('E_MULT', 'EPR için çiftleşmemiş elektron gerekir', hint='Çokluğu 2 ya da daha büyük seçin')
    want_g, want_a = opts.get('g', True) is not False, opts.get('hfc', True) is not False
    if not (want_g or want_a):
        raise QMError('E_INPUT', 'g tensörü ya da A tensörlerinden en az biri seçilmeli')
    atoms = atom_list(opts.get('atoms'), len(mol.symbols), 'EPR')
    eng = run_scf(ctx, step, mol, level, opts)
    try:
        res = {'files': []}
        collect(eng, ctx, mol, level, res)
        m = mag.Magnetic(eng._base_mf())
        pm = m.mol
        if pm.has_ecp():
            raise QMError('E_UNSUP', 'EPR tüm elektronlu temel set gerektirir',
                          hint='Çekirdek potansiyeli (ECP) içermeyen bir temel set seçin')
        out = {'S': mol.spin / 2, 'spin_orbit': 'somf'}
        if mol.spin > 1:
            warn(res, 'W_ZFS', 'S ≥ 1: sıfır alan yarılması (D, E) hesaba katılmaz; g ve A tensörleri verilir')
        if any(Z_OF[s.lower()] > 36 for s in mol.symbols):
            warn(res, 'W_EPR_REL', 'Ağır atom var: göreli etkiler yalnız spin–yörünge düzeyinde; A değerleri nitelikseldir')
        progress.emit('status', msg='Spin–yörünge operatörü hazırlanıyor')
        m.somf()
        if want_g:
            progress.emit('status', msg='g tensörü (GIAO) hesaplanıyor')
            out['g'] = mag.g_summary(m.g_shift())
        if want_a:
            progress.emit('status', msg='Aşırı ince yapı tensörleri hesaplanıyor')
            iso = [mag.nucleus(mol.symbols[a], epr=True) for a in atoms]
            sel = [(a, i) for a, i in zip(atoms, iso) if i[2] != 0.0]
            hf = m.hyperfine([a for a, _ in sel], [i for _, i in sel], soc=opts.get('soc', True) is not False)
            out['hfc'] = [{'atom': a, **mag.hyperfine_summary(mol.symbols[a], i, h)} for (a, i), h in zip(sel, hf)]
        if opts.get('efg'):
            out['efg'] = efg_block(m, mol)
        res['epr'] = out
    finally:
        eng.close()
    return res, mol
