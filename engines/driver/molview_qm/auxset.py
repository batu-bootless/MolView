"""Yoğunluk uydurmanın yardımcı seti (Coulomb ve değişim).

Evrensel uydurma seti kullanılır (Weigend 2008). Yörünge setinden türetilen düzgün katlı setlere göre 1,5–2 kat
küçüktür ve her çekirdek için dengelidir
(hidrojeninde yalnız s bulunan 6-31G(d) gibi setlerde türetilmiş set H–X bağını uyduramaz: H₂'de 1,1 kcal/mol sapma).
Yörünge seti daha yayılmışsa eksik üsler geometrik diziyle eklenir (anyonlar, Rydberg durumları).
Bütün elektronlu ağır elementlerde ve göreli hesaplarda türetilmiş set kalır; hidrojenine p, d eklenir.
"""
import numpy as np

UNIVERSAL = 'def2-universal-jkfit'
RATIO = 2.2                    # eklenen yayılmış üslerin oranı
SLACK = 1.8                    # yardımcı setin en küçük üssü, çarpımlarınkinin bu katına kadar yeter
LAST_ALL_ELECTRON = 36


def _shells(b):
    """[(l, en küçük üs)]"""
    out = {}
    for s in b:
        rows = s[2:] if isinstance(s[1], (int, np.integer)) else s[1:]
        out[s[0]] = min(out.get(s[0], 1e99), min(r[0] for r in rows))
    return out


def _diffuse(aux, basis):
    """Yayılmış üs eki: her l için, orbital çarpımlarının en yayılmışına yetişene dek."""
    low, have, add = _shells(basis), _shells(aux), []
    for l, a in have.items():
        need = min((x + y for p, x in low.items() for q, y in low.items() if abs(p - q) <= l <= p + q and (p + q - l) % 2 == 0), default=None)
        if need is None or l > 3:
            continue
        while a > SLACK * need:
            a /= RATIO
            add.append([l, [a, 1.0]])
    return add


def _derived(symbol, z, basis):
    """Yörünge setinden düzgün katlı set; yalnız s'li atomda p ve d de bulunur."""
    from pyscf import gto
    from pyscf.df import addons
    etb = addons._aug_etb_element(z, basis, addons.ETB_BETA)  # noqa: SLF001
    top = max(t[0] for t in etb)
    if top < 2:
        l, n, e, beta = etb[-1]
        etb = list(etb) + [(k, max(2, n - 2), e, beta) for k in range(top + 1, 3)]
    return gto.expand_etbs(etb)


def make(symbols, basis, ecp=None, relativistic=False):
    """{element: yardımcı set}; basis ve ecp: basis.resolve'un verdikleri."""
    from pyscf import gto
    out = {}
    for s in sorted(set(symbols)):
        z, b = gto.charge(s), basis[s]
        if relativistic or (z > LAST_ALL_ELECTRON and not (ecp or {}).get(s)) or z > 86:
            out[s] = _derived(s, z, b)
            continue
        aux = gto.basis.load(UNIVERSAL, s)
        out[s] = aux + _diffuse(aux, b)
    return out
