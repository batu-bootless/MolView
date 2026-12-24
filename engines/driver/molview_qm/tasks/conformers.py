"""Konformer araması ve topluluk (Boltzmann) ortalamaları.

Aşamalar:
 1. Başlangıçlar: dihedral ızgarası × halka biçimleri (molview_qm.confgen) + arayüzden gelen yapılar.
 2. GFN-FF iyileştirme, stereokimya/bağ denetimi, enerji penceresi, simetri eşdeğerli RMSD ile tekilleştirme.
 3. GFN2 iyileştirme (aynı eleme, dar pencere). Hesabın yöntemi GFN1 ise o, GFN-FF ise bu aşama yoktur.
 4. Hesabın yöntemi HF/DFT ya da NDDO ise en düşük K konformer o düzeyde iyileştirilir ya da tek noktası alınır.
 5. İsteğe bağlı frekans (serbest enerji; iyileştirmenin yapıldığı düzeyde) ve spektrum hesapları.

Aynı molekülün ayna eşi olan konformerler tek satırda g = 2 ile tutulur. Ağırlıklar E ya da G ile.
"""
import json
import os
import shutil
from concurrent.futures import ThreadPoolExecutor, as_completed

import numpy as np

from .. import confgen as CG
from .. import engines, optimizer, pool, progress
from ..errors import QMError
from ..job import TASKS, task
from ..level import AB_INITIO, FORCEFIELD, TIGHT_BINDING, label, normalize
from ..solvent import resolve
from ..units import HARTREE_KCAL
from .common import collect, prepare

SPECTRA = ('ir', 'raman', 'vcd', 'uv', 'nmr')
WINDOW_FF = 2.0      # ön eleme penceresi = istenen pencere × bu çarpan (kuvvet alanı sıralaması kabadır)
WINDOW_FF_MIN = 10.0  # kcal/mol


class SubContext:
    """Bir konformerin alt klasörü: ana işin dosyalarına dokunmaz."""

    def __init__(self, ctx, name, threads=None):
        self.workdir = ctx.path(name)
        os.makedirs(self.workdir, exist_ok=True)
        self.job = ctx.job
        self.threads = threads or ctx.threads
        self.mem_mb = ctx.mem_mb
        self.prev_level = None
        self.prev_level_same = False
        self.prev_chk = None

    def path(self, name):
        p = os.path.abspath(os.path.join(self.workdir, name))
        if not p.startswith(os.path.abspath(self.workdir) + os.sep):
            raise QMError('E_INPUT', 'Geçersiz dosya adı')
        return p

    def remove(self):
        shutil.rmtree(self.workdir, ignore_errors=True)


def _num(opts, key, default, lo, hi, name, integer=False):
    v = opts.get(key)
    try:
        v = float(default if v in (None, '') else v)
    except (TypeError, ValueError) as e:
        raise QMError('E_INPUT', f'{name} geçersiz') from e
    if not lo <= v <= hi:
        raise QMError('E_INPUT', f'{name} {lo:g}–{hi:g} aralığında olmalı')
    return int(v) if integer else v


def parse_options(opts):
    basis = opts.get('weights') or 'E'
    if basis not in ('E', 'G'):
        raise QMError('E_INPUT', f'Bilinmeyen ağırlık türü: {basis}')
    refine = opts.get('refine') or 'opt'
    if refine not in ('opt', 'sp'):
        raise QMError('E_INPUT', f'Bilinmeyen inceltme türü: {refine}')
    spectra = [str(s).lower() for s in (opts.get('spectra') or [])]
    bad = [s for s in spectra if s not in SPECTRA]
    if bad:
        raise QMError('E_INPUT', f'Bilinmeyen spektrum türü: {bad[0]}')
    return {
        'limit': _num(opts, 'max_start', 200, 1, 5000, 'Başlangıç sayısı', True),
        'keep': _num(opts, 'max_keep', 50, 1, 1000, 'En çok konformer', True),
        'top': _num(opts, 'top', 10, 1, 200, 'İnceltilecek konformer sayısı', True),
        'window': _num(opts, 'window', 6.0, 0.1, 100.0, 'Enerji penceresi'),
        'rmsd': _num(opts, 'rmsd', 0.25, 0.01, 2.0, 'RMSD eşiği'),
        'T': _num(opts, 'temperature', 298.15, 1.0, 5000.0, 'Sıcaklık'),
        'seed': _num(opts, 'seed', 1, 0, 2**31 - 1, 'Rastgele sayı tohumu', True),
        'min_weight': _num(opts, 'spectra_min_weight', 0.02, 0.0, 0.5, 'Spektrum için en küçük pay'),
        'weights': basis, 'refine': refine, 'spectra': spectra,
        'freq': bool(opts.get('freq')) or basis == 'G' or any(s in spectra for s in ('ir', 'raman', 'vcd')),
        'rings': opts.get('rings') is not False, 'amide': bool(opts.get('amide')),
        'prefilter': opts.get('prefilter') is not False,
    }


def _seeds(opts, natoms):
    out = []
    for s in opts.get('seeds') or []:
        try:
            x = np.asarray(s, dtype=float).reshape(-1, 3)
        except (TypeError, ValueError) as e:
            raise QMError('E_INPUT', 'Başlangıç yapısı okunamadı') from e
        if x.shape != (natoms, 3) or not np.isfinite(x).all():
            raise QMError('E_INPUT', 'Başlangıç yapısının atom sayısı molekülle aynı değil')
        out.append(x)
    return out


def _tb_solvent(solvent, res):
    """HF/DFT çözücüsünün yarı-ampirik karşılığı (ALPB); yoksa gaz fazı ve uyarı."""
    if not solvent or solvent.get('model') in (None, '', 'none', 'gas'):
        return None
    if solvent.get('model') in ('alpb', 'gbsa'):
        return solvent
    s = {'model': 'alpb', 'name': solvent.get('name')}
    try:
        resolve(s, 'tb')
        return s
    except QMError:
        _warn(res, 'W_CONF_GAS', 'Ön eleme gaz fazında yapıldı: bu çözücünün yarı-ampirik karşılığı yok')
        return None


def _warn(res, code, msg):
    w = {'code': code, 'msg': msg}
    res.setdefault('warnings', []).append(w)
    progress.emit('warn', **w)


# ---------------------------------------------------------------- aşamalar

def _optimize_tb(ctx, k, level, solvent, mol, x, conv, maxcycles, opts):
    """Tek konformer: motorun kendi iyileştiricisi, tek çekirdek, ayrı klasör. (E, X, yakınsadı) ya da None."""
    from ..engines.xtb_eng import XtbEngine
    sub = SubContext(ctx, f'conf.tmp/{k}', threads=1)
    last = {'e': None}

    def on_cycle(_c, e, _g, _x):
        if e is not None:
            last['e'] = e

    try:
        eng = XtbEngine(sub, level, mol.with_coords(np.asarray(x).tolist()), solvent, {'etemp': opts.get('etemp', 300.0)})
        ok, final, _ = eng.optimize(conv, maxcycles, on_cycle)
        if last['e'] is None or not np.isfinite(final).all():
            return None
        return last['e'], np.asarray(final), bool(ok)
    except QMError as e:
        if e.code in ('E_INPUT', 'E_UNSUP', 'E_SOLVENT', 'E_CANCEL'):
            raise
        return None                 # çok sıkışık başlangıç: bu yapı atlanır
    finally:
        sub.remove()


def _run_tb(ctx, stage, level, solvent, mol, coords, conv, maxcycles, opts):
    n = len(coords)
    out = [None] * n
    progress.emit('conf', stage=stage, label=label(level), done=0, total=n)
    with ThreadPoolExecutor(max_workers=max(1, min(ctx.threads, n))) as ex:
        fut = {ex.submit(_optimize_tb, ctx, k, level, solvent, mol, x, conv, maxcycles, opts): k for k, x in enumerate(coords)}
        done, best = 0, None
        try:
            for f in as_completed(fut):
                out[fut[f]] = f.result()
                done += 1
                if out[fut[f]] and (best is None or out[fut[f]][0] < best):
                    best = out[fut[f]][0]
                progress.emit('conf', stage=stage, done=done, total=n, E=best)
        except BaseException:
            for f in fut:
                f.cancel()
            raise
    return out


def _run_level(ctx, stage, level, solvent, mol, items, conv, maxcycles, opts, refine):
    """HF/DFT ya da NDDO: konformerler çekirdeklere bölüştürülerek (bellek yetmezse sırayla, bütün çekirdeklerle)."""
    progress.emit('conf', stage=stage, label=label(level), done=0, total=len(items))
    keep = {k: v for k, v in opts.items() if k not in ('properties', 'cubes', 'seeds')}
    at = {'n': 0, 'best': None}

    def local(k):
        sub = SubContext(ctx, f'conf.tmp/{k}')
        m = mol.with_coords(np.asarray(items[k]).tolist())
        try:
            eng = engines.make(sub, level, m, solvent, dict(keep, properties=[], cubes=None))
            try:
                if refine != 'opt':
                    return {'E': float(eng.energy_gradient(m.coords, need_grad=False)[0]), 'x': items[k], 'conv': True}
                ok, final, _, en = optimizer.run_smart(eng, sub, m, conv, maxcycles, emit=False, preopt=False)
                return {'E': float(en[-1]), 'x': final, 'conv': bool(ok)}
            finally:
                eng.close()
        finally:
            sub.remove()

    def done(_k, r):
        at['n'] += 1
        if not isinstance(r, QMError) and (at['best'] is None or r['E'] < at['best']):
            at['best'] = r['E']
        progress.emit('conf', stage=stage, done=at['n'], total=len(items), E=at['best'])
    cmds = [{'cmd': 'opt', 'level': level, 'solvent': solvent, 'options': keep, 'molecule': pool.molecule(mol, x),
             'conv': conv if refine == 'opt' else None, 'maxcycles': maxcycles, 'preopt': False} for x in items]
    out = []
    for r in pool.fan(ctx, mol, level, cmds, local, done):
        if isinstance(r, QMError):
            if r.code not in ('E_SCF', 'E_OPT'):
                raise r
            out.append(None)
        else:
            out.append((float(r['E']), np.asarray(r['x'], dtype=float), bool(r['conv'])))
    return out


def _select(g, match, ref, runs, window, rmsd, keep, stat, src=None, amide=False):
    """Aşama sonucu: bozulan, stereokimyası değişen, pencere dışı ve yinelenen yapıları eler.

    src: önceki aşamanın listesi (runs ile aynı sırada); kaç başlangıçtan geldiği ve ayna eşi bilgisi taşınır."""
    ok = []
    for k, r in enumerate(runs):
        if r is None:
            stat['failed'] += 1
        elif not g.same_as(r[1]):
            stat['broken'] += 1
        elif not CG.same_stereo(ref, CG.stereo_signs(g, r[1], amide)):
            stat['stereo'] += 1
        else:
            ok.append((*r, src[k] if src else {'n': 1, 'mirror': False}))
    if not ok:
        raise QMError('E_OPT', 'Hiçbir konformer bağ düzenini ve stereokimyayı koruyarak yakınsamadı',
                      hint='Önce yapıyı iyileştirin ya da kuvvet alanı ön elemesini kapatın')
    e = np.array([r[0] for r in ok]) * HARTREE_KCAL
    e -= e.min()
    inside = [k for k in range(len(ok)) if e[k] <= window]
    stat['window'] = len(ok) - len(inside)
    ok, e = [ok[k] for k in inside], e[inside]
    kept = CG.dedupe(match, [r[1] for r in ok], e, rmsd=rmsd, de=0.25)
    stat['duplicate'] = len(ok) - len(kept)
    stat['cut'] = max(0, len(kept) - keep)
    kept = kept[:keep]
    stat['out'] = len(kept)
    out = []
    for k in kept:
        e0, x, conv, _ = ok[k['i']]
        out.append({'E': e0, 'x': x, 'ok': conv, 'n': sum(ok[i][3]['n'] for i in k['members']),
                    'mirror': k['mirror'] or any(ok[i][3]['mirror'] for i in k['members'])})
    return out


def _stat(name, level, n):
    return {'name': name, 'label': label(level), 'in': n, 'failed': 0, 'broken': 0, 'stereo': 0, 'window': 0, 'duplicate': 0, 'cut': 0, 'out': 0}


# ---------------------------------------------------------------- frekans ve spektrumlar

def _sub_tasks(ctx, mol, todo, on_done, heavy=False):
    """Alt görevler: [(görev adı, düzey, çözücü, seçenekler, koordinat)] → sonuç sözlükleri; hata olursa yükselir."""
    def local(k):
        name, level, solvent, options, x = todo[k]
        sub = SubContext(ctx, f'conf.tmp/{name}-{k}')
        try:
            with progress.muted():
                return {'res': TASKS[name](sub, {'type': name, 'level': level, 'solvent': solvent, 'options': options}, mol.with_coords(np.asarray(x).tolist()))[0]}
        finally:
            sub.remove()
    cmds = [{'cmd': 'task', 'name': n, 'level': lv, 'solvent': s, 'options': o, 'molecule': pool.molecule(mol, x)} for n, lv, s, o, x in todo]
    out = pool.fan(ctx, mol, todo[0][1], cmds, local, lambda k, r: isinstance(r, QMError) or on_done(), heavy)
    for r in out:
        if isinstance(r, QMError):
            raise r
    return [r['res'] for r in out]


def _counter(stage, total):
    n = [0]

    def step():
        n[0] += 1
        progress.emit('conf', stage=stage, done=n[0], total=total)
    return step


def _frequencies(ctx, conf, level, solvent, mol, o, opts, res):
    todo = conf
    raman, vcd = 'raman' in o['spectra'], 'vcd' in o['spectra']
    if (raman or vcd) and level['method'] not in AB_INITIO:
        raise QMError('E_UNSUP', 'Raman ve VCD yalnız HF ve DFT ile hesaplanır', hint='Yöntemi HF ya da DFT seçin ya da bu spektrumları kapatın')
    keep = {k: opts[k] for k in ('qrrho', 'qrrho_enthalpy', 'qrrho_freq0', 'pressure', 'freq_scale', 'zpe_scale') if k in opts}
    progress.emit('conf', stage='freq', label=label(level), done=0, total=len(todo))
    nimag = 0
    options = {**keep, 'temperature': o['T'], 'raman': raman, 'vcd': vcd, 'solvation_energy': False, 'properties': []}
    rs = _sub_tasks(ctx, mol, [('freq', level, solvent, options, c['x']) for c in todo], _counter('freq', len(todo)), heavy=True)
    for c, r in zip(todo, rs):
        th = r['thermo']
        c['G'] = c['E'] + float(th['corr']['G'])
        c['zpe'] = float(th['corr']['zpe'])
        c['imaginary'] = int(r['imaginary'])
        nimag += 1 if c['imaginary'] else 0
        c['ir'] = {'freqs_cm': r['freqs_cm'], 'ir_kmmol': r.get('ir_kmmol'), 'raman_activity': r.get('raman_activity'), 'vcd_rot': r.get('vcd_rot')}
    if nimag:
        _warn(res, 'W_CONF_IMAG', f'{nimag} konformerde sanal frekans var: bunlar tam minimum değil, serbest enerjileri yaklaşıktır')


def _exchange(nmr, ops):
    """Konformerler arası hızlı geçişte birbirinin yerine geçen atomların (CH₃ H'leri, simetri eşdeğerleri, ayna
    eşlerinde enantiyotopik H'ler) perdeleme ve J ortalaması: iso_avg, J_avg. Diastereotopik H'ler ayrı kalır."""
    sh = {s['atom']: s for s in nmr['shieldings']}
    for orb in CG.orbits(sh, ops, lambda m, a: m[a]):
        v = float(np.mean([sh[a]['iso'] for a in orb]))
        for a in orb:
            sh[a]['iso_avg'] = v
    js = {(min(c['i'], c['j']), max(c['i'], c['j'])): c for c in nmr['couplings']}
    for orb in CG.orbits(js, ops, lambda m, k: (min(m[k[0]], m[k[1]]), max(m[k[0]], m[k[1]]))):
        v = float(np.mean([js[k]['J_Hz'] for k in orb]))
        for k in orb:
            js[k]['J_avg'] = v


def _spectra(ctx, conf, w, level, solvent, mol, o, opts, res, ops):
    """UV-Vis/ECD ve NMR: payı eşiğin üstündeki konformerler (en düşük enerjili her zaman)."""
    want = [s for s in ('uv', 'nmr') if s in o['spectra']]
    if not want:
        return None
    if level['method'] not in AB_INITIO:
        raise QMError('E_UNSUP', 'UV-Vis, ECD ve NMR spektrumu için HF ya da DFT düzeyi gerekir', hint='Spektrum düzeyi seçin')
    sel = [k for k in range(len(conf)) if w[k] >= o['min_weight'] or k == int(np.argmax(w))]
    total = len(sel) * len(want)
    progress.emit('conf', stage='spectra', label=label(level), done=0, total=total)
    options = {}
    if 'uv' in want:
        options['uv'] = {'kind': opts.get('td_kind') or 'tddft', 'nstates': _num(opts, 'nstates', 15, 1, 100, 'Durum sayısı', True),
                         'spin': 'singlet', 'nto_states': 0, 'properties': [], 'solvation_energy': False}
    if 'nmr' in want:
        options['nmr'] = {'j': bool(opts.get('nmr_j')), 'j_elements': ['H'], 'properties': [], 'solvation_energy': False}
    jobs = [(q, k) for q in want for k in sel]
    rs = _sub_tasks(ctx, mol, [('td' if q == 'uv' else q, level, solvent, options[q], conf[k]['x']) for q, k in jobs], _counter('spectra', total))
    for (q, k), r in zip(jobs, rs):
        if q == 'uv':
            conf[k]['uv'] = [{'E_eV': s['E_eV'], 'f': s['f'], 'R': s.get('R_velocity') if s.get('R_velocity') is not None else s.get('R_length')}
                             for s in r['excited']['states'] if s.get('f') is not None]
            continue
        n = r['nmr']
        conf[k]['nmr'] = {'shieldings': [{p: s[p] for p in ('atom', 'el', 'iso', 'aniso', 'principal', 'dia', 'para')} for s in n['shieldings']],
                          'couplings': n.get('couplings') or []}
        _exchange(conf[k]['nmr'], ops)
        res['nmr_refs'] = {'refs': n.get('refs') or {}, 'level_key': n.get('level_key')}
    return {'label': label(level), 'n': len(sel), 'coverage': float(sum(w[k] for k in sel)), 'min_weight': o['min_weight']}


# ---------------------------------------------------------------- görev

@task('conformers')
def conformers(ctx, step, mol):
    level = prepare(ctx, step)
    opts = dict(step.get('options') or {})
    o = parse_options(opts)
    solvent = step.get('solvent')
    conv = opts.get('convergence') or 'normal'
    if conv not in optimizer.CRITERIA:
        raise QMError('E_INPUT', f'Bilinmeyen yakınsama düzeyi: {conv}')
    maxcycles = max(1, min(2000, int(opts.get('maxcycles') or 200)))
    natoms = len(mol.symbols)
    if natoms < 3:
        raise QMError('E_INPUT', 'Konformer araması için en az üç atom gerekir')
    seeds = _seeds(opts, natoms)
    spec_level = normalize(opts['spectra_level']) if opts.get('spectra_level') else level
    if any(s in o['spectra'] for s in ('uv', 'nmr')) and spec_level['method'] not in AB_INITIO:
        raise QMError('E_UNSUP', 'UV-Vis, ECD ve NMR spektrumu için HF ya da DFT düzeyi gerekir', hint='Spektrum düzeyi seçin')
    res = {'files': []}
    tbs = _tb_solvent(solvent, res) if level['method'] in AB_INITIO else solvent
    if level['method'] not in AB_INITIO and level['method'] not in TIGHT_BINDING and level['method'] not in FORCEFIELD:
        tbs = None

    # 1. Başlangıçlar
    g = CG.Graph(mol.symbols, mol.coords)
    rot = CG.rotors(g, amide=o['amide'])
    corners = CG.flexible_corners(g) if o['rings'] else []
    starts, mode, possible = CG.generate(g, rot, corners, limit=o['limit'], seed=o['seed'])
    starts = starts + seeds
    ref = CG.stereo_signs(g, mol.coords, o['amide'])
    match = CG.Matcher(g)
    ops = CG.symmetry_ops(g, match, o['amide'])
    achiral = any(s < 0 for _, s in ops)
    progress.emit('status', msg=f'{len(rot)} dönebilir bağ, {len(starts)} başlangıç yapısı')
    shutil.rmtree(ctx.path('conf.tmp'), ignore_errors=True)

    stages = []
    conf = None
    items = [np.asarray(x) for x in starts]
    try:
        # 2. Kuvvet alanı ön elemesi
        ff = level['method'] in FORCEFIELD
        if o['prefilter'] or ff:
            lv = level if ff else normalize({'method': 'gfnff'})
            st = _stat('ff', lv, len(items))
            runs = _run_tb(ctx, 'ff', lv, tbs, mol, items, 'normal' if not ff else conv, max(maxcycles, 500), opts)
            win = o['window'] if ff else max(WINDOW_FF_MIN, WINDOW_FF * o['window'])
            conf = _select(g, match, ref, runs, win, o['rmsd'], o['keep'] if ff else 10 * o['keep'], st, amide=o['amide'])
            stages.append(st)
            items = [c['x'] for c in conf]
        # 3. Yarı-ampirik
        opt_level = level
        if not ff:
            lv = level if level['method'] in TIGHT_BINDING else normalize({'method': 'gfn2'})
            opt_level = lv
            st = _stat('tb', lv, len(items))
            runs = _run_tb(ctx, 'tb', lv, tbs, mol, items, 'tight', max(maxcycles, 500), opts)
            conf = _select(g, match, ref, runs, o['window'], o['rmsd'], o['keep'], st, conf, o['amide'])
            stages.append(st)
            # 4. Hesabın düzeyi
            if level['method'] not in TIGHT_BINDING:
                top = conf[:o['top']]
                st = _stat('refine', level, len(top))
                st['mode'] = o['refine']
                runs = _run_level(ctx, 'refine', level, solvent, mol, [c['x'] for c in top], conv, maxcycles, opts, o['refine'])
                conf = _select(g, match, ref, runs, max(o['window'], 100.0) if o['refine'] == 'sp' else o['window'], o['rmsd'], o['keep'], st, top, o['amide'])
                stages.append(st)
                if o['refine'] == 'opt':
                    opt_level = level
        notconv = sum(1 for c in conf if not c['ok'])
        if notconv:
            _warn(res, 'W_CONF_CONV', f'{notconv} konformerin iyileştirmesi tam yakınsamadı')
        for c in conf:
            c['g'] = CG.degeneracy(match, c['x'], achiral or c['mirror'], o['rmsd'])

        # 5. Frekans ve serbest enerji
        if o['freq']:
            _frequencies(ctx, conf, opt_level, solvent if opt_level is level else tbs, mol, o, opts, res)
        basis = o['weights'] if o['freq'] else 'E'
        val = np.array([c['G'] if basis == 'G' else c['E'] for c in conf]) * HARTREE_KCAL
        order = np.argsort(val, kind='stable')
        conf = [conf[k] for k in order]
        val = val[order]
        bz = CG.boltzmann(val, o['T'], [c['g'] for c in conf])
        w = bz.pop('weights')
        spec = _spectra(ctx, conf, w, spec_level, solvent, mol, o, opts, res, ops)
    finally:
        shutil.rmtree(ctx.path('conf.tmp'), ignore_errors=True)

    # Yapılar en kararlı konformere oturtulup tek dosyaya yazılır
    x0 = conf[0]['x']
    e0 = min(c['E'] for c in conf)
    g0 = min(c['G'] for c in conf) if o['freq'] else None
    rows = []
    inline = len(conf) * natoms <= 4000      # küçük topluluklarda yapılar sonuç kaydına da yazılır (projede dosya olmaz)
    with open(ctx.path('conformers.xyz'), 'w', encoding='utf-8') as f:
        for k, c in enumerate(conf):
            x = np.asarray(x0) if k == 0 else match.superpose(x0, c['x'])
            f.write(mol.with_coords(x.tolist()).xyz(f'konformer {k + 1} E={c["E"]:.10f} w={w[k]:.4f}'))
            row = {'id': k + 1, 'E_Eh': float(c['E']), 'dE_kcal': float((c['E'] - e0) * HARTREE_KCAL), 'g': int(c['g']), 'weight': float(w[k]),
                   'rmsd': 0.0 if k == 0 else float(match.rmsd(x0, c['x'])), 'hits': int(c['n']), 'converged': bool(c['ok']),
                   'dihedrals': [round(CG.dihedral(c['x'], *r['atoms']), 2) for r in rot]}
            if g0 is not None:
                row.update(G_Eh=float(c['G']), dG_kcal=float((c['G'] - g0) * HARTREE_KCAL), imaginary=c['imaginary'])
                row['ir'] = c['ir']
            for q in ('uv', 'nmr'):
                if c.get(q):
                    row[q] = c[q]
            if inline:
                row['xyz'] = np.round(x, 5).tolist()
            rows.append(row)
    res['files'].append({'name': 'conformers.xyz', 'kind': 'trajectory'})
    progress.emit('file', name='conformers.xyz', kind='trajectory')

    best = mol.with_coords(np.asarray(x0).tolist())
    eng = engines.make(ctx, level, best, solvent, opts)
    try:
        eng.energy_gradient(best.coords, need_grad=False)
        collect(eng, ctx, best, level, res)
    finally:
        eng.close()
    refs = res.pop('nmr_refs', None)
    res['conformers'] = {
        'list': rows, 'file': 'conformers.xyz', 'temperature': o['T'], 'weights': basis, 'ensemble': bz,
        'rotors': [{'bond': r['bond'], 'atoms': r['atoms'], 'kind': r['kind'], 'n': len(r['values'])} for r in rot],
        'rings': len(corners) and len({tuple(sorted(c[3])) for c in corners}), 'mode': mode, 'possible': int(min(possible, 10**15)),
        'starts': len(starts), 'seeds': len(seeds), 'stages': stages, 'achiral': achiral, 'rmsd': o['rmsd'], 'window': o['window'],
        'freq_label': label(opt_level) if o['freq'] else None, 'spectra': spec, 'nmr': refs, 'rmsd_atoms': len(match.idx),
        'permutations': len(match.perms), 'permutations_complete': match.complete,
    }
    with open(ctx.path('conformers.json'), 'w', encoding='utf-8') as f:
        json.dump(progress._clean({'schema': 1, 'symbols': mol.symbols, **res['conformers']}), f, ensure_ascii=False)  # noqa: SLF001
    res['files'].append({'name': 'conformers.json', 'kind': 'conformers'})
    return res, best
