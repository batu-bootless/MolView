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


def parse_text(text):
    """Kullanıcının temel set / ECP metni (yaygın iki biçim) → (basis {el: tanım}, ecp {el: tanım}).

    Biçim içerikten anlaşılır: "****" ayraçlı ve "C 0" başlıklı metin bir biçim, "BASIS … END" ya da
    "C  S" satırlı metin öteki. Okuma temel set kütüphanesinin denetimli okuyucusuyla yapılır."""
    import re
    import basis_set_exchange as bse
    from pyscf import gto
    raw = text.replace('\r', '').replace('\t', ' ')
    raw = re.sub(r'(?<=[0-9.])[dD](?=[+-]?\d)', 'E', raw)  # 1.0D+02 → 1.0E+02
    lines = [ln.rstrip() for ln in raw.split('\n')]
    lines = [ln for ln in lines if ln.strip() and not ln.lstrip().startswith(('!', '#'))]
    if not lines:
        raise QMError('E_BASIS', 'Kullanıcı temel set metni boş')
    nw = any(re.match(r'^\s*(BASIS|ECP|END)\b', ln, re.I) for ln in lines) or \
        any(re.match(r'^\s*[A-Za-z]{1,2}\s+(SP|[SPDFGHI])\s*$', ln, re.I) for ln in lines)
    if nw:
        if not any(re.match(r'^\s*(BASIS|ECP)\b', ln, re.I) for ln in lines):
            lines = ['BASIS "ao basis" SPHERICAL', *lines, 'END']
        fmts = ('nwchem', 'gaussian94')
    else:
        fmts = ('gaussian94', 'nwchem')
    err = None
    for fmt in fmts:
        try:
            bs = bse.readers.read_formatted_basis_str('\n'.join(lines) + '\n', fmt)
            out = bse.writers.write_formatted_basis_str(bs, 'nwchem')
            break
        except Exception as e:  # noqa: BLE001 — öteki biçim denenir
            err = err or e
    else:
        raise QMError('E_BASIS', 'Kullanıcı temel set metni okunamadı', detail=err,
                      hint='Metin, elementlerin üs ve katsayılarını yaygın temel set biçimlerinden birinde içermeli')
    k = re.search(r'^ECP\s*$', out, re.M | re.I)
    btxt, etxt = (out[:k.start()], out[k.start():]) if k else (out, '')
    basis, ecps = {}, {}
    for z, rec in bs['elements'].items():
        el = bse.lut.element_sym_from_Z(int(z), normalize=True)
        if rec.get('electron_shells'):
            basis[el] = gto.basis.parse(btxt, el)
        if rec.get('ecp_potentials'):
            ecps[el] = gto.basis.parse_ecp(etxt, el)
    if not basis and not ecps:
        raise QMError('E_BASIS', 'Kullanıcı temel set metninde element bulunamadı')
    return basis, ecps


def resolve(symbols, name, ecp=None, text=None):
    """(basis, ecp) sözlükleri: {element: tanım}. text: kullanıcı metni; içindeki elementlerde adlı setin yerine geçer."""
    n = _norm(name)
    if not n:
        raise QMError('E_INPUT', 'Temel set seçilmedi')
    basis, ecps, missing = {}, {}, []
    own, own_ecp = parse_text(text) if text else ({}, {})
    for el in sorted(set(symbols)):
        b = own.get(el) or _from_library(n, el) or _from_bse(n, el)
        if not b:
            missing.append(el)
            continue
        basis[el] = b
        # ECP: açıkça verilen ad, yoksa ECP içeren ailelerde temel setin kendi adı
        if el in own_ecp:
            ecps[el] = own_ecp[el]
            continue
        if el in own:  # kullanıcının seti tüm elektronlu kabul edilir; adlı setin ECP'si uygulanmaz
            continue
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
