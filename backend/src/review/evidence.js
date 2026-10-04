import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { hash, root, loadBaseline, validateBaseline, selectEvidence } from '../../scripts/validateBaseline.js';

export const PROVIDER_VERSION = '6.66.0';
// Bind this interpreted rule to reviewed document bytes, not just a mutable manifest.
export const RULE_DOCUMENT_HASH = 'b9c4739abb99f78ebbaeacb61bfb85ef739cb7f2283d284ae448d4af77f9d091';
const WARNING = 'Updating the value from `Enabled` or `Suspended` to `Disabled` will result in errors as the AWS S3 API does not support returning buckets to an unversioned state.';

export function verifyVersioningEvidence(document, evidence, bytes) {
  if (document?.documentId !== 'terraform-aws-s3-bucket-versioning' || document.sourceVersion !== `v${PROVIDER_VERSION}` || document.contentHash !== RULE_DOCUMENT_HASH || hash(bytes) !== RULE_DOCUMENT_HASH || evidence?.evidenceId !== 'S3_VERSIONING_CONFIG' || evidence.documentId !== document.documentId) throw new Error('Versioning rule source differs from its reviewed identity');
  const content = selectEvidence(bytes.toString('utf8'), evidence);
  const quote = content.match(/~> \*\*Note:\*\*[\s\S]*?(?=\n\n|$)/)?.[0];
  if (!quote?.includes(WARNING) || !content.includes(quote)) throw new Error('Versioning restriction passage is missing from registered evidence');
  return {
    sourceId: 'V1', evidenceId: evidence.evidenceId, documentId: document.documentId,
    providerVersion: PROVIDER_VERSION, headingPath: [...evidence.headingPath],
    canonicalUrl: document.canonicalUrl, sourceRevision: document.sourceRevision,
    documentContentHash: hash(bytes), evidenceContentHash: hash(content), content, quote,
  };
}

export async function loadVersioningEvidence(validators) {
  const baseline = await loadBaseline();
  await validateBaseline(baseline, validators); // Recheck all upstream bytes on every review.
  const evidence = baseline.registry.evidence.find((entry) => entry.evidenceId === 'S3_VERSIONING_CONFIG');
  const document = baseline.manifest.documents.find((entry) => entry.documentId === evidence?.documentId);
  if (!document) throw new Error('Versioning evidence document is missing');
  const bytes = await readFile(resolve(root, document.localPath));
  return verifyVersioningEvidence(document, evidence, bytes);
}
