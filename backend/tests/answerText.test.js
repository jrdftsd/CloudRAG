import test from 'node:test';
import assert from 'node:assert/strict';
import { answerTokens } from '../../frontend/src/answerText.js';

const text = value => ({ type: 'text', value });
const code = value => ({ type: 'code', value });
const bold = (...children) => ({ type: 'bold', children });
const citation = value => ({ type: 'citation', value });

test('bold text, code names and citations are recognized in source wording', () => {
  assert.deepEqual(answerTokens('* `bucket` - (Optional, **Deprecated**) Name. [C1] [C12]'), [
    text('* '), code('bucket'), text(' - (Optional, '), bold(text('Deprecated')), text(') Name. '), citation('C1'), text(' '), citation('C12'),
  ]);
  assert.deepEqual(answerTokens('**Use `acl` now**'), [bold(text('Use '), code('acl'), text(' now'))]);
});

test('symbols inside code stay literal', () => {
  assert.deepEqual(answerTokens('Avoid `**/*` and `[C1]`.'), [text('Avoid '), code('**/*'), text(' and '), code('[C1]'), text('.')]);
  assert.deepEqual(answerTokens('``a`b``'), [code('a`b')]);
});

test('unpaired, spaced and cross-line symbols are left unchanged', () => {
  for (const value of ['a ** b ** c', '2 ** 3', 'an ` alone', '**open', 'one `two\nthree` four', '****', '<b>not markup</b>', 'plain\n\ntext']) assert.deepEqual(answerTokens(value), [text(value)]);
  assert.deepEqual(answerTokens(''), []);
});
