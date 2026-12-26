"""Dışa aktarılmış modeli onnxruntime ile koşar.

Girdi adları esnek eşleştirilir (atom numaraları, konumlar, yük); çıktıdan enerji ve kuvvet/gradyan
okunur. Birim ve çıktı türü model yanındaki tanım dosyasından gelir (varsayılan eV ve kuvvet).
"""
import os

import numpy as np

from ..errors import QMError
from ..units import BOHR_ANG
from . import descriptor

EH_EV = 27.211386245988
Z_KEYS = ('numbers', 'z', 'atomic_numbers', 'species')
X_KEYS = ('positions', 'coords', 'coordinates', 'xyz', 'pos')
Q_KEYS = ('charge', 'total_charge', 'charges')
E_KEYS = ('energy', 'energies', 'e')
G_KEYS = ('forces', 'force', 'gradient', 'grad')


def _pick(names, keys):
    low = {n.lower(): n for n in names}
    for k in keys:
        if k in low:
            return low[k]
    for k in keys:
        for n in names:
            if k in n.lower():
                return n
    return None


class OnnxCalc:
    def __init__(self, path, model=None):
        if not path or not os.path.exists(path):
            raise QMError('E_INPUT', 'Model dosyası bulunamadı', detail=path)
        try:
            import onnxruntime as ort
        except Exception as e:  # noqa: BLE001
            raise QMError('E_ENGINE', 'Öğrenmeli kuvvet alanı eki kurulu değil', detail=e,
                          hint='Ayarlar › Hesap motorları bölümünden eki kurun') from e
        f = path
        if os.path.isdir(path):
            hit = [n for n in sorted(os.listdir(path)) if n.lower().endswith('.onnx')]
            if not hit:
                raise QMError('E_INPUT', 'Klasörde .onnx model dosyası yok', detail=path)
            f = os.path.join(path, hit[0])
        try:
            self.sess = ort.InferenceSession(f, providers=['CPUExecutionProvider'])
        except Exception as e:  # noqa: BLE001
            raise QMError('E_ENGINE', 'Model yüklenemedi', detail=e) from e
        d = descriptor.find(path)
        self.unit = str(d.get('unit') or 'eV')
        self.grad_kind = str(d.get('grad') or 'forces')
        ins = [i.name for i in self.sess.get_inputs()]
        self.k_z, self.k_x, self.k_q = _pick(ins, Z_KEYS), _pick(ins, X_KEYS), _pick(ins, Q_KEYS)
        if not self.k_z or not self.k_x:
            raise QMError('E_ENGINE', 'Model girdileri tanınmadı', detail=', '.join(ins))
        outs = [o.name for o in self.sess.get_outputs()]
        self.o_e, self.o_g = _pick(outs, E_KEYS), _pick(outs, G_KEYS)
        if not self.o_e:
            raise QMError('E_ENGINE', 'Model çıktısında enerji yok', detail=', '.join(outs))
        self.info = {'backend': 'onnx', 'model': d.get('name') or (model or {}).get('name') or os.path.basename(f),
                     'unit': self.unit}
        if d.get('license'):
            self.info['license'] = str(d['license'])[:200]

    def compute(self, numbers, coords_bohr, charge=0, spin=0, need_grad=True):
        x = np.asarray(coords_bohr, dtype=float).reshape(1, -1, 3).astype(np.float32) * BOHR_ANG
        z = np.asarray(numbers, dtype=np.int64).reshape(1, -1)
        feed = {self.k_z: z, self.k_x: x}
        if self.k_q:
            feed[self.k_q] = np.asarray([[float(charge)]], dtype=np.float32)
        want = [self.o_e] + ([self.o_g] if (need_grad and self.o_g) else [])
        try:
            out = self.sess.run(want, feed)
        except Exception as e:  # noqa: BLE001
            raise QMError('E_ENGINE', 'Öğrenmeli kuvvet alanı hesabı başarısız', detail=e) from e
        k = 1.0 / EH_EV if self.unit == 'eV' else 1.0
        e = float(np.asarray(out[0]).reshape(-1)[0]) * k
        g = None
        if need_grad:
            if len(out) < 2:
                raise QMError('E_ENGINE', 'Model gradyan vermiyor',
                              hint='Kuvvet çıktısı olan bir model kullanın')
            g = np.asarray(out[1], dtype=float).reshape(-1, 3) * k * BOHR_ANG
            if self.grad_kind.startswith('force'):
                g = -g
        return e, g
