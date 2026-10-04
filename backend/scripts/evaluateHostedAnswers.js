import { readFile,access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { root,hash } from './validateBaseline.js';
import { createAnswerService } from '../src/generation/service.js';
import { saveJson } from '../src/retrieval/runtime.js';

try {
 const [label,...ids]=process.argv.slice(2);
 if(!/^[a-z0-9-]+$/.test(label??''))throw Error('Provide a new run label and optional case IDs.');
 const reportPath=resolve(root,`docs/hosted-answer-results-${label}.json`);
 if(await access(reportPath).then(()=>true,e=>{if(e.code==='ENOENT')return false;throw e;}))throw Error('Existing report cannot be overwritten.');
 const generationConfigPath='config/generation.openai.json';
 const config=JSON.parse(await readFile(resolve(root,generationConfigPath),'utf8'));
 const sets=[];
 for(const path of ['evaluation/answer-quality-cases.json','evaluation/answer-quality-followup-cases.json','evaluation/source-selection-final-cases.json']){
  const bytes=await readFile(resolve(root,path));sets.push({path,hash:hash(bytes),...JSON.parse(bytes)});
 }
 const all=sets.flatMap(s=>s.cases);
 if(ids.some(id=>!all.some(c=>c.id===id)))throw Error('Unknown case ID.');
 const cases=ids.length?ids.map(id=>all.find(c=>c.id===id)):all;
 const service=await createAnswerService({generationConfigPath});await service.ready();
 const report={startedAt:new Date().toISOString(),kind:'hosted-development-regression-capture',config,caseSets:sets.map(({path,hash})=>({path,hash})),realParticipantCount:0,independentAcceptance:false,limitations:'Existing development cases; manual source/completeness grading required. Network/provider cache/load uncontrolled. This is not p95 or independent quality acceptance.',cases:[]};
 const raw={...report,cases:[]};
 for(const entry of cases){
  try {
   const result=await service.answer(entry.question);
   raw.cases.push({...entry,result});
   const {status,reason,blocks,answer,elapsedMs,usage,debug,cache}=result;
   report.cases.push({...entry,status,reason,blocks,answer,elapsedMs,usage,debug,cache,matchesExpectedStatus:status===entry.expected,sources:result.sources.map(({sourceId,evidenceId,pointId,canonicalUrl,sourceRevision,headingPath})=>({sourceId,evidenceId,pointId,canonicalUrl,sourceRevision,headingPath}))});
   console.log(`${entry.id}: ${status}; ${(elapsedMs/1000).toFixed(2)}s`);
  }catch(error){
   const failure={...entry,status:'error',code:error.code??'ERROR'};report.cases.push(failure);raw.cases.push(failure);
   report.stoppedBecause=failure.code;console.error(`Stopped on ${failure.code}; no retry.`);process.exitCode=1;
  }
  await saveJson(resolve(root,`evaluation/results/hosted-answers-${label}.json`),raw);await saveJson(reportPath,report);
  if(report.stoppedBecause)break;
 }
 report.finishedAt=new Date().toISOString();await saveJson(reportPath,report);
 console.log(`Captured ${report.cases.length} observations. Semantic grading still required.`);
}catch(error){console.error(error.code??'HOSTED_CHECK_FAILED');process.exitCode=1;}
