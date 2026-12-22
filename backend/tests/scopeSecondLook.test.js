import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { root } from '../scripts/validateBaseline.js';
import { SCOPE_REQUEST_PROTOCOL, scopeReason, isFinalScopeRefusal, passesSecondLook } from '../src/generation/scopeRequest.js';

const { cases } = JSON.parse(await readFile(resolve(root, 'evaluation/answer-acceptance-v11.json')));
const ask = id => cases.find(entry => entry.id === id).question;

test('other services and storage class price or speed are refused for good', () => {
  assert.equal(SCOPE_REQUEST_PROTOCOL, 'scope-request-1.3.0');
  for (const question of ['Encrypt an RDS database', 'Which storage class is cheapest for data I rarely read?', ask('L14'), ask('L18')]) {
    assert.ok(scopeReason(question), question); assert.equal(isFinalScopeRefusal(question), true, question);
  }
});

test('other wording the first check does not know can get a second look', () => {
  for (const question of ['someone deleted a file by mistake, can we get it back', 'What is the weather today?']) {
    assert.ok(scopeReason(question), question); assert.equal(isFinalScopeRefusal(question), false, question);
  }
});

test('a second look needs a close enough best passage', () => {
  assert.equal(passesSecondLook([{ score: 0.6 }, { score: 0.1 }]), true);
  for (const points of [[{ score: 0.5999 }], [], [{ score: NaN }], [{}]]) assert.equal(passesSecondLook(points), false);
});
