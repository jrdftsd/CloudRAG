import test from 'node:test';
import assert from 'node:assert/strict';
import { providerVersionReason } from '../src/generation/grounding.js';

const documents = [{ sourceType: 'terraform', sourceVersion: 'v6.66.0' }, { sourceType: 'aws', sourceVersion: '2026-09-30' }];
const outside = (question, named) => assert.match(providerVersionReason(question, documents) ?? `accepted: ${question}`, new RegExp(`version ${named.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} is outside .*\\(6\\.66\\.0\\)`));
const accepted = question => assert.equal(providerVersionReason(question, documents), null, question);

test('partial AWS provider versions outside the corpus abstain', () => {
  outside('How do I enable S3 versioning with Terraform AWS provider version 5.0?', '5.0');
  outside('How do I enable S3 versioning with AWS provider 5.0?', '5.0');
  outside('S3 versioning on AWS provider v5', '5');
  outside('Using AWS provider 5, how do I enable S3 versioning?', '5');
  outside('S3 versioning for AWS provider 5.x', '5.x');
  outside('S3 versioning for AWS provider version 6.6', '6.6');
  outside('S3 versioning in version 5.0 of the Terraform AWS provider', '5.0');
  outside('S3 versioning with hashicorp/aws 5.0', '5.0');
  outside('Compare S3 on AWS provider 6.66 and AWS provider 5.0', '5.0');
});

test('partial versions that name the corpus release are accepted', () => {
  for (const version of ['6', 'v6', '6.66', 'v6.66', '6.x', '6.66.x', '6.66.0']) accepted(`S3 versioning using AWS provider version ${version}?`);
  accepted('S3 versioning in version 6 of the AWS provider');
});

test('version constraints are accepted only when the corpus release satisfies them', () => {
  for (const value of ['~> 5.0', '~> 5', '~> 6.65.0', '>= 5.0, < 6.0', '< 6.66', '> 6.66.0', '!= 6.66.0', '= 5.86.0', '>= 7']) outside(`S3 versioning with AWS provider version "${value}"`, value);
  for (const value of ['~> 6.0', '~> 6.66.0', '>= 5.0', '>= 5.0, < 7.0', '<= 6.66', '!= 5.0', '= 6.66.0']) accepted(`S3 versioning with AWS provider version "${value}"`);
  outside('provider aws version = "~> 5.0" for S3', '~> 5.0');
  accepted('S3 versioning with AWS provider 5.0 or later');
  accepted('S3 versioning with AWS provider 5.0+');
  outside('S3 versioning with AWS provider 5.0 or earlier', '5.0 or earlier');
  outside('S3 versioning with AWS provider 7.0 or newer', '7.0 or newer');
});

test('other numbers near AWS provider wording are not provider versions', () => {
  for (const question of [
    'Can the AWS provider 3 times retry an S3 upload?', 'Does the AWS provider 2 bucket example enable S3 versioning?',
    'Terraform 1.12 and the AWS provider for S3', 'Terraform version 1.5 with the AWS provider for S3', 'Version 2 of my S3 module uses the AWS provider',
    'S3 object version 5.0', 'AWS provider S3 snapshot 2026-09-30', 'S3 lifecycle with AWS provider and 30 days expiration',
  ]) accepted(question);
});
