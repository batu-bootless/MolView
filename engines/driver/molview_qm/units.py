"""Fiziksel sabitler ve birim dönüşümleri (CODATA 2018)."""

BOHR_ANG = 0.529177210903          # 1 bohr = Å
ANG_BOHR = 1.0 / BOHR_ANG
HARTREE_EV = 27.211386245988       # 1 Eh = eV
HARTREE_KCAL = 627.5094740631      # 1 Eh = kcal/mol
HARTREE_KJ = 2625.4996394799       # 1 Eh = kJ/mol
HARTREE_CM = 219474.6313632        # 1 Eh = cm⁻¹
KB_HARTREE = 3.166811563455546e-06  # Boltzmann sabiti, Eh/K
DEBYE_AU = 0.3934302694            # 1 D = e·a0 (atomik birim)
AU_DEBYE = 1.0 / DEBYE_AU

# SI sabitleri (CODATA 2018; h, kB, NA, c, e tanım gereği kesin)
PLANCK_J = 6.62607015e-34          # J s
BOLTZMANN_J = 1.380649e-23         # J/K
AVOGADRO = 6.02214076e23           # 1/mol
LIGHT_SPEED = 299792458.0          # m/s
AMU_KG = 1.66053906660e-27         # kg
HARTREE_J = 4.3597447222071e-18    # J
BOHR_M = 0.529177210903e-10        # m
ATM_PA = 101325.0                  # Pa
CAL_J = 4.184                      # termokimyasal kalori
# Atomik birimde (Eh / (Bohr² amu)) kuvvet sabitinin özdeğer karekökünü cm⁻¹'e çeviren çarpan
AU2CM = (HARTREE_J / (AMU_KG * BOHR_M ** 2)) ** 0.5 / (2 * 3.141592653589793) / LIGHT_SPEED * 1e-2
ELEMENTARY_C = 1.602176634e-19    # C
EPS0 = 8.8541878128e-12           # F/m
# IR yoğunluğu: |dμ/dQ|² (e²/amu) → km/mol  (N_A π / (3 c² 4π ε0) · e²/amu ≈ 974.880)
IR_KMMOL = AVOGADRO * 3.141592653589793 / (3 * LIGHT_SPEED ** 2) * ELEMENTARY_C ** 2 / (
    4 * 3.141592653589793 * EPS0 * AMU_KG) / 1000.0
