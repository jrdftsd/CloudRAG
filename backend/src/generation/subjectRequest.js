// S3 features that people ask about but the indexed documents don't explain.
// Search still returns related passages for them, and the model may quote one as
// if it answered. This is a short list, not a classifier: the model still judges
// every other gap. A feature counts as covered once a retrieved passage names it.
export const SUBJECT_REQUEST_PROTOCOL = 'subject-request-1.0.0';

const FEATURES = [
  ['multipart uploads', /\bmulti-?\s?part\s+uploads?\b/i],
  ['presigned URLs', /\bpre-?\s?signed\s+(?:urls?|links?|requests?|posts?)\b/i],
  ['event notifications', /\bevent\s+notifications?\b/i],
  ['S3 Storage Lens', /\bstorage\s+lens\b/i],
  ['S3 access points', /\baccess\s+points?\b(?!\s+in\b)/i],
  ['S3 Batch Operations', /\bbatch\s+operations?\b/i],
  ['S3 Inventory', /\bs3\s+inventory\b/i],
  ['S3 Select', /\bS3\s+Select\b/], // Case matters: "how does S3 select a version" isn't about it.
];
const REQUEST = /(?:^\s*(?:(?:and|so|but|also|then|please)\s+)*(?:is|are|can|could|do|does|did|should|will|would|show|give|explain|describe|tell|compare|write|list)\b)|\b(?:how|what|which|why|where|when)\b/i;
// "Them" means the feature unless the sentence names other things first.
const REFERS_BACK = /^(?:(?!\b(?:objects|files|versions|rules|buckets|markers|policies|acls)\b).)*\b(?:ones|them|these|those|they)\b/i;
// The feature only describes the situation, or was ruled out.
const BACKGROUND = /(?:\b(?:that|which|with|using|receiving|where|when|while|because|since|if|after|before|not|no|without|skip|except|exclude|omit|ignore|leave out|rather than|instead of)\b|n['’]t\b)[^,]*$/i;

/** Decline when the request is about a listed feature that no retrieved passage mentions. */
export function missingSubjectReason(question, sources) {
  const text = question.replace(/"[^"\n]*"|“[^”\n]*”|‘[^’\n]*’|(?<![A-Za-z0-9])'[^'\n]*'/g, ' '); // Quoted wording isn't a request.
  const sentences = text.split(/[.;!?\n]+/).filter(sentence => sentence.trim());
  const asks = sentences.map(sentence => REQUEST.test(sentence));
  for (const [name, pattern] of FEATURES) {
    if (sources.some(source => pattern.test(source.content))) continue;
    const requested = sentences.some((sentence, index) => {
      const mention = pattern.exec(sentence);
      if (!mention || BACKGROUND.test(sentence.slice(0, mention.index))) return false;
      return asks[index] || (asks[index + 1] && REFERS_BACK.test(sentences[index + 1]));
    });
    if (requested) return `The retrieved documentation does not cover ${name}.`;
  }
  return null;
}
