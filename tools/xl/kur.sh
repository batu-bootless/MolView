#!/bin/bash
# Genişletilmiş kütüphaneyi kurar: adayları süzer, hedef sayıya göre seçer, paketler.
# Kullanım: XL_RAW=<ham veri klasörü> bash tools/xl/kur.sh <çalışma klasörü> [hedef]
#   Çalışma klasöründe beklenenler: temel.tsv (çekirdek satırlar), patent.u16, aday*.tsv (aday havuzları).
#   Çıktı: data/pack/xl.pak, xl-voc.pak, xl-t*.bin, xl-p*.bin, xl-c*.bin, xl-s*.bin
set -e
cd "$(dirname "$0")/../.."
W=${1:?çalışma klasörü}
HEDEF=${2:-27000000}
PY=${XL_PY:-python3}
N=$(nproc)
mkdir -p "$W/parca"
for f in "$W"/aday*.tsv; do
  [ -e "$f" ] || continue
  ad=$(basename "$f" .tsv)
  [ -e "$W/parca/$ad-0000.tsv" ] || "$PY" -I tools/xl/suz.py aday "$f" "$W/parca" "$N" "$ad"
done
"$PY" -I tools/xl/suz.py alt "$W/temel.tsv" "$W/parca" "$N"
node --max-old-space-size=12288 tools/xl/paketle.js sec "$W" "$HEDEF"
node --max-old-space-size=12288 tools/xl/paketle.js yaz "$W" data/pack
