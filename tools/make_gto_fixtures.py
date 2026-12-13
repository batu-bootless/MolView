"""Orbital dosyası ve GTO değerlendirici birim testleri için kaynak değerler.

Motor Python'u ile çalışır (paket içindeki kuantum motoru):
    <motor>/bin/python -I tools/make_gto_fixtures.py tests/fixtures/qm/gto

Her örnek için motorun kendi orbital dosyası yazıcısıyla .molden üretilir; rastgele (tohumlu) noktalarda
motorun kendi temel fonksiyon değerlendiricisiyle orbital ve yoğunluk değerleri JSON'a yazılır.
Depoda yer kaplamasın diye ikisi de gzip ile sıkıştırılır (.molden.gz, .json.gz).

Ek olarak: kinetik enerji iz(P·T) (analitik integral denetimi), küresel kümeler için motorun kendi .wfn
yazıcısının çıktısı (.wfn.gz; ilkel açılım okuyucusu için bağımsız kaynak) ve water-631gs-5d için MolView
hesap sürücüsünün küp üreticisiyle (props/cubes.generate) yazılmış HOMO ve yoğunluk küpleri (.cube.gz).
Küp dosyası küçük kalsın diye 'coarse' aralığı bu betikte 0.5 bohr'a çekilir.
"""
import gzip
import json
import os
import sys

import numpy as np
from pyscf import gto, scf, dft
from pyscf.tools import molden, wfn_format

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'engines', 'driver'))
from molview_qm.props import cubes  # noqa: E402

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
WATER = 'O 0 0 0.1173; H 0 0.7572 -0.4692; H 0 -0.7572 -0.4692'
CH2O = 'C 0 0 -0.5296; O 0 0 0.6741; H 0 0.9375 -1.1189; H 0 -0.9375 -1.1189'
N2 = 'N 0 0 0.549; N 0 0 -0.549'
CH2 = 'C 0 0 0.1031; H 0 0.9918 -0.3093; H 0 -0.9918 -0.3093'

CASES = [
    ('water-631gs-5d', WATER, '6-31g*', False, 0, 1, 'rhf'),
    ('water-631gs-6d', WATER, '6-31g*', True, 0, 1, 'rhf'),
    ('ch2o-tz-7f', CH2O, 'cc-pvtz', False, 0, 1, 'b3lyp'),
    ('n2-tz-10f', N2, 'cc-pvtz', True, 0, 1, 'rhf'),
    ('n2-qz-9g', N2, 'cc-pvqz', False, 0, 1, 'rhf'),
    ('n2-qz-15g', N2, 'cc-pvqz', True, 0, 1, 'rhf'),
    ('ch2-triplet-uhf', CH2, 'def2-svp', False, 0, 3, 'uhf'),
]

def gz_write(path, data):
    with open(path, 'wb') as raw:
        with gzip.GzipFile(fileobj=raw, mode='wb', compresslevel=9, mtime=0) as gz:
            gz.write(data)


rng = np.random.default_rng(20261212)
summary = {}
for name, atom, basis, cart, charge, mult, meth in CASES:
    mol = gto.M(atom=atom, basis=basis, cart=cart, charge=charge, spin=mult - 1, unit='Angstrom', verbose=0)
    if meth == 'rhf':
        mf = scf.RHF(mol)
    elif meth == 'uhf':
        mf = scf.UHF(mol)
    else:
        mf = dft.RKS(mol)
        mf.xc = meth
    mf.conv_tol = 1e-11
    mf.kernel()
    mpath = os.path.join(OUT, name + '.molden')
    molden.from_scf(mf, mpath)
    with open(mpath, 'rb') as fh, open(mpath + '.gz', 'wb') as raw:
        with gzip.GzipFile(fileobj=raw, mode='wb', compresslevel=9, mtime=0) as gz:
            gz.write(fh.read())
    os.remove(mpath)
    coords = mol.atom_coords()  # bohr
    lo = coords.min(0) - 3.0
    hi = coords.max(0) + 3.0
    pts = lo + (hi - lo) * rng.random((120, 3))
    # Çekirdeklere yakın noktalar da (çekirdek orbitalleri ve yoğunluk tepeleri)
    near = coords[rng.integers(0, len(coords), 30)] + rng.normal(0, 0.15, (30, 3))
    pts = np.vstack([pts, near])
    ao = mol.eval_gto('GTOval_cart' if cart else 'GTOval_sph', pts)
    dm = mf.make_rdm1()
    if dm.ndim == 3:
        rho = np.einsum('pi,ij,pj->p', ao, dm[0] + dm[1], ao)
        spin = np.einsum('pi,ij,pj->p', ao, dm[0] - dm[1], ao)
        mo_sets = {'alpha': mf.mo_coeff[0], 'beta': mf.mo_coeff[1]}
        occs = {'alpha': mf.mo_occ[0], 'beta': mf.mo_occ[1]}
    else:
        rho = np.einsum('pi,ij,pj->p', ao, dm, ao)
        spin = None
        mo_sets = {'alpha': mf.mo_coeff}
        occs = {'alpha': mf.mo_occ}
    mos = {}
    for sp, C in mo_sets.items():
        occ = occs[sp]
        homo = int(np.where(occ > 0)[0][-1])
        pick = sorted({0, max(0, homo - 1), homo, homo + 1, min(C.shape[1] - 1, homo + 4)})
        vals = ao @ C[:, pick]
        mos[sp] = {'index': pick, 'values': vals.T.tolist(), 'homo': homo}
    dmt = dm[0] + dm[1] if dm.ndim == 3 else dm
    ekin = float(np.einsum('ij,ji->', mol.intor('int1e_kin'), dmt))
    ref = {
        'basis': basis, 'cart': cart, 'charge': charge, 'mult': mult, 'method': meth, 'nbf': int(mol.nao),
        'energy': float(mf.e_tot), 'ekin': ekin, 'points_bohr': pts.tolist(), 'rho': rho.tolist(), 'mos': mos,
    }
    if not cart and dm.ndim == 2:
        # Motorun .wfn yazıcısı yalnız dolu orbitaller (okuyucunun bağımsız denetimi için)
        import io
        occ = mf.mo_occ > 0
        buf = io.StringIO()
        wfn_format.write_mo(buf, mol, mf.mo_coeff[:, occ], mo_energy=mf.mo_energy[occ], mo_occ=mf.mo_occ[occ])
        gz_write(os.path.join(OUT, name + '.wfn.gz'), buf.getvalue().encode('ascii'))
    if name == 'water-631gs-5d':
        cubes.SPACING['coarse'] = 0.5
        files = {}
        made = cubes.generate(cubes.Wavefunction.from_mf(mf), ['homo', 'density'], 'coarse',
                              lambda n: files.setdefault(n, os.path.join(OUT, n)), title='MolView')
        for item in made:
            p = files[item['name']]
            with open(p, 'rb') as fh:
                gz_write(os.path.join(OUT, name + '-' + item['item'] + '.cube.gz'), fh.read())
            os.remove(p)
    if spin is not None:
        ref['spin'] = spin.tolist()
    with open(os.path.join(OUT, name + '.json.gz'), 'wb') as raw:
        with gzip.GzipFile(fileobj=raw, mode='wb', compresslevel=9, mtime=0) as gz:
            gz.write(json.dumps(ref).encode('utf-8'))
    summary[name] = {'nbf': int(mol.nao), 'E': float(mf.e_tot)}
print(json.dumps(summary, indent=1))
