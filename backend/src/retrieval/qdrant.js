export class QdrantError extends Error {
  constructor(message, status) { super(message); this.name = 'QdrantError'; this.status = status; }
}

export class QdrantStore {
  constructor({ url = 'http://127.0.0.1:6333', collection = 'cloudrag-local', fetchImpl = fetch, timeoutMs = 30000 } = {}) {
    if (!/^[a-zA-Z0-9_-]+$/.test(collection)) throw new Error('Invalid collection name');
    this.url = url.replace(/\/$/, ''); this.collection = collection; this.fetch = fetchImpl; this.timeoutMs = timeoutMs;
    this.path = `/collections/${encodeURIComponent(collection)}`;
  }
  async request(path, method = 'GET', body, { signal } = {}) {
    let response;
    try {
      signal?.throwIfAborted();
      const timeout = AbortSignal.timeout(this.timeoutMs);
      response = await this.fetch(this.url + path, { method, headers: { 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}), signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
      const data = await response.json();
      if (!response.ok) throw new QdrantError(`Qdrant HTTP ${response.status}: ${JSON.stringify(data.status)}`, response.status);
      return data.result ?? data;
    } catch (error) {
      if (signal?.aborted) throw signal.reason;
      if (error instanceof QdrantError) throw error;
      throw new QdrantError(`Qdrant request failed: ${error.message}`, response?.status);
    }
  }
  info() { return this.request(this.path); }
  async ensureCollection(profile, canCreate) {
    let info;
    try { info = await this.info(); }
    catch (error) {
      if (error.status !== 404 || !canCreate) throw error;
      await this.request(this.path, 'PUT', { vectors: { size: profile.dimensions, distance: profile.distance } });
      info = await this.info();
    }
    const vectors = info.config?.params?.vectors;
    if (vectors?.size !== profile.dimensions || vectors?.distance !== profile.distance) throw new Error('Collection dimensions/distance mismatch; refusing to reuse it');
    return info;
  }
  async scroll(filter) {
    const points = []; let offset;
    do {
      const page = await this.request(`${this.path}/points/scroll`, 'POST', { limit: 256, with_payload: true, with_vector: false, ...(filter ? { filter } : {}), ...(offset === undefined ? {} : { offset }) });
      points.push(...page.points);
      offset = page.next_page_offset ?? undefined;
    } while (offset !== undefined);
    return points;
  }
  async upsert(points) {
    if (!points.length) return;
    const operation = await this.request(`${this.path}/points?wait=true`, 'PUT', { points });
    if (operation.status !== 'completed') throw new Error('Qdrant upsert did not complete');
  }
  async deleteStale(documentId, ids) {
    if (!ids.length) return;
    const operation = await this.request(`${this.path}/points/delete?wait=true`, 'POST', { filter: { must: [{ key: 'documentId', match: { value: documentId } }, { has_id: ids }] } });
    if (operation.status !== 'completed') throw new Error('Qdrant deletion did not complete');
  }
  async query(vector, embeddingConfigId, limit, { signal } = {}) {
    const result = await this.request(`${this.path}/points/query`, 'POST', { query: vector, limit, with_payload: true, with_vector: false, filter: { must: [{ key: 'embeddingConfigId', match: { value: embeddingConfigId } }] } }, { signal });
    return result.points;
  }
  async queryDocument(vector, embeddingConfigId, documentId, limit, { signal, pointIds, excludedPointIds } = {}) {
    // Trusted answer context supplies a validated corpus identity, never a path.
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(documentId) || !Number.isSafeInteger(limit) || limit < 1 || limit > 3) throw new Error('Invalid bounded document query.');
    const validIds = (ids) => Array.isArray(ids) && ids.length > 0 && new Set(ids).size === ids.length && ids.every((id) => typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id));
    if (pointIds !== undefined && (!validIds(pointIds) || pointIds.length !== limit)) throw new Error('Invalid bounded document point targets.');
    if (excludedPointIds !== undefined && !validIds(excludedPointIds)) throw new Error('Invalid bounded document exclusions.');
    const result = await this.request(`${this.path}/points/query`, 'POST', { query: vector, limit, with_payload: true, with_vector: false, filter: { must: [
      { key: 'embeddingConfigId', match: { value: embeddingConfigId } },
      { key: 'documentId', match: { value: documentId } },
      ...(pointIds === undefined ? [] : [{ has_id: pointIds }]),
    ], ...(excludedPointIds === undefined ? {} : { must_not: [{ has_id: excludedPointIds }] }) } }, { signal });
    return result.points;
  }
}
