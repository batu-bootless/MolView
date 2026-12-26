/* Genişletilmiş kütüphane iş parçacığı: electron/xl-db.js işlevlerini iletiyle çalıştırır (ana süreç ve arayüz donmaz). */
'use strict';
const { parentPort, workerData } = require('worker_threads');
const { open } = require('./xl-db');

let db = null;
const OPS = {
  meta: () => db.meta,
  rows: ({ from, to }) => db.rows(from, Math.min(to, from + 5000)),
  byRow: ({ rows }) => db.byRow(rows.slice(0, 5000)),
  byCid: ({ cids }) => db.byCid(cids.slice(0, 5000)),
  find: ({ q }) => db.find(q),
  search: ({ q, limit, count, contains }) => db.search(q, limit, { count, contains }),
  smiles: ({ row }) => (row >= 0 && row < db.total ? db.smiles(row) : null),
};
parentPort.on('message', ({ id, op, args }) => {
  try {
    if (!db) db = open(workerData.dir);
    if (!Object.hasOwn(OPS, op)) throw new Error(`Bilinmeyen kütüphane işlemi: ${op}`);
    parentPort.postMessage({ id, result: OPS[op](args || {}) });
  } catch (e) {
    parentPort.postMessage({ id, error: String((e && e.message) || e) });
  }
});
