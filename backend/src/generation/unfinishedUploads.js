// `force_destroy` deletes every object along with the bucket. Its description says
// "deleted from the bucket", so it can look like a way to clear unfinished uploads.
const UNFINISHED = /\b(?:incomplete|unfinished|half(?:way)?|partial\w*|leftovers?|le(?:ft|av\w+)|pieces?|chunks?|parts?|fail\w*|abandon\w*|interrupt\w*|abort\w*|cancel\w*|stuck|stopped|killed|dropp\w*|disconnect\w*|dying|die[sd]?|crash\w*|broken?|cut\s+off|tim(?:es?|ed|ing)\s+out|(?:never|not|n['’]t|nobody|no\s+one)\s+(?:ever\s+)?(?:finish\w*|complet\w*))\b/i;
const NOT_WANTED = String.raw`(?<!\b(?:without|avoid|instead\s+of|rather\s+than|do\s+not|don['’]?t|not\s+want\s+to)\s+(?:\w+\s+){0,3})`;
const REMOVE = String.raw`\b(?:delet|destroy|retir|decommission|remov|empty|empti|drop|wip|clear|purg|nuk|tear|get(?:ting)?\s+rid\s+of)\w*(?:\s+(?:down|out))?`;
const BUCKET = String.raw`(?:(?:the|an?|my|our|your|this|that|these|those|its|whole|entire|old|unused|test|s3|aws|versioned|storage|terraform|non-?\s?empty)\s+){0,5}buckets?\b(?!\s+(?:of|storage|space)\b)`;
const ALL_OBJECTS = String.raw`(?:(?:all|every)\s+(?:of\s+)?(?:(?:the|its|my|our)\s+)?(?:objects?|files?|contents?)\b|everything\s+(?:in|inside)\b)(?!\s+(?:from|of|left)\b[^.;!?\n]*\buploads?\b)`;
// "Delete it" alone may mean the upload; "delete it with everything inside" means the bucket.
const WITH_CONTENTS = String.raw`(?:it|this|that)\s+(?:(?:along|together)\s+)?(?:and|with)\s+(?:everything|all)\b`;
const REMOVES_BUCKET = [
  new RegExp(`${NOT_WANTED}${REMOVE}\\s+(?:${BUCKET}|${ALL_OBJECTS}|${WITH_CONTENTS})`, 'i'),
  /\bbuckets?\s+(?:(?:can(?:not)?|could|will|would|is|are|to|not|never|still|be|being|get|gets|can['’]t|couldn['’]t|won['’]t|isn['’]t)\s+){1,4}(?:deleted|destroyed|removed|emptied)\b/i,
  /\bbuckets?\s+(?:won['’]t|can['’]t|will\s+not|refuses\s+to)\s+(?:delete|destroy|empty)\b|\bbucket\s+(?:deletion|removal)\b/i,
  /\bterraform\s+destroy\b|\bdestroy\s+(?:fails?|failed|errors?)\b|\bforce[\s_-]?destroy\b/i,
];

/** The question is about clearing unfinished uploads, not about removing or emptying the bucket. */
export function clearsUnfinishedUploads(question) {
  if (REMOVES_BUCKET.some(pattern => pattern.test(question))) return false;
  return question.split(/[.;!?\n]+/).some(sentence => /\bupload\w*/i.test(sentence) && UNFINISHED.test(sentence));
}
