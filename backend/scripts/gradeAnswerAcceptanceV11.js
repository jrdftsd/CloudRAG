import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { root, hash } from './validateBaseline.js';
import { verifyAcceptance, writeNewJson } from '../src/evaluation/acceptance.js';
import { V11_SET_ID } from '../src/evaluation/acceptanceV11.js';
// v11 keeps the v10 pass mark and grading rule unchanged.
import { gradeV10 } from '../src/evaluation/acceptanceV10Grades.js';

// Combines the two saved ledgers with the locked pass mark. Offline.
const [label, ledgerA, ledgerB, ...extra] = process.argv.slice(2);
if (extra.length || !ledgerA || !ledgerB || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(label ?? '')) throw new Error('Use <run-label> <ledger-a.json> <ledger-b.json>.');
const { spec } = await verifyAcceptance(V11_SET_ID);
const captureBytes = await readFile(resolve(root, 'evaluation/results', `acceptance-${label}`, 'capture.json'));
const ledgers = await Promise.all([ledgerA, ledgerB].map(async path => JSON.parse(await readFile(resolve(root, path), 'utf8'))));
const captureSha256 = hash(captureBytes);
const graded = gradeV10({ spec, capture: JSON.parse(captureBytes), captureSha256, ledgers });
const path = `docs/answer-acceptance-v11-grades-${label}.json`;
await writeNewJson(resolve(root, path), { kind: 'v11-combined-agent-grades', runLabel: label, captureSha256, ledgers: [ledgerA, ledgerB],
  independentAcceptance: false, humanReviewerCount: 0, realParticipantCount: 0, ...graded });
console.log(JSON.stringify({ path, ...graded.result, disagreements: graded.disagreements.map(entry => entry.id) }));
