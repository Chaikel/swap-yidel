const { test } = require('node:test');
const assert = require('node:assert/strict');
const { sessionKey } = require('./auth');

test('only the Tack cookie determines the session lookup key', () => {
  const key = cookie => sessionKey({ headers: { cookie } });
  assert.equal(key('theme=dark; tack=one'), key('tack=one'));
  assert.notEqual(key('tack=one'), key('tack=two'));
  assert.notEqual(key('tack=one'), key(''));
});
