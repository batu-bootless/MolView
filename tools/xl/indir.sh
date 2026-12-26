#!/bin/bash
# Genişletilmiş kütüphanenin ham verisini indirir (toplu bileşik dosyaları; md5 ile doğrulanır).
# Kullanım: bash tools/xl/indir.sh <klasör>
set -e
D=${1:?klasör}
B=https://ftp.ncbi.nlm.nih.gov/pubchem/Compound/Extras
mkdir -p "$D"
cd "$D"
for n in CID-Title.gz CID-SMILES.gz CID-MeSH MeSH-Pharm Drug-Names.tsv.gz CID-Patent.gz; do
  [ -s "$n" ] && continue
  sz=$(curl -sSI "$B/$n" | tr -d '\r' | awk 'tolower($1)=="content-length:"{print $2}')
  p=$((sz / 4 + 1))
  for i in 0 1 2 3; do
    a=$((i * p)); b=$((a + p - 1)); [ $b -ge "$sz" ] && b=$((sz - 1))
    curl -sS --retry 5 --retry-all-errors -r $a-$b -o "$n.p$i" "$B/$n" &
  done
  wait
  cat "$n".p0 "$n".p1 "$n".p2 "$n".p3 > "$n"
  curl -sS "$B/$n.md5" | cut -c1-32 > "$n.md5"
  [ "$(md5sum < "$n" | cut -c1-32)" = "$(cat "$n.md5")" ] || { echo "$n: md5 uyuşmadı" >&2; exit 1; }
  echo "$n indirildi ($sz bayt)"
done
