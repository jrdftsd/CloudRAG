export async function ingestDocument({ document, chunks, provider, store }) {
  if (!chunks.length || chunks.some((chunk) => chunk.documentId !== document.documentId || chunk.documentContentHash !== document.contentHash)) throw new Error('Document chunks are empty or have incompatible provenance');
  const vectors = [];
  for (let index = 0; index < chunks.length; index += 8) {
    vectors.push(...(await provider.embedDocuments(chunks.slice(index, index + 8).map((chunk) => chunk.content))).vectors);
  }
  if (vectors.length !== chunks.length || vectors.some((vector) => !Array.isArray(vector) || vector.length !== provider.config.dimensions || !vector.every(Number.isFinite) || !vector.some((value) => value !== 0))) throw new Error('Invalid document embeddings; no points will be mutated');
  const old = await store.scroll({ must: [{ key: 'documentId', match: { value: document.documentId } }] });
  const ids = new Set(chunks.map((chunk) => chunk.pointId));
  if (ids.size !== chunks.length) throw new Error('Duplicate chunk IDs');
  const stale = old.filter((point) => !ids.has(point.id)).map((point) => point.id);
  await store.upsert(chunks.map((chunk, index) => ({ id: chunk.pointId, vector: vectors[index], payload: chunk })));
  // This must not run after any embedding/upsert failure.
  await store.deleteStale(document.documentId, stale);
  return { documentId: document.documentId, upserted: chunks.length, staleDeleted: stale.length };
}
