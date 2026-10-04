import { createAnswerService } from '../src/generation/service.js';
const controller = new AbortController();
process.on('SIGINT', () => controller.abort());
try {
  const question = process.argv.slice(2).join(' ').trim();
  if (!question || question.length > 2000) throw new Error('Usage: npm run answer -- "How do I enable S3 versioning in Terraform?" (max 2000 characters)');
  const service = await createAnswerService();
  console.log(JSON.stringify(await service.answer(question, { signal: controller.signal }), null, 2));
} catch (error) { console.error(error.code ?? 'ANSWER_FAILED', error.message); process.exitCode = 1; }
