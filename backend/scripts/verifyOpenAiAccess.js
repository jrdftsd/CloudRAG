import { readFile, writeFile, access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { root } from './validateBaseline.js';

const {model}=JSON.parse(await readFile(resolve(root,'config/generation.openai.json'),'utf8'));
const [label,...extra]=process.argv.slice(2);
if(extra.length||(label!==undefined&&!/^[a-z0-9-]+$/.test(label)))throw Error('Provide an optional new report label.');
const reportPath=resolve(root,label?`docs/openai-access-verification-${label}.json`:'docs/openai-access-verification.json');
if(await access(reportPath).then(()=>true,error=>{if(error.code==='ENOENT')return false;throw error;}))throw Error('Existing preflight report cannot be overwritten; provide a new label.');
const report={checkedAt:new Date().toISOString(),model,keyPresent:!!process.env.OPENAI_API_KEY,requests:[],generationVerified:false};
// Never log request headers, key values, provider error messages or response bodies.
try {
 if(!process.env.OPENAI_API_KEY)throw Error('OPENAI_API_KEY is missing.');
 const headers={Authorization:`Bearer ${process.env.OPENAI_API_KEY}`,'Content-Type':'application/json'};
 const call=async(path,body)=>{
  const started=performance.now();
  const response=await fetch(`https://api.openai.com/v1/${path}`,{headers,redirect:'error',signal:AbortSignal.timeout(30000),...(body?{method:'POST',body:JSON.stringify(body)}:{})});
  const result=await response.json();
  report.requests.push({endpoint:path.split('/')[0],httpStatus:response.status,elapsedMs:performance.now()-started,...(!response.ok?{errorCode:/^[a-z0-9_]+$/i.test(result.error?.code??'')?result.error.code:'provider_error'}:{})});
  if(!response.ok)throw Error(`OpenAI preflight HTTP ${response.status}; ${report.requests.at(-1).errorCode}.`);
  return result;
 };
 const identity=await call(`models/${model}`);
 if(identity.id!==model)throw Error('Model snapshot identity differs.');
 report.modelVisible=true;
 const schema={type:'object',additionalProperties:false,required:['status','selections'],properties:{
  status:{type:'string',enum:['answered','abstained']},selections:{type:'array',items:{type:'string'}}
 }};
 const response=await call('responses',{
  model,store:false,stream:false,truncation:'disabled',max_output_tokens:64,reasoning:{effort:'none'},temperature:0,
  input:'Credential/schema preflight only. Return status abstained and an empty selections list. No other text.',
  text:{format:{type:'json_schema',name:'cloudrag_preflight',strict:true,schema}}
 });
 const content=response.output?.flatMap(o=>o.content??[]).filter(c=>c.type==='output_text').map(c=>c.text).join('');
 const value=JSON.parse(content);
 if(response.model!==model||response.status!=='completed'||value.status!=='abstained'||!Array.isArray(value.selections)||value.selections.length)throw Error('Preflight output did not meet the contract.');
 report.generationVerified=true; report.usage=response.usage;
 console.log('OpenAI model access and structured generation verified.');
}catch(error){report.failure=error.message.startsWith('OpenAI preflight')||error.message==='OPENAI_API_KEY is missing.'?error.message:'OpenAI preflight could not complete.';console.error(report.failure);process.exitCode=1;}
await writeFile(reportPath,JSON.stringify(report,null,2)+'\n');
