"""Yanıt denklemlerinin (CPHF) çözücüsünde ara sıra görülen bir durmanın düzeltmesi.

Birkaç sağ tarafı birlikte çözen Krylov yöntemi istenen duyarlığa inemeyince her birini ortak altuzaya yeni
yönler ekleyerek ayrı ayrı inceltir. Eklenen yön ortak altuzaya yuvarlama hatası kadar yakınsa küçük denklem
takımı tekil çıkar ve hesap "Singular matrix" ile durur (yoğunluk uydurmasız HF'de VCD ve NMR: geometriye
göre altı hesapta bir kadar). O durumda her sağ taraf baştan, kendi altuzayında çözülür; kitaplığın kendisi
de incelmesi duran sağ tarafta bunu yapar. Sonuç aynı ölçütle (gerçek kalan) denetlenir.
"""
import numpy as np


def install():
    """linalg_helper._per_rhs_refine'ı bir kez sarar (süreç boyunca geçerli)."""
    from pyscf.lib import linalg_helper as la
    orig = la._per_rhs_refine
    if getattr(orig, '_molview', False):
        return

    def refine(aop, b, xs, ax, innerprod, c, g, tol, lindep, max_cycle, dot, hermi, max_memory, verbose, restart):
        try:
            return orig(aop, b, xs, ax, innerprod, c, g, tol, lindep, max_cycle, dot, hermi, max_memory, verbose, restart)
        except np.linalg.LinAlgError:
            return np.array([la.krylov(aop, b[k:k + 1], x0=None, tol=tol, max_cycle=max_cycle, dot=dot, lindep=lindep,
                                       hermi=hermi, max_memory=max_memory, verbose=verbose, restart=restart)[0]
                             for k in range(len(b))])

    refine._molview = True
    la._per_rhs_refine = refine
