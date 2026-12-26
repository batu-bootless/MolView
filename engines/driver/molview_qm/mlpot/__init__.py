"""Öğrenmeli kuvvet alanı arka uçları: hepsi aynı küçük arayüzü sunar.

    load(model, natoms) → calc
    calc.compute(numbers, coords_bohr, charge, spin, need_grad) → (E [Eh], grad [Eh/bohr] | None)
    calc.info  → {'backend', 'model', 'unit'}  (sonuç özetine yazılır)

Arka uçlar:
  * stub  — analitik oyuncak potansiyel (çift etkileşimi); dosya ve kitaplık gerektirmez. Testler
            ve "motor çalışıyor mu" denetimi için; gerçek kimya için değildir.
  * ase   — ortamda ASE uyumlu bir hesaplayıcı kuruluysa onun üzerinden (ek paketle gelir).
  * onnx  — dışa aktarılmış modeli onnxruntime ile koşar (ek paketle gelir).

Model ağırlıkları uygulamayla dağıtılmaz: kullanıcı kendi modelini gösterir (Ayarlar › Hesap
motorları). Arka uç yoksa E_ENGINE ile açıkça söylenir; sessizce başka yönteme düşülmez.
"""
from ..errors import QMError

BACKENDS = ('stub', 'ase', 'onnx')


def load(model, natoms=0):
    """model = {'backend', 'path', 'name'} → hesaplayıcı. 'auto': kurulu olan ilk gerçek arka uç."""
    want = (model or {}).get('backend') or 'auto'
    path = (model or {}).get('path')
    if want == 'stub':
        from .stub import StubCalc
        return StubCalc(model or {})
    order = ('ase', 'onnx') if want == 'auto' else (want,)
    errs = []
    for name in order:
        try:
            if name == 'ase':
                from .ase_backend import AseCalc
                return AseCalc(path, model or {})
            if name == 'onnx':
                from .onnx_backend import OnnxCalc
                return OnnxCalc(path, model or {})
        except QMError:
            raise
        except Exception as e:  # noqa: BLE001 — kitaplık yok ya da model okunamadı
            errs.append(f'{name}: {e}')
    raise QMError('E_ENGINE', 'Öğrenmeli kuvvet alanı eki kurulu değil',
                  detail='; '.join(errs) or None,
                  hint='Ayarlar › Hesap motorları bölümünden eki kurun ve bir model gösterin')
