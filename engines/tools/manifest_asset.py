"""Manifestte tek platformun dosyasını değiştirir.

    manifest_asset.py <manifest.json> <meta-<plat>.json> <sahip/depo> [--yenile]

Ortak packVersion ve öbür platformlar olduğu gibi kalır. Dosyanın kendi "packVersion"ı yalnız o platformu bağlar:
--yenile bunu bir artırır ve o platformdaki kurulu uygulamalar da yeni paketi (uygulamayla gelen arşivden) kurar;
verilmezse yeni dosya yalnız yeni kurulumlarda kullanılır.
"""
import json
import sys


def version(man, plat):
    """Platformda geçerli paket sürümü."""
    return man["assets"].get(plat, {}).get("packVersion", man["packVersion"])


def replace(man, meta, repo, renew=False):
    plat = meta["plat"]
    if plat not in man["assets"]:
        raise SystemExit(f"manifestte platform yok: {plat}")
    ver = version(man, plat) + (1 if renew else 0)
    man["assets"][plat] = {
        "file": meta["file"],
        "url": f"https://github.com/{repo}/releases/download/motor-{man['packVersion']}/{meta['file']}",
        "sha256": meta["sha256"],
        "size": meta["size"],
        "unpacked": meta["unpacked"],
    }
    if ver != man["packVersion"]:
        man["assets"][plat]["packVersion"] = ver
    return man


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if a != "--yenile"]
    path, meta, repo = args
    with open(path, encoding="utf-8") as f:
        man = json.load(f)
    with open(meta, encoding="utf-8") as f:
        man = replace(man, json.load(f), repo, renew="--yenile" in sys.argv)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(man, f, indent=2)
        f.write("\n")
