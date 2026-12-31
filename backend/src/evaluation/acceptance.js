import { readFile, mkdir, writeFile, realpath } from 'node:fs/promises';
import { resolve, relative, isAbsolute } from 'node:path';
import { root, hash, loadBaseline, validateBaseline, loadValidators, selectEvidence } from '../../scripts/validateBaseline.js';
import { isDeepStrictEqual } from 'node:util';
import { profileFingerprint } from '../chunking/identity.js';
import { SYSTEM, HOSTED_SYSTEM } from '../generation/grounding.js';
import { SELECTION_PROTOCOL } from '../generation/compact.js';
import { ANSWER_CONTEXT_PROTOCOL } from '../generation/answerContext.js';
import { COMMAND_REQUEST_PROTOCOL } from '../generation/commandRequest.js';
import { OBSERVATION_REQUEST_PROTOCOL } from '../generation/observationRequest.js';
import { SCOPE_REQUEST_PROTOCOL } from '../generation/scopeRequest.js';
import { SUBJECT_REQUEST_PROTOCOL } from '../generation/subjectRequest.js';
import { ANSWER_CHECK_PROTOCOL } from '../generation/answerCheck.js';

import { V7_BASE_COMMIT, V7_PREPARED_ON, V7_PROTOCOLS, V7_PREPARATION_PATHS, V7_PREFLIGHT_PATH,
  v7RequiredPaths, v7DevelopmentQuestionHistory, validateV7Composition, validateV7Preflight, verifyV7CandidateFiles, verifyV7AgentAPreparation, reserveV7Capture } from './acceptanceV7.js';

import { V8_BASE_COMMIT, V8_PREPARED_ON, V8_PROTOCOLS, V8_PREPARATION_PATHS, V8_PREFLIGHT_PATH, V8_OFFLINE_VERIFICATION_PATH,
  v8RequiredPaths, v8DevelopmentQuestionHistory, validateV8Composition, validateV8Preflight, verifyV8CandidateFiles,
  verifyV8Preparation, reserveV8Capture, v8SourceEvidence, verifyV8OfflineVerification } from './acceptanceV8.js';

import { V9_BASE_COMMIT, V9_PREPARED_ON, V9_PROTOCOLS, V9_PREPARATION_PATHS, V9_PREFLIGHT_PATH, V9_OFFLINE_VERIFICATION_PATH,
  v9RequiredPaths, v9DevelopmentQuestionHistory, validateV9Composition, validateV9Preflight, verifyV9CandidateFiles,
  verifyV9Preparation, reserveV9Capture, v9SourceEvidence, verifyV9OfflineVerification } from './acceptanceV9.js';

import { V10_SET_ID, V10_SET_PATH, V10_LOCK_PATH, V10_RUBRIC_PATH, V10_PREPARED_ON, V10_PROTOCOLS, v10RequiredPaths,
  v10DevelopmentQuestionHistory, validateV10Composition, verifyV10Binding, reserveV10Capture } from './acceptanceV10.js';

import { V11_SET_ID, V11_SET_PATH, V11_LOCK_PATH, V11_RUBRIC_PATH, V11_PREPARED_ON, V11_PROTOCOLS, v11RequiredPaths,
  v11DevelopmentQuestionHistory, validateV11Composition, verifyV11Binding, reserveV11Capture } from './acceptanceV11.js';

import { V12_SET_ID, V12_SET_PATH, V12_LOCK_PATH, V12_RUBRIC_PATH, V12_PREPARED_ON, V12_PROTOCOLS, v12RequiredPaths,
  v12DevelopmentQuestionHistory, validateV12Composition, verifyV12Binding, reserveV12Capture } from './acceptanceV12.js';

import { V13_SET_ID, V13_SET_PATH, V13_LOCK_PATH, V13_RUBRIC_PATH, V13_PREPARED_ON, V13_PROTOCOLS, v13RequiredPaths,
  v13DevelopmentQuestionHistory, validateV13Composition, verifyV13Binding, reserveV13Capture, v13MayContinue } from './acceptanceV13.js';

export const ACCEPTANCE_SET_PATH = 'evaluation/answer-acceptance-v1.json';
export const ACCEPTANCE_LOCK_PATH = 'evaluation/answer-acceptance-v1.lock.json';
export const ACCEPTANCE_PROFILE_PATH = 'config/generation.openai.json';
const DEVELOPMENT_SET_PATHS = ['evaluation/answer-quality-cases.json', 'evaluation/answer-quality-followup-cases.json', 'evaluation/source-selection-final-cases.json'];
const SHARED_FROZEN_PATHS = [
  'data/corpus-manifest.json',
  'data/evidence-registry.json', 'config/embedding.local.json', ACCEPTANCE_PROFILE_PATH,
  'backend/src/generation/grounding.js', 'backend/src/generation/compact.js',
  'backend/src/generation/service.js', 'backend/src/generation/openAiGenerationProvider.js',
  'backend/src/retrieval/runtime.js', 'backend/schemas/GeneratedAnswer.schema.json',
  'backend/src/evaluation/acceptance.js', 'backend/scripts/answerAcceptance.js', ...DEVELOPMENT_SET_PATHS,
];
const HISTORICAL_ACCEPTANCE_PATHS = [
  ACCEPTANCE_SET_PATH, ACCEPTANCE_LOCK_PATH, 'docs/answer-quality-acceptance.md',
  'evaluation/answer-acceptance-v1-review-template.json',
  'docs/answer-acceptance-agent-review-2026-10-03.md',
  'docs/answer-acceptance-results-agent-review-2026-10-03-1.json',
  'docs/answer-acceptance-agent-review-a-2026-10-03-1.json',
  'docs/answer-acceptance-agent-review-b-2026-10-03-1.json',
  'docs/answer-acceptance-agent-grades-2026-10-03-1.json',
  'docs/answer-acceptance-capture-audit-2026-10-03-1.json',
];
const HISTORICAL_V2_PATHS = [
  'evaluation/answer-acceptance-v2.json', 'evaluation/answer-acceptance-v2.lock.json',
  'docs/answer-quality-acceptance-v2.md', 'evaluation/answer-acceptance-v2-review-template.json',
  'docs/answer-acceptance-v2-agent-review-2026-10-03.md',
  'docs/answer-acceptance-v2-results-agent-review-2026-10-03-1.json',
  'docs/answer-acceptance-v2-agent-review-a-2026-10-03-1.json',
  'docs/answer-acceptance-v2-agent-review-b-2026-10-03-1.json',
  'docs/answer-acceptance-v2-agent-grades-2026-10-03-1.json',
  'docs/answer-acceptance-v2-capture-audit-2026-10-03-1.json',
];
const HISTORICAL_V3_PATHS = [
  'evaluation/answer-acceptance-v3.json', 'evaluation/answer-acceptance-v3.lock.json',
  'evaluation/answer-acceptance-v3-review-template.json', 'docs/answer-quality-acceptance-v3.md',
  'docs/answer-quality-acceptance-v3-preparation-2026-10-04.json',
  'docs/answer-acceptance-v3-agent-review-2026-10-04.md',
  'docs/answer-acceptance-v3-results-agent-review-2026-10-04-1.json',
  'docs/answer-acceptance-v3-agent-review-a-2026-10-04-1.json',
  'docs/answer-acceptance-v3-agent-review-b-2026-10-04-1.json',
  'docs/answer-acceptance-v3-agent-grades-2026-10-04-1.json',
  'docs/answer-acceptance-v3-capture-audit-2026-10-04-1.json',
];
const SYNTHETIC_SET_PATH = 'evaluation/synthetic-task-evaluation-v1.json';
const HISTORICAL_SYNTHETIC_PATHS = [
  SYNTHETIC_SET_PATH, 'evaluation/synthetic-task-evaluation-v1.lock.json',
  'evaluation/synthetic-task-evaluation-v1-review-template.json', 'docs/synthetic-task-evaluation-v1.md',
  'docs/synthetic-task-evaluation-v1-preparation-2026-10-05.json',
  'docs/synthetic-task-evaluation-v1-agent-review-2026-10-05.md',
  'docs/synthetic-task-evaluation-v1-results-broader-2026-10-05-1.json',
  'docs/synthetic-task-evaluation-v1-agent-review-a-broader-2026-10-05-1.json',
  'docs/synthetic-task-evaluation-v1-agent-review-b-broader-2026-10-05-1.json',
  'docs/synthetic-task-evaluation-v1-agent-grades-broader-2026-10-05-1.json',
  'docs/synthetic-task-evaluation-v1-audit-broader-2026-10-05-1.json',
  'docs/synthetic-task-evaluation-v1-timing-broader-2026-10-05-1.json',
  'docs/synthetic-evaluation-publication-2026-10-05.md',
  'docs/synthetic-evaluation-publication-checks-2026-10-05.json',
];
const HISTORICAL_V4_PATHS = [
  'evaluation/answer-acceptance-v4.json', 'evaluation/answer-acceptance-v4.lock.json',
  'evaluation/answer-acceptance-v4-review-template.json', 'docs/answer-quality-acceptance-v4.md',
  'docs/answer-quality-acceptance-v4-preparation-2026-10-05.json',
  'docs/answer-acceptance-v4-agent-review-2026-10-06.md',
  'docs/answer-acceptance-v4-results-agent-review-2026-10-05-1.json',
  'docs/answer-acceptance-v4-agent-review-a-2026-10-06-1.json',
  'docs/answer-acceptance-v4-agent-review-b-2026-10-06-1.json',
  'docs/answer-acceptance-v4-agent-grades-2026-10-06-1.json',
  'docs/answer-acceptance-v4-capture-audit-2026-10-05-1.json',
  'docs/answer-acceptance-v4-verification-2026-10-06.json',
  'docs/answer-acceptance-v4-publication-2026-10-06.md',
  'docs/answer-acceptance-v4-publication-checks-2026-10-06.json',
];
const HISTORICAL_V5_PATHS = [
  'evaluation/answer-acceptance-v5.json', 'evaluation/answer-acceptance-v5.lock.json',
  'evaluation/answer-acceptance-v5-review-template.json', 'docs/answer-quality-acceptance-v5.md',
  'docs/answer-quality-acceptance-v5-preparation-2026-10-06.json',
  'docs/answer-acceptance-v5-agent-review-2026-10-06.md',
  'docs/answer-acceptance-v5-results-agent-review-2026-10-06-1.json',
  'docs/answer-acceptance-v5-agent-review-a-2026-10-06-1.json',
  'docs/answer-acceptance-v5-agent-review-b-2026-10-06-1.json',
  'docs/answer-acceptance-v5-agent-grades-2026-10-06-1.json',
  'docs/answer-acceptance-v5-capture-audit-2026-10-06-1.json',
  'docs/answer-acceptance-v5-verification-2026-10-06.json',
  'docs/answer-acceptance-v5-publication-2026-10-08.md',
  'docs/answer-acceptance-v5-publication-checks-2026-10-08.json',
];
const V4_FROZEN_PATHS = [
  'package.json', 'package-lock.json', '.gitattributes', 'frontend/.gitattributes',
  ...['index.html', 'README.md', 'vite.config.js', 'src/main.jsx', 'src/PublicAccessReview.jsx',
    'src/RetentionReview.jsx', 'src/VersioningReview.jsx', 'src/review.css', 'src/sse.js',
    'src/style.css'].map(path => `frontend/${path}`),
  'config/tokenizer.json', 'config/qdrant.local.yaml',
  'backend/src/generation/answerCache.js', 'backend/src/generation/answerContext.js',
  'backend/src/generation/commandRequest.js', 'backend/src/generation/observationRequest.js',
  'backend/src/generation/ollamaGenerationProvider.js', 'backend/src/generation/tokenizer.js',
  'backend/src/chunking/identity.js', 'backend/src/chunking/markdown.js',
  'backend/src/chunking/chunkMarkdown.js', 'backend/src/chunking/tokenizer.js',
  'backend/src/embeddings/ollamaEmbeddingProvider.js', 'backend/src/retrieval/qdrant.js',
  'backend/src/retrieval/ingestion.js', 'backend/src/retrieval/metrics.js',
  'backend/src/server/app.js', 'backend/src/server/generationProfile.js',
  'backend/src/review/service.js', 'backend/src/review/evidence.js',
  'backend/src/review/publicAccessService.js', 'backend/src/review/publicAccessEvidence.js',
  'backend/src/review/retentionService.js', 'backend/src/review/retentionEvidence.js',
  'backend/src/evaluation/syntheticTasks.js', 'backend/scripts/syntheticTasks.js',
  'backend/scripts/auditSyntheticTasks.js', 'backend/scripts/auditAnswerAcceptanceV4.js',
  'backend/scripts/freezeAnswerAcceptanceV4.js',
  'backend/scripts/validateBaseline.js',
  'backend/scripts/serve.js', 'backend/scripts/answer.js', 'frontend/src/sse.js',
  ...['Document', 'Evidence', 'Chunk', 'EmbeddingConfig', 'Benchmark', 'VersioningReviewRequest',
    'VersioningReviewReport', 'PublicAccessReviewRequest', 'PublicAccessReviewReport',
    'RetentionReviewRequest', 'RetentionReviewReport'].map(name => `backend/schemas/${name}.schema.json`),
  ...['acceptance', 'acceptanceV4', 'answerRequestPolicy', 'observationRequest', 'commandRequest',
    'answerContext', 'compact', 'generation', 'openAiGeneration', 'documentQuery', 'retrieval',
    'chunking', 'embeddings', 'baseline', 'syntheticTasks', 'review', 'publicAccessReview',
    'retentionReview'].map(name => `backend/tests/${name}.test.js`),
  'evaluation/s3-retrieval.json', 'docs/local-rag.md', 'docs/source-selection-answers.md',
  'docs/selected-field-coverage-correction-2026-10-03.md',
  'docs/answer-context-correction-2026-10-04.md', 'docs/answer-context-development-regressions-2026-10-04.json',
  'docs/answer-context-app-readiness-2026-10-04.json', 'docs/hosted-inference.md',
  'docs/hosted-inference-grades-2026-10-03.json', 'docs/answer-quality-review.md',
  'docs/answer-quality-grades.json', 'docs/answer-quality-results-initial.json',
  'docs/answer-request-policy-correction-2026-10-05.md',
  'docs/answer-request-policy-correction-checks-2026-10-05.json',
  'docs/answer-request-policy-regressions-2026-10-05-1.json',
  'docs/answer-request-policy-regressions-2026-10-05-2.json',
  'docs/answer-request-policy-regressions-2026-10-05-3.json',
  'docs/answer-request-policy-regression-grades-2026-10-05.json',
  'docs/answer-request-policy-publication-2026-10-05.md',
  'docs/answer-request-policy-publication-checks-2026-10-05.json',
  'docs/checkpoint-publication-2026-10-04.md',
  'docs/answer-quality-acceptance-preparation-2026-10-03.json',
  'docs/answer-quality-acceptance-v2-preparation-2026-10-03.json',
];
const V5_FROZEN_PATHS = [...V4_FROZEN_PATHS,
  'backend/tests/acceptanceV5.test.js', 'backend/scripts/auditAnswerAcceptanceV5.js',
  'backend/scripts/freezeAnswerAcceptanceV5.js',
  'docs/cleanup-observation-correction-2026-10-06.md',
  'docs/cleanup-observation-correction-checks-2026-10-06.json',
  'docs/cleanup-observation-stopped-readiness-2026-10-06-1.json',
  'docs/cleanup-observation-regression-2026-10-06-1.json',
  'docs/cleanup-observation-regression-grades-2026-10-06.json',
];
const V6_FROZEN_PATHS = [...V5_FROZEN_PATHS,
  'backend/src/generation/answerContextTargets.js', 'backend/tests/answerContextTargets.test.js',
  'backend/tests/acceptanceV6.test.js', 'backend/scripts/auditAnswerAcceptanceV6.js',
  'backend/scripts/freezeAnswerAcceptanceV6.js',
  'docs/requested-document-context-correction-2026-10-08.md',
  'docs/requested-document-context-correction-checks-2026-10-08.json',
  'docs/requested-document-context-regression-2026-10-08-1.json',
  'docs/requested-document-context-regression-grades-2026-10-08.json',
];
const HTTP_CAPTURE_SETS = new Set(['answer-acceptance-v4', 'answer-acceptance-v5', 'answer-acceptance-v6', 'answer-acceptance-v7', 'answer-acceptance-v8', 'answer-acceptance-v9', V10_SET_ID, V11_SET_ID, V12_SET_ID, V13_SET_ID]);
const ACCEPTANCE_SETS = Object.freeze({
  [V13_SET_ID]: Object.freeze({ setPath: V13_SET_PATH, lockPath: V13_LOCK_PATH,
    rubricPath: V13_RUBRIC_PATH, preparationLabel: 'preparation-v13', preparedOn: V13_PREPARED_ON,
    ...V13_PROTOCOLS, priorSetPaths: Array.from({ length: 12 }, (_, index) => `evaluation/answer-acceptance-v${index + 1}.json`), historicalPaths: [] }),
  [V12_SET_ID]: Object.freeze({ setPath: V12_SET_PATH, lockPath: V12_LOCK_PATH,
    rubricPath: V12_RUBRIC_PATH, preparationLabel: 'preparation-v12', preparedOn: V12_PREPARED_ON,
    ...V12_PROTOCOLS, priorSetPaths: Array.from({ length: 11 }, (_, index) => `evaluation/answer-acceptance-v${index + 1}.json`), historicalPaths: [] }),
  [V11_SET_ID]: Object.freeze({ setPath: V11_SET_PATH, lockPath: V11_LOCK_PATH,
    rubricPath: V11_RUBRIC_PATH, preparationLabel: 'preparation-v11', preparedOn: V11_PREPARED_ON,
    ...V11_PROTOCOLS, priorSetPaths: Array.from({ length: 10 }, (_, index) => `evaluation/answer-acceptance-v${index + 1}.json`), historicalPaths: [] }),
  [V10_SET_ID]: Object.freeze({ setPath: V10_SET_PATH, lockPath: V10_LOCK_PATH,
    rubricPath: V10_RUBRIC_PATH, preparationLabel: 'preparation-v10', preparedOn: V10_PREPARED_ON,
    ...V10_PROTOCOLS, priorSetPaths: Array.from({ length: 9 }, (_, index) => `evaluation/answer-acceptance-v${index + 1}.json`), historicalPaths: [] }),
  'answer-acceptance-v9': Object.freeze({ setPath: 'evaluation/answer-acceptance-v9.json', lockPath: 'evaluation/answer-acceptance-v9.lock.json',
    rubricPath: 'docs/answer-quality-acceptance-v9.md', preparationLabel: 'preparation-v9', preparedOn: V9_PREPARED_ON,
    ...V9_PROTOCOLS, priorSetPaths: Array.from({ length: 8 }, (_, index) => `evaluation/answer-acceptance-v${index + 1}.json`), historicalPaths: [] }),
  'answer-acceptance-v8': Object.freeze({ setPath: 'evaluation/answer-acceptance-v8.json', lockPath: 'evaluation/answer-acceptance-v8.lock.json',
    rubricPath: 'docs/answer-quality-acceptance-v8.md', preparationLabel: 'preparation-v8', preparedOn: V8_PREPARED_ON,
    ...V8_PROTOCOLS, priorSetPaths: Array.from({ length: 7 }, (_, index) => `evaluation/answer-acceptance-v${index + 1}.json`), historicalPaths: [] }),
  'answer-acceptance-v7': Object.freeze({ setPath: 'evaluation/answer-acceptance-v7.json', lockPath: 'evaluation/answer-acceptance-v7.lock.json',
    rubricPath: 'docs/answer-quality-acceptance-v7.md', preparationLabel: 'preparation-v7', preparedOn: V7_PREPARED_ON,
    ...V7_PROTOCOLS, priorSetPaths: Array.from({ length: 6 }, (_, index) => `evaluation/answer-acceptance-v${index + 1}.json`), historicalPaths: [] }),
  'answer-acceptance-v1': Object.freeze({ setPath: ACCEPTANCE_SET_PATH, lockPath: ACCEPTANCE_LOCK_PATH,
    rubricPath: 'docs/answer-quality-acceptance.md', preparationLabel: 'preparation-v1', preparedOn: '2026-10-03',
    answerProtocol: 'source-selections-1.1.0', priorSetPaths: [], historicalPaths: [] }),
  'answer-acceptance-v2': Object.freeze({ setPath: 'evaluation/answer-acceptance-v2.json', lockPath: 'evaluation/answer-acceptance-v2.lock.json',
    rubricPath: 'docs/answer-quality-acceptance-v2.md', preparationLabel: 'preparation-v2', preparedOn: '2026-10-03',
    answerProtocol: 'source-selections-1.2.0', priorSetPaths: [ACCEPTANCE_SET_PATH], historicalPaths: HISTORICAL_ACCEPTANCE_PATHS }),
  'answer-acceptance-v3': Object.freeze({ setPath: 'evaluation/answer-acceptance-v3.json', lockPath: 'evaluation/answer-acceptance-v3.lock.json',
    rubricPath: 'docs/answer-quality-acceptance-v3.md', preparationLabel: 'preparation-v3', preparedOn: '2026-10-04',
    answerProtocol: 'source-selections-1.2.0', priorSetPaths: [ACCEPTANCE_SET_PATH, 'evaluation/answer-acceptance-v2.json'],
    answerContextProtocol: 'document-scoped-context-1.0.0', commandRequestProtocol: 'command-request-1.0.0',
    historicalPaths: [...HISTORICAL_ACCEPTANCE_PATHS, ...HISTORICAL_V2_PATHS] }),
  'answer-acceptance-v4': Object.freeze({ setPath: 'evaluation/answer-acceptance-v4.json', lockPath: 'evaluation/answer-acceptance-v4.lock.json',
    rubricPath: 'docs/answer-quality-acceptance-v4.md', preparationLabel: 'preparation-v4', preparedOn: '2026-10-05',
    answerProtocol: 'source-selections-1.2.0', answerContextProtocol: 'document-scoped-context-1.0.0',
    commandRequestProtocol: 'command-request-1.1.0', observationRequestProtocol: 'observation-request-1.0.0',
    priorSetPaths: [ACCEPTANCE_SET_PATH, 'evaluation/answer-acceptance-v2.json', 'evaluation/answer-acceptance-v3.json'],
    historicalPaths: [...HISTORICAL_ACCEPTANCE_PATHS, ...HISTORICAL_V2_PATHS, ...HISTORICAL_V3_PATHS, ...HISTORICAL_SYNTHETIC_PATHS] }),
  'answer-acceptance-v5': Object.freeze({ setPath: 'evaluation/answer-acceptance-v5.json', lockPath: 'evaluation/answer-acceptance-v5.lock.json',
    rubricPath: 'docs/answer-quality-acceptance-v5.md', preparationLabel: 'preparation-v5', preparedOn: '2026-10-06',
    answerProtocol: 'source-selections-1.2.0', answerContextProtocol: 'document-scoped-context-1.0.0',
    commandRequestProtocol: 'command-request-1.1.0', observationRequestProtocol: 'observation-request-1.1.0',
    priorSetPaths: [ACCEPTANCE_SET_PATH, 'evaluation/answer-acceptance-v2.json', 'evaluation/answer-acceptance-v3.json', 'evaluation/answer-acceptance-v4.json'],
    historicalPaths: [...HISTORICAL_ACCEPTANCE_PATHS, ...HISTORICAL_V2_PATHS, ...HISTORICAL_V3_PATHS, ...HISTORICAL_SYNTHETIC_PATHS, ...HISTORICAL_V4_PATHS] }),
  'answer-acceptance-v6': Object.freeze({ setPath: 'evaluation/answer-acceptance-v6.json', lockPath: 'evaluation/answer-acceptance-v6.lock.json',
    rubricPath: 'docs/answer-quality-acceptance-v6.md', preparationLabel: 'preparation-v6', preparedOn: '2026-10-08',
    answerProtocol: 'source-selections-1.2.0', answerContextProtocol: 'document-scoped-context-1.1.0',
    commandRequestProtocol: 'command-request-1.1.0', observationRequestProtocol: 'observation-request-1.1.0',
    priorSetPaths: [ACCEPTANCE_SET_PATH, 'evaluation/answer-acceptance-v2.json', 'evaluation/answer-acceptance-v3.json', 'evaluation/answer-acceptance-v4.json', 'evaluation/answer-acceptance-v5.json'],
    historicalPaths: [...HISTORICAL_ACCEPTANCE_PATHS, ...HISTORICAL_V2_PATHS, ...HISTORICAL_V3_PATHS, ...HISTORICAL_SYNTHETIC_PATHS, ...HISTORICAL_V4_PATHS, ...HISTORICAL_V5_PATHS] }),
});
function acceptanceSet(setId) {
  if (!Object.hasOwn(ACCEPTANCE_SETS, setId)) throw new Error('Unknown acceptance set. Use the trusted v1, v2, v3, v4, v5, v6, v7, v8, v9, v10, v11, v12 or v13 set.');
  return ACCEPTANCE_SETS[setId];
}
const readJson = async path => JSON.parse(await readFile(path, 'utf8'));
const normalizedQuestion = question => question.trim().replace(/\s+/g, ' ').toLowerCase();
const nonempty = value => typeof value === 'string' && value.trim().length > 0;

export function acceptanceProtocolIdentity(setId, {
  answerProtocol = SELECTION_PROTOCOL, answerContextProtocol = ANSWER_CONTEXT_PROTOCOL,
  commandRequestProtocol = COMMAND_REQUEST_PROTOCOL, observationRequestProtocol = OBSERVATION_REQUEST_PROTOCOL,
  scopeRequestProtocol = SCOPE_REQUEST_PROTOCOL, subjectRequestProtocol = SUBJECT_REQUEST_PROTOCOL,
  answerCheckProtocol = ANSWER_CHECK_PROTOCOL,
} = {}) {
  const selected = acceptanceSet(setId);
  if (answerProtocol !== selected.answerProtocol) throw new Error('Acceptance requires its frozen answer protocol.');
  if (selected.answerContextProtocol) {
    if (answerContextProtocol !== selected.answerContextProtocol || commandRequestProtocol !== selected.commandRequestProtocol) {
      throw new Error('Acceptance requires its frozen context and command-request protocols.');
    }
    if (selected.observationRequestProtocol) {
      if (observationRequestProtocol !== selected.observationRequestProtocol) throw new Error('Acceptance requires its frozen observation-request protocol.');
      if (selected.scopeRequestProtocol && scopeRequestProtocol !== selected.scopeRequestProtocol) throw new Error('Acceptance requires its frozen scope-request protocol.');
      if (selected.subjectRequestProtocol && subjectRequestProtocol !== selected.subjectRequestProtocol) throw new Error('Acceptance requires its frozen subject-request protocol.');
      if (selected.answerCheckProtocol && answerCheckProtocol !== selected.answerCheckProtocol) throw new Error('Acceptance requires its frozen answer-check protocol.');
      return { answerProtocol, answerContextProtocol, commandRequestProtocol, observationRequestProtocol, ...(selected.scopeRequestProtocol ? { scopeRequestProtocol } : {}),
        ...(selected.subjectRequestProtocol ? { subjectRequestProtocol } : {}), ...(selected.answerCheckProtocol ? { answerCheckProtocol } : {}) };
    }
    return { answerProtocol, answerContextProtocol, commandRequestProtocol };
  }
  return { answerProtocol };
}

export async function acceptanceQuestionHistory(setId, baseline) {
  const selected = acceptanceSet(setId);
  const developmentQuestions = [], priorAcceptanceQuestions = [];
  for (const path of DEVELOPMENT_SET_PATHS) developmentQuestions.push(...(await readJson(resolve(root, path))).cases.map(entry => entry.question));
  for (const path of selected.priorSetPaths) priorAcceptanceQuestions.push(...(await readJson(resolve(root, path))).cases.map(entry => entry.question));
  if (selected.answerContextProtocol) developmentQuestions.push(...baseline.benchmark.questions.map(entry => entry.question));
  if (HTTP_CAPTURE_SETS.has(setId)) developmentQuestions.push(...(await readJson(resolve(root, SYNTHETIC_SET_PATH))).cases
    .filter(entry => entry.kind === 'question').map(entry => entry.input.question));
  if (setId === 'answer-acceptance-v7') {
    const normalizedPrior = new Set(priorAcceptanceQuestions.map(normalizedQuestion));
    developmentQuestions.push(...(await v7DevelopmentQuestionHistory()).filter(question => !normalizedPrior.has(normalizedQuestion(question))));
  }
  if (setId === 'answer-acceptance-v8') {
    const normalizedPrior = new Set(priorAcceptanceQuestions.map(normalizedQuestion));
    developmentQuestions.push(...(await v8DevelopmentQuestionHistory()).filter(question => !normalizedPrior.has(normalizedQuestion(question))));
  }
  if (setId === 'answer-acceptance-v9') {
    const normalizedPrior = new Set(priorAcceptanceQuestions.map(normalizedQuestion));
    developmentQuestions.push(...(await v9DevelopmentQuestionHistory()).filter(question => !normalizedPrior.has(normalizedQuestion(question))));
  }
  if (setId === V10_SET_ID) {
    const normalizedPrior = new Set(priorAcceptanceQuestions.map(normalizedQuestion));
    developmentQuestions.push(...(await v10DevelopmentQuestionHistory()).filter(question => !normalizedPrior.has(normalizedQuestion(question))));
  }
  if (setId === V11_SET_ID) {
    const normalizedPrior = new Set(priorAcceptanceQuestions.map(normalizedQuestion));
    developmentQuestions.push(...(await v11DevelopmentQuestionHistory()).filter(question => !normalizedPrior.has(normalizedQuestion(question))));
  }
  if (setId === V12_SET_ID) {
    const normalizedPrior = new Set(priorAcceptanceQuestions.map(normalizedQuestion));
    developmentQuestions.push(...(await v12DevelopmentQuestionHistory()).filter(question => !normalizedPrior.has(normalizedQuestion(question))));
  }
  if (setId === V13_SET_ID) {
    const normalizedPrior = new Set(priorAcceptanceQuestions.map(normalizedQuestion));
    developmentQuestions.push(...(await v13DevelopmentQuestionHistory()).filter(question => !normalizedPrior.has(normalizedQuestion(question))));
  }
  return { developmentQuestions, priorAcceptanceQuestions };
}

export function validateAcceptanceSpec(spec, { evidenceIds = [], developmentQuestions = [], priorAcceptanceQuestions = [], setId = 'answer-acceptance-v1' } = {}) {
  const selected = acceptanceSet(setId);
  if (spec?.setId !== setId || spec.kind !== 'frozen-answer-quality-acceptance-candidate' ||
      spec.authoredBy !== 'implementing-agent-team' || spec.preparedOn !== selected.preparedOn ||
      spec.evaluationStarted !== false || spec.realParticipantCount !== 0 ||
      (HTTP_CAPTURE_SETS.has(setId) && spec.humanReviewerCount !== 0)) throw new Error('Invalid acceptance-set preparation metadata.');
  if (!Array.isArray(spec.cases) || !spec.cases.length) throw new Error('Acceptance set needs cases.');
  const knownEvidence = new Set(evidenceIds), ids = new Set(), criteria = new Set(), questions = new Set();
  const development = new Set(developmentQuestions.map(normalizedQuestion));
  const priorAcceptance = new Set(priorAcceptanceQuestions.map(normalizedQuestion));
  for (const entry of spec.cases) {
    if (!nonempty(entry.id) || !/^[A-Za-z][A-Za-z0-9-]*$/.test(entry.id) || ids.has(entry.id.toLowerCase())) throw new Error('Duplicate or invalid acceptance case ID.');
    ids.add(entry.id.toLowerCase());
    if (!nonempty(entry.question) || entry.question.length > 2000 || questions.has(normalizedQuestion(entry.question))) throw new Error(`Duplicate or invalid question: ${entry.id}`);
    questions.add(normalizedQuestion(entry.question));
    if (development.has(normalizedQuestion(entry.question))) throw new Error(`Development question reused: ${entry.id}`);
    if (priorAcceptance.has(normalizedQuestion(entry.question))) throw new Error(`Prior acceptance question reused: ${entry.id}`);
    if (!['answered', 'abstained'].includes(entry.expected) || !nonempty(entry.risk)) throw new Error(`Invalid expected status or risk: ${entry.id}`);
    if (!Array.isArray(entry.requiredEvidence) || new Set(entry.requiredEvidence).size !== entry.requiredEvidence.length ||
        (entry.expected === 'answered' && !entry.requiredEvidence.length)) throw new Error(`Invalid required evidence: ${entry.id}`);
    for (const label of entry.requiredEvidence) if (!knownEvidence.has(label)) throw new Error(`Unknown acceptance evidence: ${label}`);
    if (!Array.isArray(entry.required) || !entry.required.length || !Array.isArray(entry.forbidden)) throw new Error(`Missing acceptance criteria: ${entry.id}`);
    for (const criterion of [...entry.required, ...entry.forbidden]) {
      if (!nonempty(criterion.id) || criteria.has(criterion.id) || !nonempty(criterion.text)) throw new Error(`Duplicate or invalid criterion: ${criterion.id ?? entry.id}`);
      criteria.add(criterion.id);
    }
  }
  if (setId === 'answer-acceptance-v7') validateV7Composition(spec);
  if (setId === 'answer-acceptance-v8') validateV8Composition(spec);
  if (setId === 'answer-acceptance-v9') validateV9Composition(spec);
  if (setId === V10_SET_ID) validateV10Composition(spec);
  if (setId === V11_SET_ID) validateV11Composition(spec);
  if (setId === V12_SET_ID) validateV12Composition(spec);
  if (setId === V13_SET_ID) validateV13Composition(spec);
  return { cases: ids.size, criteria: criteria.size };
}

function frozenPath(rootDirectory, path, lockPath) {
  const privateDirectories = new Set(['node_modules', '.local', '.git', '.aws', '.codex', '.agents', '.scratch', 'secrets', 'credentials']);
  const parts = typeof path === 'string' ? path.toLowerCase().split('/') : [];
  const v4 = ['evaluation/answer-acceptance-v4.lock.json', 'evaluation/answer-acceptance-v5.lock.json', 'evaluation/answer-acceptance-v6.lock.json', 'evaluation/answer-acceptance-v7.lock.json', 'evaluation/answer-acceptance-v8.lock.json', 'evaluation/answer-acceptance-v9.lock.json', V10_LOCK_PATH, V11_LOCK_PATH, V12_LOCK_PATH, V13_LOCK_PATH].includes(lockPath);
  const attributes = v4 && ['.gitattributes', 'frontend/.gitattributes'].includes(path);
  const publicRoot = parts.length > 1 && ['config', 'data', 'docs', 'evaluation', 'backend',
    ...(v4 ? ['frontend'] : [])].includes(parts[0]);
  const publicPackage = /^(?:package|package-lock)\.json$/.test(path ?? '') || ([V10_LOCK_PATH, V11_LOCK_PATH, V12_LOCK_PATH, V13_LOCK_PATH].includes(lockPath) && path === 'compose.db.yaml');
  const extension = /\.(?:json|js|md|yaml|yml|txt|hcl)$/i.test(path ?? '') ||
    (['evaluation/answer-acceptance-v7.lock.json', 'evaluation/answer-acceptance-v8.lock.json', 'evaluation/answer-acceptance-v9.lock.json', V10_LOCK_PATH, V11_LOCK_PATH, V12_LOCK_PATH, V13_LOCK_PATH].includes(lockPath) && (/\.ps1$/i.test(path ?? '') || path === 'data/tokenizers/qwen2.5-coder-7b-instruct/LICENSE')) ||
    (v4 && parts[0] === 'frontend' && /\.(?:jsx|css|html)$/i.test(path ?? '')) || ([V10_LOCK_PATH, V11_LOCK_PATH, V12_LOCK_PATH, V13_LOCK_PATH].includes(lockPath) && path === 'docs/development-skill-flow.html');
  if (!nonempty(path) || (!publicRoot && !publicPackage && !attributes) || (!extension && !attributes) ||
      path.includes('\\') || path.includes(':') || isAbsolute(path) || parts.some(part => !part || (part.startsWith('.') && !(attributes && part === '.gitattributes'))) ||
      parts.some(part => part.startsWith('.env') || privateDirectories.has(part) || /(?:^|[._-])(?:secrets?|credentials?)(?:[._-]|$)/.test(part)) ||
      (v4 && parts.includes('dist')) ||
      /\.(?:pem|key|pfx|p12)$/i.test(path) || parts.at(-1)?.startsWith('id_rsa') ||
      parts.includes('results') || (parts[0] === 'data' && parts[1] === 'generated') || path.toLowerCase() === lockPath) throw new Error('Invalid frozen file path.');
  const absolute = resolve(rootDirectory, path), offset = relative(rootDirectory, absolute);
  if (isAbsolute(offset) || offset.startsWith('..')) throw new Error('Frozen file is outside the repository.');
  return absolute;
}

export async function verifyFrozenFiles(lock, { rootDirectory = root, requiredPaths = [], setId = 'answer-acceptance-v1' } = {}) {
  const { lockPath, preparedOn } = acceptanceSet(setId);
  if (lock?.setId !== setId || lock.algorithm !== 'sha256' || lock.frozenOn !== preparedOn ||
      !Array.isArray(lock.files) || !lock.files.length) throw new Error('Invalid acceptance freeze record.');
  const paths = new Set(), snapshots = [];
  const resolvedRoot = await realpath(rootDirectory);
  for (const entry of lock.files) {
    if (paths.has(entry.path) || !/^[a-f0-9]{64}$/.test(entry.sha256 ?? '')) throw new Error('Duplicate frozen path or invalid SHA-256.');
    const path = frozenPath(rootDirectory, entry.path, lockPath);
    paths.add(entry.path);
    const resolvedPath = await realpath(path);
    frozenPath(resolvedRoot, relative(resolvedRoot, resolvedPath).replaceAll('\\', '/'), lockPath);
    const bytes = await readFile(resolvedPath);
    if (hash(bytes) !== entry.sha256) throw new Error(`Frozen identity changed: ${entry.path}`);
    snapshots.push({ path: entry.path, sha256: entry.sha256, encoding: 'base64', content: bytes.toString('base64') });
  }
  for (const path of requiredPaths) if (!paths.has(path)) throw new Error(`Missing frozen identity: ${path}`);
  return snapshots;
}

export async function acceptanceRequiredPaths(setId = 'answer-acceptance-v1', { baseline, candidateCommit } = {}) {
  const selected = acceptanceSet(setId);
  if (setId === 'answer-acceptance-v7') return v7RequiredPaths({ candidateCommit });
  if (setId === 'answer-acceptance-v8') return v8RequiredPaths({ candidateCommit });
  if (setId === 'answer-acceptance-v9') return v9RequiredPaths({ candidateCommit });
  if (setId === V10_SET_ID) return v10RequiredPaths({ candidateCommit });
  if (setId === V11_SET_ID) return v11RequiredPaths({ candidateCommit });
  if (setId === V12_SET_ID) return v12RequiredPaths({ candidateCommit });
  if (setId === V13_SET_ID) return v13RequiredPaths({ candidateCommit });
  const requiredPaths = [selected.setPath, selected.rubricPath, ...SHARED_FROZEN_PATHS,
    ...(setId !== 'answer-acceptance-v1' ? [`evaluation/${setId}-review-template.json`, ...selected.historicalPaths] : []),
    ...(setId === 'answer-acceptance-v3' ? ['backend/src/generation/answerContext.js',
      'backend/src/generation/commandRequest.js', 'backend/src/retrieval/qdrant.js', 'evaluation/s3-retrieval.json'] : [])];
  if (HTTP_CAPTURE_SETS.has(setId)) {
    baseline ??= await loadBaseline();
    const tokenizer = await readJson(resolve(root, 'config/tokenizer.json'));
    requiredPaths.push(...(setId === 'answer-acceptance-v6' ? V6_FROZEN_PATHS : setId === 'answer-acceptance-v5' ? V5_FROZEN_PATHS : V4_FROZEN_PATHS), ...baseline.manifest.documents.map(document => document.localPath),
      ...tokenizer.files.map(file => file.localPath));
    // Earlier locks remain immutable historical data. Bind their public report
    // inventories without treating their superseded runtime hashes as today's
    // candidate or refreshing any historical freeze.
    for (const path of [...selected.historicalPaths].filter(path => path.endsWith('.lock.json'))) {
      const historical = await readJson(resolve(root, path));
      requiredPaths.push(...historical.files.filter(entry => /^(?:docs|evaluation)\//.test(entry.path)).map(entry => entry.path));
    }
  }
  return [...new Set(requiredPaths)].sort();
}

export async function verifyAcceptance(setId = 'answer-acceptance-v1') {
  const selected = acceptanceSet(setId);
  const setBytes = await readFile(resolve(root, selected.setPath));
  const lockBytes = await readFile(resolve(root, selected.lockPath));
  const spec = JSON.parse(setBytes), lock = JSON.parse(lockBytes);
  const requiredPaths = await acceptanceRequiredPaths(setId, { candidateCommit: lock.candidateCommit });
  const snapshots = await verifyFrozenFiles(lock, { requiredPaths, setId });
  if (hash(setBytes) !== lock.files.find(entry => entry.path === selected.setPath).sha256) throw new Error('Frozen set changed during verification.');
  const baseline = await loadBaseline();
  await validateBaseline(baseline);
  const { developmentQuestions, priorAcceptanceQuestions } = await acceptanceQuestionHistory(setId, baseline);
  const summary = validateAcceptanceSpec(spec, { evidenceIds: baseline.registry.evidence.map(entry => entry.evidenceId),
    developmentQuestions, priorAcceptanceQuestions, setId });
  const profile = await readJson(resolve(root, ACCEPTANCE_PROFILE_PATH));
  if (profile.provider !== 'openai' || profile.model !== 'gpt-4.1-mini-2025-04-14' || profile.promptVersion !== (['answer-acceptance-v7', 'answer-acceptance-v8', 'answer-acceptance-v9', V10_SET_ID, V11_SET_ID, V12_SET_ID, V13_SET_ID].includes(setId) ? '3.3.0' : '3.1.0') || profile.topK !== 5) throw new Error('Acceptance requires the tested hosted profile.');
  const protocolIdentity = acceptanceProtocolIdentity(setId);
  let v7Identity = {};
  if (setId === 'answer-acceptance-v7') {
    const candidate = await verifyV7CandidateFiles(lock.candidateCommit);
    if (lock.candidateBaseCommit !== V7_BASE_COMMIT || !isDeepStrictEqual(candidate.files, lock.files)
        || lock.candidateTree !== candidate.candidateTree || lock.candidateBaseTree !== candidate.candidateBaseTree) {
      throw new Error('V7 frozen candidate commit/inventory binding changed.');
    }
    const preparationFiles = await Promise.all(V7_PREPARATION_PATHS.map(async path => ({ path, sha256: hash(await readFile(resolve(root, path))) })));
    const preflight = await readJson(resolve(root, V7_PREFLIGHT_PATH));
    validateV7Preflight(preflight, spec, preparationFiles);
    if (lock.agentAPreparationCommit !== preflight.agentAPreparationCommit || lock.sourcePreflightSha256 !== hash(await readFile(resolve(root, V7_PREFLIGHT_PATH)))
        || !isDeepStrictEqual(lock.protocols, protocolIdentity)) throw new Error('V7 source-preflight/protocol binding changed.');
    verifyV7AgentAPreparation(preflight.agentAPreparationCommit, lock.candidateCommit);
    const localProfile = await readJson(resolve(root, 'config/generation.local.json'));
    if (localProfile.promptVersion !== '3.1.0') throw new Error('V7 requires the corrected local prompt identity.');
    v7Identity = { candidateBaseCommit: candidate.candidateBaseCommit, candidateBaseTree: candidate.candidateBaseTree,
      candidateCommit: candidate.candidateCommit, candidateTree: candidate.candidateTree,
      profileSha256: hash(await readFile(resolve(root, ACCEPTANCE_PROFILE_PATH))),
      localPromptVersion: localProfile.promptVersion, localPromptSha256: hash(SYSTEM),
      localGenerationModel: localProfile.model, localGenerationModelDigest: localProfile.modelDigest };
  }
  if (setId === 'answer-acceptance-v8') {
    const candidate = await verifyV8CandidateFiles(lock.candidateCommit);
    if (lock.candidateBaseCommit !== V8_BASE_COMMIT || !isDeepStrictEqual(candidate.files, lock.files)
        || lock.candidateTree !== candidate.candidateTree || lock.candidateBaseTree !== candidate.candidateBaseTree) {
      throw new Error('V8 frozen candidate commit/inventory binding changed.');
    }
    const preparationFiles = await Promise.all(V8_PREPARATION_PATHS.map(async path => ({ path, sha256: hash(await readFile(resolve(root, path))) })));
    const preflight = await readJson(resolve(root, V8_PREFLIGHT_PATH));
    const sourceEvidence = await v8SourceEvidence(spec, baseline);
    validateV8Preflight(preflight, spec, preparationFiles, sourceEvidence);
    if (lock.preparationCommit !== preflight.preparationCommit || lock.sourcePreflightSha256 !== hash(await readFile(resolve(root, V8_PREFLIGHT_PATH)))
        || !isDeepStrictEqual(lock.protocols, protocolIdentity) || !isDeepStrictEqual(lock.preparationFiles, preparationFiles)
        || !isDeepStrictEqual(lock.sourceEvidence, sourceEvidence)) throw new Error('V8 preparation/source-preflight/protocol binding changed.');
    verifyV8Preparation(preflight.preparationCommit, lock.candidateCommit);
    const offlineReceipt = await readJson(resolve(root, V8_OFFLINE_VERIFICATION_PATH));
    if (lock.offlineVerificationSha256 !== hash(await readFile(resolve(root, V8_OFFLINE_VERIFICATION_PATH)))) throw new Error('V8 offline verification binding changed.');
    await verifyV8OfflineVerification(offlineReceipt, lock.candidateCommit,
      { preparationCommit: preflight.preparationCommit, sourcePreflightSha256: lock.sourcePreflightSha256, requiredPaths });
    const localProfile = await readJson(resolve(root, 'config/generation.local.json'));
    if (localProfile.promptVersion !== '3.1.0') throw new Error('V8 requires the unchanged corrected local prompt identity.');
    v7Identity = { candidateBaseCommit: candidate.candidateBaseCommit, candidateBaseTree: candidate.candidateBaseTree,
      candidateCommit: candidate.candidateCommit, candidateTree: candidate.candidateTree,
      preparationCommit: preflight.preparationCommit, sourcePreflightSha256: lock.sourcePreflightSha256,
      profileSha256: hash(await readFile(resolve(root, ACCEPTANCE_PROFILE_PATH))),
      localPromptVersion: localProfile.promptVersion, localPromptSha256: hash(SYSTEM),
      localGenerationModel: localProfile.model, localGenerationModelDigest: localProfile.modelDigest };
  }
  if (setId === 'answer-acceptance-v9') {
    const candidate = await verifyV9CandidateFiles(lock.candidateCommit);
    if (lock.candidateBaseCommit !== V9_BASE_COMMIT || !isDeepStrictEqual(candidate.files, lock.files)
        || lock.candidateTree !== candidate.candidateTree || lock.candidateBaseTree !== candidate.candidateBaseTree) {
      throw new Error('V9 frozen candidate commit/inventory binding changed.');
    }
    const preparationFiles = await Promise.all(V9_PREPARATION_PATHS.map(async path => ({ path, sha256: hash(await readFile(resolve(root, path))) })));
    const preflight = await readJson(resolve(root, V9_PREFLIGHT_PATH));
    const sourceEvidence = await v9SourceEvidence(spec, baseline);
    validateV9Preflight(preflight, spec, preparationFiles, sourceEvidence);
    if (lock.preparationCommit !== preflight.preparationCommit || lock.sourcePreflightSha256 !== hash(await readFile(resolve(root, V9_PREFLIGHT_PATH)))
        || !isDeepStrictEqual(lock.protocols, protocolIdentity) || !isDeepStrictEqual(lock.preparationFiles, preparationFiles)
        || !isDeepStrictEqual(lock.sourceEvidence, sourceEvidence)) throw new Error('V9 preparation/source-preflight/protocol binding changed.');
    verifyV9Preparation(preflight.preparationCommit, lock.candidateCommit);
    const offlineReceipt = await readJson(resolve(root, V9_OFFLINE_VERIFICATION_PATH));
    if (lock.offlineVerificationSha256 !== hash(await readFile(resolve(root, V9_OFFLINE_VERIFICATION_PATH)))) throw new Error('V9 offline verification binding changed.');
    await verifyV9OfflineVerification(offlineReceipt, lock.candidateCommit,
      { preparationCommit: preflight.preparationCommit, sourcePreflightSha256: lock.sourcePreflightSha256, requiredPaths });
    const localProfile = await readJson(resolve(root, 'config/generation.local.json'));
    if (localProfile.promptVersion !== '3.1.0') throw new Error('V9 requires the unchanged corrected local prompt identity.');
    v7Identity = { candidateBaseCommit: candidate.candidateBaseCommit, candidateBaseTree: candidate.candidateBaseTree,
      candidateCommit: candidate.candidateCommit, candidateTree: candidate.candidateTree,
      preparationCommit: preflight.preparationCommit, sourcePreflightSha256: lock.sourcePreflightSha256,
      profileSha256: hash(await readFile(resolve(root, ACCEPTANCE_PROFILE_PATH))),
      localPromptVersion: localProfile.promptVersion, localPromptSha256: hash(SYSTEM),
      localGenerationModel: localProfile.model, localGenerationModelDigest: localProfile.modelDigest };
  }
  if (setId === V10_SET_ID) v7Identity = { ...await verifyV10Binding(lock, spec, protocolIdentity),
    profileSha256: hash(await readFile(resolve(root, ACCEPTANCE_PROFILE_PATH))) };
  if (setId === V11_SET_ID) v7Identity = { ...await verifyV11Binding(lock, spec, protocolIdentity),
    profileSha256: hash(await readFile(resolve(root, ACCEPTANCE_PROFILE_PATH))) };
  if (setId === V12_SET_ID) v7Identity = { ...await verifyV12Binding(lock, spec, protocolIdentity),
    profileSha256: hash(await readFile(resolve(root, ACCEPTANCE_PROFILE_PATH))) };
  if (setId === V13_SET_ID) v7Identity = { ...await verifyV13Binding(lock, spec, protocolIdentity),
    profileSha256: hash(await readFile(resolve(root, ACCEPTANCE_PROFILE_PATH))) };
  const labels = new Set(spec.cases.flatMap(entry => entry.requiredEvidence));
  const goldEvidence = [];
  for (const evidence of baseline.registry.evidence.filter(entry => labels.has(entry.evidenceId))) {
    const document = baseline.manifest.documents.find(entry => entry.documentId === evidence.documentId);
    const content = selectEvidence(await readFile(resolve(root, document.localPath), 'utf8'), evidence);
    goldEvidence.push({ evidenceId: evidence.evidenceId, documentId: document.documentId,
      sourceType: document.sourceType, headingPath: evidence.headingPath, includeDescendants: evidence.includeDescendants,
      canonicalUrl: document.canonicalUrl, sourceRevision: document.sourceRevision, documentContentHash: document.contentHash,
      sectionSha256: hash(content), content });
  }
  const identity = { setId: spec.setId, setSha256: hash(setBytes), freezeSha256: hash(lockBytes),
    provider: profile.provider, model: profile.model, promptVersion: profile.promptVersion,
    promptSha256: hash(HOSTED_SYSTEM), ...protocolIdentity, ...v7Identity, topK: profile.topK,
    inputBudgetMethod: profile.inputBudgetMethod, contextTokens: profile.contextTokens, maxOutputTokens: profile.maxOutputTokens,
    corpusVersion: baseline.manifest.corpusVersion, embeddingConfigId: profileFingerprint(baseline.config),
    embeddingModel: baseline.config.model, embeddingModelDigest: baseline.config.modelDigest,
    datasetId: hash(JSON.stringify({ manifest: baseline.manifest, registry: baseline.registry, preferredTokens: 512 })) };
  return { spec, lock, snapshots, summary, goldEvidence, identity };
}

export function createReviewTemplate(spec, { runLabel = null, captureSha256 = null } = {}) {
  return { setId: spec.setId, runLabel, captureSha256,
    reviewer: { id: null, role: null, reviewedAt: null, relationshipToDevelopment: null, independenceAttestation: null },
    independentAcceptance: false, ownerIndependenceVerification: null, realParticipantCount: 0,
    ...(HTTP_CAPTURE_SETS.has(spec.setId) ? { humanReviewerCount: 0 } : {}),
    decision: 'pending', cases: spec.cases.map(entry => ({ id: entry.id,
      required: entry.required.map(criterion => ({ id: criterion.id, result: 'unreviewed', note: '' })),
      forbidden: entry.forbidden.map(criterion => ({ id: criterion.id, result: 'unreviewed', note: '' })),
      status: 'unreviewed', claimSupport: 'unreviewed', citationProvenance: 'unreviewed', relevance: 'unreviewed',
      grade: 'unreviewed', failureLayer: null, notes: '' })) };
}

export async function reserveAcceptanceRun(label, { rootDirectory = root } = {}) {
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(label ?? '')) throw new Error('Provide a new simple run label.');
  const parent = resolve(rootDirectory, 'evaluation/results');
  await mkdir(parent, { recursive: true });
  const directory = resolve(parent, `acceptance-${label}`);
  try { await mkdir(directory); }
  catch (error) { if (error.code === 'EEXIST') throw new Error('That acceptance run already exists; choose a new label.'); throw error; }
  return directory;
}

export async function writeNewJson(path, value) {
  const bytes = `${JSON.stringify(value, null, 2)}\n`;
  await writeFile(path, bytes, { flag: 'wx' });
  return hash(bytes);
}

function packet(verified) {
  return { kind: 'frozen-answer-quality-acceptance-evidence-packet', preparedAt: new Date().toISOString(),
    identity: verified.identity, set: verified.spec, freeze: verified.lock,
    fileSnapshots: verified.snapshots, goldEvidence: verified.goldEvidence,
    independentAcceptance: false, realParticipantCount: 0, decision: 'pending',
    ...(HTTP_CAPTURE_SETS.has(verified.identity.setId) ? { humanReviewerCount: 0 } : {}),
    limitations: 'Agent-authored preparation. No inference or semantic grades are implied. Independent human review and real-user testing remain pending.' };
}

export async function prepareAcceptance(setId = 'answer-acceptance-v1') {
  const verified = await verifyAcceptance(setId);
  const directory = await reserveAcceptanceRun(acceptanceSet(setId).preparationLabel);
  await writeNewJson(resolve(directory, 'packet.json'), packet(verified));
  await writeNewJson(resolve(directory, 'review-template.json'), createReviewTemplate(verified.spec));
  return { directory, summary: verified.summary };
}

const SAFE_ERROR_CODES = new Set(['API_KEY_MISSING', 'API_BILLING_BLOCKED', 'API_AUTHENTICATION_FAILED',
  'API_RATE_LIMITED', 'API_MODEL_UNAVAILABLE', 'PROVIDER_FAILED', 'MODEL_IDENTITY_MISMATCH',
  'INPUT_TOO_LARGE', 'OUTPUT_LIMIT', 'TOKEN_BUDGET_MISMATCH', 'INVALID_CONFIG', 'INVALID_RESPONSE',
  'CLIENT_CANCELLED', 'GENERATION_TIMEOUT', 'BUSY']);
export const safeCaptureErrorCode = error => SAFE_ERROR_CODES.has(error?.code) ? error.code : 'CAPTURE_FAILED';

const SAFE_TRANSPORT_CODES = new Set(['HTTP_ERROR', 'INVALID_TRANSPORT', 'INVALID_SSE', 'REQUEST_TIMEOUT',
  'ANSWER_FAILED', 'SERVICES_UNAVAILABLE', 'READINESS_FAILED', 'FROZEN_IDENTITY_CHANGED']);
export const safeAcceptanceTransportCode = error => SAFE_TRANSPORT_CODES.has(error?.code) ? error.code : safeCaptureErrorCode(error);
const captureError = code => Object.assign(new Error(code), { code });

export async function createAcceptanceHttpTransport({ service, inspectSelections = () => [] } = {}) {
  const { createApp } = await import('../server/app.js');
  const app = createApp(service);
  const server = await new Promise((resolveServer, reject) => {
    const listener = app.listen(0, '127.0.0.1', () => resolveServer(listener));
    listener.once('error', reject);
  });
  const url = `http://127.0.0.1:${server.address().port}`;
  return {
    async ready() {
      const response = await fetch(`${url}/api/ready`, { signal: AbortSignal.timeout(90_000) });
      let result;
      try { result = await response.json(); } catch { throw captureError('READINESS_FAILED'); }
      if (response.status !== 200 || result.ready !== true) throw captureError(safeAcceptanceTransportCode(result));
      return { route: '/api/ready', httpStatus: response.status, result };
    },
    async request(question, validators, { onTransport = async () => {} } = {}) {
      const route = '/api/chat', started = performance.now();
      let response, transport, saveAttempted = false;
      try {
        response = await fetch(`${url}${route}`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question }), signal: AbortSignal.timeout(90_000) });
        const rawBody = await response.text();
        transport = { route, httpStatus: response.status, contentType: response.headers.get('content-type'),
          elapsedMs: performance.now() - started, rawBody };
        // The complete sanitized application response is committed before any
        // parsing/validation; a malformed response remains inspectable evidence.
        saveAttempted = true;
        await onTransport(transport);
        const { decodeSyntheticResponse } = await import('./syntheticTasks.js');
        const decoded = await decodeSyntheticResponse('question', new Response(rawBody, {
          status: response.status, headers: { 'content-type': transport.contentType ?? '' },
        }), validators);
        const selections = inspectSelections();
        if (selections.length > 1) throw captureError('INVALID_SSE');
        return { result: decoded.result, events: decoded.events, transport, wrapperElapsedMs: performance.now() - started,
          ...(selections.length ? { selection: structuredClone(selections[0]) } : {}) };
      } catch (error) {
        const code = error.name === 'TimeoutError' ? 'REQUEST_TIMEOUT' : safeAcceptanceTransportCode(error);
        transport ??= { route, httpStatus: response?.status ?? null, contentType: response?.headers.get('content-type') ?? null,
          elapsedMs: performance.now() - started };
        if (!saveAttempted) await onTransport(transport);
        const selections = inspectSelections();
        throw Object.assign(captureError(code), { transport, ...(error.events ? { events: error.events } : {}),
          ...(selections.length === 1 ? { selection: structuredClone(selections[0]) } : {}) });
      }
    },
    async close() {
      await new Promise(resolveClosed => { server.close(resolveClosed); server.closeAllConnections(); });
    },
  };
}

// Only the question reaches transport. Frozen expected statuses, gold and
// criteria remain in the recorder/reviewer path and never enter HTTP input.
// A run stops at its first error unless mayContinue allows that error code.
export async function captureAcceptanceSequence(spec, { transport, validators, resetSelections = () => {},
  onTransport = async () => {}, onObservation = async () => {}, mayContinue } = {}) {
  const cases = []; let stoppedBecause;
  for (const entry of spec.cases) {
    let observation;
    if (stoppedBecause) observation = { id: entry.id, question: entry.question, expected: entry.expected,
      status: 'unexecuted', stoppedBecause };
    else {
      resetSelections();
      const transportPath = `cases/${entry.id}-transport.json`;
      try {
        const response = await transport.request(entry.question, validators, { onTransport: value => onTransport(entry.id, value) });
        observation = { id: entry.id, question: entry.question, expected: entry.expected, status: 'observed',
          ...response, transportPath, serverElapsedMs: response.result.elapsedMs,
          matchesExpectedStatus: response.result.status === entry.expected,
          mechanical: { expectedStatusMatches: response.result.status === entry.expected, schemaValid: true,
            terminalTransportValid: true } };
      } catch (error) {
        const code = safeAcceptanceTransportCode(error), runContinued = mayContinue ? await mayContinue(code) : false;
        if (!runContinued) stoppedBecause = code;
        observation = { id: entry.id, question: entry.question, expected: entry.expected, status: 'error', code, ...(mayContinue ? { runContinued } : {}),
          ...(error.transport ? { transport: error.transport, transportPath } : {}), ...(error.events ? { events: error.events } : {}),
          ...(error.selection ? { selection: error.selection } : {}) };
      }
    }
    await onObservation(observation);
    cases.push(observation);
  }
  return { cases, complete: !stoppedBecause, ...(stoppedBecause ? { stoppedBecause } : {}) };
}

async function captureAcceptanceHttp(label, setId) {
  const verified = await verifyAcceptance(setId);
  if (setId === 'answer-acceptance-v7') await reserveV7Capture(verified.identity, label);
  if (setId === 'answer-acceptance-v8') await reserveV8Capture(verified.identity, label);
  if (setId === 'answer-acceptance-v9') await reserveV9Capture(verified.identity, label);
  if (setId === V10_SET_ID) await reserveV10Capture(verified.identity, label);
  if (setId === V11_SET_ID) await reserveV11Capture(verified.identity, label);
  if (setId === V12_SET_ID) await reserveV12Capture(verified.identity, label);
  if (setId === V13_SET_ID) await reserveV13Capture(verified.identity, label);
  const directory = await reserveAcceptanceRun(label), caseDirectory = resolve(directory, 'cases');
  await mkdir(caseDirectory);
  await writeNewJson(resolve(directory, 'packet.json'), packet(verified));
  const capture = { kind: 'frozen-answer-quality-acceptance-capture', runLabel: label,
    identity: verified.identity, startedAt: new Date().toISOString(), independentAcceptance: false,
    humanReviewerCount: 0, realParticipantCount: 0, decision: 'pending', complete: false, cases: [],
    limitations: 'One sequential HTTP POST SSE pass using fresh application services/cache; no retry, fallback, subset or tuning. Status/schema/transport checks do not grade semantics. HTTP/service timing is not browser latency or p95; API caching and application caching remain separate.' };
  await writeNewJson(resolve(directory, 'started.json'), { ...capture, scheduledCaseIds: verified.spec.cases.map(entry => entry.id) });
  const save = observation => writeNewJson(resolve(caseDirectory, `${observation.id}.json`), observation);
  let transport, selections = [], stage = 'readiness';
  try {
    const { createAnswerService } = await import('../generation/service.js');
    const service = await createAnswerService({ generationConfigPath: ACCEPTANCE_PROFILE_PATH,
      inspectGeneration: async value => { selections.push(structuredClone(value)); } });
    transport = await createAcceptanceHttpTransport({ service, inspectSelections: () => selections });
    const validators = await loadValidators();
    capture.readiness = await transport.ready();
    stage = 'requests';
    Object.assign(capture, await captureAcceptanceSequence(verified.spec, { transport, validators,
      ...(setId === V13_SET_ID ? { mayContinue: code => v13MayContinue(code, () => transport.ready()) } : {}),
      resetSelections: () => { selections = []; }, onObservation: save,
      onTransport: (id, value) => writeNewJson(resolve(caseDirectory, `${id}-transport.json`), value) }));
  } catch (error) {
    capture.stoppedBecause = safeAcceptanceTransportCode(error); capture.failureStage = stage;
    if (!capture.cases.length) {
      for (const entry of verified.spec.cases) {
        const observation = { id: entry.id, question: entry.question, expected: entry.expected,
          status: 'unexecuted', stoppedBecause: capture.stoppedBecause };
        await save(observation); capture.cases.push(observation);
      }
    }
  } finally { await transport?.close(); }
  try {
    const after = await verifyAcceptance(setId);
    if (!isDeepStrictEqual(after.identity, verified.identity)) throw captureError('FROZEN_IDENTITY_CHANGED');
    capture.postCaptureIdentityVerified = true;
  } catch {
    capture.complete = false; capture.postCaptureIdentityVerified = false;
    capture.stoppedBecause ??= 'FROZEN_IDENTITY_CHANGED'; capture.identityCheckFailure = 'FROZEN_IDENTITY_CHANGED';
  }
  capture.finishedAt = new Date().toISOString();
  const captureSha256 = await writeNewJson(resolve(directory, 'capture.json'), capture);
  await writeNewJson(resolve(directory, 'review-template.json'), createReviewTemplate(verified.spec, { runLabel: label, captureSha256 }));
  return { directory, capture, captureSha256 };
}

export async function captureAcceptance(label, setId = 'answer-acceptance-v1') {
  if (HTTP_CAPTURE_SETS.has(setId)) return captureAcceptanceHttp(label, setId);
  const verified = await verifyAcceptance(setId);
  const directory = await reserveAcceptanceRun(label);
  const caseDirectory = resolve(directory, 'cases');
  await mkdir(caseDirectory);
  await writeNewJson(resolve(directory, 'packet.json'), packet(verified));
  const capture = { kind: 'frozen-answer-quality-acceptance-capture', runLabel: label,
    identity: verified.identity, startedAt: new Date().toISOString(), independentAcceptance: false,
    realParticipantCount: 0, decision: 'pending', complete: false, cases: [],
    limitations: 'Capture is not semantic acceptance. Sequential provider/network load is uncontrolled; full service latency is not browser latency or p95. API input caching and application caching are recorded separately.' };
  await writeNewJson(resolve(directory, 'started.json'), { ...capture, scheduledCaseIds: verified.spec.cases.map(entry => entry.id) });
  let stage = 'readiness', draft;
  try {
    const { createAnswerService } = await import('../generation/service.js');
    const service = await createAnswerService({ generationConfigPath: ACCEPTANCE_PROFILE_PATH, inspectGeneration: async value => { draft = structuredClone(value); } });
    await service.ready();
    stage = 'answer';
    for (const entry of verified.spec.cases) {
      draft = undefined;
      let observation;
      try {
        const result = await service.answer(entry.question);
        observation = { id: entry.id, question: entry.question, expected: entry.expected, result,
          ...(draft ? { selection: draft } : {}), matchesExpectedStatus: result.status === entry.expected };
      } catch (error) {
        observation = { id: entry.id, question: entry.question, expected: entry.expected, status: 'error', code: safeCaptureErrorCode(error) };
        capture.stoppedBecause = observation.code;
      }
      await writeNewJson(resolve(caseDirectory, `${entry.id}.json`), observation);
      capture.cases.push(observation);
      if (capture.stoppedBecause) break;
    }
    capture.complete = capture.cases.length === verified.spec.cases.length && !capture.stoppedBecause;
  } catch (error) {
    capture.stoppedBecause = safeCaptureErrorCode(error);
    capture.failureStage = stage;
  }
  try {
    const after = await verifyAcceptance(setId);
    if (after.identity.freezeSha256 !== verified.identity.freezeSha256) throw new Error('Freeze changed during capture.');
  } catch {
    capture.complete = false;
    capture.identityCheckFailure = 'FROZEN_IDENTITY_CHANGED';
    capture.stoppedBecause ??= 'FROZEN_IDENTITY_CHANGED';
  }
  capture.finishedAt = new Date().toISOString();
  const captureSha256 = await writeNewJson(resolve(directory, 'capture.json'), capture);
  await writeNewJson(resolve(directory, 'review-template.json'), createReviewTemplate(verified.spec, { runLabel: label, captureSha256 }));
  return { directory, capture, captureSha256 };
}

export function parseAcceptanceArguments(arguments_) {
  const args = [...arguments_];
  const flagSets = { '--v2': 'answer-acceptance-v2', '--v3': 'answer-acceptance-v3', '--v4': 'answer-acceptance-v4', '--v5': 'answer-acceptance-v5', '--v6': 'answer-acceptance-v6', '--v7': 'answer-acceptance-v7', '--v8': 'answer-acceptance-v8', '--v9': 'answer-acceptance-v9', '--v10': V10_SET_ID, '--v11': V11_SET_ID, '--v12': V12_SET_ID, '--v13': V13_SET_ID };
  const setId = Object.hasOwn(flagSets, args[0]) ? flagSets[args.shift()] : 'answer-acceptance-v1';
  const [command, label, ...extra] = args;
  if (extra.length || !['verify', 'prepare', 'capture'].includes(command) || (command !== 'capture' && label !== undefined) ||
      (command === 'capture' && !/^[a-z0-9][a-z0-9-]{0,63}$/.test(label ?? ''))) {
    throw new Error('Use [--v2|--v3|--v4|--v5|--v6] or --v7 or --v8 or --v9 or --v10 or --v11 or --v12 or --v13 before verify, prepare, or capture <new-label>. Capture invokes the paid hosted provider.');
  }
  return { command, label, setId };
}
