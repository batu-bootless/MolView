"""js/data/solvents.js üretici: SMD çözücü veritabanı (ad, ε) + Türkçe adlar + sıkı bağlanma kapsamı.

Çalıştırma (motor paketinin Python'uyla):
    <motor>/bin/python -I tools/build_solvents.py

Çözücü adları ve dielektrik sabitleri motorun kendi SMD tablosundan okunur; ALPB/GBSA kapsamı
engines/driver/molview_qm/solvent.py'deki eşlemelerden gelir. engines/tests/test_f3_freq.py
üretilen dosyanın tabloyla aynı olduğunu sınar.
"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'engines', 'driver'))

from molview_qm import solvent  # noqa: E402

TR = {
    '1,1,1-trichloroethane': '1,1,1-Trikloroetan', '1,1,2-trichloroethane': '1,1,2-Trikloroetan',
    '1,2,4-trimethylbenzene': '1,2,4-Trimetilbenzen', '1,2-dibromoethane': '1,2-Dibromoetan',
    '1,2-dichloroethane': '1,2-Dikloroetan', '1,2-ethanediol': 'Etilen glikol (1,2-etandiol)',
    '1,4-dioxane': '1,4-Dioksan', '1-bromo-2-methylpropane': '1-Bromo-2-metilpropan',
    '1-bromooctane': '1-Bromooktan', '1-bromopentane': '1-Bromopentan', '1-bromopropane': '1-Bromopropan',
    '1-butanol': '1-Bütanol', '1-chlorohexane': '1-Klorohekzan', '1-chloropentane': '1-Kloropentan',
    '1-chloropropane': '1-Kloropropan', '1-decanol': '1-Dekanol', '1-fluorooctane': '1-Florooktan',
    '1-heptanol': '1-Heptanol', '1-hexanol': '1-Hekzanol', '1-hexene': '1-Hekzen', '1-hexyne': '1-Hekzin',
    '1-iodobutane': '1-İyodobütan', '1-iodohexadecane': '1-İyodohekzadekan', '1-iodopentane': '1-İyodopentan',
    '1-iodopropane': '1-İyodopropan', '1-nitropropane': '1-Nitropropan', '1-nonanol': '1-Nonanol',
    '1-octanol': '1-Oktanol', '1-pentanol': '1-Pentanol', '1-pentene': '1-Penten', '1-propanol': '1-Propanol',
    '2,2,2-trifluoroethanol': '2,2,2-Trifloroetanol', '2,2,4-trimethylpentane': 'İzooktan (2,2,4-trimetilpentan)',
    '2,4-dimethylpentane': '2,4-Dimetilpentan', '2,4-dimethylpyridine': '2,4-Dimetilpiridin',
    '2,6-dimethylpyridine': '2,6-Dimetilpiridin', '2-bromopropane': '2-Bromopropan', '2-butanol': '2-Bütanol',
    '2-chlorobutane': '2-Klorobütan', '2-heptanone': '2-Heptanon', '2-hexanone': '2-Hekzanon',
    '2-methoxyethanol': '2-Metoksietanol', '2-methyl-1-propanol': 'İzobütanol (2-metil-1-propanol)',
    '2-methyl-2-propanol': 'tert-Bütanol (2-metil-2-propanol)', '2-methylpentane': '2-Metilpentan',
    '2-methylpyridine': '2-Metilpiridin', '2-nitropropane': '2-Nitropropan', '2-octanone': '2-Oktanon',
    '2-pentanone': '2-Pentanon', '2-propanol': 'İzopropil alkol (2-propanol)', '2-propen-1-ol': 'Alil alkol (2-propen-1-ol)',
    'E-2-pentene': '(E)-2-Penten', '3-methylpyridine': '3-Metilpiridin', '3-pentanone': '3-Pentanon',
    '4-heptanone': '4-Heptanon', '4-methyl-2-pentanone': 'Metil izobütil keton (4-metil-2-pentanon)',
    '4-methylpyridine': '4-Metilpiridin', '5-nonanone': '5-Nonanon', 'acetic acid': 'Asetik asit',
    'acetone': 'Aseton', 'acetonitrile': 'Asetonitril', 'acetophenone': 'Asetofenon', 'aniline': 'Anilin',
    'anisole': 'Anisol', 'benzaldehyde': 'Benzaldehit', 'benzene': 'Benzen', 'benzonitrile': 'Benzonitril',
    'benzylalcohol': 'Benzil alkol', 'bromobenzene': 'Bromobenzen', 'bromoethane': 'Bromoetan',
    'bromoform': 'Bromoform', 'butanal': 'Bütanal', 'butanoic acid': 'Bütanoik asit',
    'butanone': 'Metil etil keton (bütanon)', 'butanonitrile': 'Bütanonitril', 'butylethanoate': 'Bütil asetat',
    'butylamine': 'Bütilamin', 'n-butylbenzene': 'n-Bütilbenzen', 'sec-butylbenzene': 'sek-Bütilbenzen',
    'tert-butylbenzene': 'tert-Bütilbenzen', 'carbon disulfide': 'Karbon disülfür',
    'carbon tetrachloride': 'Karbon tetraklorür', 'chlorobenzene': 'Klorobenzen', 'chloroform': 'Kloroform',
    'a-chlorotoluene': 'Benzil klorür (α-klorotoluen)', 'o-chlorotoluene': 'o-Klorotoluen', 'm-cresol': 'm-Krezol',
    'o-cresol': 'o-Krezol', 'cyclohexane': 'Siklohekzan', 'cyclohexanone': 'Siklohekzanon',
    'cyclopentane': 'Siklopentan', 'cyclopentanol': 'Siklopentanol', 'cyclopentanone': 'Siklopentanon',
    'decalin (cis/trans mixture)': 'Dekalin (cis/trans karışımı)', 'cis-decalin': 'cis-Dekalin',
    'n-decane': 'n-Dekan', 'dibromomethane': 'Dibromometan', 'butylether': 'Dibütil eter',
    'o-dichlorobenzene': 'o-Diklorobenzen', 'E-1,2-dichloroethene': '(E)-1,2-Dikloroeten',
    'Z-1,2-dichloroethene': '(Z)-1,2-Dikloroeten', 'dichloromethane': 'Diklorometan', 'diethylether': 'Dietil eter',
    'diethylsulfide': 'Dietil sülfür', 'diethylamine': 'Dietilamin', 'diiodomethane': 'Diiyodometan',
    'diisopropyl ether': 'Diizopropil eter', 'cis-1,2-dimethylcyclohexane': 'cis-1,2-Dimetilsiklohekzan',
    'dimethyldisulfide': 'Dimetil disülfür', 'N,N-dimethylacetamide': 'N,N-Dimetilasetamit',
    'N,N-dimethylformamide': 'N,N-Dimetilformamit', 'dimethylsulfoxide': 'Dimetil sülfoksit',
    'diphenylether': 'Difenil eter', 'dipropylamine': 'Dipropilamin', 'n-dodecane': 'n-Dodekan',
    'ethanethiol': 'Etantiyol', 'ethanol': 'Etanol', 'ethylethanoate': 'Etil asetat', 'ethylmethanoate': 'Etil format',
    'ethylphenylether': 'Fenetol (etil fenil eter)', 'ethylbenzene': 'Etilbenzen', 'fluorobenzene': 'Florobenzen',
    'formamide': 'Formamit', 'formicacid': 'Formik asit', 'n-heptane': 'n-Heptan', 'n-hexadecane': 'n-Hekzadekan',
    'n-hexane': 'n-Hekzan', 'hexanoicacid': 'Hekzanoik asit', 'iodobenzene': 'İyodobenzen', 'iodoethane': 'İyodoetan',
    'iodomethane': 'İyodometan', 'isopropylbenzene': 'Kümen (izopropilbenzen)',
    'p-isopropyltoluene': 'p-Simen (p-izopropiltoluen)', 'mesitylene': 'Mesitilen', 'methanol': 'Metanol',
    'methylbenzoate': 'Metil benzoat', 'methylbutanoate': 'Metil bütanoat', 'methylethanoate': 'Metil asetat',
    'methylmethanoate': 'Metil format', 'methylpropanoate': 'Metil propanoat', 'N-methylaniline': 'N-Metilanilin',
    'methylcyclohexane': 'Metilsiklohekzan', 'N-methylformamide(E/Zmixture)': 'N-Metilformamit (E/Z karışımı)',
    'nitrobenzene': 'Nitrobenzen', 'nitroethane': 'Nitroetan', 'nitromethane': 'Nitrometan',
    'o-nitrotoluene': 'o-Nitrotoluen', 'n-nonane': 'n-Nonan', 'n-octane': 'n-Oktan', 'n-pentadecane': 'n-Pentadekan',
    'pentanal': 'Pentanal', 'n-pentane': 'n-Pentan', 'pentanoic acid': 'Pentanoik asit', 'pentyl ethanoate': 'Pentil asetat',
    'pentylamine': 'Pentilamin', 'perfluorobenzene': 'Hekzaflorobenzen', 'propanal': 'Propanal',
    'propanoic acid': 'Propanoik asit', 'propanonitrile': 'Propanonitril', 'propyl ethanoate': 'Propil asetat',
    'propylamine': 'Propilamin', 'pyridine': 'Piridin', 'tetrachloroethene': 'Tetrakloroeten',
    'tetrahydrofuran': 'Tetrahidrofuran', 'tetrahydrothiophene-S,S-dioxide': 'Sülfolan (tetrahidrotiyofen-S,S-dioksit)',
    'tetralin': 'Tetralin', 'thiophene': 'Tiyofen', 'thiophenol': 'Tiyofenol', 'toluene': 'Toluen',
    'trans-decalin': 'trans-Dekalin', 'tributylphosphate': 'Tribütil fosfat', 'trichloroethene': 'Trikloroeten',
    'triethylamine': 'Trietilamin', 'n-undecane': 'n-Undekan', 'water': 'Su', 'xylene (mixture)': 'Ksilen (karışım)',
    'm-xylene': 'm-Ksilen', 'o-xylene': 'o-Ksilen', 'p-xylene': 'p-Ksilen',
}

EN_FIX = {
    'benzylalcohol': 'benzyl alcohol', 'butylethanoate': 'butyl acetate', 'butylether': 'dibutyl ether',
    'diethylether': 'diethyl ether', 'diethylsulfide': 'diethyl sulfide', 'dimethyldisulfide': 'dimethyl disulfide',
    'dimethylsulfoxide': 'dimethyl sulfoxide', 'diphenylether': 'diphenyl ether', 'ethylethanoate': 'ethyl acetate',
    'ethylmethanoate': 'ethyl formate', 'ethylphenylether': 'ethyl phenyl ether', 'formicacid': 'formic acid',
    'hexanoicacid': 'hexanoic acid', 'methylbenzoate': 'methyl benzoate', 'methylbutanoate': 'methyl butanoate',
    'methylethanoate': 'methyl acetate', 'methylmethanoate': 'methyl formate', 'methylpropanoate': 'methyl propanoate',
    'N-methylformamide(E/Zmixture)': 'N-methylformamide (E/Z mixture)', 'tributylphosphate': 'tributyl phosphate',
    'a-chlorotoluene': 'α-chlorotoluene', 'tetrahydrothiophene-S,S-dioxide': 'sulfolane',
}

# Sık kullanılanlar listenin başında gösterilir.
COMMON = ['water', 'methanol', 'ethanol', '2-propanol', 'acetonitrile', 'dimethylsulfoxide', 'N,N-dimethylformamide',
          'acetone', 'dichloromethane', 'chloroform', 'tetrahydrofuran', '1,4-dioxane', 'ethylethanoate',
          'diethylether', 'toluene', 'benzene', 'n-hexane', 'cyclohexane', 'carbon tetrachloride', 'pyridine',
          '1-octanol', 'acetic acid']


def main():
    from pyscf.solvent.smd import solvent_db
    names = [k for k in solvent_db if k]
    missing = [k for k in names if k not in TR]
    extra = [k for k in TR if k not in solvent_db]
    if missing or extra:
        raise SystemExit(f'Türkçe ad eksik: {missing}; tabloda olmayan: {extra}')
    rows = []
    for k in names:
        en = EN_FIX.get(k, k)
        rows.append({'key': k, 'tr': TR[k], 'en': en[0].upper() + en[1:] if en[0].islower() else en,
                     'eps': round(float(solvent_db[k][5]), 4), 'alpb': k in solvent.ALPB, 'gbsa': k in solvent.GBSA})
    rows.sort(key=lambda r: r['tr'].lower().replace('i̇', 'i'))
    out = os.path.join(ROOT, 'js', 'data', 'solvents.js')
    body = ',\n'.join('    ' + json.dumps(r, ensure_ascii=False) for r in rows)
    with open(out, 'w', encoding='utf-8') as f:
        f.write('/* Üretildi: tools/build_solvents.py — elle düzenlemeyin.\n'
                ' * SMD çözücü veritabanındaki bütün çözücüler: anahtar (motorun adı), Türkçe ve İngilizce ad,\n'
                ' * 298 K dielektrik sabiti ve sıkı bağlanma çözücü modellerinin (ALPB/GBSA) kapsamı. */\n'
                '(function (root) {\n  \'use strict\';\n  const M3D = (root.M3D = root.M3D || {});\n'
                f'  const SOLVENTS = [\n{body},\n  ];\n'
                f'  const COMMON = {json.dumps(COMMON, ensure_ascii=False)};\n'
                '  M3D.SOLVENTS = { list: SOLVENTS, common: COMMON, byKey: Object.fromEntries(SOLVENTS.map((s) => [s.key, s])) };\n'
                '  if (typeof module !== \'undefined\' && module.exports) module.exports = M3D.SOLVENTS;\n'
                '})(typeof window !== \'undefined\' ? window : globalThis);\n')
    print(f'{len(rows)} çözücü → {out}')


if __name__ == '__main__':
    main()
