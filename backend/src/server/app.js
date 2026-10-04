import express from 'express';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const answerErrorMessages = {
  API_KEY_MISSING: 'The server needs an OpenAI API key.',
  API_AUTHENTICATION_FAILED: 'OpenAI authentication failed. Check the server API key.',
  API_BILLING_BLOCKED: 'OpenAI API billing is blocking answers. Check API credits and spending limits.',
  API_RATE_LIMITED: 'OpenAI is temporarily rate limited. Wait briefly before trying again.',
  API_MODEL_UNAVAILABLE: 'The configured OpenAI model is unavailable to this project.',
  MODEL_IDENTITY_MISMATCH: 'The configured model identity could not be verified.',
  GENERATION_TIMEOUT: 'The answer timed out. Please try again.',
  BUSY: 'An answer request is already running. Wait or stop it before asking again.',
};
function publicAnswerError(error, fallbackCode) {
  const known = Object.hasOwn(answerErrorMessages, error.code);
  return { code: known ? error.code : fallbackCode, message: known ? answerErrorMessages[error.code] : 'The answer service is unavailable. Check provider access and the local retrieval services.' };
}

export function createApp(service, { frontendDir, reviewService, publicAccessReviewService, retentionReviewService } = {}) {
  const app = express(); app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.method === 'POST' && req.headers.origin) {
      let origin;
      try { origin = new URL(req.headers.origin); } catch { return res.status(403).json({ error: 'Invalid origin' }); }
      if (origin.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(origin.hostname) || !['3001', '5173'].includes(origin.port)) return res.status(403).json({ error: 'Origin is not the local app' });
    }
    next();
  });
  app.use(express.json({ limit: '16kb' }));
  for (const [path, reviewer, label] of [['versioning', reviewService, 'Versioning'], ['public-access', publicAccessReviewService, 'Public-access'], ['retention', retentionReviewService, 'Retention']]) {
    if (!reviewer) continue;
    app.get(`/api/reviews/${path}/ready`, async (_req, res) => {
      try { res.json(await reviewer.ready()); }
      catch { res.status(503).json({ ready: false, reason: `${label} review requires the verified local source corpus.` }); }
    });
    app.post(`/api/reviews/${path}`, async (req, res) => {
      try { res.json(await reviewer.review(req.body)); }
      catch (error) {
        if (error.code === 'INVALID_REVIEW_INPUT') return res.status(400).json({ error: error.message });
        console.error('REVIEW_UNAVAILABLE', error.message);
        res.status(503).json({ error: 'The review source could not be verified. Run source validation before retrying.' });
      }
    });
  }
  app.get('/api/ready', async (_req, res) => {
    try { const result = await service.ready(); res.status(result.ready ? 200 : 503).json(result); }
    catch (error) {
      const failure = publicAnswerError(error, 'SERVICES_UNAVAILABLE');
      const { provider, model } = service.info ?? {};
      res.status(503).json({ ready: false, ...(provider && model ? { provider, model } : {}), code: failure.code, reason: failure.message });
    }
  });
  app.post('/api/chat', async (req, res) => {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some((k) => k !== 'question') || typeof body.question !== 'string' || !body.question.trim() || body.question.length > 2000) return res.status(400).json({ error: 'Provide only a question string of 1–2000 characters.' });
    const controller = new AbortController();
    const disconnect = () => { if (!res.writableEnded) controller.abort(); };
    req.on('aborted', disconnect); res.on('close', disconnect);
    res.status(200).set({ 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    const emit = async (event, data) => {
      controller.signal.throwIfAborted();
      if (!res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)) await once(res, 'drain', { signal: controller.signal });
    };
    const heartbeat = setInterval(() => { if (!res.destroyed) res.write(': heartbeat\n\n'); }, 15000); heartbeat.unref();
    try { await service.answer(body.question.trim(), { signal: controller.signal, emit }); }
    catch (error) {
      const failure = publicAnswerError(error, 'ANSWER_FAILED');
      if (!controller.signal.aborted && !res.destroyed) await emit('error', failure).catch(() => {});
      if (!controller.signal.aborted) console.error(failure.code);
    } finally {
      clearInterval(heartbeat); req.off('aborted', disconnect); res.off('close', disconnect);
      if (!res.destroyed) res.end();
    }
  });
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Unknown API endpoint' }));
  if (frontendDir && existsSync(resolve(frontendDir, 'index.html'))) {
    app.use(express.static(frontendDir));
    app.get('/', (_req, res) => res.sendFile(resolve(frontendDir, 'index.html')));
  }
  app.use((error, _req, res, _next) => res.status(error.status === 413 ? 413 : 400).json({ error: 'Invalid or oversized JSON request' }));
  return app;
}
