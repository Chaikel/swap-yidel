const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validate } = require('./register');

test('requires an email and a long enough password', () => {
  assert.match(validate('wrong', 'very long password'), /email/);
  assert.match(validate('a@example.org', 'short'), /12/);
  assert.equal(validate('a@example.org', 'a'.repeat(12)), undefined);
});

test('rejects passwords bcrypt would truncate', () => {
  assert.match(validate('a@example.org', 'é'.repeat(37)), /72/);
});
