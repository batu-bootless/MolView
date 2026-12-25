"""NMR: GIAO perdeleme tensörleri, kimyasal kayma referansı, J eşleşmeleri, manyetik duygunluk, EFG, NICS.

Çıktı (res['nmr']):
- shieldings: her atom için σ_iso, Δσ, asal değerler ve tensör (ppm); dia/para payları
- refs: çekirdek türü başına referans perdelemesi; δ = σ_ref − σ + δ_ref (aynı düzeyde hesaplanır,
  bkz. props/nmr_refs.py)
- couplings: J (Hz) ve K (10¹⁹ T² J⁻¹); Fermi değme, spin–dipol, para- ve diamanyetik spin–yörünge payları
- magnetizability: χ tensörü (au ve 10⁻⁶ cm³/mol)
- efg: elektrik alan gradyanı, dört kutup eşleşme sabiti C_Q ve asimetri η
- nics: halka merkezinde ve 1 Å üstünde NICS (= −σ, ppm), düzleme dik bileşen NICS_zz
Göreli etki yoktur; ağır atomların (Z > 36) ve ağır atoma bağlı çekirdeklerin kayması nitelikseldir.
"""
import numpy as np

from .. import engines, progress
from ..errors import QMError
from ..geom import Z_OF
from ..job import task
from ..level import AB_INITIO, functional, xc_name
from ..props import fields, magnetic as mag
from ..props import nmr_refs
from .common import collect, prepare

MAX_J_NUCLEI = 40


def check_level(level, what):
    """Manyetik özelliklerin desteklenmediği düzeyleri açık iletiyle geri çevirir."""
    if level['method'] not in AB_INITIO:
        raise QMError('E_UNSUP', f'{what} yalnız HF ve DFT ile hesaplanır', hint='HF ya da DFT yöntemi seçin')
    if level['ref'] == 'ro':
        raise QMError('E_UNSUP', f'{what} RO referansta hesaplanamıyor', hint='U referans seçin')
    if level['scf']['smearing'] > 0:
        raise QMError('E_UNSUP', f'{what} Fermi bulanıklaştırmasıyla hesaplanamaz', hint='Bulanıklaştırmayı kapatın')
    if level['method'] == 'dft':
        from pyscf.dft import libxc
        f = functional(level['xc'])
        x = xc_name(level['xc'])
        if libxc.xc_type(x) == 'MGGA':
            raise QMError('E_UNSUP', f'{what} meta-GGA fonksiyonellerde ({f["label"]}) desteklenmiyor',
                          hint='B3LYP, PBE0, ωB97X-D gibi GGA ya da melez bir fonksiyonel seçin')
        if f['builtin'] == 'vv10':
            raise QMError('E_UNSUP', f'{what} VV10 korelasyonlu fonksiyonellerde ({f["label"]}) desteklenmiyor',
                          hint='ωB97X-D ya da ωB97X-D3(BJ) seçin')


def run_scf(ctx, step, mol, level, opts):
    if opts.get('field'):
        raise QMError('E_UNSUP', 'Manyetik özellik hesabında dış elektrik alanı verilemez')
    eng = engines.make(ctx, level, mol, step.get('solvent'), opts)
    eng.level = dict(eng.level, scf=dict(eng.level['scf'], conv='verytight'))
    eng.energy_gradient(mol.coords, need_grad=False)
    return eng


def atom_list(v, natm, name):
    if v in (None, '', [], 'all'):
        return list(range(natm))
    if not isinstance(v, (list, tuple)):
        raise QMError('E_INPUT', f'{name}: atom listesi geçersiz')
    out = []
    for x in v:
        try:
            k = int(x)
        except (TypeError, ValueError) as e:
            raise QMError('E_INPUT', f'{name}: atom numarası geçersiz') from e
        if not 0 <= k < natm:
            raise QMError('E_INPUT', f'{name}: {k + 1}. atom yok')
        if k not in out:
            out.append(k)
    return out


def warn(res, code, msg):
    w = {'code': code, 'msg': msg}
    res.setdefault('warnings', []).append(w)
    progress.emit('warn', **w)


def efg_block(m, mol):
    out = []
    for a, v in enumerate(m.efg(range(len(mol.symbols)))):
        if m.mol.atom_nelec_core(a):
            continue                     # ECP'li atomda çekirdek çevresi yoğunluğu yok
        out.append({'atom': a, 'el': mol.symbols[a], **mag.efg_summary(mol.symbols[a], v)})
    return out


def _j_atoms(opts, mol, ecp_atoms):
    want = opts.get('j_atoms')
    if want not in (None, '', []):
        sel = atom_list(want, len(mol.symbols), 'J eşleşmesi')
    else:
        els = opts.get('j_elements') or ['H']
        if isinstance(els, str):
            els = [els]
        low = {str(e).lower() for e in els}
        sel = [i for i, s in enumerate(mol.symbols) if s.lower() in low or 'all' in low]
    return [i for i in sel if i not in ecp_atoms and mag.nucleus(mol.symbols[i])[2] != 0.0]


@task('nmr')
def nmr(ctx, step, mol):
    level = prepare(ctx, step)
    opts = dict(step.get('options') or {})
    check_level(level, 'NMR')
    want_j, want_chi = bool(opts.get('j')), bool(opts.get('chi'))
    want_efg, want_nics = bool(opts.get('efg')), bool(opts.get('nics'))
    jmode = str(opts.get('j_mode') or 'full').lower()
    if jmode not in ('full', 'fc'):
        raise QMError('E_INPUT', f'Bilinmeyen J eşleşmesi türü: {jmode}')
    atoms = atom_list(opts.get('atoms'), len(mol.symbols), 'NMR')
    if mol.spin and want_j:
        raise QMError('E_UNSUP', 'J eşleşmeleri yalnız kapalı kabukta hesaplanır', hint='Çokluğu 1 seçin ya da J eşleşmesini kapatın')

    eng = run_scf(ctx, step, mol, level, opts)
    try:
        if want_j and eng.ref != 'r':
            raise QMError('E_UNSUP', 'J eşleşmeleri U referansta hesaplanamıyor', hint='Referansı kendiliğinden (auto) seçin')
        res = {'files': []}
        collect(eng, ctx, mol, level, res)
        m = mag.Magnetic(eng._base_mf())
        pm = m.mol
        ecp = {a for a in range(pm.natm) if pm.atom_nelec_core(a)}
        out = {'kind': 'giao'}
        if mol.spin:
            warn(res, 'W_PNMR', 'Açık kabukta yalnız yörünge perdelemesi verilir; değme ve sözde değme kaymaları dahil değildir')
        if ecp:
            warn(res, 'W_NMR_ECP', 'Çekirdek potansiyelli (ECP) atomların perdelemesi hesaplanmadı')
        if any(Z_OF[s.lower()] > 36 for s in mol.symbols):
            warn(res, 'W_NMR_REL', 'Ağır atom var: göreli etkiler dahil olmadığından ona yakın çekirdeklerin kayması kesin değildir')

        progress.emit('status', msg='NMR perdeleme tensörleri (GIAO) hesaplanıyor')
        pts, tags = [], []
        for a in atoms:
            if a not in ecp:
                pts.append(pm.atom_coord(a))
                tags.append(('atom', a))
        rings = []
        if want_nics:
            rings = mag.rings(mol.symbols, mol.coords)
            for k, r in enumerate(rings):
                for h in (0.0, 1.0, -1.0):
                    pts.append((r['center'] + h * r['normal']) / mag.BOHR)
                    tags.append(('ring', k, h))
            if not rings:
                warn(res, 'W_NICS', 'Molekülde halka bulunamadı; NICS hesaplanmadı')
        total, dia, para = m.shielding(pts) if pts else ([], [], [])
        if pts and res.get('wavefunction_file'):
            # Perdeleme yoğunluğu yüzeyi sonradan bu yanıttan üretilir
            fields.save_dm1(ctx.path('nmr-dm1.npy'), -(1.0 if m.unrestricted else 2.0) * sum(m.dm10()))
            res['files'].append({'name': 'nmr-dm1.npy', 'kind': 'nmr_response'})
        shield, ring_s = [], {}
        for t, s, d, p in zip(tags, total, dia, para):
            if t[0] == 'atom':
                el = mol.symbols[t[1]]
                iso = mag.nucleus(el)
                shield.append({'atom': t[1], 'el': el, 'isotope': iso[0], 'I': iso[1], **mag.shielding_summary(s),
                               'dia': float(np.trace(d) / 3), 'para': float(np.trace(p) / 3)})
            else:
                ring_s[(t[1], t[2])] = s
        out['shieldings'] = shield
        if want_nics and rings:
            out['nics'] = [_nics(r, {h: ring_s[(k, h)] for h in (0.0, 1.0, -1.0)}, mol) for k, r in enumerate(rings)]

        if want_j:
            sel = _j_atoms(opts, mol, ecp)
            if len(sel) > MAX_J_NUCLEI:
                raise QMError('E_INPUT', f'J eşleşmesi için en çok {MAX_J_NUCLEI} çekirdek seçilebilir ({len(sel)} seçildi)')
            if len(sel) < 2:
                warn(res, 'W_J', 'J eşleşmesi için uygun en az iki çekirdek yok')
            else:
                out['couplings'] = _couplings(m, mol, sel, jmode)
                out['j_mode'] = jmode
        if want_efg:
            progress.emit('status', msg='Elektrik alan gradyanları hesaplanıyor')
            out['efg'] = efg_block(m, mol)
        if want_chi:
            if mol.spin or eng.ref != 'r':
                warn(res, 'W_CHI', 'Manyetik duygunluk yalnız kapalı kabukta hesaplanır; atlandı')
            elif m.solvent is not None:
                warn(res, 'W_CHI', 'Manyetik duygunluk yalnız gaz fazında hesaplanır; atlandı')
            elif ecp:
                warn(res, 'W_CHI', 'Manyetik duygunluk çekirdek potansiyeliyle (ECP) hesaplanamaz; atlandı')
            else:
                progress.emit('status', msg='Manyetik duygunluk hesaplanıyor')
                out['magnetizability'] = _chi(m.magnetizability_au())
        want_ref = opts.get('ref', 'auto')
        if want_ref != 'none':
            els = sorted({s['el'] for s in shield})
            out['refs'], missing = nmr_refs.references(ctx, level, step.get('solvent'), els)
            out['level_key'] = nmr_refs.level_key(level, step.get('solvent'))
            if missing:
                out['refs_missing'] = missing
        res['nmr'] = out
    finally:
        eng.close()
    return res, mol


def _nics(ring, s, mol):
    n = ring['normal']

    def zz(t):
        return -float(n @ (.5 * (t + t.T)) @ n)

    iso = {h: -float(np.trace(t) / 3) for h, t in s.items()}
    return {'atoms': ring['atoms'], 'label': ''.join(mol.symbols[a] for a in ring['atoms']), 'center': [float(x) for x in ring['center']],
            'normal': [float(x) for x in n], 'planarity_A': ring['planarity'], 'nics0': iso[0.0], 'nics0_zz': zz(s[0.0]),
            'nics1': .5 * (iso[1.0] + iso[-1.0]), 'nics1_zz': .5 * (zz(s[1.0]) + zz(s[-1.0])),
            'nics1_faces': [iso[1.0], iso[-1.0]]}


def _couplings(m, mol, sel, jmode):
    pairs = [(b, a) for i, a in enumerate(sel) for b in sel[i + 1:]]
    progress.emit('status', msg=f'J eşleşmeleri hesaplanıyor ({len(sel)} çekirdek, {len(pairs)} çift)')
    k = m.couplings(pairs, spin_dipole=jmode == 'full', fc_only=jmode == 'fc')
    dist = mag.bond_distances(mol.symbols, mol.coords)
    out = []
    for n, (b, a) in enumerate(pairs):
        ia, ib = mag.nucleus(mol.symbols[a]), mag.nucleus(mol.symbols[b])
        part = {name: mag.coupling_hz(np.trace(x[n]) / 3, ia[2], ib[2]) for name, x in k.items()}
        nb = dist[a][b]
        out.append({'i': a, 'j': b, 'label': f'{ia[0]}{mol.symbols[a]}–{ib[0]}{mol.symbols[b]}', 'nbonds': nb,
                    'J_Hz': float(sum(part.values())), 'parts_Hz': part,
                    'K_SI': mag.coupling_k_si(sum(float(np.trace(x[n]) / 3) for x in k.values()))})
    return out


def _chi(x):
    x = np.asarray(x, dtype=float)
    x = .5 * (x + x.T)
    w = np.linalg.eigvalsh(x)
    iso = float(np.trace(x) / 3)
    return {'tensor_au': x.tolist(), 'iso_au': iso, 'principal_au': w.tolist(), 'iso_cgs': iso * mag.CHI_CGS,
            'aniso_cgs': float(max(((w[i] - .5 * (w.sum() - w[i])) for i in (0, 2)), key=abs) * mag.CHI_CGS)}
