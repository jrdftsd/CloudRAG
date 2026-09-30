import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { Tokenizer } from '@huggingface/tokenizers';
import { hash } from './identity.js';

const root = fileURLToPath(new URL('../../../', import.meta.url));
export async function loadTokenCounter() {
  const manifest = JSON.parse(await readFile(resolve(root, 'config/tokenizer.json'), 'utf8'));
  const files = {};
  for (const record of manifest.files) {
    const bytes = await readFile(resolve(root, record.localPath));
    if (hash(bytes) !== record.contentHash) throw new Error(`Tokenizer hash mismatch: ${record.localPath}`);
    files[record.name] = JSON.parse(bytes.toString('utf8'));
  }
  // Disable any serialized truncation/padding; counting must see the full input.
  const tokenizer = new Tokenizer({ ...files['tokenizer.json'], truncation: null, padding: null }, files['tokenizer_config.json']);
  return {
    revision: manifest.revision,
    countTokens: (text) => tokenizer.encode(text, { add_special_tokens: true }).ids.length,
  };
}
