import { loadValidators } from '../../scripts/validateBaseline.js';
import { PROVIDER_VERSION, loadVersioningEvidence } from './evidence.js';

function finding(input) {
  if (input.providerVersion.replace(/^v/, '') !== PROVIDER_VERSION) return {
    status: 'unsupported_version', summary: 'Provider version is outside this review corpus.',
    explanation: `This rule was reviewed against AWS provider ${PROVIDER_VERSION}. Documentation for your selected ${input.providerVersion} version is not indexed, so this review cannot give a version-matched finding.`,
    missingInformation: ['Documentation and a reviewed rule for the selected provider version.'],
  };
  if (input.currentState === 'Unknown') return {
    status: 'needs_information', summary: 'The current bucket versioning state is needed.',
    explanation: 'The documented restriction depends on the current state. Disabled is intended for creating or importing resources corresponding to unversioned buckets; an Enabled or Suspended bucket cannot return to an unversioned state. The proposed setting alone does not establish which case applies.',
    missingInformation: ['The observed current versioning state, or confirmation that this is a new/unversioned bucket being created or imported.'],
  };
  if (input.proposedState === 'Disabled' && ['Enabled', 'Suspended'].includes(input.currentState)) return {
    status: 'restriction_detected', summary: "Don't make this change: the documentation says it will fail.",
    explanation: `Based on your supplied current state (${input.currentState}), changing status to Disabled attempts to return the bucket to an unversioned state. The pinned provider documentation says this update results in errors because the S3 API does not support that transition.`,
    missingInformation: [],
  };
  return {
    status: 'no_restriction_detected', summary: 'The supplied change does not match this one restriction.',
    explanation: 'This check only detects Enabled/Suspended to Disabled changes. Your supplied states do not match that condition. This is not approval of the configuration or a prediction that deployment will succeed. Disabled remains intended for creating or importing resources corresponding to unversioned buckets.',
    missingInformation: [],
  };
}

export async function createVersioningReviewService() {
  const validators = await loadValidators();
  return {
    async ready() {
      await loadVersioningEvidence(validators);
      return { ready: true, method: 'documented_rule', supportedProviderVersion: PROVIDER_VERSION };
    },
    async review(input) {
      const started = performance.now();
      if (!validators.VersioningReviewRequest(input)) {
        const error = new Error('Provide providerVersion, currentState, proposedState, and an optional inputLocation using the review contract.');
        error.code = 'INVALID_REVIEW_INPUT'; throw error;
      }
      const source = await loadVersioningEvidence(validators);
      const result = finding(input);
      const report = {
        method: 'documented_rule', ruleId: 'S3_VERSIONING_NO_RETURN_TO_UNVERSIONED', ruleVersion: '1.0.0',
        ...result, input: structuredClone(input), supportedProviderVersion: PROVIDER_VERSION,
        sources: result.status === 'unsupported_version' ? [] : [source],
        limitations: [
          'Current state and provider version are supplied by you; this review does not inspect AWS or detect your installed provider.',
          'This is one documented versioning check, not a full Terraform review or deployment approval.',
        ], elapsedMs: performance.now() - started,
      };
      if (!validators.VersioningReviewReport(report)) throw new Error('Versioning review report failed its contract');
      return report;
    },
  };
}
