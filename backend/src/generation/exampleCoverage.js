const escapePattern = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const maskQuoted = text => text.replace(/"[^"\n]*"|“[^”\n]*”|‘[^’\n]*’|(?<![A-Za-z0-9])'[^'\n]*'/g, quote => ' '.repeat(quote.length));

// A positive complete-example request must own an explicitly named, retrieved
// Terraform resource. Resolve only a local alias or "this/that resource" to the
// nearest preceding alias. Ambiguous/missing examples never choose a substitute.
export function requestedExampleCoverage(question, sources, choices) {
  const text = maskQuoted(question);
  const resources = [...new Set(sources.filter(source => source.sourceType === 'terraform').map(source => source.headingPath?.[0]?.match(/^Resource:\s*([A-Za-z_]\w*)\s*$/)?.[1]).filter(Boolean))];
  const mentions = resources.flatMap(alias => [...text.matchAll(new RegExp('(?<![A-Za-z0-9_])' + escapePattern(alias) + '(?![A-Za-z0-9_])', 'gi'))].map(match => ({ alias, position: match.index }))).sort((left, right) => left.position - right.position);
  const required = [], unresolved = [];
  for (const match of text.matchAll(/(?:^|[;.!?\n]|\b(?:also|then|and))\s*(?:please\s+)?(?:show|copy|reproduce|give|provide|include|return|add)\s+([^;.!?\n]+)/gi)) {
    const request = match[1];
    const lead = /^(?:(?:me|the|an?|entire|complete|original|registered|source)\s+)*/i.exec(request)[0];
    const body = request.slice(lead.length);
    if (!/\b(?:entire|complete|original|registered|source)\b/i.test(lead)
      || !/^(?:[A-Za-z][A-Za-z0-9'-]*\s+){0,12}(?:example|code|fence|configuration)\b/i.test(body)
      || /\b(?:not|no|without|except|rather than|instead of)\b/i.test(request)) continue;
    const owners = mentions.filter(mention => mention.position >= match.index && mention.position < match.index + match[0].length).map(mention => mention.alias);
    if (!owners.length && /\bfor\s+(?:this|that)\s+(?:same\s+)?(?:terraform\s+)?resource\b/i.test(request)) {
      const previous = mentions.filter(mention => mention.position < match.index).at(-1);
      if (previous) owners.push(previous.alias);
    }
    for (const alias of new Set(owners)) {
      const candidates = sources.filter(source => source.sourceType === 'terraform' && source.headingPath?.[0] === `Resource: ${alias}` && source.headingPath.slice(1).some(heading => /example/i.test(heading)));
      const generic = /^(?:example|code|fence)\b/i.exec(body);
      const genericAllowed = generic && !/^\s+(?:named|called|titled|with)\b/i.test(body.slice(generic[0].length));
      const matching = candidates.filter(source => {
        const title = source.headingPath.at(-1).split(/[^A-Za-z0-9]+/).filter(Boolean).map(escapePattern).join('[^A-Za-z0-9]+');
        return genericAllowed || new RegExp('^' + title + '(?![A-Za-z0-9])', 'i').test(body);
      });
      const ids = new Set(matching.map(source => source.sourceId));
      const examples = [...new Map(choices.filter(choice => ids.has(choice.sourceId) && choice.kind === 'code').map(choice => [choice.text, choice])).values()];
      if (examples.length === 1) required.push(examples[0]);
      else unresolved.push({ resource: alias, reason: examples.length ? 'ambiguous-complete-example' : 'missing-complete-example' });
    }
  }
  return { required: [...new Map(required.map(choice => [choice.selectionId, choice])).values()], unresolved };
}

const RULED_OUT = /(?:\b(?:(?:do not|don['’]?t)\s+(?:\w+\s+)?(?:need|want|include|add|show|give|use)|without|leav(?:e|ing) out|skip(?:ping)?|omit(?:ting)?|exclud(?:e|ing))|(?<!\b(?:have|has|had|got|is|are|was|were|there['’]s)\s+)\bno)\s+((?:(?!\b(?:but|just|only|then)\b)[^,.;:!?\n])*)/gi;

// Each S3 resource in an example is a topic, such as versioning or lifecycle.
function exampleTopics(code) {
  return [...new Set([...code.matchAll(/^resource "aws_s3_bucket_(\w+)"/gm)].map(match => match[1].replace(/_configuration$/, '')))];
}
const mentions = (text, topic) => new RegExp('\\b' + topic.replace(/ing$/, '').split('_').map(escapePattern).join('[\\s_-]+') + '\\w*', 'i').test(text);

/** Examples containing something the user ruled out, when another example covers the rest. */
export function ruledOutExamples(question, choices) {
  const text = maskQuoted(question), exclusions = [...text.matchAll(RULED_OUT)], ruledOut = exclusions.map(match => match[1]).join('\n');
  if (!ruledOut) return [];
  // "We don't use lifecycle rules yet. How do I add them?" asks for them.
  if (/\b(?:them|ones?|it|those|these)\b/i.test(text.slice(exclusions[0].index + exclusions[0][0].length))) return [];
  const wanted = text.replace(RULED_OUT, ' ');
  const examples = choices.filter(choice => choice.kind === 'code').map(choice => ({ choice, topics: exampleTopics(choice.text) }));
  const unwanted = topic => mentions(ruledOut, topic) && !mentions(wanted, topic);
  return examples.filter(({ topics }) => topics.some(unwanted)).filter(({ topics }) => {
    const needed = topics.filter(topic => mentions(wanted, topic));
    return needed.length && examples.some(other => !other.topics.some(unwanted) && needed.every(topic => other.topics.includes(topic)));
  }).map(({ choice }) => choice);
}
