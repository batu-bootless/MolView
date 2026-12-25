"""Paketin işlemci gereksinimini denetler: conda-meta'daki bir bileşen seçilen x86-64 düzeyinden
yükseğini istiyorsa derlemeyi durdurur.

Kullanım: python -I check_arch.py <ortam-kökü> <en-yüksek-düzey>
  düzey : 0 = x86-64 düzeyi isteyen bileşen olmamalı (mac-arm64), 1 = temel x86-64,
          3 = AVX2 gerekir, 4 = AVX-512 gerekir

conda-forge bazı bileşenleri düzey düzey yayımlar; hangisinin seçileceğini kurulumdaki __archspec
belirler. Sabitlenmezse derleme makinesinin işlemcisi pakete geçer: motor-1 Linux paketi böylece
AVX-512'siz işlemcilerde çöktü. Yalnız bildirilen bağımlılıklar görülür, makine kodu taranmaz.
"""
import glob
import json
import os
import re
import sys

# Windows'ta boru çıktısı yerel kod sayfasıyla (cp1252) açılır; Türkçe karakterler için UTF-8'e çevrilir.
for _s in (sys.stdout, sys.stderr):
    try:
        _s.reconfigure(encoding='utf-8', errors='replace')
    except (AttributeError, ValueError):
        pass

SPEC = re.compile(r'^_?x86_64-microarch-level(?![\w-])\s*(.*)$')
UNKNOWN = 99   # okunamayan koşul: gözden kaçmasın diye en yüksek düzey sayılır


def level_of(dep):
    """'_x86_64-microarch-level >=3' → 3; '4.*' → 4; '>=1,<3' → 1; başka bir bağımlılık → None."""
    m = SPEC.match(dep.strip())
    if not m:
        return None
    lows = []
    version = (m.group(1).split() or [''])[0]       # sürüm koşulu; ardından yapı adı gelebilir
    for part in version.split(','):
        n = re.fullmatch(r'(>=|>|==|=|~=)?(\d+)(\.\d+|\.\*|\*)*', part)
        if n:
            lows.append(int(n.group(2)) + (n.group(1) == '>'))
        elif not re.fullmatch(r'(<=|<|!=)[\d.*]+', part):
            return UNKNOWN
    return max(lows, default=UNKNOWN)


def main(root, limit):
    files = sorted(glob.glob(os.path.join(root, 'conda-meta', '*.json')))
    if not files:
        sys.exit(f'işlemci düzeyi: {root} içinde conda-meta kaydı yok')
    bad = 0
    for p in files:
        with open(p, encoding='utf-8') as f:
            d = json.load(f)
        for dep in d.get('depends') or []:
            lv = level_of(dep)
            if lv is None:
                continue
            over = lv > limit
            bad += over
            print(f"{'YÜKSEK' if over else 'uygun '}  {d.get('name')} {d.get('version')} {d.get('build')}: {dep}")
    if bad:
        sys.exit(f'işlemci düzeyi: {bad} bileşen seçilen düzeyden ({limit}) yükseğini istiyor')
    print(f'işlemci düzeyi: {len(files)} bileşen denetlendi, hiçbiri {limit}. düzeyden yükseğini istemiyor')


if __name__ == '__main__':
    if len(sys.argv) != 3 or not sys.argv[2].isdigit():
        sys.exit(__doc__)
    main(sys.argv[1], int(sys.argv[2]))
