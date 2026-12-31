import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import Ajv from 'ajv/dist/2020.js';
import { root, hash } from '../../scripts/validateBaseline.js';
import { AnswerCache } from './answerCache.js';
import { context, assertReady, withCollectionLock } from '../retrieval/runtime.js';
import { loadGenerationCounter } from './tokenizer.js';
import { OllamaGenerationProvider } from './ollamaGenerationProvider.js';
import { OpenAiGenerationProvider, hostedInputUpperBound } from './openAiGenerationProvider.js';
import { providerVersionReason, selectSources, requiredSourceReason, validateGrounding, renderAnswer, SYSTEM, HOSTED_SYSTEM, makeHostedPrompt } from './grounding.js';
import { compactSchema, expandDraft, passageChoices, selectionPlan, SELECTION_PROTOCOL } from './compact.js';
import { retrieveAnswerContext, ANSWER_CONTEXT_PROTOCOL } from './answerContext.js';
import { COMMAND_REQUEST_PROTOCOL } from './commandRequest.js';
import { observationRequestReason, OBSERVATION_REQUEST_PROTOCOL } from './observationRequest.js';
import { missingSubjectReason, SUBJECT_REQUEST_PROTOCOL } from './subjectRequest.js';
import { exampleOnlyReason, checkAnswer, checkProduct, ANSWER_CHECK_PROTOCOL } from './answerCheck.js';
import { scopeReason, scopeSettings, documentedSettings, isFinalScopeRefusal, passesSecondLook } from './scopeRequest.js';

export async function createAnswerService({ inspectGeneration = async () => {}, generationConfigPath = 'config/generation.local.json', retrievalRuntime = { context, assertReady, withCollectionLock } } = {}) {
  // Trusted Node callers can supply a validated runtime for isolated tests;
  // HTTP input remains question-only and cannot replace runtime functions.
  const { context: loadContext, assertReady: verifyContext, withCollectionLock: withReadyCollection } = retrievalRuntime;
  // Trusted CLI callers can evaluate a pinned candidate without changing the
  // running application's default. HTTP requests cannot select a config path.
  const config = JSON.parse(await readFile(resolve(root, generationConfigPath), 'utf8'));
  const schema = JSON.parse(await readFile(resolve(root, 'backend/schemas/GeneratedAnswer.schema.json'), 'utf8'));
  const validate = new Ajv({ strict: true }).compile(schema);
  if (!['ollama','openai'].includes(config.provider)) throw new Error('Unsupported generation provider.');
  const hosted = config.provider === 'openai';
  const counter = hosted ? { revision:'utf8-upper-bound-v1',countTokens:hostedInputUpperBound } : await loadGenerationCounter();
  const generator = hosted ? new OpenAiGenerationProvider({config,apiKey:process.env.OPENAI_API_KEY}) : new OllamaGenerationProvider({ config, countTokens: counter.countTokens, tokenizerRevision: counter.revision, baseUrl: process.env.OLLAMA_BASE_URL ?? 'http://127.0.0.1:11434' });
  // The checks read more carefully than choosing passages needs, so the config gives them their own settings.
  const checker = hosted ? new OpenAiGenerationProvider({ config: { ...config, ...config.checks }, apiKey: process.env.OPENAI_API_KEY }) : null;
  const cache = new AnswerCache();
  const info = Object.freeze({ provider: config.provider, model: config.model });
  let busy = false;
  return {
    info,
    async ready(signal) {
      if (busy) return { ready: false, ...info, code: 'BUSY', reason: 'A generation request is running.' };
      await generator.verify(signal);
      await withReadyCollection(async () => { const ctx = await loadContext(); await verifyContext(ctx); });
      return { ready: true, ...info, collection: process.env.QDRANT_COLLECTION ?? 'cloudrag-local' };
    },
    async answer(question, { signal, emit = async () => {} } = {}) {
      if (busy) { const error = new Error('An answer request is already running.'); error.code = 'BUSY'; throw error; }
      busy = true; const started = performance.now();
      const abstain = async (reason, extra = {}) => {
        const result = { status: 'abstained', reason, blocks: [], answer: reason, sources: [], ...extra, elapsedMs: performance.now() - started };
        await emit('done', result); return result;
      };
      try {
        signal?.throwIfAborted();
        const scoped = scopeReason(question), settings = scoped ? scopeSettings(question) : [];
        if (scoped && !settings.length && isFinalScopeRefusal(question)) return await abstain(scoped);
        await emit('status', { stage: 'retrieving' });
        // Keep the collection immutable until generation finishes, matching CLI ingestion locking.
        return await withReadyCollection(async () => {
          const ctx = await loadContext(); await verifyContext(ctx); signal?.throwIfAborted();
          const documented = settings.length ? documentedSettings(ctx.chunks) : new Set();
          const needsSecondLook = scoped && !settings.some((name) => documented.has(name));
          if (needsSecondLook && isFinalScopeRefusal(question)) return await abstain(scoped);
          const versionGap = providerVersionReason(question, ctx.baseline.manifest.documents);
          if (versionGap) return await abstain(versionGap);
          const observationGap = observationRequestReason(question);
          if (observationGap) return await abstain(observationGap, { requestPolicy: { protocol: OBSERVATION_REQUEST_PROTOCOL, code: 'ACTUAL_OBSERVATIONS_UNAVAILABLE' } });
          const cacheKey = hash(JSON.stringify({ config, schema, prompt: hosted ? HOSTED_SYSTEM : SYSTEM, protocol: SELECTION_PROTOCOL, answerContextProtocol: ANSWER_CONTEXT_PROTOCOL, commandRequestProtocol: COMMAND_REQUEST_PROTOCOL, observationRequestProtocol: OBSERVATION_REQUEST_PROTOCOL, subjectRequestProtocol: SUBJECT_REQUEST_PROTOCOL, answerCheckProtocol: ANSWER_CHECK_PROTOCOL, question, datasetId: ctx.expected.datasetId, embeddingConfigId: ctx.expected.embeddingConfigId }));
          const cached = cache.get(cacheKey);
          if (cached) {
            await generator.verify(signal); // A changed/missing model cannot be hidden by a cache hit.
            const originalDurationMs = cached.usage?.durationMs;
            delete cached.usage;
            const result = { ...cached, elapsedMs: performance.now() - started, cache: { hit: true, originalDurationMs } };
            await emit('sources', { sources: result.sources, debug: result.debug });
            for (const block of result.blocks) await emit('delta', { text: renderAnswer({ status: 'answered', blocks: [block] }) + '\n\n' });
            await emit('done', result); return result;
          }
          const vector = await ctx.provider.embedQuery(question, { signal });
          // The hosted model has room for the whole index; the local one gets only the top results.
          const ranked = await ctx.store.query(vector, ctx.expected.embeddingConfigId, hosted ? Math.max(config.topK, ctx.chunks.length) : config.topK, { signal });
          const points = ranked.slice(0, config.topK);
          if (needsSecondLook && !passesSecondLook(points)) return await abstain(scoped);
          const answerContext = await retrieveAnswerContext({ question, vector, rawPoints: points, rankedPoints: hosted ? ranked : [], ctx, signal });
          const selected = selectSources(answerContext.points, question, config, counter.countTokens,hosted ? makeHostedPrompt : undefined);
          for (const source of selected.sources) source.retrievalOrigin = answerContext.diagnostics.sourceOrigins.find((origin) => origin.pointId === source.pointId)?.origin ?? 'raw';
          const debug = { answerProtocol: SELECTION_PROTOCOL, answerContextProtocol: ANSWER_CONTEXT_PROTOCOL, commandRequestProtocol: COMMAND_REQUEST_PROTOCOL, observationRequestProtocol: OBSERVATION_REQUEST_PROTOCOL, subjectRequestProtocol: SUBJECT_REQUEST_PROTOCOL, answerCheckProtocol: ANSWER_CHECK_PROTOCOL, topK: config.topK, embeddingConfigId: ctx.expected.embeddingConfigId, datasetId: ctx.expected.datasetId, inputTokens: counter.countTokens(selected.prompt), omittedPointIds: selected.omitted, rankings: points.map((p) => ({ pointId: p.id, score: p.score, evidenceId: p.payload.evidenceId })), answerContext: { ...answerContext.diagnostics, includedPointIds: selected.sources.map((source) => source.pointId), budgetOmittedPointIds: selected.omitted } };
          const plan = selectionPlan(selected.sources, question);
          const offered = new Set([...plan.selectable, ...plan.required].map(choice => choice.selectionId));
          debug.serverIncludedPassageIds = plan.required.map(choice => choice.selectionId);
          debug.unresolvedPassageRequests = plan.unresolved;
          debug.selectionOmittedPassageIds = passageChoices(selected.sources).filter(choice => !offered.has(choice.selectionId)).map(choice => choice.selectionId);
          await emit('sources', { sources: selected.sources, debug });
          const missing = requiredSourceReason(question, selected.sources) ?? missingSubjectReason(question, selected.sources);
          if (missing || !selected.sources.length) return await abstain(missing ?? 'No usable evidence was retrieved.', { sources: selected.sources, debug });
          await emit('status', { stage: 'generating' });
          const wireSchema = compactSchema(selected.sources, question, { unsure: hosted });
          const generated = await generator.generate(selected.prompt, wireSchema, { signal, onProgress: (p) => emit('status', { stage: 'generating', ...p }) });
          if (hosted) {
            debug.estimatedInputTokenUpperBound=debug.inputTokens;
            debug.inputTokens=generated.usage.inputTokens;
            debug.inputBudgetMethod='utf8-upper-bound-v1; API usage is authoritative, not local tokenizer parity';
          }
          await inspectGeneration(generated.value);
          const validWire = new Ajv({ strict: true }).compile(wireSchema)(generated.value);
          const unsure = validWire && generated.value.status === 'unsure';
          if (hosted && validWire) debug.selectionStatus = generated.value.status;
          let checked = validWire ? validateGrounding(expandDraft(generated.value, selected.sources, question), selected.sources, validate) : { status: 'abstained', reason: 'The response failed the answer contract.', blocks: [] };
          let unanswered = checked.status === 'answered' ? exampleOnlyReason(question, checked.blocks) : null;
          // Hosted only: the local model wrongly refused too many right answers when it was tried as the checker.
          if (hosted && checked.status === 'answered' && !unanswered) {
            const [verdict, product] = await Promise.all([checkAnswer(checker, question, checked.blocks, { signal, unsure }), checkProduct(checker, question, { signal })]);
            unanswered = product.reason ?? verdict.reason;
            debug.answerCheck = verdict.diagnostics; debug.productCheck = product.diagnostics;
          }
          if (unanswered) checked = { status: 'abstained', reason: unanswered, blocks: [] };
          signal?.throwIfAborted();
          const result = { ...checked, answer: renderAnswer(checked), sources: selected.sources, debug, usage: generated.usage, cache: { hit: false }, elapsedMs: performance.now() - started };
          cache.set(cacheKey, result);
          // Only release answer text after complete citation validation. No unverified draft is displayed.
          if (checked.status === 'answered') for (const block of checked.blocks) await emit('delta', { text: renderAnswer({ status: 'answered', blocks: [block] }) + '\n\n' });
          await emit('done', result); return result;
        });
      } finally { busy = false; }
    },
  };
}
