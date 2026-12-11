"""Motor ortamını paketlemeden önce budar: engines/prune.txt'teki glob kalıplarına uyan dosyaları siler.

Kullanım: python -I pack_prune.py <ortam-kökü> <prune.txt>
Silinen dosya sayısını ve kazanılan boyutu yazar. conda-meta asla silinmez (conda-pack gerektirir).
"""
import os
import pathlib
import shutil
import sys

# Windows'ta boru çıktısı yerel kod sayfasıyla (cp1252) açılır; Türkçe karakterler için UTF-8'e çevrilir.
for _s in (sys.stdout, sys.stderr):
    try:
        _s.reconfigure(encoding='utf-8', errors='replace')
    except (AttributeError, ValueError):
        pass


def main(root, listfile):
    root = pathlib.Path(root).resolve()
    pats = []
    with open(listfile, encoding='utf-8') as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith('#'):
                pats.append(line)
    removed, freed = 0, 0
    for pat in pats:
        for p in sorted(root.glob(pat), key=lambda x: len(x.parts), reverse=True):
            rel = p.relative_to(root)
            if rel.parts and rel.parts[0] == 'conda-meta':
                continue
            try:
                if p.is_symlink() or p.is_file():
                    freed += p.lstat().st_size
                    p.unlink()
                    removed += 1
                elif p.is_dir():
                    for q in p.rglob('*'):
                        if q.is_file() and not q.is_symlink():
                            freed += q.stat().st_size
                            removed += 1
                    shutil.rmtree(p, ignore_errors=True)
            except OSError:
                pass
    # Boş kalan klasörleri temizle
    for d in sorted((x for x in root.rglob('*') if x.is_dir()), key=lambda x: len(x.parts), reverse=True):
        try:
            if d.relative_to(root).parts[0] != 'conda-meta' and not any(d.iterdir()):
                d.rmdir()
        except OSError:
            pass
    print(f'budama: {removed} dosya, {freed / 1e6:.1f} MB')


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
