#!/usr/bin/env node
/*
 * 3B kurucu parça kütüphanesini üretir: js/data/fragments.js (elle düzenlemeyin).
 * Her parça bir SMILES'tır; bağlanma noktası [2H] ile işaretlenir (döteryum yer tutucu). 3B yapı kimya motorunun
 * konformer üreticisi + MMFF94s+ ile kurulur; [2H] sıradan H'ye çevrilir ve "leaving" olarak saklanır, komşusu
 * "anchor" olur. Parça tek başına molekül olarak da eklenebilir (leaving H yerinde kalır).
 * Kullanım: node tools/build_fragments.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const ROOT = path.join(__dirname, '..');

// [kimlik, Türkçe ad, İngilizce ad, SMILES]; grup başlıkları ayrı
const GROUPS = [
  ['func', 'Fonksiyonel gruplar', 'Functional groups', [
    ['me', 'Metil', 'Methyl', '[2H]C'],
    ['et', 'Etil', 'Ethyl', '[2H]CC'],
    ['pr', 'Propil', 'Propyl', '[2H]CCC'],
    ['ipr', 'İzopropil', 'Isopropyl', '[2H]C(C)C'],
    ['tbu', 'tert-Bütil', 'tert-Butyl', '[2H]C(C)(C)C'],
    ['vinyl', 'Vinil', 'Vinyl', '[2H]C=C'],
    ['ethynyl', 'Etinil', 'Ethynyl', '[2H]C#C'],
    ['ph', 'Fenil', 'Phenyl', '[2H]c1ccccc1'],
    ['bn', 'Benzil', 'Benzyl', '[2H]Cc1ccccc1'],
    ['oh', 'Hidroksil', 'Hydroxyl', '[2H]O'],
    ['ome', 'Metoksi', 'Methoxy', '[2H]OC'],
    ['oph', 'Fenoksi', 'Phenoxy', '[2H]Oc1ccccc1'],
    ['sh', 'Tiyol', 'Thiol', '[2H]S'],
    ['sme', 'Metiltiyo', 'Methylthio', '[2H]SC'],
    ['nh2', 'Amino', 'Amino', '[2H]N'],
    ['nme2', 'Dimetilamino', 'Dimethylamino', '[2H]N(C)C'],
    ['nhac', 'Asetamido', 'Acetamido', '[2H]NC(C)=O'],
    ['no2', 'Nitro', 'Nitro', '[2H][N+](=O)[O-]'],
    ['cn', 'Siyano', 'Cyano', '[2H]C#N'],
    ['cho', 'Formil (aldehit)', 'Formyl (aldehyde)', '[2H]C=O'],
    ['ac', 'Asetil', 'Acetyl', '[2H]C(C)=O'],
    ['cooh', 'Karboksil', 'Carboxyl', '[2H]C(=O)O'],
    ['coo', 'Karboksilat', 'Carboxylate', '[2H]C(=O)[O-]'],
    ['cooMe', 'Metil ester', 'Methyl ester', '[2H]C(=O)OC'],
    ['oac', 'Asetoksi', 'Acetoxy', '[2H]OC(C)=O'],
    ['conh2', 'Amit', 'Carboxamide', '[2H]C(N)=O'],
    ['cf3', 'Triflorometil', 'Trifluoromethyl', '[2H]C(F)(F)F'],
    ['ccl3', 'Triklorometil', 'Trichloromethyl', '[2H]C(Cl)(Cl)Cl'],
    ['f', 'Flor', 'Fluoro', '[2H]F'],
    ['cl', 'Klor', 'Chloro', '[2H]Cl'],
    ['br', 'Brom', 'Bromo', '[2H]Br'],
    ['i', 'İyot', 'Iodo', '[2H]I'],
    ['so3h', 'Sülfonik asit', 'Sulfonic acid', '[2H]S(=O)(=O)O'],
    ['so2me', 'Metilsülfonil', 'Methylsulfonyl', '[2H]S(C)(=O)=O'],
    ['so2nh2', 'Sülfonamit', 'Sulfonamide', '[2H]S(N)(=O)=O'],
    ['po3h2', 'Fosfonik asit', 'Phosphonic acid', '[2H]P(=O)(O)O'],
    ['n3', 'Azido', 'Azido', '[2H]N=[N+]=[N-]'],
    ['nco', 'İzosiyanato', 'Isocyanato', '[2H]N=C=O'],
    ['ncs', 'İzotiyosiyanato', 'Isothiocyanato', '[2H]N=C=S'],
    ['tms', 'Trimetilsilil', 'Trimethylsilyl', '[2H][Si](C)(C)C'],
    ['boc', 'Boc', 'Boc', '[2H]C(=O)OC(C)(C)C'],
    ['bpin', 'Boronik asit', 'Boronic acid', '[2H]B(O)O'],
  ]],
  ['ring', 'Halkalar', 'Rings', [
    ['cpr', 'Siklopropil', 'Cyclopropyl', '[2H]C1CC1'],
    ['cbu', 'Siklobütil', 'Cyclobutyl', '[2H]C1CCC1'],
    ['cpe', 'Siklopentil', 'Cyclopentyl', '[2H]C1CCCC1'],
    ['chx', 'Sikloheksil', 'Cyclohexyl', '[2H]C1CCCCC1'],
    ['chp', 'Sikloheptil', 'Cycloheptyl', '[2H]C1CCCCCC1'],
    ['benz', 'Benzen', 'Benzene', '[2H]c1ccccc1'],
    ['naph1', 'Naftalen (1-)', 'Naphthalene (1-)', '[2H]c1cccc2ccccc12'],
    ['naph2', 'Naftalen (2-)', 'Naphthalene (2-)', '[2H]c1ccc2ccccc2c1'],
    ['anth', 'Antrasen', 'Anthracene', '[2H]c1ccc2cc3ccccc3cc2c1'],
    ['pyr2', 'Piridin (2-)', 'Pyridine (2-)', '[2H]c1ccccn1'],
    ['pyr3', 'Piridin (3-)', 'Pyridine (3-)', '[2H]c1cccnc1'],
    ['pyr4', 'Piridin (4-)', 'Pyridine (4-)', '[2H]c1ccncc1'],
    ['pyrim', 'Pirimidin', 'Pyrimidine', '[2H]c1ncccn1'],
    ['pyrazine', 'Pirazin', 'Pyrazine', '[2H]c1cnccn1'],
    ['pyrrole', 'Pirol', 'Pyrrole', '[2H]n1cccc1'],
    ['furan', 'Furan', 'Furan', '[2H]c1ccco1'],
    ['thioph', 'Tiyofen', 'Thiophene', '[2H]c1cccs1'],
    ['imid', 'İmidazol', 'Imidazole', '[2H]n1ccnc1'],
    ['pyrazole', 'Pirazol', 'Pyrazole', '[2H]n1cccn1'],
    ['oxazole', 'Oksazol', 'Oxazole', '[2H]c1ncco1'],
    ['thiazole', 'Tiyazol', 'Thiazole', '[2H]c1nccs1'],
    ['triazole', '1,2,3-Triazol', '1,2,3-Triazole', '[2H]n1ccnn1'],
    ['tetrazole', 'Tetrazol', 'Tetrazole', '[2H]c1nnn[nH]1'],
    ['indole', 'İndol', 'Indole', '[2H]n1ccc2ccccc12'],
    ['quinoline', 'Kinolin', 'Quinoline', '[2H]c1ccc2ccccc2n1'],
    ['benzimid', 'Benzimidazol', 'Benzimidazole', '[2H]c1nc2ccccc2[nH]1'],
    ['piperidine', 'Piperidin', 'Piperidine', '[2H]N1CCCCC1'],
    ['piperazine', 'Piperazin', 'Piperazine', '[2H]N1CCNCC1'],
    ['morpholine', 'Morfolin', 'Morpholine', '[2H]N1CCOCC1'],
    ['pyrrolidine', 'Pirolidin', 'Pyrrolidine', '[2H]N1CCCC1'],
    ['thf', 'Tetrahidrofuran (2-)', 'Tetrahydrofuran (2-)', '[2H]C1CCCO1'],
    ['thp', 'Tetrahidropiran (2-)', 'Tetrahydropyran (2-)', '[2H]C1CCCCO1'],
    ['adamantyl', 'Adamantil', 'Adamantyl', '[2H]C12CC3CC(CC(C3)C1)C2'],
  ]],
  ['amino', 'Amino asitler (L)', 'Amino acids (L)', [
    ['gly', 'Glisin', 'Glycine', '[2H]NCC(=O)O'],
    ['ala', 'Alanin', 'Alanine', '[2H]N[C@@H](C)C(=O)O'],
    ['val', 'Valin', 'Valine', '[2H]N[C@@H](C(C)C)C(=O)O'],
    ['leu', 'Lösin', 'Leucine', '[2H]N[C@@H](CC(C)C)C(=O)O'],
    ['ile', 'İzolösin', 'Isoleucine', '[2H]N[C@@H]([C@@H](C)CC)C(=O)O'],
    ['pro', 'Prolin', 'Proline', 'OC(=O)[C@@H]1CCCN1[2H]'],
    ['phe', 'Fenilalanin', 'Phenylalanine', '[2H]N[C@@H](Cc1ccccc1)C(=O)O'],
    ['tyr', 'Tirozin', 'Tyrosine', '[2H]N[C@@H](Cc1ccc(O)cc1)C(=O)O'],
    ['trp', 'Triptofan', 'Tryptophan', '[2H]N[C@@H](Cc1c[nH]c2ccccc12)C(=O)O'],
    ['ser', 'Serin', 'Serine', '[2H]N[C@@H](CO)C(=O)O'],
    ['thr', 'Treonin', 'Threonine', '[2H]N[C@@H]([C@H](O)C)C(=O)O'],
    ['cys', 'Sistein', 'Cysteine', '[2H]N[C@@H](CS)C(=O)O'],
    ['met', 'Metiyonin', 'Methionine', '[2H]N[C@@H](CCSC)C(=O)O'],
    ['asn', 'Asparajin', 'Asparagine', '[2H]N[C@@H](CC(N)=O)C(=O)O'],
    ['gln', 'Glutamin', 'Glutamine', '[2H]N[C@@H](CCC(N)=O)C(=O)O'],
    ['asp', 'Aspartik asit', 'Aspartic acid', '[2H]N[C@@H](CC(=O)O)C(=O)O'],
    ['glu', 'Glutamik asit', 'Glutamic acid', '[2H]N[C@@H](CCC(=O)O)C(=O)O'],
    ['lys', 'Lizin', 'Lysine', '[2H]N[C@@H](CCCCN)C(=O)O'],
    ['arg', 'Arjinin', 'Arginine', '[2H]N[C@@H](CCCNC(N)=N)C(=O)O'],
    ['his', 'Histidin', 'Histidine', '[2H]N[C@@H](Cc1c[nH]cn1)C(=O)O'],
  ]],
  ['nucleo', 'Nükleozitler', 'Nucleosides', [
    ['ado', 'Adenozin', 'Adenosine', '[2H]OC[C@H]1O[C@@H](n2cnc3c(N)ncnc32)[C@H](O)[C@@H]1O'],
    ['guo', 'Guanozin', 'Guanosine', '[2H]OC[C@H]1O[C@@H](n2cnc3c2nc(N)[nH]c3=O)[C@H](O)[C@@H]1O'],
    ['cyd', 'Sitidin', 'Cytidine', '[2H]OC[C@H]1O[C@@H](n2ccc(N)nc2=O)[C@H](O)[C@@H]1O'],
    ['urd', 'Üridin', 'Uridine', '[2H]OC[C@H]1O[C@@H](n2ccc(=O)[nH]c2=O)[C@H](O)[C@@H]1O'],
    ['dado', 'Deoksiadenozin', 'Deoxyadenosine', '[2H]OC[C@H]1O[C@@H](n2cnc3c(N)ncnc32)C[C@@H]1O'],
    ['dguo', 'Deoksiguanozin', 'Deoxyguanosine', '[2H]OC[C@H]1O[C@@H](n2cnc3c2nc(N)[nH]c3=O)C[C@@H]1O'],
    ['dcyd', 'Deoksisitidin', 'Deoxycytidine', '[2H]OC[C@H]1O[C@@H](n2ccc(N)nc2=O)C[C@@H]1O'],
    ['thd', 'Timidin', 'Thymidine', '[2H]OC[C@H]1O[C@@H](n2cc(C)c(=O)[nH]c2=O)C[C@@H]1O'],
  ]],
  ['ligand', 'Ligandlar', 'Ligands', [
    ['co', 'Karbonil (CO)', 'Carbonyl (CO)', '[2H][C-]#[O+]'],
    ['nh3', 'Amin (NH₃)', 'Ammine (NH₃)', '[2H][NH3+]'],
    ['h2o', 'Akua (H₂O)', 'Aqua (H₂O)', '[2H][OH2+]'],
    ['pme3', 'Trimetilfosfin', 'Trimethylphosphine', '[2H][P+](C)(C)C'],
    ['pph3', 'Trifenilfosfin', 'Triphenylphosphine', '[2H][P+](c1ccccc1)(c1ccccc1)c1ccccc1'],
    ['py', 'Piridin (N)', 'Pyridine (N)', '[2H][n+]1ccccc1'],
    ['mecn', 'Asetonitril (N)', 'Acetonitrile (N)', '[2H][N+]#CC'],
    ['cp', 'Siklopentadienil (η¹)', 'Cyclopentadienyl (η¹)', '[2H]C1C=CC=C1'],
    ['cn_l', 'Siyanür (C)', 'Cyanide (C)', '[2H]C#N'],
    ['oac_l', 'Asetat (O)', 'Acetate (O)', '[2H]OC(C)=O'],
    ['acac', 'Asetilasetonat (O)', 'Acetylacetonate (O)', '[2H]OC(C)=CC(C)=O'],
    ['bipy', '2,2′-Bipiridin', '2,2′-Bipyridine', '[2H]c1cccc(-c2ccccn2)n1'],
    ['en', 'Etilendiamin', 'Ethylenediamine', '[2H]NCCN'],
    ['cl_l', 'Klorür', 'Chloride', '[2H]Cl'],
  ]],
  ['amine', 'Aminler', 'Amines', [
    ['am-nh2', 'Amino', 'Amino', '[2H]N'],
    ['am-nh3', 'Amonyum', 'Ammonium', '[2H][NH3+]'],
    ['am-nhme', 'Metilamino', 'Methylamino', '[2H]NC'],
    ['am-nme2', 'Dimetilamino', 'Dimethylamino', '[2H]N(C)C'],
    ['am-nme3', 'Trimetilamonyum', 'Trimethylammonium', '[2H][N+](C)(C)C'],
    ['am-nhet', 'Etilamino', 'Ethylamino', '[2H]NCC'],
    ['am-net2', 'Dietilamino', 'Diethylamino', '[2H]N(CC)CC'],
    ['am-nhpr', 'Propilamino', 'Propylamino', '[2H]NCCC'],
    ['am-nhipr', 'İzopropilamino', 'Isopropylamino', '[2H]NC(C)C'],
    ['am-nipr2', 'Diizopropilamino', 'Diisopropylamino', '[2H]N(C(C)C)C(C)C'],
    ['am-nhbu', 'Bütilamino', 'Butylamino', '[2H]NCCCC'],
    ['am-nhtbu', 'tert-Bütilamino', 'tert-Butylamino', '[2H]NC(C)(C)C'],
    ['am-nhcpr', 'Siklopropilamino', 'Cyclopropylamino', '[2H]NC1CC1'],
    ['am-nhchx', 'Sikloheksilamino', 'Cyclohexylamino', '[2H]NC1CCCCC1'],
    ['am-nhph', 'Anilino', 'Anilino', '[2H]Nc1ccccc1'],
    ['am-nhbn', 'Benzilamino', 'Benzylamino', '[2H]NCc1ccccc1'],
    ['am-ch2nh2', 'Aminometil', 'Aminomethyl', '[2H]CN'],
    ['am-c2nh2', '2-Aminoetil', '2-Aminoethyl', '[2H]CCN'],
    ['am-c3nh2', '3-Aminopropil', '3-Aminopropyl', '[2H]CCCN'],
    ['am-c2nme2', '2-(Dimetilamino)etil', '2-(Dimethylamino)ethyl', '[2H]CCN(C)C'],
    ['am-nhc2oh', '2-Hidroksietilamino', '2-Hydroxyethylamino', '[2H]NCCO'],
    ['am-eda', '2-Aminoetilamino', '2-Aminoethylamino', '[2H]NCCN'],
    ['am-phnh2', '4-Aminofenil', '4-Aminophenyl', '[2H]c1ccc(N)cc1'],
    ['am-nhoh', 'Hidroksilamino', 'Hydroxylamino', '[2H]NO'],
    ['am-nhome', 'Metoksiamino', 'Methoxyamino', '[2H]NOC'],
    ['am-nhnh2', 'Hidrazinil', 'Hydrazinyl', '[2H]NN'],
    ['am-gua', 'Guanidino', 'Guanidino', '[2H]NC(N)=N'],
    ['am-ami', 'Amidino', 'Amidino', '[2H]C(N)=N'],
    ['am-urea', 'Üreido', 'Ureido', '[2H]NC(N)=O'],
    ['am-azi', 'Aziridin-1-il', 'Aziridin-1-yl', '[2H]N1CC1'],
    ['am-aze', 'Azetidin-1-il', 'Azetidin-1-yl', '[2H]N1CCC1'],
    ['am-pyrr', 'Pirolidin-1-il', 'Pyrrolidin-1-yl', '[2H]N1CCCC1'],
    ['am-pip', 'Piperidin-1-il', 'Piperidin-1-yl', '[2H]N1CCCCC1'],
    ['am-ppz', 'Piperazin-1-il', 'Piperazin-1-yl', '[2H]N1CCNCC1'],
    ['am-mppz', '4-Metilpiperazin-1-il', '4-Methylpiperazin-1-yl', '[2H]N1CCN(C)CC1'],
    ['am-mor', 'Morfolin-4-il', 'Morpholin-4-yl', '[2H]N1CCOCC1'],
    ['am-tmor', 'Tiyomorfolin-4-il', 'Thiomorpholin-4-yl', '[2H]N1CCSCC1'],
    ['am-azep', 'Azepan-1-il', 'Azepan-1-yl', '[2H]N1CCCCCC1'],
  ]],
  ['sugar', 'Şekerler', 'Sugars', [
    ['su-glc', 'β-D-Glukopiranozil', 'β-D-Glucopyranosyl', '[2H]O[C@@H]1O[C@H](CO)[C@@H](O)[C@H](O)[C@H]1O'],
    ['su-aglc', 'α-D-Glukopiranozil', 'α-D-Glucopyranosyl', '[2H]O[C@H]1O[C@H](CO)[C@@H](O)[C@H](O)[C@H]1O'],
    ['su-gal', 'β-D-Galaktopiranozil', 'β-D-Galactopyranosyl', '[2H]O[C@@H]1O[C@H](CO)[C@H](O)[C@H](O)[C@H]1O'],
    ['su-man', 'α-D-Mannopiranozil', 'α-D-Mannopyranosyl', '[2H]O[C@H]1O[C@H](CO)[C@@H](O)[C@H](O)[C@@H]1O'],
    ['su-glcnac', 'N-Asetil-β-D-glukozaminil', 'N-Acetyl-β-D-glucosaminyl', '[2H]O[C@@H]1O[C@H](CO)[C@@H](O)[C@H](O)[C@H]1NC(C)=O'],
    ['su-fuc', 'α-L-Fukopiranozil', 'α-L-Fucopyranosyl', '[2H]O[C@@H]1O[C@@H](C)[C@@H](O)[C@@H](O)[C@@H]1O'],
    ['su-xyl', 'β-D-Ksilopiranozil', 'β-D-Xylopyranosyl', '[2H]O[C@@H]1OC[C@@H](O)[C@H](O)[C@H]1O'],
    ['su-rib', 'β-D-Ribofuranozil', 'β-D-Ribofuranosyl', '[2H]O[C@@H]1O[C@H](CO)[C@@H](O)[C@H]1O'],
    ['su-drib', '2-Deoksi-β-D-ribofuranozil', '2-Deoxy-β-D-ribofuranosyl', '[2H]O[C@H]1C[C@H](O)[C@@H](CO)O1'],
    ['su-inos', 'myo-İnozitol', 'myo-Inositol', '[2H]O[C@H]1[C@H](O)[C@@H](O)[C@H](O)[C@H](O)[C@@H]1O'],
  ]],
  ['lipid', 'Lipitler', 'Lipids', [
    ['li-c8', 'Oktanoil', 'Octanoyl', '[2H]C(=O)CCCCCCC'],
    ['li-c12', 'Lauroil', 'Lauroyl', '[2H]C(=O)CCCCCCCCCCC'],
    ['li-c14', 'Miristoil', 'Myristoyl', '[2H]C(=O)CCCCCCCCCCCCC'],
    ['li-c16', 'Palmitoil', 'Palmitoyl', '[2H]C(=O)CCCCCCCCCCCCCCC'],
    ['li-c18', 'Stearoil', 'Stearoyl', '[2H]C(=O)CCCCCCCCCCCCCCCCC'],
    ['li-ole', 'Oleoil', 'Oleoyl', '[2H]C(=O)CCCCCCC/C=C\\CCCCCCCC'],
    ['li-gly', 'Gliserol', 'Glycerol', '[2H]OCC(O)CO'],
    ['li-pc', 'Fosfokolin', 'Phosphocholine', '[2H]OP(=O)([O-])OCC[N+](C)(C)C'],
    ['li-pe', 'Fosfoetanolamin', 'Phosphoethanolamine', '[2H]OP(=O)(O)OCCN'],
    ['li-chol', 'Kolesteril', 'Cholesteryl', '[2H]O[C@H]1CC[C@]2(C)[C@H]3CC[C@]4(C)[C@@H]([C@H](C)CCCC(C)C)CC[C@H]4[C@@H]3CC=C2C1'],
  ]],
  ['prot', 'Koruyucu gruplar', 'Protecting groups', [
    ['pg-boc', 'Boc', 'Boc', '[2H]C(=O)OC(C)(C)C'],
    ['pg-cbz', 'Cbz', 'Cbz', '[2H]C(=O)OCc1ccccc1'],
    ['pg-fmoc', 'Fmoc', 'Fmoc', '[2H]C(=O)OCC1c2ccccc2-c2ccccc12'],
    ['pg-alloc', 'Alloc', 'Alloc', '[2H]C(=O)OCC=C'],
    ['pg-ac', 'Asetil (Ac)', 'Acetyl (Ac)', '[2H]C(C)=O'],
    ['pg-tfa', 'Trifloroasetil', 'Trifluoroacetyl', '[2H]C(=O)C(F)(F)F'],
    ['pg-bz', 'Benzoil (Bz)', 'Benzoyl (Bz)', '[2H]C(=O)c1ccccc1'],
    ['pg-bn', 'Benzil (Bn)', 'Benzyl (Bn)', '[2H]Cc1ccccc1'],
    ['pg-pmb', 'PMB', 'PMB', '[2H]Cc1ccc(OC)cc1'],
    ['pg-trt', 'Tritil', 'Trityl', '[2H]C(c1ccccc1)(c1ccccc1)c1ccccc1'],
    ['pg-ts', 'Tosil (Ts)', 'Tosyl (Ts)', '[2H]S(=O)(=O)c1ccc(C)cc1'],
    ['pg-ms', 'Mesil (Ms)', 'Mesyl (Ms)', '[2H]S(C)(=O)=O'],
    ['pg-tbs', 'TBS', 'TBS', '[2H][Si](C)(C)C(C)(C)C'],
    ['pg-tips', 'TIPS', 'TIPS', '[2H][Si](C(C)C)(C(C)C)C(C)C'],
    ['pg-mom', 'MOM', 'MOM', '[2H]COC'],
    ['pg-thp', 'THP', 'THP', '[2H]C1CCCCO1'],
  ]],
  ['link', 'Bağlayıcılar', 'Linkers', [
    ['ln-c4', 'Bütil', 'Butyl', '[2H]CCCC'],
    ['ln-c6', 'Heksil', 'Hexyl', '[2H]CCCCCC'],
    ['ln-peg1', 'PEG-1', 'PEG-1', '[2H]OCCO'],
    ['ln-peg2', 'PEG-2', 'PEG-2', '[2H]OCCOCCO'],
    ['ln-peg4', 'PEG-4', 'PEG-4', '[2H]OCCOCCOCCOCCO'],
    ['ln-succ', 'Süksinil', 'Succinyl', '[2H]C(=O)CCC(=O)O'],
    ['ln-mal', 'Maleimidoetil', 'Maleimidoethyl', '[2H]CCN1C(=O)C=CC1=O'],
    ['ln-prg', 'Propargil', 'Propargyl', '[2H]CC#C'],
    ['ln-triz', '1,2,3-Triazol-1-il', '1,2,3-Triazol-1-yl', '[2H]n1ccnn1'],
    ['ln-sq', 'Skuaramit', 'Squaramide', '[2H]NC1=C(N)C(=O)C1=O'],
  ]],
  ['solv', 'Çözücüler', 'Solvents', [
    ['water', 'Su', 'Water', '[2H]O'],
    ['methanol', 'Metanol', 'Methanol', '[2H]CO'],
    ['ethanol', 'Etanol', 'Ethanol', '[2H]CCO'],
    ['acetone', 'Aseton', 'Acetone', '[2H]CC(C)=O'],
    ['acetonitrile', 'Asetonitril', 'Acetonitrile', '[2H]CC#N'],
    ['dmso', 'Dimetil sülfoksit', 'Dimethyl sulfoxide', '[2H]CS(C)=O'],
    ['dmf', 'Dimetilformamit', 'Dimethylformamide', '[2H]CN(C)C=O'],
    ['thf_s', 'Tetrahidrofuran', 'Tetrahydrofuran', '[2H]C1CCOC1'],
    ['dcm', 'Diklorometan', 'Dichloromethane', '[2H]C(Cl)Cl'],
    ['chcl3', 'Kloroform', 'Chloroform', '[2H]C(Cl)(Cl)Cl'],
    ['benzene_s', 'Benzen', 'Benzene', '[2H]c1ccccc1'],
    ['toluene', 'Toluen', 'Toluene', '[2H]Cc1ccccc1'],
    ['hexane', 'Hekzan', 'Hexane', '[2H]CCCCCC'],
    ['ether', 'Dietil eter', 'Diethyl ether', '[2H]CCOCC'],
    ['ethylacetate', 'Etil asetat', 'Ethyl acetate', '[2H]CC(=O)OCC'],
  ]],
];

async function main() {
  const OCL = await import(pathToFileURL(path.join(ROOT, 'node_modules/openchemlib/dist/openchemlib.js')).href);
  OCL.Resources.registerFromNodejs();
  const r4 = (v) => Math.round(v * 1e4) / 1e4;
  const out = [];
  for (const [gid, tr, en, items] of GROUPS) {
    const group = { id: gid, name: tr, en, items: [] };
    for (const [id, name, enName, smi] of items) {
      const mol = OCL.Molecule.fromSmiles(smi);
      mol.addImplicitHydrogens();
      const gen = new OCL.ConformerGenerator(7);
      let best = null, bestE = Infinity;
      if (gen.initializeConformers(mol.getCompactCopy(), { maxTorsionSets: 64 }) !== false) {
        for (let k = 0; k < 8; k++) {
          const c = gen.getNextConformerAsMolecule(null);
          if (!c) break;
          let e = Number.MAX_VALUE;
          try { const ff = new OCL.ForceFieldMMFF94(c, OCL.ForceFieldMMFF94.MMFF94SPLUS, {}); ff.minimise({ maxIts: 4000 }); e = ff.getTotalEnergy(); } catch { /* parametresiz atom */ }
          if (!best || e < bestE) { best = c; bestE = e; }
        }
      }
      if (!best) throw new Error(`3B üretilemedi: ${id} ${smi}`);
      const n = best.getAllAtoms();
      const atoms = [], charges = [];
      let leaving = -1;
      for (let i = 0; i < n; i++) {
        const el = best.getAtomLabel(i);
        if (best.getAtomicNo(i) === 1 && best.getAtomMass(i) === 2) leaving = i;
        atoms.push([el === 'D' ? 'H' : el, r4(best.getAtomX(i)), r4(-best.getAtomY(i)), r4(-best.getAtomZ(i))]);
        charges.push(best.getAtomCharge(i));
      }
      if (leaving < 0) throw new Error(`[2H] bulunamadı: ${id}`);
      const bonds = [];
      let anchor = -1;
      for (let b = 0; b < best.getAllBonds(); b++) {
        const a = best.getBondAtom(0, b), c = best.getBondAtom(1, b);
        const o = best.isAromaticBond(b) ? (best.getBondOrder(b) || 1) : best.getBondOrder(b);
        bonds.push([a, c, o]);
        if (a === leaving) anchor = c; else if (c === leaving) anchor = a;
      }
      const f = { id, name, en: enName, atoms, bonds, anchor, leaving };
      if (charges.some((q) => q)) f.charges = charges;
      group.items.push(f);
    }
    out.push(group);
  }
  const body = JSON.stringify(out);
  const js = `/* Üretildi: tools/build_fragments.js — elle düzenlemeyin.
 * 3B kurucu parça kütüphanesi: fonksiyonel gruplar, halkalar, amino asitler, nükleozitler, ligandlar, çözücüler.
 * Her parçada anchor (bağlanan atom) ve leaving (yerini parçaya bırakan H) dizinleri vardır. Koordinatlar Å. */
(function (root) {
  'use strict';
  const M3D = (root.M3D = root.M3D || {});
  M3D.FRAGMENTS = ${body};
  if (typeof module !== 'undefined' && module.exports) module.exports = M3D.FRAGMENTS;
})(typeof window !== 'undefined' ? window : globalThis);
`;
  fs.writeFileSync(path.join(ROOT, 'js/data/fragments.js'), js);
  const count = out.reduce((s, g) => s + g.items.length, 0);
  console.log(`js/data/fragments.js: ${out.length} grup, ${count} parça, ${(js.length / 1024).toFixed(1)} KB`);
}
main().catch((e) => { console.error(e); process.exit(1); });
