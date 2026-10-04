import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Tokenizer } from '@huggingface/tokenizers';
import { root, hash } from '../../scripts/validateBaseline.js';

export async function loadGenerationCounter() {
  const manifest = JSON.parse(await readFile(resolve(root, 'config/tokenizer.generation.json'), 'utf8'));
  const files = {};
  for (const record of manifest.files) {
    const bytes = await readFile(resolve(root, record.localPath));
    if (hash(bytes) !== record.contentHash) throw new Error(`Generation tokenizer hash mismatch: ${record.localPath}`);
    if (record.name.endsWith('.json')) files[record.name] = JSON.parse(bytes.toString('utf8'));
  }
  const tokenizer = new Tokenizer({ ...files['tokenizer.json'], truncation: null, padding: null }, files['tokenizer_config.json']);
  return { revision: manifest.revision, tokenizer, countTokens: (text) => tokenizer.encode(text, { add_special_tokens: false }).ids.length };
}
