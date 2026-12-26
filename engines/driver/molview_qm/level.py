"""Hesap düzeyi (yöntem, fonksiyonel, temel set, dispersiyon, SCF ayarları): doğrulama ve varsayılanlar.

Arayüzden gelen 'level' sözlüğü burada tek biçime getirilir; motorlar yalnızca bu biçimi okur.
"""
from .errors import QMError

# Yöntem aileleri
FORCEFIELD = {'gfnff'}
# Öğrenmeli kuvvet alanı: enerji ve gradyanı eğitilmiş bir modelden okur; model dosyası kullanıcınındır
# (uygulama ağırlık dağıtmaz). Temel set, fonksiyonel ve SCF ayarı yoktur.
MLPOT = {'mlpot'}
TIGHT_BINDING = {'gfn2', 'gfn1'}
NDDO = {'pm7', 'pm6', 'pm6-d3h4', 'am1', 'pm3', 'rm1'}
AB_INITIO = {'hf', 'dft'}
# Hartree–Fock üstüne korelasyon enerjisi ekleyen yöntemler (referans: RHF ya da UHF)
CORRELATED = {'mp2', 'ri-mp2', 'scs-mp2', 'ccsd', 'ccsd(t)'}
# Çift melez fonksiyoneller: melez DFT orbitalleriyle ölçekli MP2 korelasyonu (yalnız enerji).
# anahtar → (görünen ad, SCF fonksiyoneli, MP2 çarpanları (karşıt spin, aynı spin), izinli dispersiyonlar, D3 ve D4 adı).
# DSD sınıfında katsayılar belirli bir dispersiyonla birlikte uydurulmuştur; başka seçenek sunulmaz.
DOUBLE_HYBRID = {
    'b2plyp':        ('B2PLYP', '0.53*HF + 0.47*B88, 0.73*LYP', (0.27, 0.27), ('none', 'd3zero', 'd3bj', 'd4'), 'b2plyp'),
    'mpw2plyp':      ('mPW2PLYP', '0.55*HF + 0.45*MPW91, 0.75*LYP', (0.25, 0.25), ('none', 'd3zero', 'd3bj', 'd4'), 'mpw2plyp'),
    'b2gp-plyp':     ('B2GP-PLYP', '0.65*HF + 0.35*B88, 0.64*LYP', (0.36, 0.36), ('none', 'd3zero', 'd3bj', 'd4'), 'b2gpplyp'),
    'pbe0-dh':       ('PBE0-DH', '0.5*HF + 0.5*PBE, 0.875*PBE', (0.125, 0.125), ('none', 'd4'), 'pbe0dh'),
    'dsd-pbep86':    ('DSD-PBEP86', '0.69*HF + 0.31*PBE, 0.44*P86', (0.52, 0.22), ('d3bj',), 'dsdpbep86'),
    'revdsd-pbep86': ('revDSD-PBEP86', '0.69*HF + 0.31*PBE, 0.4210*P86', (0.5922, 0.0636), ('d4',), 'revdsdpbep86'),
}
CORRELATED |= set(DOUBLE_HYBRID)
BASIS_SET = AB_INITIO | CORRELATED      # temel set kullananlar
CORR_GRADIENT = {'mp2', 'ccsd', 'ccsd(t)'}  # analitik gradyanı olanlar
ALL = FORCEFIELD | MLPOT | TIGHT_BINDING | NDDO | BASIS_SET

DISPERSION = {'none', 'd3zero', 'd3bj', 'd4'}
REFERENCE = {'auto', 'r', 'u', 'ro'}
RELATIVISTIC = {'none', 'x2c'}
GUESS = {'auto', 'minao', 'atom', 'huckel', 'mix', 'read'}

# SCF yakınsama eşikleri (enerji, Eh); yoğunluk eşiği pyscf'teki gibi karekökü
SCF_CONV = {'loose': 1e-6, 'normal': 1e-8, 'tight': 1e-10, 'verytight': 1e-11}
# İyileştirme yakınsama kümeleri (Gaussian'ın gevşek / varsayılan / sıkı / çok sıkı ölçütleri)
OPT_CONV = {'loose': 'GAU_LOOSE', 'normal': 'GAU', 'tight': 'GAU_TIGHT', 'verytight': 'GAU_VERYTIGHT'}

# Görünen adlar (arayüz ve sonuç özetinde)
METHOD_LABEL = {
    'gfnff': 'GFN-FF', 'gfn2': 'GFN2', 'gfn1': 'GFN1', 'pm7': 'PM7', 'pm6': 'PM6', 'pm6-d3h4': 'PM6-D3H4',
    'am1': 'AM1', 'pm3': 'PM3', 'rm1': 'RM1', 'hf': 'HF', 'mlpot': 'MLP',
    'mp2': 'MP2', 'ri-mp2': 'RI-MP2', 'scs-mp2': 'SCS-MP2', 'ccsd': 'CCSD', 'ccsd(t)': 'CCSD(T)',
    **{k: v[0] for k, v in DOUBLE_HYBRID.items()},
}
DISP_LABEL = {'d3zero': 'D3(0)', 'd3bj': 'D3(BJ)', 'd4': 'D4'}

# Fonksiyoneller: anahtar → (görünen ad, motor adı, izinli dispersiyonlar, D3 adı, D4 adı, gömülü dispersiyon)
# İzinli dispersiyonlar parametre kütüphanelerinde gerçekten bulunanlardır (sürücü testi her satırı sınar).
_ALL3 = ('none', 'd3zero', 'd3bj', 'd4')
FUNCTIONALS = {
    'svwn':      ('SVWN', 'lda,vwn', ('none',), None, None, None),
    'pbe':       ('PBE', 'pbe', _ALL3, 'pbe', 'pbe', None),
    'blyp':      ('BLYP', 'blyp', _ALL3, 'blyp', 'blyp', None),
    'bp86':      ('BP86', 'b88,p86', _ALL3, 'bp86', 'bp86', None),
    'pw91':      ('PW91', 'pw91,pw91', ('none', 'd3bj', 'd4'), 'pw91', 'pw91', None),
    'b97-d':     ('B97-D', 'b97_d', _ALL3, 'b97d', 'b97d', None),
    'tpss':      ('TPSS', 'tpss', _ALL3, 'tpss', 'tpss', None),
    'm06-l':     ('M06-L', 'm06l', ('none', 'd3zero', 'd4'), 'm06l', 'm06l', None),
    'scan':      ('SCAN', 'scan', _ALL3, 'scan', 'scan', None),
    'r2scan':    ('r²SCAN', 'r2scan', ('none', 'd3bj', 'd4'), 'r2scan', 'r2scan', None),
    'b3lyp':     ('B3LYP', 'b3lyp', _ALL3, 'b3lyp', 'b3lyp', None),
    'b3pw91':    ('B3PW91', 'b3pw91', _ALL3, 'b3pw91', 'b3pw91', None),
    'pbe0':      ('PBE0', 'pbe0', _ALL3, 'pbe0', 'pbe0', None),
    'tpssh':     ('TPSSh', 'tpssh', _ALL3, 'tpssh', 'tpssh', None),
    'm06':       ('M06', 'm06', ('none', 'd3zero', 'd4'), 'm06', 'm06', None),
    'm06-2x':    ('M06-2X', 'm062x', ('none', 'd3zero'), 'm062x', None, None),
    'b97-1':     ('B97-1', 'b97_1', ('none', 'd3zero', 'd3bj'), 'b971', None, None),
    'cam-b3lyp': ('CAM-B3LYP', 'camb3lyp', _ALL3, 'camb3lyp', 'cam-b3lyp', None),
    'lc-wpbe':   ('LC-ωPBE', 'lc_wpbe', _ALL3, 'lc-wpbe', 'lc-wpbe', None),
    'hse06':     ('HSE06', 'hse06', _ALL3, 'hse06', 'hse06', None),
    'wb97x':     ('ωB97X', 'wb97x', ('none',), None, None, None),
    'wb97x-d':   ('ωB97X-D', 'hyb_gga_xc_wb97x_d', ('none',), None, None, 'chg'),
    'wb97x-d3bj': ('ωB97X-D3(BJ)', 'wb97x_v', ('none',), 'wb97x', None, 'd3bj'),
    'wb97x-v':   ('ωB97X-V', 'wb97x_v', ('none',), None, None, 'vv10'),
    'wb97m-v':   ('ωB97M-V', 'wb97m_v', ('none',), None, None, 'vv10'),
}
XC_LABEL = {k: v[0] for k, v in FUNCTIONALS.items()}


def functional(xc):
    """Fonksiyonel kaydı: dict(label, xc, disp, d3, d4, builtin). Listede yoksa motor adı olarak kullanılır."""
    f = FUNCTIONALS.get(xc)
    if f:
        return {'label': f[0], 'xc': f[1], 'disp': f[2], 'd3': f[3], 'd4': f[4], 'builtin': f[5]}
    return {'label': xc.upper(), 'xc': xc, 'disp': _ALL3, 'd3': xc, 'd4': xc, 'builtin': None}


def normalize(level):
    """Eksik alanları varsayılanla doldurur, geçersiz değerde E_INPUT verir."""
    if not isinstance(level, dict):
        raise QMError('E_INPUT', 'Hesap düzeyi eksik')
    m = str(level.get('method') or '').lower()
    if m not in ALL:
        raise QMError('E_UNSUP', f'Bilinmeyen yöntem: {m or "boş"}')
    out = {'method': m}
    if m in BASIS_SET:
        basis = str(level.get('basis') or '').strip()
        if not basis:
            raise QMError('E_INPUT', 'Temel set seçilmedi')
        out['basis'] = basis
        if m == 'dft':
            xc = str(level.get('xc') or '').strip().lower()
            if not xc:
                raise QMError('E_INPUT', 'DFT fonksiyoneli seçilmedi')
            out['xc'] = xc
        disp = str(level.get('disp') or 'none').lower()
        if disp not in DISPERSION:
            raise QMError('E_INPUT', f'Bilinmeyen dispersiyon düzeltmesi: {disp}')
        if m == 'dft':
            f = functional(out['xc'])
            if disp not in f['disp']:
                raise QMError('E_INPUT', f'{f["label"]} için {DISP_LABEL.get(disp, disp)} parametresi yok',
                              hint='Dispersiyon seçeneğini değiştirin')
        elif m in DOUBLE_HYBRID:
            allowed = DOUBLE_HYBRID[m][3]
            if disp == 'none' and 'none' not in allowed:
                disp = allowed[0]                          # katsayıları bu dispersiyonla uydurulmuş
            if disp not in allowed:
                raise QMError('E_INPUT', f'{METHOD_LABEL[m]} için {DISP_LABEL.get(disp, disp)} parametresi yok',
                              hint='Dispersiyon seçeneğini değiştirin')
        elif m in CORRELATED and disp != 'none':
            raise QMError('E_INPUT', f'{METHOD_LABEL[m]} korelasyonu dispersiyonu zaten içerir; ayrıca düzeltme eklenmez',
                          hint='Dispersiyonu "Yok" yapın')
        out['disp'] = disp
        ref = str(level.get('ref') or 'auto').lower()
        if ref not in REFERENCE:
            raise QMError('E_INPUT', f'Bilinmeyen referans: {ref}')
        if m in CORRELATED and ref == 'ro':
            raise QMError('E_UNSUP', f'{METHOD_LABEL[m]} RO referansta sunulmuyor', hint='Referansı kendiliğinden (auto) ya da U seçin')
        out['ref'] = ref
        if m in CORRELATED:
            fc = level.get('fc', 'auto')
            if fc in (None, '', True, 'auto'):
                fc = 'auto'
            elif fc is False:
                fc = 0
            else:
                try:
                    fc = int(fc)
                except (TypeError, ValueError) as e:
                    raise QMError('E_INPUT', 'Donmuş çekirdek orbital sayısı geçersiz') from e
                if fc < 0:
                    raise QMError('E_INPUT', 'Donmuş çekirdek orbital sayısı geçersiz')
            out['fc'] = fc
            if level.get('exact'):
                out['exact'] = True                        # korelasyon integralleri de uydurulmaz
        rel = str(level.get('rel') or 'none').lower()
        if rel not in RELATIVISTIC:
            raise QMError('E_INPUT', f'Bilinmeyen göreli Hamiltonyen: {rel}')
        out['rel'] = rel
        out['df'] = bool(level.get('df', m == 'dft' or m in DOUBLE_HYBRID))
        out['grid'] = int(level.get('grid', 3))
        if not 0 <= out['grid'] <= 9:
            raise QMError('E_INPUT', 'DFT ızgara düzeyi 0–9 arasında olmalı')
        guess = str(level.get('guess') or 'auto').lower()
        if guess not in GUESS:
            raise QMError('E_INPUT', f'Bilinmeyen ilk tahmin: {guess}')
        out['guess'] = guess
        scf = dict(level.get('scf') or {})
        conv = str(scf.get('conv') or 'normal').lower()
        if conv not in SCF_CONV:
            raise QMError('E_INPUT', f'Bilinmeyen SCF yakınsama düzeyi: {conv}')
        out['scf'] = {
            'conv': conv,
            'maxcycle': max(1, min(1000, int(scf.get('maxcycle') or 128))),
            'levelshift': max(0.0, float(scf.get('levelshift') or 0.0)),
            'soscf': bool(scf.get('soscf', False)),
            'smearing': max(0.0, float(scf.get('smearing') or 0.0)),  # Fermi sıcaklığı, K
            'damp': max(0.0, min(0.9, float(scf.get('damp') or 0.0))),
            'retry': bool(scf.get('retry', True)),  # yakınsamazsa seviye kaydırma + ikinci derece ile bir kez daha
        }
        out['ecp'] = level.get('ecp')  # None: temel setle gelen ECP (def2, LANL2DZ…)
        text = level.get('basis_text')
        if text not in (None, ''):
            if not isinstance(text, str) or len(text) > 400000:
                raise QMError('E_INPUT', 'Kullanıcı temel set metni geçersiz ya da çok uzun')
            out['basis_text'] = text
    if m in MLPOT:
        out['model'] = _model(level.get('model'))
    if level.get('oniom'):
        out['oniom'] = _oniom(level['oniom'], out)
    return out


MLPOT_BACKENDS = {'auto', 'stub', 'ase', 'onnx'}


def _model(s):
    """Öğrenmeli kuvvet alanı modeli → {backend, path, name}. Dosyanın varlığı motor tarafında denetlenir."""
    if isinstance(s, str):
        s = {'path': s}
    if not isinstance(s, dict):
        raise QMError('E_INPUT', 'Öğrenmeli kuvvet alanı için model seçilmedi',
                      hint='Ayarlar › Hesap motorları bölümünden bir model gösterin')
    backend = str(s.get('backend') or 'auto').lower()
    if backend not in MLPOT_BACKENDS:
        raise QMError('E_INPUT', f'Bilinmeyen model arka ucu: {backend}')
    path = s.get('path')
    path = str(path) if path not in (None, '') else None
    if path and len(path) > 4096:
        raise QMError('E_INPUT', 'Model yolu çok uzun')
    if backend != 'stub' and not path:
        raise QMError('E_INPUT', 'Model dosyası seçilmedi',
                      hint='Ayarlar › Hesap motorları bölümünden modeli gösterin')
    out = {'backend': backend}
    if path:
        out['path'] = path
    name = str(s.get('name') or '').strip()[:80]
    if name:
        out['name'] = name
    return out


ONIOM_TASKS = {'sp', 'opt', 'freq', 'scan', 'ts', 'irc', 'neb', 'md'}      # yalnız enerji, gradyan ve Hessian isteyen işler
EMBED = {'mech', 'charge'}


def _oniom(s, high):
    """Katman tanımı: high, mid (1'den numaralı atomlar), low_level, mid_level, embed, charge, mult, mid_charge, mid_mult, charges."""
    if not isinstance(s, dict):
        raise QMError('E_INPUT', 'Katman tanımı geçersiz')
    out = {}
    try:
        out['high'] = sorted({int(i) for i in s.get('high') or []})
        out['mid'] = sorted({int(i) for i in s.get('mid') or []})
        for k in ('charge', 'mult', 'mid_charge', 'mid_mult'):
            if s.get(k) is not None:
                out[k] = int(s[k])
        if s.get('charges'):
            out['charges'] = [float(q) for q in s['charges']]
    except (TypeError, ValueError) as e:
        raise QMError('E_INPUT', 'Katman tanımı geçersiz') from e
    out['embed'] = str(s.get('embed') or 'mech')
    if out['embed'] not in EMBED:
        raise QMError('E_INPUT', f"Bilinmeyen gömme türü: {out['embed']}")
    if out['embed'] == 'charge' and high['method'] not in BASIS_SET:
        raise QMError('E_UNSUP', 'Elektronik gömme için yüksek katman HF, DFT ya da MP2 olmalı', hint='Mekanik gömme seçin')
    for k in ('low_level', 'mid_level') if out['mid'] else ('low_level',):
        lv = s.get(k)
        if not lv:
            raise QMError('E_INPUT', 'Katman yöntemi seçilmedi')
        out[k] = normalize({q: v for q, v in lv.items() if q != 'oniom'})
        if out[k]['method'] in CORRELATED - CORR_GRADIENT:
            raise QMError('E_UNSUP', f"{METHOD_LABEL[out[k]['method']]} alt katmanda kullanılamaz")
    return out


def label(level):
    """Okunur yöntem satırı: 'B3LYP-D3(BJ)/def2-SVP', 'GFN2', 'PM7'."""
    if not level:
        return ''
    if level.get('oniom'):
        o = level['oniom']
        parts = [{k: v for k, v in level.items() if k != 'oniom'}] + ([o['mid_level']] if o.get('mid') else []) + [o['low_level']]
        return f"ONIOM({' : '.join(label(p) for p in parts)})" + ('-EE' if o.get('embed') == 'charge' else '')
    m = level.get('method')
    if m == 'dft':
        name = functional(level.get('xc', ''))['label']
    else:
        name = METHOD_LABEL.get(m, str(m).upper())
    if m in MLPOT:
        mdl = level.get('model') or {}
        tag = mdl.get('name') or (str(mdl.get('path') or '').replace('\\', '/').rsplit('/', 1)[-1])
        if tag:
            name += f'({tag})'
    d = level.get('disp')
    if d and d != 'none':
        name += '-' + DISP_LABEL.get(d, d)
    if m in BASIS_SET:
        ref = level.get('ref')
        if ref in ('u', 'ro'):
            name = ref.upper() + name
        name += '/' + basis_label(level.get('basis', ''))
        if level.get('basis_text'):
            name += ' (+özel)'
        if level.get('rel') == 'x2c':
            name += ' · X2C'
    return name


def basis_label(b):
    low = b.lower()
    known = {
        'sto-3g': 'STO-3G', '3-21g': '3-21G', '6-31g': '6-31G', '6-31g*': '6-31G(d)', '6-31g(d)': '6-31G(d)',
        '6-31g**': '6-31G(d,p)', '6-31g(d,p)': '6-31G(d,p)', '6-31+g(d,p)': '6-31+G(d,p)', '6-311g(d,p)': '6-311G(d,p)',
        '6-311g**': '6-311G(d,p)', '6-311+g(2d,p)': '6-311+G(2d,p)', '6-311++g(d,p)': '6-311++G(d,p)',
        '6-311++g**': '6-311++G(d,p)', 'lanl2dz': 'LANL2DZ',
        'iglo-ii': 'IGLO-II', 'iglo-iii': 'IGLO-III', 'pcj-1': 'pcJ-1', 'pcj-2': 'pcJ-2',
    }
    if low in known:
        return known[low]
    if low.startswith('def2-'):
        return 'def2-' + b[5:].upper()
    if 'cc-pv' in low and low.split('cc-pv', 1)[0] in ('', 'aug-', 'jun-', 'may-'):
        pre, rest = low.split('cc-pv', 1)
        return pre + 'cc-pV' + rest.upper()
    if low.startswith('x2c-'):
        return 'x2c-' + b[4:].replace('all', '').replace('ALL', '').upper() + 'all'
    if low.startswith('pcsseg-'):
        return 'pcSseg-' + b[7:]
    return b


def xc_name(xc):
    """pyscf/libxc'nin anladığı fonksiyonel adı."""
    return functional(xc)['xc']


def scf_xc(level):
    """SCF'nin fonksiyonel adı: DFT ve çift melezlerde libxc karışımı, HF referanslılarda None."""
    m = level['method']
    return xc_name(level['xc']) if m == 'dft' else DOUBLE_HYBRID[m][1] if m in DOUBLE_HYBRID else None
