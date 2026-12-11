"""Temel set ve ECP çözümleme.

Önce motorun yerleşik kütüphanesi, bulunamazsa pakete eklenen temel set kütüphanesi (BSE)
denenir. Bir element hiçbir kaynakta yoksa E_BASIS hatası eksik elementlerin listesiyle verilir.
"""
from .errors import QMError

# Bu ailelerde ağır elementler için ECP temel setle birlikte gelir
ECP_FAMILIES = ('def2-', 'lanl2', 'lanl08', 'sbkjc', 'crenbl', 'stuttgart', 'cc-pvdz-pp', 'cc-pvtz-pp',
                'cc-pvqz-pp', 'aug-cc-pvdz-pp', 'aug-cc-pvtz-pp', 'dhf-')

# Arayüz adı → kütüphane adı (yazım farkları)
ALIAS = {
    '6-31g(d)': '6-31g*', '6-31g(d,p)': '6-31g**', '6-311g(d,p)': '6-311g**', '6-311++g(d,p)': '6-311++g**',
    '6-31+g(d)': '6-31+g*', '6-31+g(d,p)': '6-31+g**', '6-31++g(d,p)': '6-31++g**', '6-311+g(d,p)': '6-311+g**',
}


def _norm(name):
    n = str(name or '').strip().lower().replace(' ', '')
    return ALIAS.get(n, n)


def _from_library(name, el):
    from pyscf import gto
    try:
        b = gto.basis.load(name, el)
        return b or None
    except Exception:  # noqa: BLE001 — bulunamadı
        return None


def _from_bse(name, el):
    try:
        import basis_set_exchange as bse
        from pyscf import gto
        txt = bse.get_basis(name, elements=[el], fmt='nwchem', header=False)
        b = gto.basis.parse(txt)
        return b or None
    except Exception:  # noqa: BLE001
        return None


def _ecp_library(name, el):
    from pyscf import gto
    try:
        e = gto.basis.load_ecp(name, el)
        return e or None
    except Exception:  # noqa: BLE001
        return None


def _ecp_bse(name, el):
    try:
        import basis_set_exchange as bse
        from pyscf import gto
        txt = bse.get_basis(name, elements=[el], fmt='nwchem', header=False)
        if 'ECP' not in txt.upper():
            return None
        e = gto.basis.parse_ecp(txt)
        return e or None
    except Exception:  # noqa: BLE001
        return None


def resolve(symbols, name, ecp=None, custom=None):
    """(basis, ecp) sözlükleri: {element: tanım}. custom: {element: NWChem metni} kullanıcı tanımı."""
    n = _norm(name)
    if not n:
        raise QMError('E_INPUT', 'Temel set seçilmedi')
    basis, ecps, missing = {}, {}, []
    custom = custom or {}
    for el in sorted(set(symbols)):
        b = None
        if el in custom:
            from pyscf import gto
            try:
                b = gto.basis.parse(custom[el])
            except Exception as e:  # noqa: BLE001
                raise QMError('E_BASIS', f'{el} için verilen temel set metni okunamadı', detail=e) from e
        b = b or _from_library(n, el) or _from_bse(n, el)
        if not b:
            missing.append(el)
            continue
        basis[el] = b
        # ECP: açıkça verilen ad, yoksa ECP içeren ailelerde temel setin kendi adı
        ename = _norm(ecp) if ecp else (n if n.startswith(ECP_FAMILIES) else None)
        if ename:
            e = _ecp_library(ename, el) or _ecp_bse(ename, el)
            if e:
                ecps[el] = e
    if missing:
        raise QMError('E_BASIS', f'Seçilen temel set şu elementleri içermiyor: {", ".join(missing)}',
                      hint='Bütün periyodik tabloyu kapsayan def2 ailesini (ör. def2-SVP, def2-TZVP) seçin')
    return basis, (ecps or None)


def count_functions(symbols, name, ecp=None):
    """Küresel temel fonksiyon sayısı (maliyet tahmini ve sınır denetimi için)."""
    from pyscf import gto
    from .geom import Z_OF
    b, e = resolve(symbols, name, ecp)
    spin = sum(Z_OF[s.lower()] for s in symbols) % 2
    m = gto.M(atom=[[s, (0, 0, i * 3.0)] for i, s in enumerate(symbols)], basis=b, ecp=e, spin=spin,
              charge=0, verbose=0, unit='Angstrom')
    return m.nao_nr()
