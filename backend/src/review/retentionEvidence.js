import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { root, hash, loadBaseline, validateBaseline, selectEvidence } from '../../scripts/validateBaseline.js';
import { PROVIDER_VERSION } from './evidence.js';

export const RETENTION_HASHES = {
  'terraform-aws-s3-bucket-lifecycle-configuration': 'bda09b2ec840072ef253e1fd13e2ccd2e0f4175fe583a68e9acd5866eb10634b',
  'aws-s3-versioning': '3230e7606d93481c79de0102077f872a5837b4c22cdf957510b638af50176418',
};
const tfId = 'terraform-aws-s3-bucket-lifecycle-configuration';
const revision = '351a07f09bffcde77bddcc35060e3da3e9a591ee';
const identities = {
  [tfId]: { sourceType: 'terraform', sourceVersion: `v${PROVIDER_VERSION}`, sourceRevision: revision, canonicalUrl: `https://registry.terraform.io/providers/hashicorp/aws/${PROVIDER_VERSION}/docs/resources/s3_bucket_lifecycle_configuration` },
  'aws-s3-versioning': { sourceType: 'aws', sourceVersion: '2026-09-30T03:01:35.711544Z', sourceRevision: `sha256:${RETENTION_HASHES['aws-s3-versioning']}`, canonicalUrl: 'https://docs.aws.amazon.com/AmazonS3/latest/userguide/Versioning.html' },
};
const selectors = [
  { evidenceId: 'S3_LIFECYCLE_EXPIRATION', documentId: tfId, headingPath: ['Resource: aws_s3_bucket_lifecycle_configuration', 'Argument Reference', '`expiration` Block'] },
  { evidenceId: 'S3_LIFECYCLE_NONCURRENT', documentId: tfId, headingPath: ['Resource: aws_s3_bucket_lifecycle_configuration', 'Argument Reference', '`noncurrent_version_expiration` Block'] },
  { evidenceId: 'AWS_S3_VERSIONING_LIFECYCLE', documentId: 'aws-s3-versioning', headingPath: ['Retaining multiple versions of objects with S3 Versioning', 'Using S3 Versioning with S3 Lifecycle'] },
];

export function verifyRetentionEvidence(documents, entries, bytesById) {
  for (const [id, expected] of Object.entries(identities)) {
    const document = documents.find((entry) => entry.documentId === id); const bytes = bytesById[id];
    if (!document || !bytes || document.contentHash !== RETENTION_HASHES[id] || hash(bytes) !== RETENTION_HASHES[id] || Object.entries(expected).some(([key, value]) => document[key] !== value)) throw new Error('Retention rule source differs from its reviewed identity');
  }
  return selectors.map((selector, index) => {
    const entry = entries.find((item) => item.evidenceId === selector.evidenceId);
    if (entry?.documentId !== selector.documentId || JSON.stringify(entry.headingPath) !== JSON.stringify(selector.headingPath) || entry.includeDescendants !== false || entry.startText || entry.endText) throw new Error('Retention evidence selector differs from its reviewed identity');
    const document = documents.find((item) => item.documentId === selector.documentId);
    const content = selectEvidence(bytesById[selector.documentId].toString('utf8'), entry);
    const quote = index === 2 ? content.match(/\*\*Important\*\*[\s\S]*?(?=\n\n|$)/)?.[0] : content.trim();
    if (!quote || !content.includes(quote) || (index === 1 && (!quote.includes('noncurrent_days') || !quote.includes('newer_noncurrent_versions'))) || (index === 2 && !quote.includes('must add a noncurrent expiration configuration'))) throw new Error('Retention passage missing');
    return { sourceId: `L${index + 1}`, evidenceId: entry.evidenceId, documentId: document.documentId, sourceType: document.sourceType, sourceVersion: document.sourceVersion, headingPath: [...entry.headingPath], canonicalUrl: document.canonicalUrl, sourceRevision: document.sourceRevision, documentContentHash: hash(bytesById[selector.documentId]), evidenceContentHash: hash(content), content, quote };
  });
}

export async function loadRetentionEvidence(validators) {
  const baseline = await loadBaseline(); await validateBaseline(baseline, validators);
  const bytesById = {};
  for (const id of Object.keys(identities)) {
    const document = baseline.manifest.documents.find((entry) => entry.documentId === id);
    if (!document) throw new Error('Retention source missing');
    bytesById[id] = await readFile(resolve(root, document.localPath));
  }
  return verifyRetentionEvidence(baseline.manifest.documents, baseline.registry.evidence, bytesById);
}
