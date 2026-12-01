'use strict';
/* Toplu analiz hesapları: QED (RDKit referans değerleriyle), ESOL, Lipinski, PAINS/yapısal uyarı. */
const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { ROOT } = require('../helpers/data');

describe('Toplu analiz (profile)', () => {
  let RD;
  let C;
  let painsQ;
  let alertQ;
  let aromQ;
  before(async () => {
    globalThis.self = globalThis;
    require(path.join(ROOT, 'js/chem-core.js'));
    C = globalThis.self.ChemCore;
    RD = await require('@rdkit/rdkit')();
    RD.disable_logging();
    const alerts = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/rules/alerts.json'), 'utf8'));
    painsQ = C.compileSmarts(RD, alerts.pains);
    alertQ = C.compileSmarts(RD, alerts.qedAlerts);
    aromQ = RD.get_qmol('[a]');
  });
  const prof = (smi) => C.profile(RD, smi, { painsQ, alertQ, aromQ });

  it('QED, RDKit referans değerleriyle (±0,01)', () => {
    // RDKit QED.py doctest değerleri
    const cases = [
      ['N=C(CCSCc1csc(N=C(N)N)n1)NS(N)(=O)=O', 0.253],
      ['CNC(=NCCSCc1nc[nH]c1C)NC#N', 0.234],
      ['CCCCCNC(=N)NN=Cc1c[nH]c2ccc(CO)cc12', 0.234],
    ];
    for (const [smi, exp] of cases) {
      const p = prof(smi);
      assert.ok(Math.abs(p.qed - exp) <= 0.01, `${smi}: ${p.qed} ≠ ${exp}`);
    }
  });

  it('aspirin ve kafein makul QED/logS/özellikler', () => {
    const a = prof('CC(=O)Oc1ccccc1C(=O)O');
    assert.ok(a.qed > 0.5 && a.qed < 0.6, `aspirin QED ${a.qed}`);
    assert.ok(a.mw > 179 && a.mw < 181, `aspirin MK ${a.mw}`);
    assert.equal(a.lipinskiViol, 0);
    assert.ok(a.logS < 0, `logS ${a.logS}`);
    const c = prof('CN1C=NC2=C1C(=O)N(C(=O)N2C)C');
    assert.ok(c.hba >= 3, `kafein HBA ${c.hba}`);
  });

  it('PAINS ve yapısal uyarı yakalanır', () => {
    // Benzokinon (PAINS quinone_A), rodanin (rhod_sat_A), azobenzen (azo_A)
    assert.equal(prof('O=C1C=CC(=O)C=C1').pains, 'quinone_A');
    assert.equal(prof('O=C1CSC(=S)N1').pains, 'rhod_sat_A');
    assert.ok(prof('c1ccccc1/N=N/c1ccccc1').pains, 'azobenzen PAINS');
    // Michael akseptörü içeren akrilamit: yapısal uyarı
    assert.ok(prof('C=CC(=O)N').alerts >= 1, 'akrilamit yapısal uyarı');
    // Temiz ilaç: parasetamol — PAINS yok
    assert.equal(prof('CC(=O)Nc1ccc(O)cc1').pains, null);
  });

  it('geçersiz SMILES null döndürür', () => {
    assert.equal(prof('bu bir smiles değil'), null);
    assert.equal(prof('C1CC'), null);
  });
});
