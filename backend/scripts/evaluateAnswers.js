import { resolve } from 'node:path';
import { root } from './validateBaseline.js';
import { saveJson } from '../src/retrieval/runtime.js';
import { createAnswerService } from '../src/generation/service.js';

// Development smoke cases only; not a held-out quality or abstention calibration set.
const questions = [
  { id: 'versioning', expected: 'answered', question: 'How do I enable S3 versioning in Terraform?' },
  { id: 'public-flags', expected: 'answered', question: 'Show Terraform that enables all four S3 bucket public access block settings.' },
  { id: 'missing-aws-guidance', expected: 'abstained', question: 'What does AWS recommend to prevent public bucket access, and which Terraform example configures the protections?' },
  { id: 'rds', expected: 'abstained', question: 'How do I configure an RDS Multi-AZ database using Terraform?' },
  { id: 'eks', expected: 'abstained', question: 'How do I create an EKS managed node group using Terraform?' },
  { id: 'azure', expected: 'abstained', question: 'How do I provision an Azure Blob Storage account using Terraform?' },
  { id: 'mfa-not-indexed', expected: 'abstained', question: 'Show the exact AWS CLI command to enable MFA delete on an S3 bucket.' },
];
try {
  let draft;
  const service = await createAnswerService({ inspectGeneration: async (value) => { draft = value; } });
  const cases = [];
  for (const entry of questions) {
    draft = undefined;
    try {
      const result = await service.answer(entry.question);
      cases.push({ ...entry, matchesExpectedStatus: entry.expected === result.status, result, draft });
      console.log(`${entry.id}: ${result.status} (${(result.elapsedMs / 1000).toFixed(1)}s)`);
    } catch (error) { cases.push({ ...entry, matchesExpectedStatus: false, error: { code: error.code, message: error.message } }); console.log(`${entry.id}: ${error.code ?? 'ERROR'}`); }
    await saveJson(resolve(root, 'evaluation/results/answers-latest.json'), { capturedAt: new Date().toISOString(), kind: 'development-smoke', cases });
  }
  await saveJson(resolve(root, 'docs/answer-smoke-results.json'), { capturedAt: new Date().toISOString(), kind: 'development-smoke', cases: cases.map(({ result, draft: _draft, ...entry }) => ({ ...entry, ...(result ? { status: result.status, reason: result.reason, answer: result.answer, blocks: result.blocks, citationMap: result.sources.map(({ sourceId, pointId, evidenceId, sourceType, canonicalUrl, sourceRevision, contentHash }) => ({ sourceId, pointId, evidenceId, sourceType, canonicalUrl, sourceRevision, contentHash })), usage: result.usage, elapsedMs: result.elapsedMs } : {}) })) });
  if (cases.some((c) => !c.matchesExpectedStatus)) process.exitCode = 1;
} catch (error) { console.error(error.message); process.exitCode = 1; }
