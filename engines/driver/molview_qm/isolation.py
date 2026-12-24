"""Motor paketindeki GPL lisanslı modüllerin sürücü sürecine yüklenmesini engeller.

Kuantum kimya kitaplığının çözücü paketinde birkaç modül (SMD modelinin kendi uygulaması ve
PCM'nin analitik Hessian'ı) GPL-3.0 lisanslıdır; paket açılırken SMD modülü kendiliğinden içe
aktarılır. Sürücü bu işlevlerin karşılığını kendi kodunda taşır:

* SMD = IEF-PCM + SMD Coulomb yarıçapları (props/smd_cds.py) + kendi CDS terimimiz,
* çözücülü hesaplarda Hessian = kendi türetmemiz (fast/pcm.py; denklemler orada yazılı), ddCOSMO'da
  analitik gradyanların sayısal türevi.

Bu nedenle o modüllerin yerine, yanlışlıkla kullanılırlarsa açık bir hata veren boş modüller
konur. install(), kitaplık içe aktarılmadan önce (molview_qm paketi açılırken) çağrılır;
loaded_gpl_modules() testlerde ve öz sınamada hiçbirinin yüklenmediğini doğrular.
"""
import sys
import types

BLOCKED = (
    'pyscf.solvent.smd',
    'pyscf.solvent.smd_experiment',
    'pyscf.solvent.grad.smd',
    'pyscf.solvent.grad.smd_experiment',
    'pyscf.solvent.hessian.pcm',
    'pyscf.solvent.hessian.smd',
    'pyscf.solvent.hessian.smd_experiment',
)


class _Blocked(types.ModuleType):
    """Yerine konan modül: herhangi bir ada erişim ImportError verir."""

    def __getattr__(self, name):
        if name.startswith('__') and name.endswith('__'):
            raise AttributeError(name)
        raise ImportError(f'{self.__name__}.{name} MolView hesap sürücüsünde kullanılmaz')


def install():
    """Engellenen modülleri sys.modules'a boş modül olarak yerleştirir (yinelenebilir)."""
    for name in BLOCKED:
        mod = sys.modules.get(name)
        if mod is None:
            sys.modules[name] = _Blocked(name)


def _is_gpl(path):
    try:
        with open(path, 'r', encoding='utf-8', errors='replace') as f:
            head = f.read(4000)
    except OSError:
        return False
    return 'GNU General Public License' in head and 'Lesser' not in head and 'LESSER' not in head


def loaded_gpl_modules():
    """Bu süreçte yüklenmiş, kaynak dosyası GPL başlığı taşıyan Python modüllerinin adları."""
    out = []
    for name, mod in list(sys.modules.items()):
        path = getattr(mod, '__file__', None)
        if isinstance(mod, _Blocked) or not path or not str(path).endswith('.py'):
            continue
        if _is_gpl(path):
            out.append(name)
    return sorted(out)
