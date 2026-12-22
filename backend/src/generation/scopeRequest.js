// First check on a question, before any search. It is a short word list, not a
// classifier: passing only means the question may be searched. Later checks and
// the model still decide whether the indexed documents answer it.
export const SCOPE_REQUEST_PROTOCOL = 'scope-request-1.3.0';
// A question the word list doesn't know is searched, and continues only if its best
// passage scores this much. Measured for nomic-embed-text v1.5 with this chunking.
// Some off-topic questions score higher, so the model must still decline those.
export const SCOPE_SCORE_FLOOR = 0.6;

const OTHER_SERVICE = /\b(rds|eks|azure|ec2|dynamodb|cloudfront|lambda|gcp|kubernetes)\b/i;
const OLD_VERSIONS = /\b(?:old|older|previous|prior|earlier|noncurrent|non-current)\s+(?:(?:object|file)\s+)?versions\b/i;
const VERSION_CLEANUP = /\b(?:mov(?:e|es|ed|ing)|transition\w*|archiv\w*|cheaper|delet\w*|remov\w*|expir\w*|clean\w*)\b/i;
const TOPICS = [
  /\b(?:s3|buckets?)\b|aws_s3_|object versions?|noncurrent/i,
  /(?<!\b(?:semantic|api|app|package|schema|database|model)\s)\bversioning\b/i,
  /\bversions?\s+of\s+(?:(?:a|an|the|my|our|each|every|this|that)\s+)?(?:[\w.]+\s+){0,3}(?:files?|objects?)\b/i,
  /\blifecycle\s+(?:rules?|polic(?:y|ies)|configurations?|transitions?|expirations?)\b/i,
  /\bpublic[\s-]access\b|\bdelete markers?\b|\bserver[\s-]side encryption\b/i,
  /\bobjects?\s+expir\w*|\bexpir(?:e|es|ing)\s+(?:\w+\s+){0,2}objects?\b/i,
];

// The documents cover how storage classes survive failures, not their price or speed.
const STORAGE_CLASS = /\bstorage class(?:es)?\b|\bone zone[\s-]ia\b|\bstandard[\s-]ia\b|\bintelligent[\s-]tiering\b|\bglacier (?:instant retrieval|flexible retrieval|deep archive)\b/i;
const FAILURE = /\b(?:availability zones?|azs?|zone (?:failures?|outages?|loss)|data cent(?:er|re)s?|durab\w+|surviv\w+)\b/i;
const PRICE_OR_SPEED = /\b(?:cost\w*|pric\w*|cheap\w*|expensive|fast\w*|slow\w*|speed|latency|how long)\b/i;
const asksStorageClassSafety = question => STORAGE_CLASS.test(question) && FAILURE.test(question) && !PRICE_OR_SPEED.test(question);

/** The question is about moving or removing old versions, whatever it calls them. */
export function describesOldVersionCleanup(question) {
  const text = question.replace(/"[^"\n]*"|“[^”\n]*”/g, ' '); // Quoted wording isn't a request.
  return OLD_VERSIONS.test(text) && VERSION_CLEANUP.test(text);
}

export function scopeReason(question) {
  if (OTHER_SERVICE.test(question)) return 'This local corpus covers S3 documentation; the requested service is outside its scope.';
  if (TOPICS.some(topic => topic.test(question)) || asksStorageClassSafety(question) || describesOldVersionCleanup(question)) return null;
  return 'Please ask about the indexed S3 bucket, versioning, lifecycle, encryption, or public-access documentation.';
}

// S3 passages match these well, because encryption, tags and expiry read alike
// everywhere. Kept apart from OTHER_SERVICE so that scopeReason stays the same.
const UNCOVERED_SERVICE = /\b(?:ebs|efs|fsx|ecs|ecr|fargate|sqs|sns|msk|emr|vpc|aks|gke|gcs|aurora|redshift|athena|kinesis|sagemaker|bedrock|cognito|cloudwatch|cloudformation|eventbridge|elasticache|opensearch|documentdb|lightsail|route\s?53|secrets? manager|parameter store|step functions?|api gateway|google (?:cloud|drive)|bigquery|firestore|snowflake|databricks|postgres\w*|mysql|mariadb|mongodb|redis|dropbox|onedrive|icloud)\b/i;

/** Refusals that no search result can change. Only for questions scopeReason refuses. */
export const isFinalScopeRefusal = question => OTHER_SERVICE.test(question) || UNCOVERED_SERVICE.test(question) || STORAGE_CLASS.test(question);

/** Points are in rank order, best first. */
export const passesSecondLook = points => Number.isFinite(points[0]?.score) && points[0].score >= SCOPE_SCORE_FLOOR;

/** Names such as skip_destroy that could still bring a refused question into scope. */
export const scopeSettings = question => OTHER_SERVICE.test(question) ? [] : (question.match(/[A-Za-z]\w*_\w+/g) ?? []).map(name => name.toLowerCase());

/** Setting and block names defined by the validated Terraform passages. */
export function documentedSettings(chunks) {
  return new Set(chunks.filter(chunk => chunk.sourceType === 'terraform').flatMap(chunk => [
    ...[...chunk.content.matchAll(/^[*+-]\s+`(\w+)`\s*-/gm)].map(match => match[1]),
    ...chunk.headingPath.flatMap(heading => heading.match(/^`(\w+)` Block$/)?.[1] ?? []),
  ]).filter(name => name.includes('_')).map(name => name.toLowerCase()));
}
