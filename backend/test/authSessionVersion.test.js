import assert from 'node:assert/strict';
import test from 'node:test';
import { isAuthSessionCurrent } from '../src/utils/auth.js';

test('legacy tokens remain valid until a user changes their password', () => {
  assert.equal(isAuthSessionCurrent(undefined, undefined), true);
  assert.equal(isAuthSessionCurrent(undefined, 0), true);
});

test('password changes invalidate tokens from older session versions', () => {
  assert.equal(isAuthSessionCurrent(2, 3), false);
  assert.equal(isAuthSessionCurrent(3, 3), true);
  assert.equal(isAuthSessionCurrent('3', 3), false);
});
