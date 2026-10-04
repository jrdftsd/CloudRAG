export class GenerationError extends Error {
  constructor(code, message) { super(message); this.name = 'GenerationError'; this.code = code; }
}

// Ollama NDJSON lines may span multiple network chunks (including UTF-8 bytes).
export async function* readNdjson(body) {
  const reader = body.getReader(); const decoder = new TextDecoder(); let pending = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      pending += done ? decoder.decode() : decoder.decode(value, { stream: true });
      if (pending.length > 100000) throw new GenerationError('INVALID_RESPONSE', 'Oversized Ollama stream frame');
      let newline;
      while ((newline = pending.indexOf('\n')) !== -1) {
        const line = pending.slice(0, newline).trim(); pending = pending.slice(newline + 1);
        if (line) yield JSON.parse(line);
      }
      if (done) { if (pending.trim()) yield JSON.parse(pending); break; }
    }
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
}

export class OllamaGenerationProvider {
  constructor({ config, countTokens, tokenizerRevision, fetchImpl = fetch, baseUrl = 'http://127.0.0.1:11434' }) {
    if (!/^sha256:[0-9a-f]{64}$/.test(config.modelDigest ?? '') || tokenizerRevision !== config.tokenizerRevision || typeof countTokens !== 'function') throw new GenerationError('INVALID_CONFIG', 'Generation model and tokenizer must be pinned');
    if (!Number.isSafeInteger(config.contextTokens) || config.contextTokens < 1024 || !Number.isSafeInteger(config.maxOutputTokens) || config.maxOutputTokens < 1 || config.maxOutputTokens >= config.contextTokens || !Number.isSafeInteger(config.timeoutMs) || config.timeoutMs < 1) throw new GenerationError('INVALID_CONFIG', 'Invalid generation limits');
    this.config = structuredClone(config); this.countTokens = countTokens; this.fetch = fetchImpl; this.baseUrl = baseUrl.replace(/\/$/, '');
  }
  async verify(signal) {
    const response = await this.fetch(`${this.baseUrl}/api/tags`, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10000)]) : AbortSignal.timeout(10000) });
    if (!response.ok) throw new GenerationError('MODEL_UNAVAILABLE', 'Cannot read local model identity');
    const installed = (await response.json()).models?.find((m) => m.name === this.config.model);
    const digest = installed?.digest?.replace(/^sha256:/, '');
    if (`sha256:${digest}` !== this.config.modelDigest) throw new GenerationError('MODEL_DIGEST_MISMATCH', 'Generation model is missing or differs from its pinned digest');
  }
  async generate(prompt, schema, { signal, onProgress = () => {} } = {}) {
    const inputTokens = this.countTokens(prompt);
    if (inputTokens + this.config.maxOutputTokens + 32 > this.config.contextTokens) throw new GenerationError('INPUT_TOO_LARGE', 'Generation prompt exceeds the context budget');
    const timeout = AbortSignal.timeout(this.config.timeoutMs);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
    try {
      await this.verify(combined);
      const response = await this.fetch(`${this.baseUrl}/api/generate`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: combined,
        body: JSON.stringify({ model: this.config.model, prompt, raw: true, format: schema, stream: true, keep_alive: '5m', options: { num_ctx: this.config.contextTokens, num_predict: this.config.maxOutputTokens, temperature: 0, seed: 42 } }),
      });
      if (!response.ok || !response.body) throw new GenerationError('PROVIDER_FAILED', `Generation HTTP ${response.status}`);
      let text = ''; let completion; let pieces = 0;
      for await (const frame of readNdjson(response.body)) {
        if (frame.error) throw new GenerationError('PROVIDER_FAILED', frame.error);
        if (completion) throw new GenerationError('INVALID_RESPONSE', 'Data after completion');
        if (frame.model !== this.config.model) throw new GenerationError('INVALID_RESPONSE', 'Unexpected generation model');
        if (typeof frame.response !== 'string') throw new GenerationError('INVALID_RESPONSE', 'Missing generation response text');
        text += frame.response;
        if (text.length > 40000) throw new GenerationError('INVALID_RESPONSE', 'Oversized generation response');
        if (++pieces % 20 === 0) await onProgress({ pieces });
        if (frame.done) completion = frame;
      }
      if (!completion) throw new GenerationError('INCOMPLETE_RESPONSE', 'Model stream ended without completion');
      if (completion.done_reason !== 'stop') throw new GenerationError('OUTPUT_LIMIT', 'Generation did not finish within its output budget');
      if (completion.prompt_eval_count !== inputTokens) throw new GenerationError('TOKENIZER_MISMATCH', `Local generation token count ${inputTokens} differs from runtime ${completion.prompt_eval_count}; output rejected`);
      if (!Number.isSafeInteger(completion.eval_count) || completion.eval_count > this.config.maxOutputTokens) throw new GenerationError('INVALID_RESPONSE', 'Invalid output token count');
      await this.verify(combined);
      return { value: JSON.parse(text), usage: { inputTokens, outputTokens: completion.eval_count, durationMs: completion.total_duration / 1e6, loadMs: (completion.load_duration ?? 0) / 1e6, promptEvalMs: (completion.prompt_eval_duration ?? 0) / 1e6, outputEvalMs: (completion.eval_duration ?? 0) / 1e6 } };
    } catch (error) {
      if (signal?.aborted) throw new GenerationError('CLIENT_CANCELLED', 'Generation cancelled');
      if (timeout.aborted) throw new GenerationError('GENERATION_TIMEOUT', 'Generation timed out');
      if (error instanceof GenerationError) throw error;
      throw new GenerationError('PROVIDER_FAILED', `Local generation failed: ${error.message}`);
    }
  }
}
