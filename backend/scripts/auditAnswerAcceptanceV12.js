import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as same } from 'node:util';
import { root, hash, loadBaseline, validateBaseline, loadValidators } from './validateBaseline.js';
import { verifyAcceptance, createReviewTemplate, safeAcceptanceTransportCode, writeNewJson } from '../src/evaluation/acceptance.js';
import { V12_SET_ID, V12_CAPTURE_RESERVATION, verifyV12CaptureReservation } from '../src/evaluation/acceptanceV12.js';
import { summarizeV7Diagnostics } from '../src/evaluation/acceptanceV7Audit.js';
import { inspectV12SavedObservation } from '../src/evaluation/acceptanceV12Audit.js';
import { decodeSyntheticResponse } from '../src/evaluation/syntheticTasks.js';
import { loadTokenCounter } from '../src/chunking/tokenizer.js';
import { chunkEvidence } from '../src/chunking/chunkMarkdown.js';

// Checks the one saved run offline: exact files, sources, quotes and timing.
// It sends nothing and does not judge whether an answer is right.
async function main() {
  const [label, ...extra] = process.argv.slice(2);
  if (extra.length || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(label ?? '')) throw new Error('Provide one exact saved V12 run label.');
  const directory = resolve(root, 'evaluation/results', `acceptance-${label}`);
  const json = async path => JSON.parse(await readFile(path, 'utf8'));
  const captureBytes = await readFile(resolve(directory, 'capture.json')), capture = JSON.parse(captureBytes);
  const [verified, baseline, validators, packet, started, blank, reservation] = await Promise.all([
    verifyAcceptance(V12_SET_ID), loadBaseline(), loadValidators(), json(resolve(directory, 'packet.json')),
    json(resolve(directory, 'started.json')), json(resolve(directory, 'review-template.json')),
    json(resolve(root, V12_CAPTURE_RESERVATION)),
  ]);
  await verifyV12CaptureReservation(reservation);
  await validateBaseline(baseline);
  const checks = [], check = (name, passed, details = {}) => checks.push({ name, passed: Boolean(passed), ...details });
  check('capture-packet-start-and-single-reservation-bind-exact-freeze', [capture, packet, started, reservation]
    .every(value => same(value.identity, verified.identity)) && reservation.runLabel === label && reservation.retryPermitted === false);
  check('original-packet-set-freeze-snapshots-and-complete-gold-are-exact', same(packet.set, verified.spec)
    && same(packet.freeze, verified.lock) && same(packet.fileSnapshots, verified.snapshots) && same(packet.goldEvidence, verified.goldEvidence));
  check('capture-bound-ledger-is-still-completely-blank', same(blank, createReviewTemplate(verified.spec,
    { runLabel: label, captureSha256: hash(captureBytes) })));
  check('zero-human-and-pending-acceptance-metadata', [capture, packet, started, blank].every(value => value.independentAcceptance === false
    && value.humanReviewerCount === 0 && value.realParticipantCount === 0 && value.decision === 'pending'));
  const schedule = verified.spec.cases.map(entry => entry.id);
  check('one-fixed-order-schedule-and-all-later-unexecuted-cases-retained', same(started.scheduledCaseIds, schedule)
    && started.cases.length === 0 && same(capture.cases.map(entry => entry.id), schedule));
  check('completion-and-post-capture-identity-recorded-truthfully', capture.complete === (capture.cases.length === schedule.length
    && capture.cases.every(entry => entry.status === 'observed') && !capture.stoppedBecause && !capture.identityCheckFailure)
    && capture.postCaptureIdentityVerified === true);
  const { countTokens } = await loadTokenCounter();
  const chunks = [];
  for (const evidence of baseline.registry.evidence) {
    const document = baseline.manifest.documents.find(entry => entry.documentId === evidence.documentId);
    const bytes = await readFile(resolve(root, document.localPath));
    check(`source:${evidence.evidenceId}:full-document-sha256`, hash(bytes) === document.contentHash);
    chunks.push(...chunkEvidence({ markdown: bytes.toString('utf8'), document, evidence, embeddingConfig: baseline.config, countTokens }));
  }
  const chunkMap = new Map(chunks.map(chunk => [chunk.pointId, chunk]));
  check('24-pinned-offline-regenerated-points', chunks.length === 24 && chunkMap.size === 24);
  const cases = []; let stopped = false;
  for (const [index, observation] of capture.cases.entries()) {
    const entry = verified.spec.cases[index];
    if (!entry) { check('unexpected-case-retained', false); continue; }
    check(`${entry.id}:metadata-and-original-case-file`, observation.question === entry.question && observation.expected === entry.expected
      && same(observation, await json(resolve(directory, 'cases', `${entry.id}.json`))));
    if (observation.status === 'unexecuted') {
      check(`${entry.id}:unexecuted-retains-safe-stop-with-no-answer`, Boolean(capture.stoppedBecause)
        && observation.stoppedBecause === capture.stoppedBecause && observation.result === undefined && observation.selection === undefined
        && observation.transport === undefined && observation.transportPath === undefined);
      stopped = true; cases.push({ id: entry.id, unexecuted: true, semanticGrade: 'unreviewed' }); continue;
    }
    check(`${entry.id}:never-executed-after-first-safe-error`, !stopped);
    if (observation.transportPath) {
      check(`${entry.id}:transport-saved-before-decoding-and-path-is-canonical`, observation.transportPath === `cases/${entry.id}-transport.json`
        && same(observation.transport, await json(resolve(directory, 'cases', `${entry.id}-transport.json`))));
    }
    if (observation.status === 'error') {
      check(`${entry.id}:safe-error-retained`, typeof observation.code === 'string' && observation.code === capture.stoppedBecause
        && safeAcceptanceTransportCode({ code: observation.code }) === observation.code && observation.result === undefined);
      stopped = true; cases.push({ id: entry.id, error: observation.code, semanticGrade: 'unreviewed' }); continue;
    }
    check(`${entry.id}:retained-complete-raw-http-sse`, observation.transport?.httpStatus === 200
      && typeof observation.transport?.rawBody === 'string' && observation.transport?.contentType?.startsWith('text/event-stream'));
    try {
      const decoded = await decodeSyntheticResponse('question', new Response(observation.transport.rawBody,
        { status: observation.transport.httpStatus, headers: { 'content-type': observation.transport.contentType } }), validators);
      check(`${entry.id}:raw-terminal-answer-and-all-events-match`, same(decoded.result, observation.result) && same(decoded.events, observation.events));
    } catch { check(`${entry.id}:raw-terminal-answer-and-all-events-match`, false); }
    const inspected = inspectV12SavedObservation(entry, observation,
      { identity: verified.identity, chunkMap, validateAnswer: validators.GeneratedAnswer, documents: baseline.manifest.documents });
    checks.push(...inspected.checks); cases.push(inspected.diagnostic);
  }
  const noRoutes = { intendedObservationCases: [], pairedDocumentationCases: [], providerCoverageCases: [],
    positiveExampleCases: [], noPositiveExampleCases: [] };
  const report = { kind: 'offline-v12-capture-mechanical-audit', auditedAt: new Date().toISOString(), runLabel: label,
    identity: verified.identity, captureSha256: hash(captureBytes), originalCapturePath: `evaluation/results/acceptance-${label}/capture.json`,
    independentAcceptance: false, humanReviewerCount: 0, realParticipantCount: 0, semanticAcceptanceClaimed: false,
    checks, allMechanicalChecksPassed: checks.every(entry => entry.passed), cases,
    metrics: summarizeV7Diagnostics(cases, noRoutes, []).metrics,
    limitations: ['These checks cover files, sources, quotes, declines and timing. They do not grade answers.',
      'One run in a fixed order says nothing about typical speed or about speed in a browser.'] };
  const path = `docs/answer-acceptance-v12-capture-audit-${label}.json`;
  await writeNewJson(resolve(root, path), report);
  console.log(JSON.stringify({ path, captureSha256: report.captureSha256, checks: checks.length,
    allMechanicalChecksPassed: report.allMechanicalChecksPassed, failedChecks: checks.filter(entry => !entry.passed), metrics: report.metrics }));
  if (!report.allMechanicalChecksPassed) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main();
