// Checks on what the model chose, after the quotes are verified and before any
// answer text is sent. Accurate quotes can still fail to answer the question.
export const ANSWER_CHECK_PROTOCOL = 'answer-check-1.0.0';

const maskQuoted = text => text.replace(/"[^"\n]*"|“[^”\n]*”|‘[^’\n]*’|(?<![A-Za-z0-9])'[^'\n]*'/g, ' ');
// The question is about a default, or a setting that isn't given.
const UNSET_VALUE = [
  /\b(?:leav(?:e|es|ing)|left)\b(?:\s+[\w`.]+){0,6}?\s+(?:out|blank|empty|unset)\b/i,
  /(?:\b(?:do|does|did|is|are)\s+not|\b(?:do|does|did|is|are)n['’]?t|\bnot|\bwithout|\bnever)\s+(?:set|fill|specif|includ|configur|defin|provid|giv)\w*\b/i,
  /\b(?:omit(?:s|ted|ting)?|unset)\b/i,
  /\bby default\b|\bdefaults?\s+(?:to|values?)\b|\b(?:the|its|their|any|what)\s+defaults?\b(?=\s*(?:$|[?.,;:!)]|(?:for|of|if|when|in|on)\b))/i,
  /\b(?:on or off|off or on|enabled or disabled|true or false)\b/i,
];
const ASKS_FOR_CODE = /\b(?:show|write|copy|reproduce|give\s+(?:me|us))\b|\b(?:example|sample|snippet)s?\b|\bcode\s+(?:for|to|that)\b|\blooks?\s+like\b|\bhow\s+(?:(?:do|can|would|should)\s+(?:i|we|you)|to)\b/i;

/** An example shows values someone chose, not what happens when they are missing. */
export function exampleOnlyReason(question, blocks) {
  const text = maskQuoted(question);
  if (!blocks.length || !blocks.every(block => block.text.trimStart().startsWith('```'))) return null;
  if (ASKS_FOR_CODE.test(text) || !UNSET_VALUE.some(pattern => pattern.test(text))) return null;
  return 'The passages found show an example, but don\'t say what happens when a setting is left out.';
}
