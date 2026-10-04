import { resolve } from 'node:path';
import { root } from './validateBaseline.js';
import { saveJson } from '../src/retrieval/runtime.js';
import { readSse } from '../../frontend/src/sse.js';

try {
  const endpoint = 'http://127.0.0.1:3001';
  const ready = await (await fetch(`${endpoint}/api/ready`)).json();
  if (!ready.ready) throw new Error('Local application is not ready');
  const response = await fetch(`${endpoint}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: 'How do I create an EKS managed node group using Terraform?' }) });
  const frames = []; for await (const frame of readSse(response.body)) frames.push(frame);
  if (frames.at(-1)?.event !== 'done' || frames.at(-1).data.status !== 'abstained') throw new Error('Unsupported HTTP question did not abstain');
  const controller = new AbortController(); let sawGeneration = false;
  const cancellable = await fetch(`${endpoint}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: 'Explain S3 bucket versioning in detail using Terraform.' }), signal: controller.signal });
  try {
    for await (const frame of readSse(cancellable.body)) {
      if (frame.event === 'error') throw new Error(frame.data.message);
      if (frame.event === 'status' && frame.data.stage === 'generating' && frame.data.pieces >= 20) { sawGeneration = true; controller.abort(); break; }
    }
  } catch (error) { if (!controller.signal.aborted) throw error; }
  if (!sawGeneration) throw new Error('No live generation progress observed before cancellation');
  let recovered = false;
  for (let i = 0; i < 30; i++) {
    const state = await (await fetch(`${endpoint}/api/ready`)).json();
    if (state.ready) { recovered = true; break; }
    await new Promise((r) => setTimeout(r, 250));
  }
  if (!recovered) throw new Error('Server did not recover after cancellation');
  const report = { verifiedAt: new Date().toISOString(), ready, unsupportedQuestionAbstained: true, sawLiveModelProgress: sawGeneration, clientAbortReleasedGenerationAndCollectionLock: recovered };
  await saveJson(resolve(root, 'docs/chat-transport-verification.json'), report);
  console.log('Live POST SSE, unsupported question, Qwen cancellation, and readiness recovery passed.');
} catch (error) { console.error(error.message); process.exitCode = 1; }
