"""Titreşim frekansları, IR/Raman ve termokimya.

Hessian: HF/DFT'de analitik (çözücülü olanlar dahil; dispersiyon katkısı sayısal), aksi hâlde
(yarı-ampirik, kuvvet alanı, RO referans, Fermi bulanıklaştırma, VV10) analitik gradyanların
merkezi farkı. IR yoğunlukları dipol türevlerinden (analitikte aynı CPHF yanıtından, sayısalda
aynı yer değiştirmelerdeki dipollerden). Raman isteğe bağlı (HF/DFT). Termokimya RRHO ya da
yarı-RRHO; T, P, izotop, ölçek ve simetri sayısı seçilebilir.
"""
import json

import numpy as np

from .. import engines, progress
from ..errors import QMError
from ..job import task
from ..level import AB_INITIO, BASIS_SET, NDDO
from ..props import hessian as hess_mod
from ..props import masses as mass_mod
from ..props import raman as raman_mod
from ..props import roa as roa_mod
from ..props import vcd as vcd_mod
from ..props.thermo import BAV_DEFAULT, FREQ0_DEFAULT, point_group, symmetry_number, thermo
from ..props.vib import harmonic, ir_intensities
from ..units import HARTREE_KCAL
from .common import collect, prepare

INLINE_MODES_MAX_ATOMS = 60   # bu atom sayısına kadar modlar result.json'a da yazılır
STATIONARY = (3e-4, 4.5e-4)   # rms ve en büyük kuvvet (Eh/Bohr): normal iyileştirme ölçütü


def _float(opts, key, default, lo=None, hi=None, name=None):
    v = opts.get(key, default)
    try:
        v = float(default if v in (None, '') else v)
    except (TypeError, ValueError) as e:
        raise QMError('E_INPUT', f'{name or key} geçersiz') from e
    if (lo is not None and v < lo) or (hi is not None and v > hi):
        raise QMError('E_INPUT', f'{name or key} {lo}–{hi} aralığında olmalı')
    return v


def thermo_options(opts):
    return {
        'temperature': _float(opts, 'temperature', 298.15, 1.0, 10000.0, 'Sıcaklık'),
        'pressure_atm': _float(opts, 'pressure', 1.0, 1e-6, 1e6, 'Basınç'),
        'qrrho': bool(opts.get('qrrho', False)),
        'qrrho_enthalpy': bool(opts.get('qrrho_enthalpy', False)),
        'freq0': _float(opts, 'qrrho_freq0', FREQ0_DEFAULT, 1.0, 1000.0, 'Yarı-RRHO eşik frekansı'),
        'bav': _float(opts, 'qrrho_bav', BAV_DEFAULT, 1e-50, 1e-40, 'Ortalama eylemsizlik momenti'),
        'freq_scale': _float(opts, 'freq_scale', 1.0, 0.5, 1.5, 'Frekans ölçek çarpanı'),
        'zpe_scale': _float(opts, 'zpe_scale', opts.get('freq_scale', 1.0) or 1.0, 0.5, 1.5, 'ZPE ölçek çarpanı'),
    }


@task('freq')
def frequencies(ctx, step, mol):
    level = prepare(ctx, step)
    opts = dict(step.get('options') or {})
    th_opts = thermo_options(opts)
    want_roa = bool(opts.get('roa'))
    want_raman = bool(opts.get('raman')) or want_roa
    laser = _float(opts, 'raman_nm', 532.0 if want_roa else 0.0, 0.0, 100000.0, 'Lazer dalga boyu') if want_raman else 0.0
    if laser and laser < 100:
        raise QMError('E_INPUT', 'Lazer dalga boyu 100–100000 nm aralığında olmalı')
    want_vcd = bool(opts.get('vcd'))
    which = opts.get('hessian') or 'auto'
    if which not in ('auto', 'analytic', 'numeric'):
        raise QMError('E_INPUT', f'Bilinmeyen Hessian yöntemi: {which}')
    if want_raman and level['method'] not in AB_INITIO:
        raise QMError('E_UNSUP', 'Raman aktiviteleri yalnız HF ve DFT ile hesaplanır',
                      hint='Raman için HF ya da DFT yöntemi seçin')
    if want_vcd and level['method'] not in AB_INITIO:
        raise QMError('E_UNSUP', 'VCD yalnız HF ve DFT ile hesaplanır', hint='VCD için HF ya da DFT yöntemi seçin')
    if want_roa and not laser:
        raise QMError('E_INPUT', 'ROA için lazer dalga boyu gerekir')
    if laser:
        from .nmr import check_level
        check_level(level, 'ROA' if want_roa else 'Lazer dalga boyuna bağlı Raman')
    step_ang = _float(opts, 'step', hess_mod.STEP_ANG, 1e-4, 0.05, 'Sayısal Hessian adımı')
    masses = mass_mod.masses(mol.symbols, opts.get('isotopes'))

    eng = engines.make(ctx, level, mol, step.get('solvent'), opts)
    try:
        e0, g = eng.energy_gradient(mol.coords, need_grad=True)
        res = {'files': []}
        gn = np.sqrt((np.asarray(g) ** 2).sum(1))
        grms, gmax = float(np.sqrt((gn * gn).mean())), float(gn.max())
        res['force_rms'] = grms
        res['force_max'] = gmax
        res['gradient_EhBohr'] = np.round(g, 10).tolist()
        collect(eng, ctx, mol, level, res, gas_reference=False)
        warnings = res.setdefault('warnings', [])
        if (grms > STATIONARY[0] or gmax > STATIONARY[1]) and not opts.get('project_gradient'):
            w = {'code': 'W_NONSTATIONARY',
                 'msg': f'Frekanslar durağan olmayan bir noktada hesaplandı (rms kuvvet {grms:.2e} Eh/Bohr); '
                        'sonuçlar yaklaşıktır, önce geometriyi iyileştirin'}
            warnings.append(w)
            progress.emit('warn', **w)

        # ---- Hessian ----
        an = None
        reason = None
        if which != 'numeric':
            if hasattr(eng, 'analytic_hessian_reason'):
                reason = eng.analytic_hessian_reason()
            if not reason:
                eng.want_axial = want_vcd
                progress.emit('hess', done=0, total=1, analytic=True)
                an = eng.hessian()
            if which == 'analytic' and an is None:
                raise QMError('E_UNSUP', reason or 'Bu yöntemde analitik Hessian yok',
                              hint='Hessian yöntemini "kendiliğinden" ya da "sayısal" yapın')
        if an is not None:
            h, apt = an
            source = 'analytic'
            progress.emit('hess', done=1, total=1, analytic=True)
        else:
            h, apt = hess_mod.numeric(eng, mol.coords, step_ang=step_ang, dipole=True)
            source = 'numeric'
            # Motor son yer değiştirmede kaldı; özellikler (ve Raman) için başlangıç geometrisine dön
            eng.energy_gradient(mol.coords, need_grad=False)
        if reason and level['method'] in BASIS_SET:
            res['hessian_note'] = reason

        project_grad = bool(opts.get('project_gradient'))
        vib = harmonic(mol.coords, h, masses, gradient=np.asarray(g) if project_grad else None)
        if project_grad:
            res['projected_gradient'] = True
        freqs = vib['freqs_cm']
        ir = ir_intensities(vib['norm_mode'], apt) if apt is not None else None
        if ir is None:
            w = {'code': 'W_NO_IR', 'msg': 'Bu yöntemde dipol türevleri alınamadı; IR yoğunlukları yok'}
            warnings.append(w)
            progress.emit('warn', **w)

        rot = aat = None
        if want_vcd:
            aat = getattr(eng, 'aat', None) if source == 'analytic' else None
            if aat is None or apt is None:
                w = {'code': 'W_NO_VCD', 'msg': 'VCD analitik ikinci türev ister; bu düzeyde hesaplanamadı'}
                warnings.append(w)
                progress.emit('warn', **w)
            else:
                rot = vcd_mod.rotational_strengths(vib['norm_mode'], apt, aat)

        act = depol = roa = dtens = None
        if laser:
            omega = roa_mod.HC_NM_EH / laser
            eng.level = dict(eng.level, scf=dict(eng.level['scf'], conv='verytight'))
            dtens = roa_mod.derivatives(eng, mol.coords, omega, want_roa)
            act, depol, roa = roa_mod.activities(dtens, vib['norm_mode'], freqs, omega)
            res['raman_nm'] = laser
            eng.energy_gradient(mol.coords, need_grad=False)
        elif want_raman:
            act, depol, dtens = raman_mod.activities(eng, mol.coords, vib, tensors=True, force=bool(opts.get('raman_tensor')))
            if np.abs(np.asarray(eng.coords) - mol.coords).max() > 1e-9:
                eng.energy_gradient(mol.coords, need_grad=False)

        # ---- Termokimya ----
        group = point_group(mol.symbols, mol.coords)
        sigma = opts.get('symmetry_number')
        sigma_auto = symmetry_number(group)
        try:
            sigma = float(sigma) if sigma not in (None, '', 'auto') else sigma_auto
        except (TypeError, ValueError) as e:
            raise QMError('E_INPUT', 'Simetri sayısı geçersiz') from e
        th = thermo(e0, freqs, masses, mol.coords, mult=mol.mult, sym_number=sigma, **th_opts)
        th['point_group'] = group
        th['sym_number_auto'] = sigma_auto
        if level['method'] in NDDO:
            w = {'code': 'W_THERMO_HOF', 'msg': 'Bu yöntemde enerji oluşum ısısıdır; termokimya düzeltmeleri '
                                               'oluşum ısısına eklenir ve yaklaşıktır'}
            warnings.append(w)
            progress.emit('warn', **w)

        imag = [float(f) for f in freqs if f < 0]
        if imag:
            msg = (f'{len(imag)} sanal frekans (en büyüğü {min(imag):.1f} cm⁻¹)' if len(imag) > 1
                   else f'1 sanal frekans ({imag[0]:.1f} cm⁻¹)')
            w = {'code': 'W_IMAG', 'msg': msg + ': yapı bir minimum değil', 'imag_cm': imag}
            warnings.append(w)
            progress.emit('warn', **w)

        n = len(mol.symbols)
        modes_r = np.round(vib['modes'], 6).tolist()
        modes_doc = {'schema': 1, 'natoms': n, 'freqs_cm': np.round(freqs, 4).tolist(), 'modes': modes_r,
                     'symbols': mol.symbols, 'coords': np.round(np.asarray(mol.coords), 8).tolist()}
        with open(ctx.path('modes.json'), 'w', encoding='utf-8') as f:
            json.dump(modes_doc, f, separators=(',', ':'))
        res['files'].append({'name': 'modes.json', 'kind': 'modes'})
        progress.emit('file', name='modes.json', kind='modes')
        np.save(ctx.path('hessian.npy'), np.asarray(h, dtype=float))
        res['files'].append({'name': 'hessian.npy', 'kind': 'hessian'})
        if apt is not None:
            # Arayüz izotop değişince IR yoğunluklarını bununla yeniden hesaplar (js/thermo.js)
            np.save(ctx.path('apt.npy'), np.asarray(apt, dtype=float))
            res['files'].append({'name': 'apt.npy', 'kind': 'apt'})
        if rot is not None:
            np.save(ctx.path('aat.npy'), np.asarray(aat, dtype=float))
            res['files'].append({'name': 'aat.npy', 'kind': 'aat'})

        if dtens is not None:
            # Atom başına tensör türevleri: arayüz izotop değişince Raman ve ROA şiddetlerini bununla yeniden hesaplar
            np.save(ctx.path('scatter.npy'), np.asarray(dtens, dtype=float).reshape(3 * n, -1))
            res['files'].append({'name': 'scatter.npy', 'kind': 'scatter'})

        res.update({
            'hessian': source,
            'freqs_cm': np.round(freqs, 4).tolist(),
            'ir_kmmol': np.round(ir, 4).tolist() if ir is not None else None,
            'vcd_rot': np.round(rot, 4).tolist() if rot is not None else None,
            'raman_activity': [None if a is None else round(a, 4) for a in act] if act else None,
            'raman_depol': [None if a is None else round(a, 4) for a in depol] if depol else None,
            'roa_invariants': [None if a is None else [round(v, 5) for v in a] for a in roa] if want_roa else None,
            'reduced_mass_amu': np.round(vib['reduced_mass_amu'], 5).tolist(),
            'force_const_mdyn': np.round(vib['force_const_mdyn'], 5).tolist(),
            'masses_amu': [round(m, 8) for m in masses],
            'isotopes': {str(k): int(v) for k, v in (opts.get('isotopes') or {}).items()},
            'imaginary': len(imag),
            'rotor': vib['rotor'],
            'modes_file': 'modes.json',
            'thermo': th,
            'thermo_options': th_opts,
            'zpe_kcal': th['ZPE'] * HARTREE_KCAL,
        })
        if n <= INLINE_MODES_MAX_ATOMS:
            res['modes'] = modes_r
        if eng.solvent_info():
            from .common import solvation_energy
            solvation_energy(eng, ctx, mol, level, res)
    finally:
        eng.close()
    return res, mol
