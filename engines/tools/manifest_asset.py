"""Manifestte tek platformun dosyasını değiştirir: manifest_asset.py <manifest.json> <meta-<plat>.json> <sahip/depo>

packVersion ve öbür platformlar olduğu gibi kalır; kurulu uygulamalar yeni paket istemez.
"""
import json
import sys


def replace(man, meta, repo):
    if meta["plat"] not in man["assets"]:
        raise SystemExit(f"manifestte platform yok: {meta['plat']}")
    man["assets"][meta["plat"]] = {
        "file": meta["file"],
        "url": f"https://github.com/{repo}/releases/download/motor-{man['packVersion']}/{meta['file']}",
        "sha256": meta["sha256"],
        "size": meta["size"],
        "unpacked": meta["unpacked"],
    }
    return man


if __name__ == "__main__":
    path, meta, repo = sys.argv[1:4]
    with open(path, encoding="utf-8") as f:
        man = json.load(f)
    with open(meta, encoding="utf-8") as f:
        man = replace(man, json.load(f), repo)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(man, f, indent=2)
        f.write("\n")
