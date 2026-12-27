const { test } = require('node:test');
const assert = require('node:assert/strict');
const parsePort = require('./port');

test('defaults to 3000 when PORT is missing', () => {
  assert.equal(parsePort(), 3000);
});

test('accepts decimal ports including both limits', () => {
  for (const port of [1, 8080, 65535]) {
    assert.equal(parsePort(String(port)), port);
  }
});

test('rejects invalid port settings before starting Express', () => {
  for (const value of ['', '0', '-1', '65536', '1.5', '3e2', 'abc']) {
    assert.throws(() => parsePort(value), RangeError);
  }
});
