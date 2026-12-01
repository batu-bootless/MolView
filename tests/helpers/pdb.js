/* Birim testleri için küçük PDB okuyucu: 3Dmol atomlarıyla aynı alan adları. */
'use strict';
function parsePDB(text) {
  const atoms = [];
  for (const line of String(text).split(/\r?\n/)) {
    if (line.startsWith('ENDMDL')) break; // yalnızca ilk model
    const rec = line.slice(0, 6);
    if (rec !== 'ATOM  ' && rec !== 'HETATM') continue;
    const altLoc = line[16];
    if (altLoc !== ' ' && altLoc !== 'A') continue;
    const name = line.slice(12, 16).trim();
    let elem = line.slice(76, 78).trim();
    if (!elem) elem = name.replace(/[^A-Za-z]/g, '').slice(0, 1);
    atoms.push({
      index: atoms.length,
      atom: name,
      resn: line.slice(17, 20).trim(),
      chain: line[21].trim(),
      resi: parseInt(line.slice(22, 26), 10),
      inscode: line[26].trim(),
      x: parseFloat(line.slice(30, 38)),
      y: parseFloat(line.slice(38, 46)),
      z: parseFloat(line.slice(46, 54)),
      b: parseFloat(line.slice(60, 66)),
      elem: elem.charAt(0).toUpperCase() + elem.slice(1).toLowerCase(),
      hetflag: rec === 'HETATM',
    });
  }
  return atoms;
}
module.exports = { parsePDB };
