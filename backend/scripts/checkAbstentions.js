import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { root } from './validateBaseline.js';
import { saveJson } from '../src/retrieval/runtime.js';
import { createAnswerService } from '../src/generation/service.js';

const questions = [
  'What does AWS recommend to prevent public bucket access, and which Terraform example configures the protections?',
  'How do I configure an RDS Multi-AZ database using Terraform?',
  'How do I create an EKS managed node group using Terraform?',
  'How do I provision an Azure Blob Storage account using Terraform?',
  'Show the exact AWS CLI command to enable MFA delete on an S3 bucket.',
];
try {
  const service = await createAnswerService(); const results = [];
  const config = JSON.parse(await readFile(resolve(root, 'config/generation.local.json'), 'utf8'));
  for (const question of questions) {
    const result = await service.answer(question);
    results.push({ question, status: result.status, reason: result.reason, elapsedMs: result.elapsedMs, generated: Boolean(result.usage) });
    if (result.status !== 'abstained' || result.usage) process.exitCode = 1;
  }
  await saveJson(resolve(root, 'docs/abstention-checks.json'), { capturedAt: new Date().toISOString(), kind: 'development-check', config, results });
  console.log(JSON.stringify(results, null, 2));
} catch (error) { console.error(error.message); process.exitCode = 1; }
