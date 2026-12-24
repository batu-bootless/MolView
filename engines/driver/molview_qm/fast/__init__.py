"""Hızlı çekirdekler: yanıt denklemleri (CPHF/CPKS, TDA/TDDFT), analitik Hessian ve gradyan.

Kitaplığın genel yolu her yer değiştirme yönü için tam AO matrisleri kurar; burada yalnız gereken
büyüklükler (dolu–boş blok, atom blokları) hesaplanır. Kuram aynıdır: yoğunluk uydurmalı J/K, aynı
ızgara, aynı fonksiyonel çekirdeği. Sonuçlar kitaplığınkiyle testlerde karşılaştırılır
(engines/tests/test_hiz.py). Desteklenmeyen bir durumda (yoğunluk uydurmasız, VV10, göreli …)
çağıran kitaplığın yolunu kullanır.
"""
