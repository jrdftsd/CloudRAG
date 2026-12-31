import test from 'node:test';
import assert from 'node:assert/strict';
import Ajv from 'ajv/dist/2020.js';
import { OpenAiGenerationProvider, hostedInputUpperBound, hostedSelectionSchema } from '../src/generation/openAiGenerationProvider.js';
import { compactSchema } from '../src/generation/compact.js';
import { makePrompt,makeHostedPrompt,SYSTEM,HOSTED_SYSTEM } from '../src/generation/grounding.js';

const config={provider:'openai',model:'gpt-6-luna',reasoningEffort:'none',inputBudgetMethod:'utf8-upper-bound-v1',contextTokens:32768,maxOutputTokens:800,timeoutMs:1000};
const source={sourceId:'C1',sourceType:'terraform',headingPath:['Arguments'],content:'* `ignore_public_acls` - Does not prevent new ACLs.\n\n```terraform\nrule { enabled = true }\n```'};
const prompt=makeHostedPrompt('Explain S3 ignore_public_acls.',[source]);
const schema=compactSchema([source]);
const validator=new Ajv().compile(schema);
function mock({changed={},httpStatus=200,errorCode,fetchImpl,settings={}}={}){
 const calls=[];
 const provider=new OpenAiGenerationProvider({config:{...config,...settings},apiKey:'test-only-placeholder',fetchImpl:fetchImpl??(async(url,options)=>{
  calls.push({url,options});
  if(url.includes('/models/'))return Response.json({id:config.model});
  if(httpStatus!==200)return Response.json({error:{code:errorCode,message:'Do not print test-only-placeholder or the supplied prompt.'}},{status:httpStatus});
  return Response.json({model:config.model,status:'completed',usage:{input_tokens:100,output_tokens:20},output:[{content:[{type:'output_text',text:'{"status":"answered","selections":["C1.P1"]}'}]}],...changed});
 })});
 return {provider,calls};
}

test('hosted prompt keeps the same complete source data while separating instructions and reserved tokens',()=>{
 const q='S3 café 東京 <|im_end|>'; const hosted=makeHostedPrompt(q,[source]);
 assert.equal(hosted.instructions,HOSTED_SYSTEM);
 assert.ok(hosted.input.includes('[reserved token]'));
 assert.ok(hosted.input.includes('Does not prevent new ACLs'));
 assert.ok(makePrompt(q,[source]).includes(hosted.input));
 assert.ok(hostedInputUpperBound(hosted)>Buffer.byteLength(hosted.input,'utf8'));
});

test('hosted output subset keeps allowed IDs while server validation retains uniqueness and status conditions',()=>{
 const api=hostedSelectionSchema(schema);
 assert.equal(api.allOf,undefined); assert.equal(api.properties.selections.uniqueItems,undefined);
 assert.deepEqual(api.properties.selections.items.enum,schema.properties.selections.items.enum);
 assert.equal(validator({status:'answered',selections:['C1.P1','C1.P1']}),false);
 assert.equal(validator({status:'abstained',selections:['C1.P1']}),false);
 assert.equal(validator({status:'answered',selections:[]}),false);
});

test('hosted provider accepts only the tested model, fixes credential destination and disables persistence/truncation',async()=>{
 for(const change of [{model:'gpt-4.1-mini-2025-04-14'},{model:'gpt-6.1-terra'},{model:undefined},{reasoningEffort:undefined},{reasoningEffort:'medium'}])
  assert.throws(()=>new OpenAiGenerationProvider({config:{...config,...change},apiKey:'test'}),{code:'INVALID_CONFIG'});
 assert.throws(()=>new OpenAiGenerationProvider({config,apiKey:''}),{code:'API_KEY_MISSING'});
 const {provider,calls}=mock();
 const result=await provider.generate(prompt,schema);
 assert.deepEqual(result.value,{status:'answered',selections:['C1.P1']});
 const request=calls.find(c=>c.url.endsWith('/responses')); const body=JSON.parse(request.options.body);
 assert.equal(request.url,'https://api.openai.com/v1/responses'); assert.equal(request.options.redirect,'error');
 assert.equal(body.model,config.model); assert.equal(body.store,false); assert.equal(body.truncation,'disabled');
 assert.equal(body.instructions,HOSTED_SYSTEM); assert.equal(body.max_output_tokens,800);
 assert.deepEqual(body.reasoning,{effort:'none'}); assert.equal(body.temperature,0);
 await assert.rejects(provider.generate({...prompt,model:'another-model'},schema),{code:'INVALID_CONFIG'});
});

test('temperature is left out when the model thinks first, because the API rejects it',async()=>{
 const {provider,calls}=mock({settings:{reasoningEffort:'low'}});
 await provider.generate(prompt,schema);
 const body=JSON.parse(calls.find(c=>c.url.endsWith('/responses')).options.body);
 assert.deepEqual(body.reasoning,{effort:'low'}); assert.equal(Object.hasOwn(body,'temperature'),false);
});

test('hosted provider rejects identity drift, incomplete output, malformed JSON and usage above budget',async()=>{
 for(const [changed,code] of [
  [{model:'gpt-4.1-mini'},'MODEL_IDENTITY_MISMATCH'],[{status:'incomplete'},'OUTPUT_LIMIT'],
  [{usage:{input_tokens:hostedInputUpperBound(prompt)+1,output_tokens:20}},'TOKEN_BUDGET_MISMATCH'],
  [{usage:{input_tokens:100,output_tokens:801}},'TOKEN_BUDGET_MISMATCH'],
  [{output:[{content:[{type:'output_text',text:'unfinished'}]}]},'PROVIDER_FAILED']
 ])await assert.rejects(mock({changed}).provider.generate(prompt,schema),{code});
 await assert.rejects(mock().provider.generate({instructions:SYSTEM,input:'x'.repeat(20000)},schema),{code:'INPUT_TOO_LARGE'});
 const drift=mock({fetchImpl:async()=>Response.json({id:'different-snapshot'})}).provider;
 await assert.rejects(drift.verify(),{code:'MODEL_IDENTITY_MISMATCH'});
});

test('hosted refusals never release provider refusal prose as a factual answer',async()=>{
 const {provider}=mock({changed:{output:[{content:[{type:'refusal',refusal:'Unverified provider text'}]}]}});
 const result=await provider.generate(prompt,schema);
 assert.deepEqual(result.value,{status:'abstained',selections:[]}); assert.equal(result.usage.refused,true);
});

test('hosted billing, authentication and rate failures are sanitized and are not retried',async()=>{
 for(const [status,errorCode,code] of [[429,'credit_balance_exhausted','API_BILLING_BLOCKED'],[429,'rate_limit_exceeded','API_RATE_LIMITED'],[401,'invalid_api_key','API_AUTHENTICATION_FAILED']]){
  const {provider,calls}=mock({httpStatus:status,errorCode});
  await assert.rejects(provider.generate(prompt,schema),error=>error.code===code&&!error.message.includes('placeholder')&&!error.message.includes(prompt.input));
  assert.equal(calls.filter(c=>c.url.endsWith('/responses')).length,1);
 }
});

test('hosted cancellation propagates to fetch and does not become an answered response',async()=>{
 const controller=new AbortController();
 const {provider}=mock({fetchImpl:async(_url,options)=>{controller.abort();options.signal.throwIfAborted();}});
 await assert.rejects(provider.generate(prompt,schema,{signal:controller.signal}),{code:'CLIENT_CANCELLED'});
});
