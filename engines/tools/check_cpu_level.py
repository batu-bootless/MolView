"""Paketteki bileşenlerin istediği işlemci düzeyini denetler: check_cpu_level.py <ortam> <x86_64 | x86_64_v2..v4 | boş>

conda-forge kimi paketleri işlemci düzeyine göre ayrı derler (_x86_64-microarch-level). Kurucu en yükseğini seçince paket,
o komutları tanımayan bilgisayarlarda "Illegal instruction" ile çöker. Verilen düzeyin üstünü isteyen paket varsa hata verir.
"""
import glob
import json
import os
import re
import sys


def level(name):
    m = re.fullmatch(r"x86_64(?:_v([1-4]))?", name)
    if not m:
        raise SystemExit(f"bilinmeyen işlemci düzeyi: {name}")
    return int(m.group(1) or 1)


def required(dep):
    """Bağımlılığın istediği düzey: ">=3" → 3, "4.*" → 4, ">=1,<3" → 1; başka bağımlılıkta None. Okunamayan koşul
    gözden kaçmasın diye en yüksek düzeyin üstü sayılır."""
    m = re.match(r"_?x86_64-microarch-level(?![\w-])\s*(\S*)", dep)
    if not m:
        return None
    low = [0]
    for part in m.group(1).split(","):
        n = re.fullmatch(r"(>=|>|==?|~=)?(\d+)(?:\.\d+|\.?\*)*", part)
        if n:
            low.append(int(n.group(2)) + (n.group(1) == ">"))
        elif not re.fullmatch(r"(<=?|!=)[\d.*]+", part):
            return 99
    return max(low) or 99


def demands(env):
    """[(paket dosyası, istediği düzey)]"""
    out = []
    for f in sorted(glob.glob(os.path.join(env, "conda-meta", "*.json"))):
        with open(f, encoding="utf-8") as fh:
            d = json.load(fh)
        for dep in d.get("depends", []):
            n = required(dep)
            if n is not None:
                out.append((d.get("fn") or d["name"], n))
    return out


def main(argv):
    env, cpu = argv[1], argv[2] if len(argv) > 2 else ""
    if not glob.glob(os.path.join(env, "conda-meta", "*.json")):
        raise SystemExit(f"conda-meta yok: {env}")
    found = demands(env)
    for fn, n in found:
        print(f"{fn}: x86-64-v{n}")
    if not cpu:
        print("işlemci düzeyi sınırı yok")
        return 0
    bad = [fn for fn, n in found if n > level(cpu)]
    if bad:
        print(f"{cpu} üstünü isteyen paket: {', '.join(bad)}", file=sys.stderr)
        return 1
    print(f"en çok {cpu}: uygun")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
