"""Born–Oppenheimer moleküler dinamik.

Hız Verlet bütünleştirici; NVE ya da NVT (Berendsen ya da hız yeniden ölçekli kanonik örnekleme,
CSVR — Bussi, Donadio, Parrinello 2007). Başlangıç hızları Maxwell–Boltzmann dağılımından,
tohumlu rastgele sayılarla (yeniden üretilebilir); kütle merkezi hızı sıfırlanır. Her kayıt
aralığında 'md' olayı ve md.xyz karesi yazılır.

Birimler: konum Å, hız Å/fs, kütle amu, kuvvet Eh/Bohr, zaman fs.
"""
import json

import numpy as np

from .. import constraints as C
from .. import engines, progress
from ..errors import QMError
from ..job import task
from ..level import TIGHT_BINDING
from ..props import masses as mass_mod
from ..units import AMU_KG, BOHR_M, HARTREE_J, KB_HARTREE
from .common import collect, prepare

# a [Å/fs²] = F [Eh/Bohr] / m [amu] · ACC
ACC = HARTREE_J / BOHR_M / AMU_KG * 1e-20
# Ekin [Eh] = ½ m [amu] v² [(Å/fs)²] · KIN
KIN = AMU_KG * 1e10 / HARTREE_J
MAX_STEPS = 200000


def _ekin(m, v):
    return 0.5 * float((m[:, None] * v * v).sum()) * KIN


def _csvr_factor(ek, ek_target, ndof, tau_steps, rng):
    """Bussi–Donadio–Parrinello hız ölçek çarpanı (tek adım)."""
    if ek <= 0:
        return 1.0
    c = np.exp(-1.0 / tau_steps) if tau_steps > 0 else 0.0
    r1 = rng.standard_normal()
    sr2 = rng.chisquare(ndof - 1) if ndof > 1 else 0.0
    alpha2 = c + (1 - c) * (sr2 + r1 * r1) * ek_target / (ndof * ek) + 2 * r1 * np.sqrt(c * (1 - c) * ek_target / (ndof * ek))
    sign = np.sign(r1 + np.sqrt(c * ndof * ek / ((1 - c) * ek_target))) if c < 1 else 1.0
    return float(sign * np.sqrt(max(alpha2, 0.0)))


@task('md')
def dynamics(ctx, step, mol):
    level = prepare(ctx, step)
    opts = dict(step.get('options') or {})
    try:
        dt = float(opts.get('timestep_fs') or 0.5)
        total = float(opts.get('time_fs') or 1000.0)
        T0 = float(opts.get('temperature') or 298.15)
        tau = float(opts.get('tau_fs') or 100.0)
        every = int(opts.get('save_every') or 10)
        seed = int(opts.get('seed') if opts.get('seed') not in (None, '') else 42)
    except (TypeError, ValueError) as e:
        raise QMError('E_INPUT', 'Dinamik ayarları sayı olmalı') from e
    thermostat = opts.get('thermostat') or 'csvr'
    if thermostat not in ('none', 'berendsen', 'csvr'):
        raise QMError('E_INPUT', f'Bilinmeyen termostat: {thermostat}')
    if not (0.05 <= dt <= 5.0):
        raise QMError('E_INPUT', 'Zaman adımı 0,05–5 fs arasında olmalı')
    if not (0 <= T0 <= 5000):
        raise QMError('E_INPUT', 'Sıcaklık 0–5000 K arasında olmalı')
    nsteps = int(round(total / dt))
    if nsteps < 1 or nsteps > MAX_STEPS:
        raise QMError('E_INPUT', f'Adım sayısı 1–{MAX_STEPS} olmalı (süre / zaman adımı)')
    every = max(1, min(every, nsteps))
    n = len(mol.symbols)
    if n < 2:
        raise QMError('E_INPUT', 'Dinamik için en az iki atom gerekir')
    m = np.asarray(mass_mod.masses(mol.symbols, opts.get('isotopes')), dtype=float)
    ndof = 3 * n - 3
    rng = np.random.default_rng(seed)
    o = dict(opts)
    if level['method'] in TIGHT_BINDING and n > 200:
        o.setdefault('engine', 'binary')
    eng = engines.make(ctx, level, mol, step.get('solvent'), o)
    x = np.asarray(mol.coords, dtype=float).copy()
    x0 = x.copy()
    # Maxwell–Boltzmann: σ_v = √(kT/m)
    if T0 > 0:
        sig = np.sqrt(KB_HARTREE * T0 / (m * KIN))
        v = rng.standard_normal((n, 3)) * sig[:, None]
        v -= (m[:, None] * v).sum(0) / m.sum()
        ek = _ekin(m, v)
        v *= np.sqrt(0.5 * ndof * KB_HARTREE * T0 / ek) if ek > 0 else 0.0
    else:
        v = np.zeros((n, 3))
    traj = open(ctx.path('md.xyz'), 'w', encoding='utf-8')
    rec = {'t_fs': [], 'T_K': [], 'Epot_Eh': [], 'Ekin_Eh': [], 'Etot_Eh': [], 'rmsd_ang': []}
    try:
        e, g = eng.energy_gradient(x, need_grad=True)
        a = -np.asarray(g, dtype=float) / m[:, None] * ACC
        ek_target = 0.5 * ndof * KB_HARTREE * T0
        tau_steps = tau / dt

        def record(k):
            ek = _ekin(m, v)
            t = k * dt
            temp = 2 * ek / (ndof * KB_HARTREE)
            _, r = C.kabsch(x0, x)
            for key, val in (('t_fs', t), ('T_K', temp), ('Epot_Eh', float(e)), ('Ekin_Eh', ek), ('Etot_Eh', float(e) + ek), ('rmsd_ang', r)):
                rec[key].append(val)
            traj.write(mol.with_coords(x.tolist()).xyz(f't={t:.2f} fs E={e:.10f} T={temp:.2f}'))
            progress.emit('md', step=k, total=nsteps, t_fs=t, T=temp, Epot=float(e), Ekin=ek, Etot=float(e) + ek,
                          rmsd=r, xyz=np.round(x, 6).tolist())
        record(0)
        for k in range(1, nsteps + 1):
            v += 0.5 * dt * a
            x += dt * v
            e, g = eng.energy_gradient(x, need_grad=True)
            a = -np.asarray(g, dtype=float) / m[:, None] * ACC
            v += 0.5 * dt * a
            if thermostat != 'none' and T0 > 0:
                ek = _ekin(m, v)
                if thermostat == 'berendsen':
                    lam = np.sqrt(max(0.0, 1 + (1 / tau_steps) * (ek_target / ek - 1))) if ek > 0 else 1.0
                else:
                    lam = _csvr_factor(ek, ek_target, ndof, tau_steps, rng)
                v *= lam
            if k % every == 0 or k == nsteps:
                record(k)
    finally:
        traj.close()
    try:
        progress.emit('file', name='md.xyz', kind='trajectory')
        t = np.asarray(rec['t_fs'])
        et = np.asarray(rec['Etot_Eh'])
        drift = float(np.polyfit(t / 1000.0, et, 1)[0]) if len(t) > 2 else 0.0  # Eh/ps
        half = len(rec['T_K']) // 2
        md = dict(rec, thermostat=thermostat, timestep_fs=dt, time_fs=nsteps * dt, steps=nsteps, save_every=every,
                  target_T=T0, tau_fs=tau, seed=seed, ndof=ndof, trajectory='md.xyz',
                  mean_T=float(np.mean(rec['T_K'][half:])) if rec['T_K'] else None,
                  std_T=float(np.std(rec['T_K'][half:])) if rec['T_K'] else None,
                  drift_Eh_ps=drift)
        with open(ctx.path('md.json'), 'w', encoding='utf-8') as f:
            json.dump(md, f, separators=(',', ':'))
        res = {'md': md, 'files': [{'name': 'md.xyz', 'kind': 'trajectory'}, {'name': 'md.json', 'kind': 'data'}]}
        if thermostat == 'none' and abs(drift) > 1e-3:
            w = {'code': 'W_MD_DRIFT', 'msg': f'Toplam enerji kayması {drift:.2e} Eh/ps; zaman adımını küçültün'}
            res['warnings'] = [w]
            progress.emit('warn', **w)
        mol_end = mol.with_coords(x.tolist())
        eng.energy_gradient(mol_end.coords, need_grad=False)
        collect(eng, ctx, mol_end, level, res, gas_reference=False)
    finally:
        eng.close()
    return res, mol_end
