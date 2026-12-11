"""Motor paketindeki bileşenlerin lisans bilgilerini LICENSES klasörüne toplar.

Kullanım: python -I collect_licenses.py <ortam-kökü> <hedef-klasör>
  - BILESENLER.txt : conda-meta'dan her paketin adı, sürümü ve lisansı
  - <paket>/       : share/licenses ve Python dist-info içindeki lisans dosyalarının kopyaları
"""
import glob
import json
import os
import shutil
import sys

# Windows'ta boru çıktısı yerel kod sayfasıyla (cp1252) açılır; Türkçe karakterler için UTF-8'e çevrilir.
for _s in (sys.stdout, sys.stderr):
    try:
        _s.reconfigure(encoding='utf-8', errors='replace')
    except (AttributeError, ValueError):
        pass


def main(root, dest):
    os.makedirs(dest, exist_ok=True)
    rows = []
    for p in sorted(glob.glob(os.path.join(root, 'conda-meta', '*.json'))):
        try:
            with open(p, encoding='utf-8') as f:
                d = json.load(f)
        except (OSError, ValueError):
            continue
        rows.append((d.get('name', '?'), d.get('version', '?'), d.get('license') or '?'))
    with open(os.path.join(dest, 'BILESENLER.txt'), 'w', encoding='utf-8') as f:
        f.write('MolView hesap motoru paketi — bileşenler ve lisansları\n')
        f.write('(Bileşenlerin kaynak kodu conda-forge ve PyPI üzerinden yayımlanmaktadır.)\n\n')
        w = max((len(r[0]) for r in rows), default=10)
        for n, v, lic in rows:
            f.write(f'{n:<{w}}  {v:<14}  {lic}\n')
    copied = 0
    for base in (os.path.join(root, 'share', 'licenses'), os.path.join(root, 'Library', 'share', 'licenses')):
        if os.path.isdir(base):
            for name in os.listdir(base):
                src = os.path.join(base, name)
                if os.path.isdir(src):
                    shutil.copytree(src, os.path.join(dest, name), dirs_exist_ok=True)
                    copied += 1
    sp = glob.glob(os.path.join(root, 'lib', 'python3*', 'site-packages')) + [os.path.join(root, 'Lib', 'site-packages')]
    for site in sp:
        for di in glob.glob(os.path.join(site, '*.dist-info')):
            name = os.path.basename(di).split('-')[0]
            files = [x for x in glob.glob(os.path.join(di, '**', '*'), recursive=True)
                     if os.path.isfile(x) and os.path.basename(x).upper().startswith(('LICEN', 'COPYING', 'NOTICE'))]
            if files:
                os.makedirs(os.path.join(dest, name), exist_ok=True)
                for x in files:
                    shutil.copy2(x, os.path.join(dest, name, os.path.basename(x)))
                copied += 1
    print(f'lisanslar: {len(rows)} bileşen, {copied} lisans klasörü')


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
