import { readFile, access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
import assert from 'node:assert/strict';
import { root, hash, loadBaseline, validateBaseline } from './validateBaseline.js';
import { acceptanceRequiredPaths, acceptanceQuestionHistory, validateAcceptanceSpec,
 acceptanceProtocolIdentity, verifyFrozenFiles, createReviewTemplate, writeNewJson, verifyAcceptance } from '../src/evaluation/acceptance.js';

// Fixed offline create-only v5 commitment. A frozen candidate is never refreshed.
if (process.argv.length !== 2) throw new Error('This fixed v5 freeze command takes no arguments.');
const setId='answer-acceptance-v5',lockPath=resolve(root,'evaluation/answer-acceptance-v5.lock.json');
try { await access(lockPath); throw new Error('The v5 freeze exists. Preserve it; never refresh a frozen candidate.'); }
catch(error) { if(error.code!=='ENOENT')throw error; }
const json=async path=>JSON.parse(await readFile(resolve(root,path)));
const baseline=await loadBaseline();await validateBaseline(baseline);
const spec=await json('evaluation/answer-acceptance-v5.json');
const history=await acceptanceQuestionHistory(setId,baseline);
const summary=validateAcceptanceSpec(spec,{setId,evidenceIds:baseline.registry.evidence.map(entry=>entry.evidenceId),...history});
assert.equal(spec.cases.length,18);assert.equal(spec.cases.filter(entry=>entry.expected==='answered').length,12);
assert.ok(isDeepStrictEqual(await json('evaluation/answer-acceptance-v5-review-template.json'),createReviewTemplate(spec)),'Ledger must be blank.');
const correction=await json('docs/cleanup-observation-correction-checks-2026-10-06.json');
assert.equal(correction.allHistoricalArtifactsPreserved,true);
assert.equal(correction.regression.earlyObservationGateObserved,true);
assert.equal(correction.regression.modelGenerationObserved,false);
const parent='48c98bb4383dc3aeadc916cab6724578180fb4b7';
const git=args=>execFileSync('git',args,{cwd:root,windowsHide:true,maxBuffer:96*1024*1024});
assert.equal(git(['rev-parse','HEAD']).toString().trim(),parent);
const parentPaths=git(['ls-tree','-r','--name-only','-z',parent]).toString().split('\0').filter(Boolean);
const runtimePaths=parentPaths.filter(path=>/^(?:backend\/src\/(?:generation|retrieval|chunking|embeddings|reviews?|server)\/|frontend\/|data\/|config\/)/.test(path));
const batch=execFileSync('git',['cat-file','--batch'],{cwd:root,windowsHide:true,input:runtimePaths.map(path=>parent+':'+path+'\n').join(''),maxBuffer:96*1024*1024});
let offset=0;const runtimeChanges=[];
for(const path of runtimePaths){
 const end=batch.indexOf(10,offset),match=batch.subarray(offset,end).toString().match(/^[a-f0-9]+ blob (\d+)$/);assert.ok(match,path);
 const size=Number(match[1]),before=hash(batch.subarray(end+1,end+1+size)),after=hash(await readFile(resolve(root,path)));
 if(before!==after){assert.equal(path,'backend/src/generation/observationRequest.js','Unexpected runtime drift');runtimeChanges.push({path,beforeSha256:before,afterSha256:after});}
 assert.equal(batch[end+1+size],10);offset=end+2+size;
}
assert.equal(offset,batch.length);assert.equal(runtimeChanges.length,1);
assert.ok(isDeepStrictEqual(runtimeChanges,correction.runtimeChanges),'Runtime must match verified correction.');
const paths=[...new Set([...await acceptanceRequiredPaths(setId,{baseline}),...baseline.manifest.documents.map(document=>document.localPath)])].sort();
const files=await Promise.all(paths.map(async path=>({path,sha256:hash(await readFile(resolve(root,path)))})));
const lock={setId,frozenOn:'2026-10-06',algorithm:'sha256',appCheckpoint:parent,
 purpose:'Pre-evaluation v5 questions, semantic criteria, blank ledger, workflow and one bounded observation-request-1.1.0 correction. Published model/prompt/corpus and all prior results remain; observation policy paths are a separate diagnostic. No inference or human acceptance is implied.',
 runtimeChanges,files};
acceptanceProtocolIdentity(setId);
await verifyFrozenFiles(lock,{setId,requiredPaths:paths});
const freezeSha256=await writeNewJson(lockPath,lock);
const verified=await verifyAcceptance(setId);
console.log(JSON.stringify({setId,summary,frozenFiles:files.length,freezeSha256,appCheckpoint:parent,runtimeChanges,unchangedRuntimeFiles:runtimePaths.length-runtimeChanges.length,identity:verified.identity,goldSections:verified.goldEvidence.length,humanReviewerCount:0,realParticipantCount:0}));
