import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import Ajv from 'ajv/dist/2020.js';
import { root, hash, loadBaseline, validateBaseline, selectEvidence } from './validateBaseline.js';
import { verifyAcceptance } from '../src/evaluation/acceptance.js';
import { verifySyntheticTasks, compareExpected, createSyntheticReviewTemplate } from '../src/evaluation/syntheticTasks.js';
import { loadTokenCounter } from '../src/chunking/tokenizer.js';
import { chunkEvidence } from '../src/chunking/chunkMarkdown.js';
import { markdownBlocks } from '../src/chunking/markdown.js';
import { compactSchema, passageChoices, expandDraft } from '../src/generation/compact.js';
import { validateGrounding, renderAnswer, scopeReason, providerVersionReason, requiredSourceReason, selectSources, makeHostedPrompt } from '../src/generation/grounding.js';
import { retrieveAnswerContext } from '../src/generation/answerContext.js';
import { hostedInputUpperBound } from '../src/generation/openAiGenerationProvider.js';
import { createVersioningReviewService } from '../src/review/service.js';
import { createPublicAccessReviewService } from '../src/review/publicAccessService.js';
import { createRetentionReviewService } from '../src/review/retentionService.js';

const label = process.argv[2];
if (process.argv.length !== 3 || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(label ?? '')) {
  console.error('Use auditSyntheticTasks.js <saved-run-label>. This audit is offline.');
  process.exitCode = 1;
} else {
  const checks = [];
  let captureSha256;
  const counts = { frozenSnapshots: 0, sources: 0, chunks: 0, goldSections: 0, citations: 0,
    completeCodeFences: 0, selectorReplays: 0, gateReplays: 0, ruleReplays: 0, contextReplays: 0,
    httpObservations: 0, expectedProjectionMatches: 0, unexecuted: 0, errors: 0 };
  async function check(id, action) {
    try {
      await action();
      checks.push({ id, passed: true });
    } catch {
      checks.push({ id, passed: false, reason: 'The recorded artifact does not satisfy this mechanical invariant.' });
    }
  }
  try {
    const verified = await verifySyntheticTasks();
    const directory = resolve(root, 'evaluation/results/synthetic-tasks-' + label);
    const bytes = await readFile(resolve(directory, 'capture.json'));
    captureSha256 = hash(bytes);
    const capture = JSON.parse(bytes);
    const packet = JSON.parse(await readFile(resolve(directory, 'packet.json'), 'utf8'));
    const startedBytes = await readFile(resolve(directory, 'started.json'));
    const started = JSON.parse(startedBytes);
    const blankBytes = await readFile(resolve(directory, 'review-template.json'));
    const blank = JSON.parse(blankBytes);
    const caseHashes = [];
    const baseline = await loadBaseline();
    await validateBaseline(baseline);
    const counter = await loadTokenCounter();
    const chunks = [];
    for (const evidence of baseline.registry.evidence) {
      const document = baseline.manifest.documents.find(entry => entry.documentId === evidence.documentId);
      const markdown = await readFile(resolve(root, document.localPath), 'utf8');
      chunks.push(...chunkEvidence({ markdown, document, evidence, embeddingConfig: baseline.config, countTokens: counter.countTokens }));
    }
    counts.chunks = chunks.length;
    const chunkMap = new Map(chunks.map(chunk => [chunk.pointId, chunk]));
    const manifestMap = new Map(baseline.manifest.documents.map(document => [document.documentId, document]));
    const registryMap = new Map(baseline.registry.evidence.map(evidence => [evidence.evidenceId, evidence]));
    const fullSections = new Map();
    for (const evidence of baseline.registry.evidence) {
      const document = manifestMap.get(evidence.documentId);
      fullSections.set(evidence.evidenceId, selectEvidence(await readFile(resolve(root, document.localPath), 'utf8'), evidence));
    }
    const answerSchema = JSON.parse(await readFile(resolve(root, 'backend/schemas/GeneratedAnswer.schema.json'), 'utf8'));
    const answerValidator = new Ajv({ strict: true }).compile(answerSchema);
    const generationConfig = JSON.parse(await readFile(resolve(root, 'config/generation.openai.json'), 'utf8'));
    await check('frozen-identity', () => {
      assert.equal(capture.identity.freezeSha256, verified.identity.freezeSha256);
      assert.equal(capture.identity.setSha256, verified.identity.setSha256);
      assert.equal(capture.identity.checkpointCommit, '95b96acf68ecd57f79fece9bf1fe3233f0c2dcf8');
      assert.deepEqual(capture.identity, verified.identity);
      assert.deepEqual(packet.identity, capture.identity);
      assert.deepEqual(packet.set, verified.spec);
      assert.deepEqual(packet.freeze, verified.lock);
      assert.deepEqual(packet.expectedChunks, chunks);
      assert.equal(chunks.length, 24);
      assert.equal(baseline.manifest.documents.length, 8);
      assert.equal(capture.realParticipantCount, 0);
      assert.equal(capture.humanReviewerCount, 0);
      assert.equal(capture.independentAcceptance, false);
      assert.equal(packet.realParticipantCount, 0);
      assert.equal(packet.humanReviewerCount, 0);
      assert.deepEqual(started.identity, verified.identity);
      assert.deepEqual(started.scheduledCaseIds, verified.spec.cases.map(entry => entry.id));
      assert.equal(started.startedAt, capture.startedAt);
      assert.deepEqual(blank, createSyntheticReviewTemplate(verified.spec, { runLabel: label, captureSha256 }));
    });
    await check('all-scheduled-bindings', () => {
      assert.equal(capture.cases.length, 30);
      assert.deepEqual(capture.cases.map(entry => entry.id), verified.spec.cases.map(entry => entry.id));
      for (let i = 0; i < capture.cases.length; i++) {
        assert.deepEqual(capture.cases[i].input, verified.spec.cases[i].input);
        assert.deepEqual(capture.cases[i].expected, verified.spec.cases[i].expected);
        assert.equal(capture.cases[i].kind, verified.spec.cases[i].kind);
      }
    });
    await check('packet-file-snapshots', () => {
      assert.equal(packet.fileSnapshots.length, verified.lock.files.length);
      assert.deepEqual(packet.fileSnapshots, verified.snapshots);
      for (const snapshot of packet.fileSnapshots) {
        const pinned = verified.lock.files.find(entry => entry.path === snapshot.path);
        assert.ok(pinned);
        assert.equal(snapshot.sha256, pinned.sha256);
        assert.equal(hash(Buffer.from(snapshot.content, 'base64')), pinned.sha256);
        counts.frozenSnapshots++;
      }
    });
    await check('gold-section-bytes', () => {
      assert.deepEqual(packet.goldEvidence, verified.goldEvidence);
      for (const gold of packet.goldEvidence) {
        assert.equal(gold.content, fullSections.get(gold.evidenceId));
        assert.equal(gold.sectionSha256, hash(gold.content));
        assert.equal(gold.documentContentHash, manifestMap.get(gold.documentId).contentHash);
        counts.goldSections++;
      }
    });
    const reviewServices = {
      'versioning-review': await createVersioningReviewService(),
      'public-access-review': await createPublicAccessReviewService(),
      'retention-review': await createRetentionReviewService(),
    };
    for (const [index, observation] of capture.cases.entries()) {
      const spec = verified.spec.cases[index];
      if (observation.status === 'unexecuted') { counts.unexecuted++; continue; }
      if (observation.status === 'error') { counts.errors++; continue; }
      const result = observation.result;
      await check(spec.id + ':per-case-record', async () => {
        const caseBytes = await readFile(resolve(directory, 'cases/' + spec.id + '.json'));
        const saved = JSON.parse(caseBytes);
        assert.deepEqual(saved, observation);
        assert.equal(hash(caseBytes), hash(JSON.stringify(observation, null, 2) + '\n'));
        caseHashes.push({ id: spec.id, sha256: hash(caseBytes) });
      });
      await check(spec.id + ':transport', () => {
        assert.equal(observation.transport.httpStatus, 200);
        assert.ok(observation.transport.elapsedMs >= 0);
        assert.ok(result.elapsedMs >= 0);
        assert.equal(observation.serverElapsedMs, result.elapsedMs);
        if (spec.kind === 'question') {
          assert.ok(observation.transport.contentType.startsWith('text/event-stream'));
          const frames = observation.transport.rawBody.replaceAll('\r\n', '\n').split('\n\n').map(frame => {
            const event = frame.split('\n').find(line => line.startsWith('event: '))?.slice(7);
            const data = frame.split('\n').filter(line => line.startsWith('data: ')).map(line => line.slice(6)).join('\n');
            return event ? { event, data: JSON.parse(data) } : null;
          }).filter(Boolean);
          assert.deepEqual(frames, observation.events);
          assert.equal(frames.filter(frame => frame.event === 'done').length, 1);
          assert.equal(frames.filter(frame => frame.event === 'error').length, 0);
          assert.equal(frames.at(-1).event, 'done');
          assert.deepEqual(frames.at(-1).data, result);
          assert.equal(frames.filter(frame => frame.event === 'delta').map(frame => frame.data.text).join(''),
            result.status === 'answered' ? result.blocks.map(block => renderAnswer({ status: 'answered', blocks: [block] }) + '\n\n').join('') : '');
          const sourceEvent = frames.find(frame => frame.event === 'sources');
          if (sourceEvent) { assert.deepEqual(sourceEvent.data.sources, result.sources); }
        } else {
          assert.ok(observation.transport.contentType.startsWith('application/json'));
          assert.deepEqual(JSON.parse(observation.transport.rawBody), result);
          assert.deepEqual(result.input, spec.input);
        }
        counts.httpObservations++;
      });
      await check(spec.id + ':expected-projection-flag', () => {
        const expected = compareExpected(spec, result);
        assert.equal(observation.matchesExpected, expected.matches);
        assert.equal(observation.mechanical.expectedFieldsMatch, expected.matches);
        assert.deepEqual(observation.mechanical.expectedProjection, expected.actual);
        if (expected.matches) counts.expectedProjectionMatches++;
      });
      await check(spec.id + ':source-provenance', () => {
        for (const source of result.sources ?? []) {
          const document = manifestMap.get(source.documentId);
          const evidence = registryMap.get(source.evidenceId);
          assert.ok(document && evidence);
          assert.equal(evidence.documentId, document.documentId);
          assert.equal(source.documentContentHash, document.contentHash);
          assert.equal(source.sourceRevision, document.sourceRevision);
          assert.equal(source.canonicalUrl, document.canonicalUrl);
          if (spec.kind === 'question') {
            const chunk = chunkMap.get(source.pointId);
            assert.ok(chunk);
            assert.equal(source.content, chunk.content);
            assert.equal(source.contentHash, chunk.contentHash);
            assert.deepEqual(source.headingPath, chunk.headingPath);
            for (const [key, value] of Object.entries(chunk)) assert.deepEqual(source[key], value);
            assert.ok(Number.isFinite(source.score));
          } else {
            assert.deepEqual(source.headingPath, evidence.headingPath);
            assert.equal(source.content, fullSections.get(source.evidenceId));
            assert.equal(source.evidenceContentHash, hash(source.content));
            assert.ok(source.content.includes(source.quote));
          }
          counts.sources++;
        }
      });
      if (spec.kind === 'question') {
        await check(spec.id + ':complete-citations-and-bounds', () => {
          assert.ok(answerValidator({ status: result.status, reason: result.reason, blocks: result.blocks }));
          assert.ok(result.blocks.length <= 6);
          const choices = passageChoices(result.sources);
          assert.ok(choices.every(choice => choice.text.length <= 3800));
          for (const block of result.blocks) {
            for (const citation of block.citations) {
              const source = result.sources.find(entry => entry.sourceId === citation.sourceId);
              assert.ok(source);
              assert.ok(choices.some(choice => choice.sourceId === citation.sourceId && choice.text === citation.quote));
              counts.citations++;
            }
            for (const fence of markdownBlocks(block.text).filter(atom => atom.kind === 'code')) {
              assert.ok(choices.some(choice => choice.kind === 'code' && choice.text === fence.text));
              counts.completeCodeFences++;
            }
          }
        });
        await check(spec.id + ':offline-selector-or-gate-replay', () => {
          if (observation.selection) {
            assert.equal(result.cache.hit, false);
            assert.ok(result.usage);
            assert.equal(result.usage.provider, 'openai');
            assert.ok(Number.isSafeInteger(result.usage.inputTokens) && result.usage.inputTokens > 0);
            assert.ok(Number.isSafeInteger(result.usage.outputTokens) && result.usage.outputTokens >= 0 && result.usage.outputTokens <= generationConfig.maxOutputTokens);
            assert.ok(Number.isSafeInteger(result.usage.cachedInputTokens) && result.usage.cachedInputTokens >= 0 && result.usage.cachedInputTokens <= result.usage.inputTokens);
            assert.ok(result.usage.durationMs >= 0 && result.usage.durationMs <= result.elapsedMs);
            assert.equal(result.debug.inputTokens, result.usage.inputTokens);
            assert.ok(result.usage.inputTokens <= result.debug.estimatedInputTokenUpperBound);
            const validateWire = new Ajv({ strict: true }).compile(compactSchema(result.sources));
            const replay = validateWire(observation.selection)
              ? validateGrounding(expandDraft(observation.selection, result.sources, spec.input.question), result.sources, answerValidator)
              : { status: 'abstained', reason: 'The response failed the answer contract.', blocks: [] };
            assert.equal(replay.status, result.status);
            assert.equal(replay.reason, result.reason);
            assert.deepEqual(replay.blocks, result.blocks);
            counts.selectorReplays++;
          } else {
            const reason = scopeReason(spec.input.question)
              ?? providerVersionReason(spec.input.question, baseline.manifest.documents)
              ?? requiredSourceReason(spec.input.question, result.sources)
              ?? (result.sources.length ? null : 'No usable evidence was retrieved.');
            assert.equal(result.status, 'abstained');
            assert.equal(result.reason, reason);
            assert.equal(result.usage, undefined);
            counts.gateReplays++;
          }
        });
        await check(spec.id + ':raw-ranking-and-context-identity', async () => {
          if (!result.debug) return;
          assert.equal(result.debug.topK, 5);
          assert.equal(result.debug.rankings.length, 5);
          assert.equal(result.debug.embeddingConfigId, verified.identity.embeddingConfigId);
          assert.equal(result.debug.datasetId, verified.identity.datasetId);
          assert.equal(result.debug.answerProtocol, verified.identity.answerProtocol);
          assert.equal(result.debug.answerContextProtocol, verified.identity.answerContextProtocol);
          assert.equal(result.debug.commandRequestProtocol, verified.identity.commandRequestProtocol);
          for (const rank of result.debug.rankings) {
            assert.ok(chunkMap.has(rank.pointId));
            assert.equal(rank.evidenceId, chunkMap.get(rank.pointId).evidenceId);
            assert.ok(Number.isFinite(rank.score));
          }
          assert.ok(result.debug.answerContext.addedPointIds.length <= 4);
          assert.ok(result.sources.length <= 9);
          assert.deepEqual(result.debug.answerContext.includedPointIds, result.sources.map(source => source.pointId));
          const fromRank = rank => ({ id: rank.pointId, score: rank.score, payload: chunkMap.get(rank.pointId) });
          const recordedContext = result.debug.answerContext;
          let queryIndex = 0;
          const context = await retrieveAnswerContext({
            question: spec.input.question, vector: [], rawPoints: result.debug.rankings.map(fromRank),
            ctx: {
              baseline, chunks, expected: { embeddingConfigId: result.debug.embeddingConfigId },
              store: { async queryDocument(_vector, identity, documentId, limit) {
                assert.equal(identity, result.debug.embeddingConfigId);
                assert.equal(limit, 3);
                const query = recordedContext.queries[queryIndex++];
                assert.equal(query.documentId, documentId);
                return query.rankings.map(fromRank);
              } },
            },
          });
          assert.equal(queryIndex, recordedContext.queries.length);
          const selected = selectSources(context.points, spec.input.question, generationConfig, hostedInputUpperBound, makeHostedPrompt);
          for (const source of selected.sources) {
            source.retrievalOrigin = context.diagnostics.sourceOrigins.find(origin => origin.pointId === source.pointId)?.origin ?? 'raw';
          }
          assert.deepEqual(selected.sources, result.sources);
          const inputBound = hostedInputUpperBound(selected.prompt);
          if (result.usage) assert.equal(result.debug.estimatedInputTokenUpperBound, inputBound);
          else assert.equal(result.debug.inputTokens, inputBound);
          assert.deepEqual(result.debug.omittedPointIds, selected.omitted);
          assert.deepEqual(recordedContext, { ...context.diagnostics,
            includedPointIds: selected.sources.map(source => source.pointId),
            budgetOmittedPointIds: selected.omitted });
          counts.contextReplays++;
        });
      } else {
        await check(spec.id + ':offline-rule-replay', async () => {
          const replay = await reviewServices[spec.kind].review(spec.input);
          const { elapsedMs: oldElapsed, ...saved } = result;
          const { elapsedMs: newElapsed, ...current } = replay;
          assert.deepEqual(saved, current);
          counts.ruleReplays++;
        });
      }
    }
    await check('original-v3-and-historical-preservation', async () => {
      const v3 = await verifyAcceptance('answer-acceptance-v3');
      assert.equal(v3.snapshots.length, 99);
      assert.equal(v3.identity.freezeSha256, 'abec9f6a4d4e6c158b6223993c7d6dbb342a09b8298c72b04d74929cebb6b0da');
    });
    await check('ending-frozen-identity', async () => {
      const after = await verifySyntheticTasks();
      assert.equal(after.identity.freezeSha256, capture.identity.freezeSha256);
    });
    const report = {
      kind: 'synthetic-task-evaluation-mechanical-audit', setId: 'synthetic-task-evaluation-v1',
      runLabel: label, preparedOn: '2026-10-05', auditedAt: new Date().toISOString(),
      captureSha256, identity: capture.identity, auditorScriptSha256: hash(await readFile(new URL(import.meta.url))),
      startedSha256: hash(startedBytes), blankLedgerSha256: hash(blankBytes), caseHashes,
      independentAcceptance: false, humanReviewers: 0, realParticipantCount: 0,
      completeCapture: capture.complete, checks, counts, passed: checks.every(check => check.passed),
      limitations: 'Offline identity, transport, source, complete-atom and deterministic replay checks do not grade semantic completeness or relevance. Twelve rule replays are offline checks, not additional HTTP capture observations. Similarity scores are preserved, not recomputed. No inference, human acceptance, browser latency or p95 is established.',
    };
    const path = resolve(root, 'docs/synthetic-task-evaluation-v1-audit-' + label + '.json');
    await writeFile(path, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
    console.log(JSON.stringify({ path, captureSha256, passed: report.passed, checks: checks.length, counts }));
    if (!report.passed) process.exitCode = 1;
  } catch {
    console.error('The saved run could not be mechanically audited; no existing artifact was overwritten.');
    process.exitCode = 1;
  }
}
