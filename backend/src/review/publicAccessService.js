import { loadValidators } from '../../scripts/validateBaseline.js';
import { PROVIDER_VERSION } from './evidence.js';
import { FLAGS, loadPublicAccessEvidence } from './publicAccessEvidence.js';

const effects = {
  block_public_acls: 'When enabled, S3 blocks public ACLs. Enabling it does not affect existing policies or ACLs.',
  block_public_policy: 'When enabled, S3 rejects PUT Bucket policy calls if the proposed policy allows public access. Enabling it does not affect the existing bucket policy.',
  ignore_public_acls: 'When enabled, S3 ignores public ACLs on the bucket and its objects. This does not remove persisted ACLs or prevent new public ACLs from being set.',
  restrict_public_buckets: 'When enabled on a bucket with a public policy, access is restricted to the bucket owner and AWS services. Public and cross-account access within that policy is blocked, including non-public delegation to specific accounts.',
};

function finding(input) {
  if (input.providerVersion.replace(/^v/, '') !== PROVIDER_VERSION) return {
    status: 'unsupported_version', summary: 'Provider version is outside this review corpus.',
    explanation: `This check was reviewed against AWS provider ${PROVIDER_VERSION}. Documentation for selected ${input.providerVersion} is not covered, so no version-matched finding is returned.`,
    missingInformation: ['Documentation and a reviewed check for your selected provider version.'],
  };
  const unknown = FLAGS.filter((flag) => input.proposedFlags[flag] === null);
  const missingInformation = unknown.map((flag) => `The proposed value of ${flag}; Unknown is not treated as false or as a Terraform default.`);
  if (input.projectRequirement === 'not_specified') return {
    status: 'needs_information', summary: 'A project requirement is needed for comparison.',
    explanation: 'Select the project requirement if your project requires all four flags enabled. The flag documentation explains behavior; it does not establish your project requirement.',
    missingInformation: ['Whether your project requires all four bucket public-access block flags enabled.', ...missingInformation],
  };
  const conflicts = FLAGS.filter((flag) => input.proposedFlags[flag] === false);
  if (conflicts.length) return {
    status: 'requirement_conflict', summary: 'The proposed flags conflict with your project requirement.',
    explanation: `${conflicts.join(', ')} ${conflicts.length === 1 ? 'is' : 'are'} false, while your supplied project requirement calls for all four flags to be true. This is a project-requirement conflict, not an AWS rule that all four must always be enabled.${unknown.length ? ' Other values are unknown; their comparison remains incomplete.' : ''} A false flag alone does not establish that the bucket is public.`,
    missingInformation,
  };
  if (unknown.length) return {
    status: 'needs_information', summary: 'Some proposed flag values are unknown.',
    explanation: 'The supplied true values match your requirement, but the unknown values prevent a complete comparison. Unknown values are not inferred from current AWS settings, omitted Terraform fields, or provider defaults.',
    missingInformation,
  };
  return {
    status: 'requirement_met', summary: 'The supplied flags match your project requirement.',
    explanation: 'All four proposed values are true and match your supplied requirement. This compares these four inputs only; it is not proof of effective bucket access, a security audit, or deployment approval.',
    missingInformation: [],
  };
}

export async function createPublicAccessReviewService() {
  const validators = await loadValidators();
  return {
    async ready() {
      await loadPublicAccessEvidence(validators);
      return { ready: true, method: 'documented_rule', supportedProviderVersion: PROVIDER_VERSION };
    },
    async review(input) {
      const started = performance.now();
      if (!validators.PublicAccessReviewRequest(input)) {
        const error = new Error('Provide providerVersion, projectRequirement, all four proposedFlags as booleans or null, and an optional inputLocation.');
        error.code = 'INVALID_REVIEW_INPUT'; throw error;
      }
      const evidence = await loadPublicAccessEvidence(validators);
      const result = finding(input);
      const covered = result.status !== 'unsupported_version';
      const findings = covered ? FLAGS.map((flag) => ({
        flag, proposedValue: input.proposedFlags[flag],
        comparison: input.projectRequirement === 'not_specified' ? 'not_evaluated' : input.proposedFlags[flag] === null ? 'unknown' : input.proposedFlags[flag] ? 'matches_requirement' : 'conflict',
        effectWhenEnabled: effects[flag], sourceId: 'P1', quote: evidence.quotes[flag],
      })) : [];
      const report = {
        method: 'documented_rule', ruleId: 'S3_PUBLIC_ACCESS_PROJECT_REQUIREMENT', ruleVersion: '1.0.0',
        ...result, input: structuredClone(input), supportedProviderVersion: PROVIDER_VERSION,
        requirementOrigin: 'user_supplied', requirementLabel: input.projectRequirement === 'all_four_enabled' ? 'Keep all four bucket public-access block flags enabled.' : 'No project requirement supplied.',
        findings, sources: covered ? evidence.sources : [],
        limitations: [
          'Provider version, proposed flags and project requirement are supplied by you. AWS, Terraform state and project files are not inspected.',
          'Effective access also depends on account/access-point settings, policies, ACLs and other context not supplied. A false flag alone does not prove public access.',
          'This is one project-requirement comparison for bucket-level flags, not a full security review or deployment approval. The pinned resource documentation excludes S3 directory buckets.',
        ], elapsedMs: performance.now() - started,
      };
      if (!validators.PublicAccessReviewReport(report)) throw new Error('Public-access review report failed its contract');
      return report;
    },
  };
}
