import { loadValidators } from '../../scripts/validateBaseline.js';
import { PROVIDER_VERSION } from './evidence.js';
import { loadRetentionEvidence } from './retentionEvidence.js';

function finding(input) {
  if (input.providerVersion.replace(/^v/, '') !== PROVIDER_VERSION) return {
    status: 'unsupported_version', summary: 'Provider version is outside this review corpus.',
    explanation: `This check covers AWS provider ${PROVIDER_VERSION}. Selected ${input.providerVersion} is not covered; no version-matched finding is returned.`,
    issues: [], missingInformation: ['Documentation and a reviewed check for your selected provider version.'],
  };
  if (['Disabled', 'Suspended'].includes(input.versioningState)) return {
    status: 'unsupported_context', summary: 'This check is limited to versioning-enabled buckets.',
    explanation: `Your supplied state is ${input.versioningState}. This prototype only compares the versioning-enabled case described in the pinned AWS passage. It does not determine whether a lifecycle configuration is valid for the supplied state.`,
    issues: [], missingInformation: ['A review covering your supplied versioning context; do not change the state merely to obtain a result.'],
  };
  const missingInformation = [];
  if (input.requiredNoncurrentDays === null) missingInformation.push('Your required noncurrent age threshold, in days, without retaining newer noncurrent versions by count.');
  if (input.versioningState === 'Unknown') missingInformation.push('The observed bucket versioning state; it is not detected from your configuration.');
  if (input.noncurrentExpirationState === 'unknown') missingInformation.push('Whether the reviewed proposal contains a noncurrent_version_expiration block.');
  if (input.noncurrentExpirationState === 'present') {
    if (input.noncurrentDays === null) missingInformation.push('The proposed noncurrent_days value in the reviewed block.');
    if (input.newerNoncurrentVersions === null) missingInformation.push('Whether newer_noncurrent_versions is configured, and its retained-version count if it is.');
  }
  if (input.requiredNoncurrentDays === null) return {
    status: 'needs_information', summary: 'A project retention requirement is needed.',
    explanation: 'Enter the noncurrent age threshold your project requires. Current-object expiration and a noncurrent threshold are different settings; this check does not infer a project requirement from documentation.', issues: [], missingInformation,
  };
  if (input.noncurrentExpirationState === 'absent') return {
    status: 'requirement_gap', summary: 'The supplied proposal does not establish old-version expiration.',
    explanation: `${input.currentExpirationDays === null ? 'Current-object expiration, if present,' : `The supplied current-object expiration of ${input.currentExpirationDays} days`} does not establish a noncurrent-version expiration rule. You marked the noncurrent block absent in this reviewed proposal. The pinned AWS guidance calls for noncurrent expiration to manage deletion of noncurrent versions in a versioning-enabled bucket.${input.versioningState === 'Unknown' ? ' Bucket state still needs confirmation.' : ''} Other rules or files have not been inspected.`,
    issues: [{ code: 'missing_noncurrent_block', message: `This supplied proposal lacks a noncurrent_version_expiration block for your ${input.requiredNoncurrentDays}-day requirement; expiration.days is not a substitute.`, sourceIds: ['L1', 'L2', 'L3'] }], missingInformation,
  };
  const issues = [];
  if (input.noncurrentExpirationState === 'present' && input.noncurrentDays !== null && input.noncurrentDays !== input.requiredNoncurrentDays) issues.push({ code: 'day_mismatch', message: `Proposed noncurrent_days = ${input.noncurrentDays}; your supplied requirement is an age threshold of ${input.requiredNoncurrentDays} days. This check uses an exact threshold comparison, not a maximum or minimum retention policy.`, sourceIds: ['L2'] });
  if (typeof input.newerNoncurrentVersions === 'number') issues.push({ code: 'retained_newer_versions', message: `Proposed newer_noncurrent_versions = ${input.newerNoncurrentVersions} retains noncurrent versions by count. That qualifier conflicts with the supplied requirement to use the age threshold without retaining newer versions by count. Matching days alone is insufficient.`, sourceIds: ['L2'] });
  if (issues.length) return { status: 'requirement_conflict', summary: 'The supplied retention settings conflict with your requirement.', explanation: `The reviewed noncurrent settings differ from your supplied age-only requirement.${missingInformation.length ? ' Known conflicts remain visible while missing information is unresolved.' : ''} This finding compares supplied fields, not other lifecycle rules or effective deletion behavior.`, issues, missingInformation };
  if (missingInformation.length) return { status: 'needs_information', summary: 'More retention information is needed.', explanation: 'Unknown values remain unknown. The reviewed proposal cannot establish the selected threshold comparison until the listed information is supplied.', issues, missingInformation };
  return {
    status: 'threshold_matches', summary: 'The supplied noncurrent threshold matches your requirement.',
    explanation: `Proposed noncurrent_days = ${input.noncurrentDays} matches your supplied ${input.requiredNoncurrentDays}-day threshold, and you marked newer_noncurrent_versions not configured. The provider defines days an object is noncurrent before S3 can perform the action. This is a setting match, not a promise of deletion on an exact day or proof that the lifecycle rule is enabled and covers the required objects.`, issues, missingInformation,
  };
}

export async function createRetentionReviewService() {
  const validators = await loadValidators();
  return {
    async ready() { await loadRetentionEvidence(validators); return { ready: true, method: 'documented_rule', supportedProviderVersion: PROVIDER_VERSION }; },
    async review(input) {
      const started = performance.now();
      if (!validators.RetentionReviewRequest(input)) { const error = new Error('Provide the retention review fields with positive integer days, explicit block presence, and unknown or explicitly absent retained-version settings.'); error.code = 'INVALID_REVIEW_INPUT'; throw error; }
      const sources = await loadRetentionEvidence(validators); const result = finding(input);
      const report = {
        method: 'documented_rule', ruleId: 'S3_NONCURRENT_EXPIRATION_THRESHOLD', ruleVersion: '1.0.0', ...result,
        input: structuredClone(input), supportedProviderVersion: PROVIDER_VERSION, requirementOrigin: 'user_supplied',
        requirementLabel: input.requiredNoncurrentDays === null ? 'No project age threshold supplied.' : `Use a ${input.requiredNoncurrentDays}-day noncurrent age threshold for the reviewed versions, without retaining newer noncurrent versions by count.`,
        sources: result.status === 'unsupported_version' ? [] : sources,
        limitations: [
          'Versioning state, provider version, settings and project requirement are supplied by you. AWS, Terraform state and project files are not inspected.',
          'Only the supplied block and age/count fields are compared. Rule activation, filters, object coverage, overlapping rules, Object Lock and other deletion constraints are not checked; this is not deployment approval.',
          'The threshold is measured from when a version becomes noncurrent, not from original object creation. It is not an exact deletion-time guarantee or proof that all old versions will be removed.',
        ], elapsedMs: performance.now() - started,
      };
      if (!validators.RetentionReviewReport(report)) throw new Error('Retention report failed its contract');
      return report;
    },
  };
}
