"""Kimyasal kayma referansları: δ(X) = σ_ref − σ(X) + δ_ref.

Referans molekül hesapla aynı düzeyde (yöntem, temel set, çözücü) hesaplanır; geometrisi sabittir
(B3LYP-D3(BJ)/def2-TZVP ile iyileştirildi). Sonuç önce hazır tabloda (TABLE, gaz fazı), sonra
kullanıcının önbelleğinde (MOLVIEW_QM_CACHE/nmr-refs.json) aranır; yoksa hesaplanıp önbelleğe yazılır.

δ_ref sıfırdan farklıysa referans ikincildir (ölçülen kayması bilinen gaz molekülü):
- ¹⁷O: gaz H₂O, sıvı suya göre −36,1 ppm (Wasylishen ve Bryce 2002, J. Chem. Phys. 117, 10061)
- ³¹P: PH₃, %85 H₃PO₄'e göre −266,1 ppm (van Wüllen 2000, Phys. Chem. Chem. Phys. 2, 2137)
- ¹¹B: B₂H₆, BF₃·OEt₂'ye göre +16,6 ppm (Onak ve ark. 1959, J. Phys. Chem. 63, 1533)
"""
import json
import os

import numpy as np

from .. import progress
from ..errors import QMError
from ..geom import Molecule

VERSION = 1
# element → (bileşik anahtarı, δ_ref, bağlı olduğu ölçek)
REFERENCE = {
    'H': ('tms', 0.0, 'TMS'), 'C': ('tms', 0.0, 'TMS'), 'Si': ('tms', 0.0, 'TMS'),
    'N': ('ch3no2', 0.0, 'CH₃NO₂'), 'O': ('h2o', -36.1, 'H₂O (sıvı)'), 'F': ('cfcl3', 0.0, 'CFCl₃'),
    'P': ('ph3', -266.1, 'H₃PO₄ (%85)'), 'B': ('b2h6', 16.6, 'BF₃·OEt₂'),
}
COMPOUND = {
    'tms': 'Si(CH₃)₄', 'ch3no2': 'CH₃NO₂', 'h2o': 'H₂O (gaz)', 'cfcl3': 'CFCl₃', 'ph3': 'PH₃ (gaz)', 'b2h6': 'B₂H₆ (gaz)',
}
GEOMETRY = {
    'tms': [
        ('Si', 0.00000, 0.00000, 0.00000), ('C', 1.08541, 1.08541, 1.08541),
        ('H', 0.48191, 1.72947, 1.72947), ('H', 1.72947, 0.48191, 1.72947),
        ('H', 1.72947, 1.72947, 0.48191), ('C', 1.08541, -1.08541, -1.08541),
        ('H', 1.72947, -1.72947, -0.48191), ('H', 0.48191, -1.72947, -1.72947),
        ('H', 1.72947, -0.48191, -1.72947), ('C', -1.08541, 1.08541, -1.08541),
        ('H', -0.48191, 1.72947, -1.72947), ('H', -1.72947, 0.48191, -1.72947),
        ('H', -1.72947, 1.72947, -0.48191), ('C', -1.08541, -1.08541, 1.08541),
        ('H', -1.72947, -1.72947, 0.48191), ('H', -0.48191, -1.72947, 1.72947),
        ('H', -1.72947, -0.48191, 1.72947),
    ],
    'ch3no2': [
        ('C', -0.01402, -0.00007, -1.31208), ('N', -0.00449, 0.00000, 0.18551),
        ('O', 0.01439, 1.08363, 0.74033), ('O', 0.01242, -1.08356, 0.74056),
        ('H', 1.02754, 0.00056, -1.62812), ('H', -0.51168, 0.90384, -1.64603),
        ('H', -0.51073, -0.90449, -1.64602),
    ],
    'h2o': [
        ('O', 0.00000, 0.00000, 0.11550), ('H', 0.00000, 0.76501, -0.46896),
        ('H', 0.00000, -0.76501, -0.46896),
    ],
    'cfcl3': [
        ('C', -0.00539, 0.00000, 0.01267), ('F', -0.00788, 0.00000, 1.35330),
        ('Cl', 1.68081, 0.00000, -0.54543), ('Cl', -0.84699, 1.45943, -0.55005),
        ('Cl', -0.84699, -1.45943, -0.55005),
    ],
    'ph3': [
        ('P', -0.00004, 0.00000, 0.12950), ('H', 1.19207, 0.00000, -0.63977),
        ('H', -0.59605, 1.03237, -0.63985), ('H', -0.59605, -1.03237, -0.63985),
    ],
    'b2h6': [
        ('B', 0.00000, 0.00000, 0.87904), ('B', 0.00000, 0.00000, -0.87904),
        ('H', 0.97418, 0.00000, 0.00000), ('H', -0.97418, 0.00000, 0.00000),
        ('H', 0.00000, 1.03631, 1.45649), ('H', 0.00000, -1.03632, 1.45649),
        ('H', 0.00000, 1.03631, -1.45649), ('H', 0.00000, -1.03632, -1.45649),
    ],
}
# Hazır değerler: {düzey: {bileşik: {element: σ_iso (ppm)}}} (engines/tools/nmr_ref_table.py ile üretildi)
TABLE = {
    'b3lyp/def2-svp': {
        'tms': {'Si': 405.2754, 'C': 191.4883, 'H': 31.7145},
        'ch3no2': {'C': 130.948, 'N': -118.8972, 'O': -317.0235, 'H': 27.8696},
        'h2o': {'O': 341.8239, 'H': 31.4961},
        'cfcl3': {'C': 38.3484, 'F': 203.2225, 'Cl': 477.0128},
        'ph3': {'P': 619.6023, 'H': 29.7849},
        'b2h6': {'B': 94.8339, 'H': 29.0092},
    },
    'b3lyp/pcsseg-1': {
        'tms': {'Si': 338.6715, 'C': 181.291, 'H': 31.6759},
        'ch3no2': {'C': 115.5472, 'N': -153.0942, 'O': -377.8487, 'H': 27.5049},
        'h2o': {'O': 333.8788, 'H': 30.9439},
        'cfcl3': {'C': 26.5342, 'F': 161.5796, 'Cl': 346.212},
        'ph3': {'P': 567.1211, 'H': 29.5948},
        'b2h6': {'B': 80.6541, 'H': 29.0009},
    },
    'b3lyp/def2-tzvp': {
        'tms': {'Si': 315.3718, 'C': 184.0091, 'H': 31.9421},
        'ch3no2': {'C': 119.4512, 'N': -151.9928, 'O': -355.0648, 'H': 27.7953},
        'h2o': {'O': 330.4551, 'H': 31.6102},
        'cfcl3': {'C': 27.3273, 'F': 163.8974, 'Cl': 333.26},
        'ph3': {'P': 548.0813, 'H': 29.7783},
        'b2h6': {'B': 84.3059, 'H': 29.1017},
    },
    'b3lyp/6-311+g(2d,p)': {
        'tms': {'Si': 329.2215, 'C': 183.6695, 'H': 31.9845},
        'ch3no2': {'C': 119.4778, 'N': -149.7546, 'O': -352.8824, 'H': 27.7749},
        'h2o': {'O': 323.5594, 'H': 31.6296},
        'cfcl3': {'C': 29.6638, 'F': 158.7463, 'Cl': 351.3214},
        'ph3': {'P': 561.4041, 'H': 29.8087},
        'b2h6': {'B': 84.113, 'H': 29.1482},
    },
    'pbe0/pcsseg-1': {
        'tms': {'Si': 352.6806, 'C': 186.3502, 'H': 31.5616},
        'ch3no2': {'C': 121.2597, 'N': -145.9257, 'O': -370.0125, 'H': 27.3893},
        'h2o': {'O': 334.3569, 'H': 30.8445},
        'cfcl3': {'C': 37.0229, 'F': 167.0798, 'Cl': 378.2669},
        'ph3': {'P': 586.6406, 'H': 29.4167},
        'b2h6': {'B': 83.8272, 'H': 28.7959},
    },
    'pbe0/def2-tzvp': {
        'tms': {'Si': 332.1439, 'C': 188.5949, 'H': 31.7807},
        'ch3no2': {'C': 124.4376, 'N': -146.3964, 'O': -350.4694, 'H': 27.6798},
        'h2o': {'O': 332.2947, 'H': 31.4798},
        'cfcl3': {'C': 36.9087, 'F': 169.0477, 'Cl': 369.6663},
        'ph3': {'P': 570.5614, 'H': 29.5732},
        'b2h6': {'B': 86.1003, 'H': 28.8605},
    },
    'wb97x-d/pcsseg-1': {
        'tms': {'Si': 353.5565, 'C': 186.4461, 'H': 31.6746},
        'ch3no2': {'C': 119.8772, 'N': -154.1957, 'O': -372.088, 'H': 27.5117},
        'h2o': {'O': 332.992, 'H': 30.8546},
        'cfcl3': {'C': 38.6133, 'F': 177.3973, 'Cl': 377.1557},
        'ph3': {'P': 580.9083, 'H': 29.5018},
        'b2h6': {'B': 86.0104, 'H': 29.0381},
    },
    'wb97x-d/def2-tzvp': {
        'tms': {'Si': 331.2656, 'C': 188.5545, 'H': 31.9064},
        'ch3no2': {'C': 123.4053, 'N': -153.4616, 'O': -353.7501, 'H': 27.8104},
        'h2o': {'O': 330.7796, 'H': 31.4913},
        'cfcl3': {'C': 38.5457, 'F': 179.5375, 'Cl': 365.8519},
        'ph3': {'P': 562.1103, 'H': 29.6575},
        'b2h6': {'B': 88.4907, 'H': 29.0861},
    },
    'b3lyp/6-31g(d)': {
        'tms': {'Si': 416.2855, 'C': 191.44, 'H': 32.3542},
        'ch3no2': {'C': 131.3985, 'N': -110.2978, 'O': -302.2832, 'H': 28.4204},
        'h2o': {'O': 321.2312, 'H': 32.1187},
        'cfcl3': {'C': 46.9919, 'F': 184.1579, 'Cl': 396.686},
        'ph3': {'P': 590.0871, 'H': 30.1544},
        'b2h6': {'B': 94.5619, 'H': 29.4645},
    },
    'pbe0/def2-svp': {
        'tms': {'Si': 407.8163, 'C': 195.639, 'H': 31.6404},
        'ch3no2': {'C': 134.6991, 'N': -117.1375, 'O': -316.0352, 'H': 27.7615},
        'h2o': {'O': 342.7702, 'H': 31.421},
        'cfcl3': {'C': 44.4289, 'F': 205.4903, 'Cl': 497.0101},
        'ph3': {'P': 632.4236, 'H': 29.6193},
        'b2h6': {'B': 94.5687, 'H': 28.8287},
    },
    'hf/6-31g(d)': {
        'tms': {'Si': 450.2502, 'C': 201.3333, 'H': 32.7809},
        'ch3no2': {'C': 140.9323, 'N': -200.9131, 'O': -328.6691, 'H': 28.5873},
        'h2o': {'O': 327.1275, 'H': 31.5895},
        'cfcl3': {'C': 78.1037, 'F': 262.0473, 'Cl': 538.1008},
        'ph3': {'P': 621.3698, 'H': 30.3555},
        'b2h6': {'B': 107.2696, 'H': 30.1443},
    },
    'pbe0/6-311+g(2d,p)': {
        'tms': {'Si': 345.0673, 'C': 188.3377, 'H': 31.8107},
        'ch3no2': {'C': 124.8409, 'N': -142.3466, 'O': -346.0294, 'H': 27.6348},
        'h2o': {'O': 326.1416, 'H': 31.5229},
        'cfcl3': {'C': 39.7348, 'F': 164.9407, 'Cl': 386.3399},
        'ph3': {'P': 582.6987, 'H': 29.5944},
        'b2h6': {'B': 86.8133, 'H': 28.895},
    },
}


def level_key(level, solvent):
    """Önbellek anahtarı; ızgara ve yoğunluk uydurma farkı 0,02 ppm'in altında olduğundan yazılmaz."""
    k = f"{level['xc'] if level['method'] == 'dft' else 'hf'}/{str(level['basis']).lower().replace(' ', '')}"
    if level.get('ecp') or level.get('basis_text') or level.get('cart') or level.get('rel') == 'x2c':
        k += '/' + json.dumps([level.get('ecp'), level.get('basis_text'), level.get('cart'), *([level['rel']] if level.get('rel') == 'x2c' else [])], sort_keys=True, default=str)
    if solvent and solvent.get('model') not in (None, '', 'none', 'gas'):
        k += '|' + '|'.join(str(solvent.get(x) or '') for x in ('model', 'name', 'eps')).lower()
    return k


def _cache_path(ctx):
    d = os.environ.get('MOLVIEW_QM_CACHE')
    return os.path.join(d, 'nmr-refs.json') if d else ctx.path('nmr-refs.json')


def _read_cache(path):
    try:
        with open(path, encoding='utf-8') as f:
            d = json.load(f)
        return d['levels'] if d.get('v') == VERSION and isinstance(d.get('levels'), dict) else {}
    except (OSError, ValueError, KeyError, AttributeError):
        return {}


def _write_cache(path, key, compound, values):
    """Önbellek yazılamazsa hesap sürer; yalnız bir sonraki işte yeniden hesaplanır."""
    try:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        levels = _read_cache(path)
        levels.setdefault(key, {})[compound] = values
        tmp = f'{path}.{os.getpid()}.tmp'
        with open(tmp, 'w', encoding='utf-8') as f:
            json.dump({'v': VERSION, 'levels': levels}, f, ensure_ascii=False, indent=1)
        os.replace(tmp, path)
    except OSError:
        pass


def _valid(v):
    return isinstance(v, dict) and v and all(isinstance(x, (int, float)) and np.isfinite(x) for x in v.values())


def compute(ctx, level, solvent, compound):
    """Referans molekülün eşdeğer çekirdekler üzerinden ortalama σ_iso değerleri: {element: ppm}."""
    from .. import engines
    from . import magnetic as mag
    atoms = GEOMETRY[compound]
    mol = Molecule([a[0] for a in atoms], [a[1:] for a in atoms])
    lv = dict(level, ref='auto', guess='atom', disp='none', scf=dict(level['scf'], conv='verytight', smearing=0.0))
    eng = engines.make(ctx, lv, mol, solvent, {'properties': [], 'chk_name': 'nmr-ref.h5'})
    try:
        eng.energy_gradient(mol.coords, need_grad=False)
        m = mag.Magnetic(eng._base_mf())
        first = [i for i in range(len(atoms)) if m.mol.atom_nelec_core(i) == 0]
        s = m.shielding([m.mol.atom_coord(i) for i in first])[0]
        acc = {}
        for i, t in zip(first, s):
            acc.setdefault(mol.symbols[i], []).append(float(np.trace(t) / 3))
        return {e: round(float(np.mean(v)), 4) for e, v in acc.items()}
    finally:
        eng.close()
        try:
            os.remove(ctx.path('nmr-ref.h5'))
        except OSError:
            pass


def references(ctx, level, solvent, elements):
    """İstenen elementlerin referansları: ({el: {sigma, delta, compound, scale, source}}, [bulunamayan])."""
    key = level_key(level, solvent)
    path = _cache_path(ctx)
    out, missing, done, failed = {}, [], {}, {}
    for el in elements:
        ref = REFERENCE.get(el)
        if not ref:
            missing.append({'el': el, 'why': 'none'})
            continue
        comp, delta, scale = ref
        if comp not in done and comp not in failed:
            v, src = TABLE.get(key, {}).get(comp), 'table'
            if not _valid(v):
                v, src = _read_cache(path).get(key, {}).get(comp), 'cache'
            if not _valid(v):
                progress.emit('status', msg=f'Kayma referansı aynı düzeyde hesaplanıyor: {COMPOUND[comp]} (yalnız ilk seferde)')
                try:
                    v, src = compute(ctx, level, solvent, comp), 'computed'
                    _write_cache(path, key, comp, v)
                except QMError as e:
                    if e.code in ('E_MEM', 'E_CANCEL'):
                        raise
                    failed[comp] = e.msg
                    v = None
            if v:
                done[comp] = (v, src)
        if comp in done and el in done[comp][0]:
            out[el] = {'sigma': done[comp][0][el], 'delta': delta, 'compound': COMPOUND[comp], 'scale': scale, 'source': done[comp][1]}
        else:
            missing.append({'el': el, 'why': 'failed', 'msg': failed.get(comp, '')})
    return out, missing
