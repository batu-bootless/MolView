#!/usr/bin/env python3
"""Örnek kütüphanesindeki her girdiyi PubChem / RCSB'ye karşı doğrular.

Kullanım:
    node -e "console.log(JSON.stringify(require('./js/data/library.js')))" \
        | python3 tools/validate_library.py

Her PubChem girdisi için CID, başlık ve 3B konformer olup olmadığını;
her PDB girdisi için başlık ve atom sayısını yazdırır.
"""
import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

PUG = "https://pubchem.ncbi.nlm.nih.gov/rest/pug"


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "molekul3d-validator"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, b""


def check_pubchem(name):
    st, body = get(f"{PUG}/compound/name/{urllib.parse.quote(name, safe='')}/property/Title,MolecularFormula/JSON")
    if st != 200:
        return f"BULUNAMADI ({st})"
    p = json.loads(body)["PropertyTable"]["Properties"][0]
    cid = p["CID"]
    st3d, _ = get(f"{PUG}/compound/cid/{cid}/record/SDF?record_type=3d")
    flag = "3B" if st3d == 200 else "3B-YOK"
    return f"CID {cid:<9} {flag:<7} {p.get('Title', '')} ({p.get('MolecularFormula', '')})"


def check_pdb(pid):
    st, body = get(f"https://data.rcsb.org/rest/v1/core/entry/{pid}")
    if st != 200:
        return f"BULUNAMADI ({st})"
    d = json.loads(body)
    st_pdb, _ = get(f"https://files.rcsb.org/header/{pid}.pdb")
    fmt = "pdb" if st_pdb == 200 else "yalnızca-cif"
    atoms = d.get("rcsb_entry_info", {}).get("deposited_atom_count")
    return f"{fmt:<12} {atoms} atom · {d['struct']['title'][:70]}"


def main():
    data = json.load(sys.stdin)
    queries = []
    for cat in data["LIBRARY"]:
        for g in cat["groups"]:
            for item in g["items"]:
                queries.append((item[0], item[1]))
    for tr, q in data["EXTRA_SYNONYMS"].items():
        queries.append((tr, q))

    seen, problems = set(), 0
    for tr, q in queries:
        if q in seen:
            continue
        seen.add(q)
        if q.startswith("pdb:"):
            res = check_pdb(q[4:])
        elif q.startswith("ligand:"):
            st, _ = get(f"https://files.rcsb.org/ligands/download/{q[7:]}_ideal.sdf")
            res = "RCSB ligand 3B" if st == 200 else f"BULUNAMADI ({st})"
        elif q.startswith("cid:"):
            st, _ = get(f"{PUG}/compound/cid/{q[4:]}/record/SDF?record_type=3d")
            res = f"CID {q[4:]} " + ("3B" if st == 200 else "3B-YOK")
        else:
            res = check_pubchem(q)
        if "BULUNAMADI" in res or "3B-YOK" in res:
            problems += 1
            mark = "!!"
        else:
            mark = "  "
        print(f"{mark} {tr:<30} {q:<34} {res}")
        time.sleep(0.25)  # PubChem: saniyede en fazla 5 istek
    print(f"\n{len(seen)} sorgu, {problems} uyarı")


if __name__ == "__main__":
    main()
