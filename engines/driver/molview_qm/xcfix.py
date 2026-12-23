"""Değiş–tokuş–korelasyon kitaplığındaki bir hatanın düzeltmesi.

VWN'nin RPA parametrelemesi (B3LYP'nin %19'luk yerel korelasyonu) tam kapalı kabuk yoğunluğunda (ζ = 0)
spin kutuplu 2. ve 3. türevi yanlış veriyor: üçlü yanıt çekirdeği 1,3–5 kat büyük çıkıyor. ζ = 10⁻¹⁴'te
bile değer doğru; sonlu farkla da aynı değer bulunuyor. Bu yüzden α ve β yoğunluğu birebir eşit olan
noktalarda türevler ζ = 10⁻¹²'de alınır (öteki fonksiyonellerde fark ≈ 10⁻¹², yani etkisiz).

Etkilenen hesaplar: B3LYP ile kapalı kabuktan üçlü uyarılmış durumlar, R→U kararlılık analizi ve
spin–spin eşleşmesi. Tekli durumlar, enerji, gradyan ve açık kabuk hesapları etkilenmez.
"""
import numpy as np

ZETA = 1e-12


def _nudge(rho, spin):
    """ρα = ρβ olan ızgara noktalarında iki yoğunluğu ζ = 10⁻¹² kadar ayırır; spinsiz girdiye dokunmaz."""
    r = np.asarray(rho)
    # spin kutuplu biçim: (2, değişken, nokta) ya da LDA'da spin=1 ile (2, nokta)
    if len(r) != 2 or not (r.ndim == 3 or (r.ndim == 2 and spin == 1)):
        return rho
    na, nb = (r[0, 0], r[1, 0]) if r.ndim == 3 else (r[0], r[1])
    same = na == nb
    if not same.any():
        return rho
    r = np.array(r, dtype=float)
    r[0][..., same] *= 1 + ZETA
    r[1][..., same] *= 1 - ZETA
    return r


def install():
    """NumInt.eval_xc_eff'i bir kez sarar (süreç boyunca geçerli)."""
    from pyscf.dft.numint import NumInt
    if getattr(NumInt.eval_xc_eff, '_molview', False):
        return
    orig = NumInt.eval_xc_eff

    def eval_xc_eff(self, xc_code, rho, deriv=1, *args, **kwargs):
        if deriv >= 2:
            rho = _nudge(rho, kwargs.get('spin'))
        return orig(self, xc_code, rho, deriv, *args, **kwargs)

    eval_xc_eff._molview = True
    NumInt.eval_xc_eff = eval_xc_eff
