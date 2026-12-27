const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validAssignees } = require('./assignments');

test('assignments accept distinct roster IDs or an empty selection', () => {
  const members = [{ id: 2 }, { id: 3 }];
  assert.ok(validAssignees([], members));
  assert.ok(validAssignees([3, 2], members));
  for (const ids of [null, '2', ['2'], [2, 2], [4]]) {
    assert.equal(validAssignees(ids, members), false);
  }
});
