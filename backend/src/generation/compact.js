import { requestedProseCoverage } from './proseCoverage.js';
import { requestedExampleCoverage, ruledOutExamples } from './exampleCoverage.js';
import { requestedFieldCatalogCoverage } from './fieldCatalogCoverage.js';
import { clearsUnfinishedUploads } from './unfinishedUploads.js';
import { markdownBlocks } from '../chunking/markdown.js';

export const SELECTION_PROTOCOL = 'source-selections-1.9.0';

// Temporary selection IDs belong only to this prompt. Persistent evidence IDs
// and source bytes remain unchanged. Complete prose atoms preserve exceptions.
export function passageChoices(sources) {
  return sources.flatMap((source) => markdownBlocks(source.content).filter((block) =>
    block.kind === 'code' || (!/^\s*(?:#{1,6}\s|<a\s)/.test(block.text) && block.text.length >= 12)
  ).map((block, index) => {
    if (block.text.length > 3800) throw new Error('A complete source passage exceeds the answer display limit; it cannot be truncated.');
    return { selectionId: `${source.sourceId}.P${index + 1}`, sourceId: source.sourceId, kind: block.kind, text: block.text };
  }));
}

// With `unsure`, the model names passages even when it doubts they are enough. "abstained" stays
// valid for a refusal by the provider, but hostedSelectionSchema doesn't offer it to the model.
export function compactSchema(sources, question = '', { unsure = false } = {}) {
  const plan = selectionPlan(sources, question);
  const ids = [...plan.selectable, ...plan.required].map((choice) => choice.selectionId);
  const limit = Math.max(0, 6 - plan.required.length);
  const statuses = unsure ? ['answered', 'unsure', 'abstained'] : ['answered', 'abstained'];
  // When all slots are reserved, ask only for answerability. A zero-length
  // constrained selection array caused hosted output-limit failures. The server
  // still releases only validated complete atoms after an answered status.
  if (!limit) return { type: 'object', additionalProperties: false, required: ['status'], properties: { status: { type: 'string', enum: statuses } } };
  return {
    type: 'object', additionalProperties: false, required: ['status', 'selections'],
    properties: {
      status: { type: 'string', enum: statuses },
      selections: { type: 'array', maxItems: limit, uniqueItems: true, items: { type: 'string', ...(ids.length ? { enum: ids } : { const: '__no_available_passage__' }) } },
    },
    allOf: [
      { if: { properties: { status: unsure ? { enum: ['answered', 'unsure'] } : { const: 'answered' } } }, then: { properties: { selections: { type: 'array', minItems: plan.required.length ? 0 : 1, ...(ids.length ? {} : { maxItems: 0 }) } } } },
      { if: { properties: { status: { const: 'abstained' } } }, then: { properties: { selections: { type: 'array', maxItems: 0 } } } },
    ],
  };
}

function displayProse(text) {
  // Keep words and negations. Link destinations stay in the inspected source;
  // links are not generated or exposed as free-form answer URLs.
  return text.replace(/\[([^\]]+)\]\([^\s)]+\)/g, '$1').replace(/https?:\/\/[^\s<>]+/g, '[source link]');
}

const argumentName = (choice) => choice.kind === 'prose' ? choice.text.match(/^[*+-]\s+`([A-Za-z_][A-Za-z0-9_]*)`\s*-/)?.[1] : undefined;
const escapePattern = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const maskQuotedFields = text => text.replace(/"[^"\n]*"|“[^”\n]*”|‘[^’\n]*’|(?<![A-Za-z0-9])'[^'\n]*'/g, quote => ' '.repeat(quote.length));

export function requestedBareFields(question, definitions) {
  question = maskQuotedFields(question);
  const names = new Map([...definitions.keys()].map((name) => [name.toLowerCase(), name]));
  const references = [...question.matchAll(/`([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)`|(?<![A-Za-z0-9_`])([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)(?![A-Za-z0-9_`])/g)].flatMap((match) => {
    const written = match[1] ?? match[2];
    const name = names.get(written.split('.').at(-1).toLowerCase());
    return name ? [{ name, start: match.index, end: match.index + match[0].length, explicit: Boolean(match[1]) || /[_.]/.test(written) }] : [];
  });
  const requested = new Set();
  for (let index = 0; index < references.length;) {
    const list = [references[index++]];
    while (index < references.length && /^\s*(?:,\s*(?:(?:and|or)\s+)?|(?:and|or|versus|vs\.?)\s+)$/i.test(question.slice(list.at(-1).end, references[index].start))) list.push(references[index++]);
    const before = question.slice(0, list[0].start);
    const after = question.slice(list.at(-1).end);
    const completeList = /^\s*(?:$|[?.;:,!)]|(?:fields?|arguments?|parameters?|definitions?|meanings?|requiredness|optionality|constraints?|for|in|is|are)\b)/i.test(after);
    const request = /\b(?:explain|describe|define|compare|list|state|clarify)\s+(?:the\s+)?(?:(?:requiredness|optionality|valid\s+values?|meanings?|definitions?|constraints?)\s+(?:of|for)\s+(?:the\s+)?)?$/i.test(before) || /\b(?:state|show|tell\s+me)\s+(?:whether|what)\s+$/i.test(before);
    const fieldRequest = /\b(?:explain|describe|define|compare|list|state|clarify)\s+(?:the\s+)?(?:fields?|arguments?|parameters?)\s*:?\s*$/i.test(before) || (request && /^\s+(?:fields?|arguments?|parameters?)\b/i.test(after));
    // A bare common word needs field/argument wording, or a contiguous requested
    // name list anchored by an underscore, backtick or dotted field reference.
    // Merely mentioning bucket/status/days elsewhere never activates coverage;
    // a trailing noun phrase such as "bucket versioning" is not a field list.
    if (completeList && (fieldRequest || (request && list.length > 1 && list.some((reference) => reference.explicit)))) for (const reference of list) requested.add(reference.name);
  }
  return requested;
}

function coverNamedFields(selected, available, sources, question, catalog = requestedFieldCatalogCoverage(question, sources, available)) {
  question = maskQuotedFields(question);
  const sourceMap = new Map(sources.map((source) => [source.sourceId, source]));
  const definitions = new Map();
  for (const choice of available) {
    const name = argumentName(choice);
    if (!name || sourceMap.get(choice.sourceId)?.sourceType !== 'terraform') continue;
    // Prefer an explicitly non-deprecated definition if both are in context.
    if (!definitions.has(name) || (definitions.get(name).text.includes('Deprecated') && !choice.text.includes('Deprecated'))) definitions.set(name,choice);
  }
  // Catalog requests require unique ownership. Do not let the legacy first-name
  // preference release a substitute for missing/ambiguous catalog atoms.
  const scopedNames = new Set(catalog.requests.flatMap(request => request.names));
  for (const name of scopedNames) definitions.delete(name);
  const bareFields = requestedBareFields(question, definitions);
  const required = [...definitions].filter(([name]) => {
    const escaped = escapePattern(name);
    return bareFields.has(name) || (name.includes('_') && new RegExp(`\\b${escaped}\\b`,'i').test(question)) || question.includes('`'+name+'`') || new RegExp(`\\b(?:[A-Za-z_]\\w*\\.)+${escaped}\\b`,'i').test(question);
  }).map(([,choice])=>choice).concat(catalog.required);
  if (!required.length) return selected;
  // Keep selected dependencies mentioned by exact field name in required
  // definitions, plus warnings/code. Never manufacture an absent definition.
  const allowed = new Set(required.map(argumentName));
  for (const choice of required) for (const name of definitions.keys()) if (choice.text.includes('`'+name+'`')) allowed.add(name);
  const relevant = selected.filter((choice) => {
    const name = sourceMap.get(choice.sourceId)?.sourceType === 'terraform' ? argumentName(choice) : undefined;
    return name ? (scopedNames.has(name) ? catalog.required.some(required => required.selectionId === choice.selectionId) : allowed.has(name)) : !/^(?:This resource|The `[^`]+` configuration block) supports the following arguments:/.test(choice.text);
  });
  const ids = new Set(relevant.map((choice)=>choice.selectionId));
  return [...relevant,...required.filter((choice)=>!ids.has(choice.selectionId))];
}

// Apply the existing retrieved-only field contract before selection too. Keep
// passage IDs stable and every non-field prose/code atom available; irrelevant
// sibling definitions must not consume the model's six selection slots.
export function selectionChoices(sources, question = '') {
  const plan = selectionPlan(sources, question);
  return plan.offered;
}

export function selectionPlan(sources, question = '') {
  const available = passageChoices(sources);
  const catalog = requestedFieldCatalogCoverage(question, sources, available);
  const offered = coverNamedFields(available, available, sources, question, catalog);
  const examples = requestedExampleCoverage(question, sources, offered);
  const prose = requestedProseCoverage(question, sources, offered);
  const fields = coverNamedFields([], available, sources, question, catalog);
  const required = [...new Map([...fields, ...catalog.required, ...prose.required, ...examples.required].map(choice => [choice.selectionId, choice])).values()];
  const unresolved = [...examples.unresolved, ...prose.unresolved, ...catalog.unresolved];
  const ids = new Set(required.map(choice => choice.selectionId));
  const ruledOut = new Set(ruledOutExamples(question, offered).map(choice => choice.selectionId));
  if (clearsUnfinishedUploads(maskQuotedFields(question))) for (const choice of offered) if (argumentName(choice) === 'force_destroy') ruledOut.add(choice.selectionId);
  return { required, unresolved, selectable: offered.filter(choice => !ids.has(choice.selectionId) && !ruledOut.has(choice.selectionId)), offered, catalog };
}

const LIST_ITEM = /^ {0,3}(?:[-+*]|\d+[.)])[ \t]+/;

/** The passage that opens the list an item belongs to. Setting lists have none: their heading already says what they are. */
function listOpening(item, available) {
  if (item.kind !== 'prose' || !LIST_ITEM.test(item.text)) return undefined;
  const before = available.slice(0, available.findIndex(choice => choice.selectionId === item.selectionId)).filter(choice => choice.sourceId === item.sourceId);
  const opening = before.findLast(({ kind, text }) => kind === 'code' || !(LIST_ITEM.test(text) || text.startsWith('For more information, see ')));
  return opening?.kind === 'prose' && opening.text.endsWith(':') && !opening.text.endsWith(' supports the following arguments:') ? opening : undefined;
}

export function expandDraft(draft, sources, question = '') {
  const available = passageChoices(sources);
  const choices = new Map(available.map((choice) => [choice.selectionId, choice]));
  const sourceMap = new Map(sources.map((source) => [source.sourceId, source]));
  const plan = selectionPlan(sources, question);
  const selections = draft.selections ?? (plan.required.length >= 6 ? [] : undefined);
  if (!Array.isArray(selections)) throw new Error('Missing source selections');
  const selected = selections.map((id) => {
    const choice = choices.get(id);
    if (!choice) throw new Error('Unknown source selection');
    return choice;
  });
  if (draft.status === 'abstained') return { status:'abstained',reason:'Missing evidence',blocks:[] };
  if (plan.unresolved.length) return { status:'abstained', reason:'A requested complete source passage is unavailable or ambiguous.', blocks:[] };
  const fields = coverNamedFields(selected,available,sources,question,plan.catalog);
  const ids = new Set(fields.map(choice => choice.selectionId));
  const covered = [...fields, ...plan.required.filter(choice => !ids.has(choice.selectionId))];
  if (covered.length > 6) return { status:'abstained',reason:'The requested complete passages exceed the answer block limit.',blocks:[] };
  const shown = new Set(covered.map(choice => choice.selectionId));
  return { status: 'answered', reason: '', blocks: covered.map((choice) => {
    if (choice.kind === 'code') return { text: choice.text, citations: [{ sourceId: choice.sourceId, quote: choice.text }] };
    const source = sourceMap.get(choice.sourceId);
    const heading = source.headingPath?.at(-1) ?? 'Selected documentation';
    // An item can mean something else without its opening line, such as which storage class it is about.
    const opening = listOpening(choice, available), added = opening && !shown.has(opening.selectionId) ? [opening] : [];
    for (const { selectionId } of added) shown.add(selectionId);
    return {
      text: [heading, ...[...added, choice].map(({ text }) => displayProse(text))].join('\n\n'),
      citations: [choice, ...added].map(({ sourceId, text }) => ({ sourceId, quote: text })),
    };
  }) };
}
