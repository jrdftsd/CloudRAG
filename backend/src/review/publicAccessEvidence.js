import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { root, hash, loadBaseline, validateBaseline, selectEvidence } from '../../scripts/validateBaseline.js';
import { PROVIDER_VERSION } from './evidence.js';

export const FLAGS = ['block_public_acls', 'block_public_policy', 'ignore_public_acls', 'restrict_public_buckets'];
export const PUBLIC_ACCESS_HASH = '5b62bf9fd5a6d80f44d7a1aecaf7d4f8f6cc5ebe5411e98429a7321d4024ec90';
const REVISION = '351a07f09bffcde77bddcc35060e3da3e9a591ee';
const URL = `https://registry.terraform.io/providers/hashicorp/aws/${PROVIDER_VERSION}/docs/resources/s3_bucket_public_access_block`;
const LABELS = ['S3_PUBLIC_ACCESS_CONFIG', 'S3_PUBLIC_ACCESS_EXAMPLE'];

export function verifyPublicAccessEvidence(document, entries, bytes) {
  if (document?.documentId !== 'terraform-aws-s3-bucket-public-access-block' || document.sourceVersion !== `v${PROVIDER_VERSION}` || document.sourceRevision !== REVISION || document.canonicalUrl !== URL || document.contentHash !== PUBLIC_ACCESS_HASH || hash(bytes) !== PUBLIC_ACCESS_HASH) throw new Error('Public-access rule source differs from its reviewed identity');
  const sources = LABELS.map((label, index) => {
    const evidence = entries.find((entry) => entry.evidenceId === label);
    const expectedHeading = index === 0 ? 'Argument Reference' : 'Example Usage';
    if (evidence?.documentId !== document.documentId || JSON.stringify(evidence.headingPath) !== JSON.stringify(['Resource: aws_s3_bucket_public_access_block', expectedHeading]) || evidence.includeDescendants !== false || evidence.startText || evidence.endText) throw new Error('Public-access evidence selector differs from its reviewed identity');
    const content = selectEvidence(bytes.toString('utf8'), evidence);
    const quote = index === 0 ? content.match(/^\* `ignore_public_acls`.*$/m)?.[0] : content.match(/```terraform[\s\S]*?```/)?.[0];
    if (!quote || !content.includes(quote)) throw new Error('Public-access passage missing');
    return { sourceId: `P${index + 1}`, evidenceId: label, documentId: document.documentId, providerVersion: PROVIDER_VERSION, headingPath: [...evidence.headingPath], canonicalUrl: document.canonicalUrl, sourceRevision: document.sourceRevision, documentContentHash: hash(bytes), evidenceContentHash: hash(content), content, quote };
  });
  const quotes = Object.fromEntries(FLAGS.map((flag) => {
    const quote = sources[0].content.split('\n').find((line) => line.startsWith(`* \`${flag}\``));
    if (!quote || !sources[1].content.match(new RegExp(`${flag}\\s*=\\s*true`))) throw new Error(`Public-access flag evidence missing: ${flag}`);
    return [flag, quote];
  }));
  return { sources, quotes };
}

export async function loadPublicAccessEvidence(validators) {
  const baseline = await loadBaseline();
  await validateBaseline(baseline, validators);
  const document = baseline.manifest.documents.find((entry) => entry.documentId === 'terraform-aws-s3-bucket-public-access-block');
  if (!document) throw new Error('Public-access document missing');
  return verifyPublicAccessEvidence(document, baseline.registry.evidence, await readFile(resolve(root, document.localPath)));
}
