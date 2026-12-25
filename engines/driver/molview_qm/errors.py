"""Hata kodları. Arayüz koda göre Türkçe ileti ve çözüm önerisi gösterir (js/calc-data.js)."""

CODES = {
    'E_SCF': 'SCF yakınsamadı',
    'E_OPT': 'Geometri iyileştirme yakınsamadı',
    'E_BASIS': 'Temel set bu elementi içermiyor',
    'E_MULT': 'Yük ve spin çokluğu uyumsuz',
    'E_MEM': 'Bellek yetersiz',
    'E_DISK': 'Disk alanı yetersiz',
    'E_ENGINE': 'Hesap motoru eksik ya da bozuk',
    'E_UNSUP': 'Bu yöntem bu iş türünü desteklemiyor',
    'E_INPUT': 'Hesap girdisi geçersiz',
    'E_CANCEL': 'Hesap iptal edildi',
    'E_TIMEOUT': 'Hesap zaman sınırını aştı',
    'E_INTERNAL': 'Beklenmeyen hata',
}


class QMError(Exception):
    def __init__(self, code, msg=None, hint=None, detail=None, partial=None):
        if code not in CODES:
            code = 'E_INTERNAL'
        super().__init__(msg or CODES[code])
        self.code = code
        self.msg = msg or CODES[code]
        self.hint = hint
        self.detail = detail
        self.partial = partial  # yarım kalan adımın sonucu (ör. yakınsamayan iyileştirmenin son geometrisi)

    def to_dict(self):
        d = {'code': self.code, 'msg': self.msg}
        if self.hint:
            d['hint'] = self.hint
        if self.detail:
            # Uzun hata dökümünde asıl neden sondadır: baştan ve sondan alınır
            t = str(self.detail)
            d['detail'] = t if len(t) <= 2000 else f'{t[:500]}\n…\n{t[-1500:]}'
        return d
