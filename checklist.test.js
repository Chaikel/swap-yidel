const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validChecklist } = require('./checklist');

test('checklists accept empty collections and reject blank or oversized entries', () => {
  const item = { title: 'Read', completed: false };
  assert.ok(validChecklist([]));
  assert.ok(validChecklist(Array(30).fill(item)));
  assert.ok(!validChecklist(Array(31).fill(item)));
  for (const title of [' ', 'a'.repeat(121), null]) {
    assert.ok(!validChecklist([{ ...item, title }]));
  }
});
