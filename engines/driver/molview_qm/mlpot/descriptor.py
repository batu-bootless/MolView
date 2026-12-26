"""Model tanım dosyası (mlpot.json): bir modelin nasıl yükleneceğini ve birimlerini söyler.

Model klasöründe ya da model dosyasının yanında durur:

    {
      "import":  "paket.modul",         # ASE arka ucu: hesaplayıcıyı kuran modül
      "factory": "fonksiyon",           # modüldeki çağrılabilir; model yolunu ilk argüman alır
      "args":    {...},                 # fonksiyona verilecek adlandırılmış argümanlar
      "unit":    "eV" | "Eh",           # enerji birimi (varsayılan eV)
      "grad":    "forces" | "gradient", # ONNX çıktısı kuvvet mi gradyan mı (varsayılan forces)
      "name":    "görünen ad",
      "license": "lisans satırı"
    }

Tanım dosyası, ağırlığı uygulamanın tanımasını sağlar; ağırlığın kendisi kullanıcınındır.
"""
import json
import os

NAME = 'mlpot.json'


def find(path):
    """Model yolunun yanındaki tanım dosyasını okur; yoksa boş sözlük."""
    if not path:
        return {}
    cands = [os.path.join(path, NAME)] if os.path.isdir(path) else [os.path.join(os.path.dirname(path), NAME), path + '.json']
    for c in cands:
        try:
            if os.path.isfile(c):
                with open(c, encoding='utf-8') as f:
                    d = json.load(f)
                return d if isinstance(d, dict) else {}
        except (OSError, ValueError):
            return {}
    return {}
