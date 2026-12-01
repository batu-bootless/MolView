'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { ROOT } = require('../helpers/data');
const { translit } = require(path.join(ROOT, 'tools/build_library.js'));

const CASES = {
  ciprofloxacin: 'Siprofloksasin',
  amoxicillin: 'Amoksisilin',
  hydrochlorothiazide: 'Hidroklorotiyazid',
  'benzyl chloride': 'Benzil klorür',
  '2,2,4-trimethylpentane': '2,2,4-Trimetilpentan',
  'N,N-dimethylformamide': 'N,N-Dimetilformamit',
  isoquinoline: 'İzokinolin',
  thiazole: 'Tiyazol',
  adenosine: 'Adenozin',
  'L-lysine': 'L-Lizin',
  pseudoephedrine: 'Psödoefedrin',
  'methyl isocyanate': 'Metil izosiyanat',
  'alpha-pinene': 'α-Pinen',
  'cis-2-butene': 'cis-2-Büten',
  rocuronium: 'Rokuronyum',
  'zinc acetate': 'Çinko asetat',
  'protein kinase': 'Protein kinaz',
  'hemoglobin alpha chain': 'Hemoglobin α zinciri',
  triiodothyronine: 'Triiyodotironin',
  'succinic acid': 'Süksinik asit',
};

for (const [en, tr] of Object.entries(CASES)) {
  test(`çeviri: ${en} → ${tr}`, () => assert.equal(translit(en), tr));
}
