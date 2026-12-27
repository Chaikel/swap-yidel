const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validLabels } = require('./labels');

test('labels require distinct names and supported colors', () => {
  const lab = { name: 'Lab', color: 'blue' };
  assert.ok(validLabels([lab]));
  assert.ok(validLabels([]));
  assert.ok(!validLabels([lab, { name: ' lab ', color: 'red' }]));
  assert.ok(!validLabels([{ ...lab, color: 'unknown' }]));
  assert.ok(!validLabels([{ ...lab, name: 'x'.repeat(33) }]));
  assert.ok(!validLabels(Array.from({ length: 9 }, (_, i) => ({ ...lab, name: String(i) }))));
});
