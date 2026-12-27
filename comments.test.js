const { test } = require('node:test');
const assert = require('node:assert/strict');
const { commentText } = require('./comments');

test('comments preserve line breaks and reject blank, malformed or oversized input', () => {
  assert.equal(commentText('  hello\nworld  '), 'hello\nworld');
  assert.equal(commentText('a'.repeat(2000)).length, 2000);
  for (const value of [null, 42, '  ', 'a\0b', 'a'.repeat(2001)]) {
    assert.equal(commentText(value), null);
  }
});
