export function scoreAtK(ranking, relevantEvidence, k) {
  const top = ranking.slice(0, k);
  const retrieved = new Set(top.map((point) => point.payload.evidenceId));
  const relevant = new Set(relevantEvidence);
  const hits = [...relevant].filter((label) => retrieved.has(label)).length;
  return { hit: relevant.size ? Number(hits > 0) : null, recall: relevant.size ? hits / relevant.size : null, duplicateEvidenceCount: top.length - retrieved.size };
}
export function aggregate(rows, ks) {
  const answerable = rows.filter((row) => row.answerable);
  if (!answerable.length) throw new Error('No answerable questions');
  return Object.fromEntries(ks.map((k) => [k, {
    hit: answerable.reduce((sum, row) => sum + scoreAtK(row.ranking, row.relevantEvidence, k).hit, 0) / answerable.length,
    recall: answerable.reduce((sum, row) => sum + scoreAtK(row.ranking, row.relevantEvidence, k).recall, 0) / answerable.length,
    meanDuplicateEvidenceCount: answerable.reduce((sum, row) => sum + scoreAtK(row.ranking, row.relevantEvidence, k).duplicateEvidenceCount, 0) / answerable.length,
  }]));
}
export function latencySummary(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const percentile = (p) => sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)];
  return { samples: sorted.length, medianMs: percentile(0.5), p95Ms: percentile(0.95) };
}
