import { readFile, access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
import assert from 'node:assert/strict';
import { root, hash, loadBaseline, validateBaseline } from './validateBaseline.js';
import { acceptanceRequiredPaths, acceptanceQuestionHistory, validateAcceptanceSpec,
  acceptanceProtocolIdentity, verifyFrozenFiles, createReviewTemplate, writeNewJson, verifyAcceptance } from '../src/evaluation/acceptance.js';

// Fixed offline create-only v6 commitment. Historical locks are never refreshed.
if (process.argv.length !== 2) throw new Error('This fixed v6 freeze command takes no arguments.');
const setId='answer-acceptance-v6', lockPath=resolve(root,'evaluation/answer-acceptance-v6.lock.json');
try { await access(lockPath); throw new Error('The v6 freeze exists. Preserve it; never refresh a frozen candidate.'); }
catch(error) { if(error.code!=='ENOENT') throw error; }
const json=async path=>JSON.parse(await readFile(resolve(root,path)));
const baseline=await loadBaseline(); await validateBaseline(baseline);
const spec=await json('evaluation/answer-acceptance-v6.json');
const history=await acceptanceQuestionHistory(setId,baseline);
const summary=validateAcceptanceSpec(spec,{setId,evidenceIds:baseline.registry.evidence.map(entry=>entry.evidenceId),...history});
assert.equal(spec.cases.length,18); assert.equal(spec.cases.filter(entry=>entry.expected==='answered').length,12);
assert.ok(isDeepStrictEqual(await json('evaluation/answer-acceptance-v6-review-template.json'),createReviewTemplate(spec)),'Ledger must remain blank.');
const correction=await json('docs/requested-document-context-correction-checks-2026-10-08.json');
assert.equal(correction.allHistoricalArtifactsPreserved,true);
assert.equal(correction.regression.fullPasses,2); assert.equal(correction.regression.independentAcceptance,false);
assert.equal(correction.staticReview.concreteDefects,0);
assert.equal(correction.protocol,'document-scoped-context-1.1.0');
const parent='05e3b764b0760d8a1e642aa56a2cd088c2f8074d';
const git=args=>execFileSync('git',args,{cwd:root,windowsHide:true,maxBuffer:96*1024*1024});
assert.equal(git(['rev-parse','HEAD']).toString().trim(),parent);
const parentPaths=git(['ls-tree','-r','--name-only','-z',parent]).toString().split('\0').filter(Boolean);
assert.equal(parentPaths.length,309);
const runtimePattern=/^(?:backend\/src\/(?:generation|retrieval|chunking|embeddings|reviews?|server)\/|frontend\/|data\/|config\/)/;
const runtimePaths=parentPaths.filter(path=>runtimePattern.test(path));
const permitted=new Set(['backend/src/generation/answerContext.js','backend/src/generation/compact.js','backend/src/retrieval/qdrant.js']);
const batch=execFileSync('git',['cat-file','--batch'],{cwd:root,windowsHide:true,input:runtimePaths.map(path=>parent+':'+path+'\n').join(''),maxBuffer:96*1024*1024});
let offset=0; const runtimeChanges=[];
for(const path of runtimePaths){
 const end=batch.indexOf(10,offset),match=batch.subarray(offset,end).toString().match(/^[a-f0-9]+ blob (\d+)$/);assert.ok(match,path);
 const size=Number(match[1]),before=hash(batch.subarray(end+1,end+1+size)),after=hash(await readFile(resolve(root,path)));
 if(before!==after){assert.ok(permitted.has(path),'Unexpected runtime drift: '+path);runtimeChanges.push({path,beforeSha256:before,afterSha256:after});}
 assert.equal(batch[end+1+size],10);offset=end+2+size;
}
assert.equal(offset,batch.length); assert.equal(runtimeChanges.length,3);
assert.ok(isDeepStrictEqual(runtimeChanges,correction.runtimeChanges),'Runtime must match verified correction.');
const runtimeAdditions=[{path:'backend/src/generation/answerContextTargets.js',sha256:hash(await readFile(resolve(root,'backend/src/generation/answerContextTargets.js')))}];
assert.ok(isDeepStrictEqual(runtimeAdditions,correction.runtimeAdditions),'New runtime helper must match verified correction.');
const paths=[...new Set([...await acceptanceRequiredPaths(setId,{baseline}),...baseline.manifest.documents.map(document=>document.localPath)])].sort();
const files=await Promise.all(paths.map(async path=>({path,sha256:hash(await readFile(resolve(root,path)))})));
const lock={setId,frozenOn:'2026-10-08',algorithm:'sha256',appCheckpoint:parent,
 purpose:'Pre-evaluation v6 questions, semantic criteria, blank ledger, workflow and bounded requested-document-context correction. The literal v5 snapshot is separately committed. Hosted model/prompt, corpus, other request protocols and all original results remain unchanged. Known E01/E02 reruns are development evidence only; context/routing diagnostics are separate from source quality and human acceptance.',
 runtimeChanges,runtimeAdditions,files};
acceptanceProtocolIdentity(setId); await verifyFrozenFiles(lock,{setId,requiredPaths:paths});
const freezeSha256=await writeNewJson(lockPath,lock); const verified=await verifyAcceptance(setId);
console.log(JSON.stringify({setId,summary,frozenFiles:files.length,freezeSha256,appCheckpoint:parent,runtimeChanges,runtimeAdditions,unchangedRuntimeFiles:runtimePaths.length-runtimeChanges.length,identity:verified.identity,goldSections:verified.goldEvidence.length,humanReviewerCount:0,realParticipantCount:0}));
