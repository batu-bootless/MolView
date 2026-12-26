#!/usr/bin/env python3
"""Genişletilmiş kütüphane: adayları süz, kanonik SMILES üret, sınıfla.

  suz.py aday <adaylar.tsv> <çıktı klasörü> [süreç]   satır: CID \\t patent \\t SMILES \\t ad
  suz.py alt  <temel.tsv>   <çıktı klasörü> [süreç]   satır: CID \\t sınıf \\t SMILES \\t ad (yalnız azotlu halkalıları alt sınıflara böler)

Çıktı: parça başına bir dosya (yarıda kalırsa biten parçalar yeniden işlenmez):
  aday → CID \\t patent \\t SMILES \\t ad \\t sınıf     alt → CID \\t sınıf
Dışlama kuralları (patlayıcı, kimyasal savaş ajanı ve benzerleri) rules.json'dadır ve her adaya uygulanır.
RDKit sürümü uygulamadakiyle aynı olmalıdır (kanonik SMILES birebir tutsun).
"""
import collections, gzip, json, os, re, sys
from multiprocessing import Pool
from rdkit import Chem, RDLogger

RDLogger.DisableLog('rdApp.*')
HERE = os.path.dirname(os.path.abspath(__file__))
R = json.load(open(os.path.join(HERE, 'rules.json'), encoding='utf8'))
MAX_NAME = 140
BLOCK_NAME = re.compile(R['blockName'], re.I)
EXPLOSIVE = re.compile(R['explosiveName'], re.I)
PHARM = [(re.compile(s, re.I), c) for s, c in R['pharm']]
THERA = set(R['therapeutic'])
METAL, ORGANIC = set(R['metal']), set(R['organic'])
q = Chem.MolFromSmarts
BLOCK = [q(s) for s, _ in R['blockSmarts']]
Q = {k: ([q(x) for x in v] if isinstance(v, list) else q(v)) for k, v in R['smarts'].items()}
MACRO = q('[r{12-}]')
CAS = re.compile(r'^\d{2,7}-\d{2}-\d$')
ISO = re.compile(r'\[\d+[A-Z]')
# Okunabilir ad değil: yalnız veritabanı/katalog kodu ya da anahtar
CODE = re.compile(r'^(?:SCHEMBL|CHEMBL|CHEBI|ZINC|AKOS|MFCD|DTXSID|DTXCID|SID|CID|BDBM|MLS|SMR|STK|STL|NSC|BRN|UNII|EINECS|AK|AC|ACM|AS|CS|DB|FT|GTPL|HMS|HY|KS|LS|MCULE|PB|PS|Q|SB|SY|TS|VS|W|Z|EN|BBL|BCP|BS|CCG|DA|EX|F|FD|GS|J|KB|MB|NCGC|NCI|NE|OR|OPREA|PD|QC|RB|RT|SC|ST|SR|SW|TRA|TX|WLN|XH|YSCH)[\s:_-]?\d[\dA-Z_\-]*$', re.I)
INCHIKEY = re.compile(r'^[A-Z]{14}-[A-Z]{10}-[A-Z]$')

DATA = os.environ.get('XL_RAW', '')
def side_tables():
    pharm, mesh, drug = {}, {}, set()
    if DATA:
        for l in open(os.path.join(DATA, 'MeSH-Pharm'), encoding='utf8'):
            t, *a = l.rstrip('\n').split('\t')
            if t and a: pharm[t.lower()] = a
        for l in open(os.path.join(DATA, 'CID-MeSH'), encoding='utf8'):
            c, *t = l.rstrip('\n').split('\t')
            if c and t: mesh[int(c)] = t
        for i, l in enumerate(gzip.open(os.path.join(DATA, 'Drug-Names.tsv.gz'), 'rt', encoding='utf8')):
            f = l.split('\t')
            if i and len(f) > 2 and f[2].strip().isdigit(): drug.add(int(f[2]))
    return pharm, mesh, drug

def pharm_class(acts, prefer):
    hits = [c for a in acts for rx, c in PHARM if rx.search(a)]
    if prefer: return next((h for h in hits if h in THERA), None)
    return hits[0] if hits else None

# --- Azotlu heterohalkalar: halka imzasından alt sınıf ---
def sig(ring, mol):
    s = [mol.GetAtomWithIdx(i).GetSymbol()[0].upper() for i in ring]
    n = len(s)
    best = None
    for d in (s, s[::-1]):
        for k in range(n):
            t = ''.join(d[k:] + d[:k])
            if best is None or t < best: best = t
    return best

AR6 = {'CCCCCN': 'h-pyridine', 'CCCNCN': 'h-pyrimidine'}
def nhet_sub(mol):
    rings = mol.GetRingInfo().AtomRings()
    A = mol.GetAtomWithIdx
    ar, al = [], []
    for r in rings:
        if len(r) > 8: continue
        if all(A(i).GetIsAromatic() for i in r): ar.append((set(r), len(r), sig(r, mol)))
        else: al.append((set(r), len(r), sig(r, mol)))
    fused = set()
    for i in range(len(ar)):
        for j in range(i + 1, len(ar)):
            if len(ar[i][0] & ar[j][0]) == 2:
                a, b = ar[i], ar[j]
                if a[1] < b[1]: a, b = b, a      # a: büyük halka
                if 'N' not in a[2] and 'N' not in b[2]: continue
                if (a[1], b[1]) == (6, 5):
                    if a[2] == 'CCCCCC':
                        f = b[2]
                        if f == 'CCCCN': fused.add('hf-indole')
                        elif 'S' in f or 'O' in f: fused.add('hf-benzox')
                        else: fused.add('hf-benzim')
                    elif a[2] == 'CCCNCN': fused.add('hf-pyrim')
                    else: fused.add('hf-other')
                elif (a[1], b[1]) == (6, 6):
                    p = sorted((a[2], b[2]))
                    if p == ['CCCCCC', 'CCCCCN']: fused.add('hf-quin')
                    elif p[0] == 'CCCCCC': fused.add('hf-quinaz')
                    elif 'CCCNCN' in p: fused.add('hf-pyrim')
                    else: fused.add('hf-other')
                else: fused.add('hf-other')
    for c in ('hf-pyrim', 'hf-quinaz', 'hf-quin', 'hf-indole', 'hf-benzim', 'hf-benzox', 'hf-other'):
        if c in fused: return c
    found = set()
    for _, n, s in ar:
        if 'N' not in s: continue
        if n == 6: found.add(AR6.get(s, 'h-diazine'))
        elif n == 5:
            if 'S' in s: found.add('h-thiazole')
            elif 'O' in s: found.add('h-oxazole')
            elif s.count('N') >= 3: found.add('h-triazole')
            elif s == 'CCCNN': found.add('h-pyrazole')
            elif s == 'CCNCN': found.add('h-imidazole')
            else: found.add('h-pyrrole')
    for c in ('h-pyrimidine', 'h-pyrazole', 'h-imidazole', 'h-triazole', 'h-thiazole', 'h-oxazole', 'h-diazine', 'h-pyridine', 'h-pyrrole'):
        if c in found: return c
    for _, n, s in al:
        if 'N' not in s: continue
        if s == 'CCNCCN': found.add('s-piperazine')
        elif s == 'CCCCCN': found.add('s-piperidine')
        elif s == 'CCNCCO': found.add('s-morpholine')
        elif s == 'CCCCN': found.add('s-pyrrolidine')
    for c in ('s-piperazine', 's-morpholine', 's-piperidine', 's-pyrrolidine'):
        if c in found: return c
    return 'nhet'

def classify(cid, mol, canon, hac, el, ctx):
    pharm, mesh, drug = ctx
    acts = []
    for t in mesh.get(cid, ()): acts += pharm.get(t.lower(), ())
    if cid in drug: return pharm_class(acts, True) or 'd-other'
    if acts:
        pc = pharm_class(acts, False)
        return pc if pc and (pc in THERA or pc[:2] in ('a-', 'f-') or pc == 'dye') else 'bioact'
    has = lambda k: mol.HasSubstructMatch(Q[k])
    cnt = lambda k: len(mol.GetSubstructMatches(Q[k], maxMatches=50))
    hal = bool(el & {'F', 'Cl', 'Br', 'I'})
    if el - ORGANIC: return 'metal'
    N, S, P = 'N' in el, 'S' in el, 'P' in el
    if not N and (has('dioxin') or (el <= {'C', 'H'} and (has('pah') or has('pah2')))): return 'a-poll'
    aro = len(re.findall(r'[cnosp](?![a-z])', canon))
    if hal and aro >= 6 and len(re.findall('Cl|Br', canon)) >= 4 and el <= {'C', 'H', 'O', 'Cl', 'Br'}: return 'a-poll'
    if N and (has('peptide') or (hac <= 30 and has('aminoAcid'))): return 'peptide'
    if N and has('nucleobase'): return 'nucleo'
    sugar = 'O' in el and (has('sugarRing') or has('furanose'))
    if P and not sugar and has('pThio'): return 'a-op'
    ster = has('steroid')
    rc = len(re.findall(r'\d|%\d\d', canon)) / 2
    if sugar: return 'n-glyc' if ster or aro >= 6 or rc >= 3 else 'sugar'
    if ster: return 'steroid'
    if has('longChain') and (has('acid') or has('acidEster')): return 'lipid'
    stereo = len(re.findall('@', canon)) - len(re.findall('@@', canon))
    if not hal and not N and not S and any(mol.HasSubstructMatch(f) for f in Q['flavonoid']) and cnt('arylO') >= 2: return 'n-flav'
    if not hal and stereo >= 3 and hac >= 18 and has('lactoneMacro') and mol.HasSubstructMatch(MACRO): return 'n-macro'
    if not hal and not S and not P and stereo >= 2 and has('basicRingN') and cnt('amide') <= 1: return 'n-alk'
    nC = len(re.findall(r'C(?!l)|c', canon))
    if not hal and not N and not P and not S and nC >= 10 and stereo >= 2 and aro <= 6: return 'n-terp'
    if hac <= 14 and el <= {'C', 'H', 'O'} and aro <= 6 and canon.count('O') <= 3 and not has('acid') and (has('ester') or has('aldehyde') or has('carbonyl')): return 'f-aroma'
    if N and has('nRing'): return nhet_sub(mol)
    if has('oRing'): return 'ohet'
    if P: return 'phos'
    if hal: return 'halo'
    if S: return 'sulfur'
    if has('aromatic'): return 'arom'
    return 'aliph'

CTX = None
def init():
    global CTX
    CTX = side_tables()

def lines_of(path, a, b):
    with open(path, 'rb') as f:
        if a:
            f.seek(a - 1)
            f.readline()
        while f.tell() < b:
            l = f.readline()
            if not l: break
            yield l.decode('utf8', 'replace').rstrip('\n')

def do_aday(job):
    path, a, b, out = job
    if os.path.exists(out): return {}
    why = collections.Counter()
    with open(out + '.tmp', 'w', encoding='utf8') as w:
        for l in lines_of(path, a, b):
            f = l.split('\t')
            if len(f) < 4: why['satır'] += 1; continue
            cid, pat, smi, name = int(f[0]), f[1], f[2], f[3].strip()
            if '.' in smi: why['çok bileşenli'] += 1; continue
            if ISO.search(smi): why['izotop'] += 1; continue
            terms = CTX[1].get(cid, ())
            if not name or len(name) > MAX_NAME or CAS.match(name) or CODE.match(name): name = terms[0].strip() if terms else ''
            if not name or len(name) > MAX_NAME or CAS.match(name) or CODE.match(name) or INCHIKEY.match(name) or re.match(r'^[\d\s\-.,]+$', name): why['ad'] += 1; continue
            if any(BLOCK_NAME.search(x) or EXPLOSIVE.search(x) for x in (name, *terms)): why['dışlanan ad'] += 1; continue
            m = Chem.MolFromSmiles(smi)
            if m is None: why['okunamadı'] += 1; continue
            hac = m.GetNumHeavyAtoms()
            if hac < 2 or hac > 100: why['boyut'] += 1; continue
            el = {x.GetSymbol() for x in m.GetAtoms()}
            if 'C' not in el: why['karbonsuz'] += 1; continue
            if '*' in el: why['belirsiz atom'] += 1; continue
            if any(m.HasSubstructMatch(b_) for b_ in BLOCK): why['dışlanan yapı'] += 1; continue
            if len(m.GetSubstructMatches(Q['nitro'])) >= 3 or len(m.GetSubstructMatches(Q['peroxide'])) >= 2: why['patlayıcı benzeri'] += 1; continue
            try:
                canon = Chem.MolToSmiles(m)
                cls = classify(cid, m, canon, hac, el, CTX)
            except Exception:
                why['işlem hatası'] += 1; continue
            w.write(f'{cid}\t{pat}\t{canon}\t{name}\t{cls}\n')
            why['alındı'] += 1
    os.rename(out + '.tmp', out)
    return why

def do_alt(job):
    path, a, b, out = job
    if os.path.exists(out): return {}
    n = collections.Counter()
    with open(out + '.tmp', 'w', encoding='utf8') as w:
        for l in lines_of(path, a, b):
            cid, cls, smi = l.split('\t')[:3]
            if cls != 'nhet': continue
            m = Chem.MolFromSmiles(smi)
            c = nhet_sub(m) if m else 'nhet'
            n[c] += 1
            w.write(f'{cid}\t{c}\n')
    os.rename(out + '.tmp', out)
    return n

if __name__ == '__main__':
    mode, path, outdir = sys.argv[1:4]
    procs = int(sys.argv[4]) if len(sys.argv) > 4 else os.cpu_count()
    os.makedirs(outdir, exist_ok=True)
    size = os.path.getsize(path)
    n = max(1, size // (24 << 20))
    cut = [size * i // n for i in range(n + 1)]
    ad = sys.argv[5] if len(sys.argv) > 5 else mode  # çıktı dosyalarının öneki (birden çok aday havuzu)
    jobs = [(path, cut[i], cut[i + 1], os.path.join(outdir, f'{ad}-{i:04d}.tsv')) for i in range(n)]
    tot = collections.Counter()
    with Pool(procs, init if mode == 'aday' else None) as p:
        for i, c in enumerate(p.imap_unordered(do_aday if mode == 'aday' else do_alt, jobs)):
            tot.update(c)
            if i % 10 == 9 or i == n - 1: print(f'{i + 1}/{n}', dict(tot), flush=True)
