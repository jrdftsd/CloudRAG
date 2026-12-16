// Display only: splits answer prose into bold, inline code and citation tokens.
// All other source wording, including unpaired symbols, is returned unchanged.
const INLINE = /(?<!`)(`+)(?!`)([^\n]*?[^`\n])\1(?!`)|\*\*(?=[^\s*])([^\n]*?[^\s*])\*\*(?!\*)|\[(C\d+)\]/g;

export function answerTokens(text) {
  const tokens = []; let end = 0;
  for (const match of text.matchAll(INLINE)) {
    const [whole, , code, bold, citation] = match;
    if (match.index > end) tokens.push({ type: 'text', value: text.slice(end, match.index) });
    if (code !== undefined) tokens.push({ type: 'code', value: code });
    else if (bold !== undefined) tokens.push({ type: 'bold', children: answerTokens(bold) });
    else tokens.push({ type: 'citation', value: citation });
    end = match.index + whole.length;
  }
  if (end < text.length) tokens.push({ type: 'text', value: text.slice(end) });
  return tokens;
}
