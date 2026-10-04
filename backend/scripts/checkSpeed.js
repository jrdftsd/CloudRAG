import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { root } from './validateBaseline.js';
import { saveJson } from '../src/retrieval/runtime.js';
import { createAnswerService } from '../src/generation/service.js';

const questions = [
  { id: 'versioning', question: 'How do I enable S3 versioning in Terraform?' },
  { id: 'public-flags', question: 'Show Terraform that enables all four S3 bucket public access block settings.' },
  { id: 'kms-fields', question: 'Which fields specify a customer KMS key for default S3 bucket encryption in Terraform?' },
  { id: 'noncurrent-days', question: 'What Terraform field controls how many days noncurrent S3 object versions are kept?' },
  { id: 'cannot-unversion', question: 'Can a versioning-enabled S3 bucket be made unversioned again?' },
  { id: 'private-tags', question: 'Show a Terraform S3 bucket resource with tags.' },
  { id: 'public-acl-behavior', question: 'How does blocking public ACLs differ from ignoring them on an S3 bucket?' },
];
try {
  const config = JSON.parse(await readFile(resolve(root, 'config/generation.local.json'), 'utf8'));
  const service = await createAnswerService(); const results = [];
  for (const item of questions) {
    try {
      const first = await service.answer(item.question);
      const repeat = await service.answer(item.question);
      results.push({ ...item, first, repeat: { status: repeat.status, elapsedMs: repeat.elapsedMs, cache: repeat.cache, sameAnswer: repeat.answer === first.answer } });
      console.log(`${item.id}: ${first.status} ${(first.elapsedMs/1000).toFixed(2)}s; repeat ${(repeat.elapsedMs/1000).toFixed(2)}s; cached=${repeat.cache?.hit ?? false}`);
      if (first.status !== 'answered' || !repeat.cache?.hit || repeat.answer !== first.answer) process.exitCode = 1;
    } catch (error) {
      results.push({ ...item, error: { code: error.code ?? 'ERROR', message: error.message } });
      console.error(`${item.id}: ${error.code ?? 'ERROR'} ${error.message}`); process.exitCode = 1;
    }
    await saveJson(resolve(root, 'evaluation/results/speed-quality-latest.json'), { capturedAt: new Date().toISOString(), config, kind: 'development-review', results });
  }
  await saveJson(resolve(root, 'docs/speed-quality-results.json'), { capturedAt: new Date().toISOString(), config, kind: 'development-review', results: results.map(({first, ...entry})=>({...entry, ...(first ? {first:{status:first.status,reason:first.reason,answer:first.answer,blocks:first.blocks,usage:first.usage,elapsedMs:first.elapsedMs,cache:first.cache,citationMap:first.sources.map(({sourceId,evidenceId,pointId,canonicalUrl})=>({sourceId,evidenceId,pointId,canonicalUrl}))}} : {})})) });
} catch (error) { console.error(error.message); process.exitCode=1; }
