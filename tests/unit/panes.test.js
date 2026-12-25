'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { placeWindow, SCREENS } = require('../../electron/panes');

test('ayrı pencerenin yeri: kayıt yoksa ortada, kayıt ekran dışındaysa görünür alana alınır', () => {
  const area = { x: 0, y: 0, width: 1600, height: 900 };
  const at = (saved) => placeWindow(SCREENS.report, saved, area, () => area);
  const a = at(null);
  assert.deepEqual(a, { width: 1320, height: 900, x: 140, y: 0 });
  const b = at({ bounds: { x: 100, y: 50, width: 900, height: 700 } });
  assert.deepEqual([b.x, b.y, b.width, b.height], [100, 50, 900, 700]);
  const c = at({ bounds: { x: 9000, y: 9000, width: 900, height: 700 } });
  assert.deepEqual(c, a);
  const d = at({ bounds: { x: 'a', width: -5 } });
  assert.deepEqual(d, a);
});
