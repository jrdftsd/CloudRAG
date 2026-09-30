export class EmbeddingError extends Error {
  constructor(code, message, status) {
    super(message);
    this.name = 'EmbeddingError';
    this.code = code;
    this.status = status;
  }
}

export class OllamaEmbeddingProvider {
  constructor({ config, countTokens, tokenizerRevision, baseUrl = 'http://localhost:11434', timeoutMs = 60000, fetchImpl = fetch }) {
    if (config.status !== 'ready' || !/^sha256:[0-9a-f]{64}$/.test(config.modelDigest ?? '') || config.truncate !== false) throw new EmbeddingError('CONFIG_NOT_READY', 'Embedding profile must be ready, digest-pinned, and forbid truncation');
    if (!Number.isSafeInteger(config.maxInputTokens) || config.maxInputTokens < 1 || !Number.isSafeInteger(config.dimensions) || config.dimensions < 1) throw new EmbeddingError('INVALID_CONFIG', 'Invalid dimensions or input limit');
    if (tokenizerRevision !== config.tokenizerRevision || typeof countTokens !== 'function') throw new EmbeddingError('TOKENIZER_MISMATCH', 'Token counter must match the pinned profile');
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1) throw new EmbeddingError('INVALID_CONFIG', 'Invalid timeout');
    this.config = structuredClone(config);
    this.countTokens = countTokens;
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.timeoutMs = timeoutMs;
    this.fetch = fetchImpl;
  }

  async request(path, body, signal) {
    const timeout = AbortSignal.timeout(this.timeoutMs);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
    let response;
    try {
      response = await this.fetch(`${this.baseUrl}${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: combined,
      });
      const data = await response.json();
      if (!response.ok) throw new EmbeddingError('EMBEDDING_PROVIDER_FAILED', data.error ?? `Ollama HTTP ${response.status}`, response.status);
      return data;
    } catch (error) {
      if (signal?.aborted) throw new EmbeddingError('CLIENT_CANCELLED', 'Embedding request cancelled');
      if (timeout.aborted) throw new EmbeddingError('EMBEDDING_TIMEOUT', 'Embedding request timed out');
      if (error instanceof EmbeddingError) throw error;
      throw new EmbeddingError('EMBEDDING_PROVIDER_FAILED', `Ollama request failed: ${error.message}`, response?.status);
    }
  }

  async verifyIdentity(signal) {
    const tags = await this.request('/api/tags', undefined, signal);
    const installed = tags.models?.find((entry) => entry.name === this.config.model);
    if (!installed) throw new EmbeddingError('MODEL_NOT_INSTALLED', `Install ${this.config.model} before embedding`);
    if (typeof installed.digest !== 'string') throw new EmbeddingError('MODEL_METADATA_MISMATCH', 'Ollama returned no model digest');
    const digest = installed.digest.startsWith('sha256:') ? installed.digest : `sha256:${installed.digest}`;
    if (digest !== this.config.modelDigest) throw new EmbeddingError('MODEL_DIGEST_MISMATCH', 'Installed model differs from the pinned profile; verify and re-index deliberately');
  }

  async verify(signal) {
    await this.verifyIdentity(signal);
    const show = await this.request('/api/show', { model: this.config.model }, signal);
    const info = show.model_info;
    if (info?.['nomic-bert.embedding_length'] !== this.config.dimensions || !Number.isSafeInteger(info?.['nomic-bert.context_length']) || info['nomic-bert.context_length'] < this.config.maxInputTokens) throw new EmbeddingError('MODEL_METADATA_MISMATCH', 'Installed model dimensions/context differ from the profile');
    if (show.template?.trim() !== '{{ .Prompt }}' || !show.capabilities?.includes('embedding')) throw new EmbeddingError('MODEL_METADATA_MISMATCH', 'Expected an embedding model with an unchanged prompt template');
  }

  async embed(texts, kind, { signal } = {}) {
    if (!Array.isArray(texts) || !texts.length || texts.length > 16 || !['document', 'query'].includes(kind)) throw new EmbeddingError('INVALID_INPUT', 'Provide 1–16 document or query texts');
    const prefix = kind === 'document' ? this.config.documentPrefix : this.config.queryPrefix;
    const input = texts.map((text, index) => {
      if (typeof text !== 'string' || !text.trim()) throw new EmbeddingError('INVALID_INPUT', `Empty or invalid ${kind} input at index ${index}`);
      const value = prefix + text;
      const tokens = this.countTokens(value);
      if (!Number.isSafeInteger(tokens) || tokens < 1) throw new EmbeddingError('TOKENIZER_FAILED', 'Token counter returned an invalid count');
      if (tokens > this.config.maxInputTokens) throw new EmbeddingError('INPUT_TOO_LARGE', `${kind} input ${index}: ${tokens} tokens exceeds ${this.config.maxInputTokens}`);
      return value;
    });
    await this.verify(signal);
    const result = await this.request('/api/embed', { model: this.config.model, input, truncate: false, options: { num_ctx: this.config.maxInputTokens } }, signal);
    // Reject results if a mutable tag changed during inference.
    await this.verifyIdentity(signal);
    if (result.model !== this.config.model || !Array.isArray(result.embeddings) || result.embeddings.length !== input.length) throw new EmbeddingError('INVALID_EMBEDDING_RESPONSE', 'Embedding count/model differs from the request');
    if (result.prompt_eval_count !== input.reduce((sum, text) => sum + this.countTokens(text), 0)) throw new EmbeddingError('TOKENIZER_MISMATCH', 'Ollama processed a different token count; refusing potentially truncated or incompatible embeddings');
    for (const vector of result.embeddings) {
      if (!Array.isArray(vector) || vector.length !== this.config.dimensions || !vector.every((value) => typeof value === 'number' && Number.isFinite(value)) || !vector.some((value) => value !== 0)) throw new EmbeddingError('INVALID_EMBEDDING_RESPONSE', 'Expected finite, nonzero vectors with the configured dimensions');
    }
    return { vectors: result.embeddings, inputTokens: result.prompt_eval_count, totalDurationNs: result.total_duration };
  }

  embedDocuments(texts, options) { return this.embed(texts, 'document', options); }
  async embedQuery(text, options) { return (await this.embed([text], 'query', options)).vectors[0]; }
}
