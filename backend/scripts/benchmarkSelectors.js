import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { root, hash } from './validateBaseline.js';
import { saveJson } from '../src/retrieval/runtime.js';
import { createAnswerService } from '../src/generation/service.js';
import { SELECTION_PROTOCOL } from '../src/generation/compact.js';
import { loadGenerationCounter } from '../src/generation/tokenizer.js';

// Observations only. Status/quote validity cannot replace manual source grading.
try {
  const [candidate, label, ...ids] = process.argv.slice(2);
  if (!['1.5b','3b','7b'].includes(candidate) || !/^[a-z0-9-]+$/.test(label ?? '')) throw Error('Use candidate 1.5b/3b/7b, a new run label, and optional case IDs.');
  const generationConfigPath = candidate === '7b' ? 'config/generation.local.json' : `config/generation.selector-${candidate}.json`;
  const config = JSON.parse(await readFile(resolve(root,generationConfigPath),'utf8'));
  const path = resolve(root,`docs/selector-speed-${label}.json`);
  if(await access(path).then(()=>true,e=>{if(e.code==='ENOENT')return false;throw e;})) throw Error('Report already exists; preserve observations with a new label.');
  const sets=[];
  for(const file of ['evaluation/answer-quality-cases.json','evaluation/answer-quality-followup-cases.json','evaluation/source-selection-final-cases.json']) {
    const bytes=await readFile(resolve(root,file)); const spec=JSON.parse(bytes);
    sets.push({file,hash:hash(bytes),spec});
  }
  const all=sets.flatMap(s=>s.spec.cases);
  if(ids.some(id=>!all.some(c=>c.id===id)))throw Error('Unknown case ID.');
  const cases=ids.length?ids.map(id=>all.find(c=>c.id===id)):all;
  const service=await createAnswerService({generationConfigPath}); await service.ready();
  const baseUrl=process.env.OLLAMA_BASE_URL ?? 'http://127.0.0.1:11434';
  const request=async(endpoint,body)=>{
    const r=await fetch(`${baseUrl}${endpoint}`,{...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(30000)});
    if(!r.ok)throw Error(`Ollama ${endpoint} HTTP ${r.status}`); return r.json();
  };
  const counter=await loadGenerationCounter();
  const show=await request('/api/show',{model:config.model,verbose:true});
  const hf=JSON.parse(await readFile(resolve(root,'data/tokenizers/qwen2.5-coder-7b-instruct/tokenizer.json'),'utf8'));
  const vocab={...hf.model.vocab,...Object.fromEntries(hf.added_tokens.map(t=>[t.content,t.id]))};
  if(!show.model_info?.['tokenizer.ggml.tokens']?.length || Object.entries(vocab).some(([t,id])=>show.model_info['tokenizer.ggml.tokens'][id]!==t) || show.model_info['tokenizer.ggml.add_bos_token']!==false || show.model_info['qwen2.context_length']<config.contextTokens || config.tokenizerRevision!==counter.revision)throw Error('Candidate vocabulary/context/tokenizer mismatch.');
  const report={startedAt:new Date().toISOString(),kind:'cold-model-source-selector-development-check',answerProtocol:SELECTION_PROTOCOL,config,generationConfigPath,caseSets:sets.map(({file,hash})=>({file,hash})),vocabularyIdsVerified:Object.keys(vocab).length,ollamaVersion:await request('/api/version'),method:'Unload only the selected generation model before each distinct question, verify it is absent from /api/ps, then run the full service. Loading is included. Application answer cache must miss. Other models/system load uncontrolled. Repeated answers measured separately without unloading. Manual source grading required.',independentAcceptance:false,realParticipantCount:0,cases:[]};
  const raw={...report,cases:[]};
  const flush=async()=>{await saveJson(resolve(root,`evaluation/results/selector-speed-${label}.json`),raw); await saveJson(path,report);};
  for(const entry of cases) {
    console.log(`Starting ${candidate}/${entry.id}`);
    try {
      await request('/api/generate',{model:config.model,keep_alive:0});
      const before=await request('/api/ps');
      if(before.models?.some(m=>m.name===config.model||m.model===config.model))throw Error('Candidate remained loaded; cold-model measurement rejected.');
      const result=await service.answer(entry.question);
      if(result.cache?.hit)throw Error('Distinct benchmark question hit application cache.');
      const after=await request('/api/ps');
      let repeat;
      if(result.status==='answered' && ['Q02-ignore-acls','Q04-retention-count','N08-restrict-public-policy'].includes(entry.id)) {
        const cached=await service.answer(entry.question);
        repeat={elapsedMs:cached.elapsedMs,cache:cached.cache,sameAnswer:cached.answer===result.answer,status:cached.status};
        if(!cached.cache?.hit||!repeat.sameAnswer)throw Error('Validated-answer repeat failed cache equality.');
      }
      raw.cases.push({...entry,result,repeat,runtimeModels:after.models});
      const {status,reason,answer,blocks,elapsedMs,usage,cache,debug}=result;
      report.cases.push({...entry,status,reason,answer,blocks,elapsedMs,usage,cache,debug,repeat,matchesExpectedStatus:status===entry.expected,runtimeModels:after.models?.map(({name,size,size_vram})=>({name,size,size_vram})),sources:result.sources.map(({sourceId,pointId,evidenceId,sourceType,canonicalUrl,sourceRevision,contentHash,headingPath})=>({sourceId,pointId,evidenceId,sourceType,canonicalUrl,sourceRevision,contentHash,headingPath}))});
      console.log(`${candidate}/${entry.id}: ${status}; ${(elapsedMs/1000).toFixed(2)}s; input ${((usage?.promptEvalMs??0)/1000).toFixed(2)}s; load ${((usage?.loadMs??0)/1000).toFixed(2)}s`);
    }catch(error){ const failure={...entry,status:'error',error:{code:error.code??'ERROR',message:error.message},matchesExpectedStatus:false}; report.cases.push(failure);raw.cases.push(failure);console.log(`${candidate}/${entry.id}: ERROR ${failure.error.code}`); }
    await flush();
  }
  report.finishedAt=new Date().toISOString(); raw.finishedAt=report.finishedAt;
  await flush(); console.log(`Captured ${report.cases.length} cases; expected status ${report.cases.filter(c=>c.matchesExpectedStatus).length}/${report.cases.length}. Source grading required.`);
}catch(error){console.error(error.message);process.exitCode=1;}
