import { createHash } from 'node:crypto';

export const hash = (value) => createHash('sha256').update(value).digest('hex');
export const CHUNK_NAMESPACE = '5a61d818-4a84-4db5-aad9-d3b1ad0f904b';

export function uuidV5(name, namespace = CHUNK_NAMESPACE) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(namespace)) throw new Error('Invalid UUID namespace');
  const bytes = createHash('sha1').update(Buffer.from(namespace.replaceAll('-', ''), 'hex')).update(name, 'utf8').digest().subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function profileFingerprint(config) {
  const ordered = Object.fromEntries(Object.keys(config).sort().map((key) => [key, config[key]]));
  return hash(JSON.stringify(ordered));
}

export function chunkIdentity(documentId, evidenceId, chunkIndex, contentHash) {
  return uuidV5(JSON.stringify([documentId, evidenceId, chunkIndex, contentHash]));
}
