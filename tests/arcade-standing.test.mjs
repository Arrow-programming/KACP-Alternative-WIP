import test from 'node:test';
import assert from 'node:assert/strict';
import { rankOf } from '../src/arcade/standing.js';

const rows = [{ user_id: 'a' }, { user_id: 'b' }];

test('rankOf gives the 1-based leaderboard place', () => {
  assert.equal(rankOf(rows, 'b'), 2);
});

test('rankOf is null for guests and unlisted players', () => {
  assert.equal(rankOf(rows, undefined), null);
  assert.equal(rankOf(rows, 'z'), null);
});
