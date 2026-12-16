// Bounded recognition of versions and constraints attached to an explicit AWS
// provider mention. Terraform core versions and other numbers stay unrecognized.
const VERSION = String.raw`v?\d+(?:\.\d+)*(?:\.[x*]){0,2}`;
const OPERATOR = '(?:~>|>=|<=|!=|==?|>|<)';
const REQUEST = String.raw`((?:${OPERATOR}\s*)?${VERSION}(?:\s*,\s*${OPERATOR}\s*${VERSION})*(?:\+|\s+or\s+(?:later|newer|higher|above|earlier|older|lower|below)\b)?)(?!\w|\.\d)`;
const AFTER_PROVIDER = new RegExp(String.raw`\b(?:AWS\s+provider|provider\s+["']?aws["']?|hashicorp/aws["']?)(\s+versions?)?\s*([=:]?)\s*\(?["'\x60]?${REQUEST}`, 'gi');
const BEFORE_PROVIDER = new RegExp(String.raw`\b(?:versions?\s+|(?=v\d))${REQUEST}\s+of\s+(?:the\s+)?(?:(?:Terraform|HashiCorp)\s+)*AWS\s+provider\b`, 'gi');

function requestedVersions(question) {
  const found = [];
  for (const match of question.matchAll(AFTER_PROVIDER)) {
    const [text, versionWord, assignment, request] = match;
    // "AWS provider 5" names a version; "AWS provider 3 times" does not.
    const rest = question.slice(match.index + text.length);
    if (/^\d+$/.test(request) && !versionWord && !assignment && !/^\s*(?:$|[,;:?!)"'`]|\.(?:\s|$)|(?:for|with|and|or|to)\b)/i.test(rest)) continue;
    found.push(request);
  }
  for (const match of question.matchAll(BEFORE_PROVIDER)) found.push(match[1]);
  return [...new Set(found.map(request => request.replace(/^v(?=\d)/i, '').trim()))];
}

const numbers = version => version.replace(/^v/i, '').split('.').filter(part => /^\d+$/.test(part)).map(Number);
function compare(left, right) {
  for (let index = 0; index < Math.max(left.length, right.length); index++) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference) return Math.sign(difference);
  }
  return 0;
}
const startsWith = (version, prefix) => prefix.every((part, index) => version[index] === part);

function satisfies(covered, request) {
  const open = /(\+|\s+or\s+(\w+))$/i.exec(request);
  if (open) {
    const wanted = numbers(request.slice(0, open.index));
    // "6 or earlier" includes every 6.x release.
    return /earlier|older|lower|below/i.test(open[2] ?? '') ? compare(covered.slice(0, wanted.length), wanted) <= 0 : compare(covered, wanted) >= 0;
  }
  return request.split(',').every(part => {
    const [, operator = '=', version] = new RegExp(`^\\s*(${OPERATOR})?\\s*(.+?)\\s*$`).exec(part);
    const wanted = numbers(version), order = compare(covered, wanted);
    switch (operator) {
      case '>=': return order >= 0;
      case '<=': return order <= 0;
      case '>': return order > 0;
      case '<': return order < 0;
      case '!=': return !startsWith(covered, wanted);
      // A one-part "~> 5" is read as the 5.x line, the cautious reading.
      case '~>': return order >= 0 && startsWith(covered, wanted.slice(0, Math.max(1, wanted.length - 1)));
      default: return startsWith(covered, wanted); // "6.66" names any 6.66.x release.
    }
  });
}

export function providerVersionReason(question, documents) {
  const requests = requestedVersions(question);
  if (!requests.length) return null;
  const covered = [...new Set(documents.filter(document => document.sourceType === 'terraform').map(document => document.sourceVersion.replace(/^v/, '')))];
  const missing = requests.filter(request => !covered.some(version => satisfies(numbers(version), request)));
  return missing.length ? `The requested AWS provider version ${missing.join('; ')} is outside the validated corpus coverage (${covered.join(', ') || 'none'}). No version-matched answer can be provided.` : null;
}
