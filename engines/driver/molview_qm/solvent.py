"""Örtük çözücü modelleri: girdi doğrulama ve motorlara göre çözümleme.

Çözücü adları SMD veritabanındaki adlardır (arayüzdeki liste js/data/solvents.js ile aynı adları
kullanır, Türkçe adlar orada). Dielektrik sabiti adla verilmişse veritabanından okunur; özel
çözücü için 'eps' doğrudan verilebilir (SMD hariç: SMD'nin ek parametreleri gerekir).

Modeller:
  pcm (IEF-PCM), cpcm (C-PCM), smd, ddcosmo  — HF/DFT
  alpb, gbsa                                 — GFN1/GFN2 (ve GFN-FF için alpb/gbsa)
  cosmo                                      — NDDO yöntemleri (yalnız ε)
"""
from .errors import QMError

MODELS_AB_INITIO = ('pcm', 'cpcm', 'smd', 'ddcosmo')
MODELS_TB = ('alpb', 'gbsa')
MODELS_NDDO = ('cosmo',)
MODEL_LABEL = {'pcm': 'IEF-PCM', 'cpcm': 'C-PCM', 'smd': 'SMD', 'ddcosmo': 'ddCOSMO', 'alpb': 'ALPB',
               'gbsa': 'GBSA', 'cosmo': 'COSMO'}

# SMD adı → sıkı bağlanma modelinin parametreli çözücü adı
ALPB = {
    'water': 'water', 'acetone': 'acetone', 'acetonitrile': 'acetonitrile', 'aniline': 'aniline',
    'benzaldehyde': 'benzaldehyde', 'benzene': 'benzene', 'dichloromethane': 'ch2cl2', 'chloroform': 'chcl3',
    'carbon disulfide': 'cs2', '1,4-dioxane': 'dioxane', 'N,N-dimethylformamide': 'dmf',
    'dimethylsulfoxide': 'dmso', 'diethylether': 'ether', 'ethylethanoate': 'ethylacetate',
    'n-hexadecane': 'hexadecane', 'n-hexane': 'hexane', 'methanol': 'methanol', 'nitromethane': 'nitromethane',
    '1-octanol': 'octanol', 'toluene': 'toluene', 'tetrahydrofuran': 'thf',
}
GBSA = {
    'water': 'water', 'acetone': 'acetone', 'acetonitrile': 'acetonitrile', 'benzene': 'benzene',
    'dichloromethane': 'ch2cl2',
    'chloroform': 'chcl3', 'carbon disulfide': 'cs2', 'N,N-dimethylformamide': 'dmf', 'dimethylsulfoxide': 'dmso',
    'diethylether': 'ether', 'methanol': 'methanol', 'n-hexane': 'hexane', 'tetrahydrofuran': 'thf',
    'toluene': 'toluene',
}


def _db():
    """SMD çözücü tanımlayıcı tablosu (kitaplığın Apache-2.0 lisanslı veri modülü)."""
    try:
        from pyscf.solvent._solvent_data import solvent_db
        return solvent_db
    except Exception:  # noqa: BLE001 — motor yoksa yalnız ε'li özel çözücü
        return {}


def epsilon(name):
    db = _db()
    if name in db:
        return float(db[name][5])
    low = {k.lower(): k for k in db}
    if name.lower() in low:
        return float(db[low[name.lower()]][5])
    return None


def canonical(name):
    db = _db()
    if name in db:
        return name
    low = {k.lower(): k for k in db}
    return low.get(str(name).lower())


def resolve(spec, family):
    """spec = {'model', 'name'?, 'eps'?} → doğrulanmış {'model','name','eps','engine_name'} ya da None (gaz)."""
    if not spec or spec.get('model') in (None, '', 'none', 'gas'):
        return None
    model = str(spec.get('model')).lower()
    allowed = {'ab_initio': MODELS_AB_INITIO, 'tb': MODELS_TB, 'nddo': MODELS_NDDO}[family]
    if model not in allowed:
        names = ', '.join(MODEL_LABEL[m] for m in allowed)
        raise QMError('E_UNSUP', f'{MODEL_LABEL.get(model, model)} çözücü modeli bu yöntemle kullanılamaz',
                      hint=f'Bu yöntem için: {names}')
    raw = str(spec.get('name') or '').strip()
    name = canonical(raw) if raw else None
    eps = spec.get('eps')
    out = {'model': model, 'label': MODEL_LABEL[model]}
    if model in MODELS_TB:
        table = ALPB if model == 'alpb' else GBSA
        key = table.get(name or raw)
        if not key:
            raise QMError('E_UNSUP', f'{MODEL_LABEL[model]} modelinde "{raw or "?"}" çözücüsü parametreli değil',
                          hint='Listeden parametreli bir çözücü seçin ya da yöntemi değiştirin')
        out.update(name=name or raw, engine_name=key, eps=epsilon(name) if name else None)
        return out
    if model == 'smd':
        if not name:
            raise QMError('E_INPUT', f'SMD için çözücü veritabanında olmayan ad: {raw or "boş"}',
                          hint='SMD yalnız listedeki çözücülerle kullanılır; özel ε için IEF-PCM seçin')
        out.update(name=name, eps=epsilon(name))
        return out
    if eps is None:
        if not name:
            raise QMError('E_INPUT', 'Çözücü seçilmedi', hint='Listeden çözücü seçin ya da dielektrik sabiti girin')
        eps = epsilon(name)
    try:
        eps = float(eps)
    except (TypeError, ValueError) as e:
        raise QMError('E_INPUT', 'Dielektrik sabiti geçersiz') from e
    if not eps >= 1.0:
        raise QMError('E_INPUT', 'Dielektrik sabiti 1 ya da daha büyük olmalı')
    out.update(name=name or (raw or None), eps=eps)
    return out
