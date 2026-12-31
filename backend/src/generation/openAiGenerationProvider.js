import { GenerationError } from './ollamaGenerationProvider.js';

const endpoint='https://api.openai.com/v1';
// Conservative transport/format allowance, NOT an exact hosted tokenizer count.
// The API's reported usage is authoritative and must fit this bound. The API
// also receives truncation:disabled; the pinned model's native window is larger.
export const hostedInputUpperBound = prompt => 2*Buffer.byteLength(JSON.stringify(prompt),'utf8')+1024;

export function hostedSelectionSchema(schema) {
  const result=structuredClone(schema);
  // OpenAI's supported subset excludes allOf/if/then and uniqueItems. The
  // original stricter schema is still checked server-side before expansion.
  delete result.allOf; if (result.properties.selections) delete result.properties.selections.uniqueItems;
  if (result.properties.status?.enum.includes('unsure')) {
    result.properties.status.enum = ['answered', 'unsure'];
    if (result.properties.selections) result.properties.selections.minItems = schema.allOf[0].then.properties.selections.minItems;
  }
  return result;
}

export class OpenAiGenerationProvider {
  #apiKey;
  constructor({config,apiKey,fetchImpl=fetch}) {
    if(config.provider!=='openai'||config.model!=='gpt-6-luna'||!['none','low'].includes(config.reasoningEffort)||config.inputBudgetMethod!=='utf8-upper-bound-v1')throw new GenerationError('INVALID_CONFIG','OpenAI requires a tested model, reasoning effort and input-budget method.');
    if(!Number.isSafeInteger(config.contextTokens)||config.contextTokens<2048||config.contextTokens>131072||!Number.isSafeInteger(config.maxOutputTokens)||config.maxOutputTokens<1||config.maxOutputTokens>=config.contextTokens||!Number.isSafeInteger(config.timeoutMs)||config.timeoutMs<1)throw new GenerationError('INVALID_CONFIG','Invalid hosted generation limits.');
    if(typeof apiKey!=='string'||!apiKey.trim())throw new GenerationError('API_KEY_MISSING','OPENAI_API_KEY is missing.');
    this.#apiKey=apiKey; this.config=structuredClone(config); this.fetch=fetchImpl;
  }
  async #request(path,body,signal) {
    const response=await this.fetch(`${endpoint}/${path}`,{redirect:'error',signal,headers:{Authorization:`Bearer ${this.#apiKey}`,'Content-Type':'application/json'},...(body?{method:'POST',body:JSON.stringify(body)}:{})});
    if(!response.ok){
      let code; try{code=(await response.json()).error?.code;}catch{}
      const billing=['credit_balance_exhausted','insufficient_quota','project_spend_limit_exceeded','organization_spend_limit_exceeded','organization_usage_limit_exceeded'].includes(code);
      const category=billing?'API_BILLING_BLOCKED':response.status===401?'API_AUTHENTICATION_FAILED':response.status===429?'API_RATE_LIMITED':response.status===403||response.status===404?'API_MODEL_UNAVAILABLE':'PROVIDER_FAILED';
      // Never reflect provider messages: they can contain credentials or input.
      throw new GenerationError(category,`OpenAI request failed (HTTP ${response.status}).`);
    }
    return response.json();
  }
  async verify(signal) {
    try {
      const result=await this.#request(`models/${this.config.model}`,null,signal?AbortSignal.any([signal,AbortSignal.timeout(10000)]):AbortSignal.timeout(10000));
      if(result.id!==this.config.model)throw new GenerationError('MODEL_IDENTITY_MISMATCH','OpenAI model differs from the profile.');
    }catch(error){if(error instanceof GenerationError)throw error;throw new GenerationError(signal?.aborted?'CLIENT_CANCELLED':'PROVIDER_FAILED','OpenAI model verification failed.');}
  }
  async generate(prompt,schema,{signal}={}) {
    if(!prompt||typeof prompt.instructions!=='string'||typeof prompt.input!=='string'||Object.keys(prompt).some(k=>!['instructions','input'].includes(k)))throw new GenerationError('INVALID_CONFIG','Hosted prompt must contain only instructions and serialized input.');
    const bound=hostedInputUpperBound(prompt);
    if(bound+this.config.maxOutputTokens+32>this.config.contextTokens)throw new GenerationError('INPUT_TOO_LARGE','Hosted input exceeds the conservative budget.');
    const timeout=AbortSignal.timeout(this.config.timeoutMs);
    const combined=signal?AbortSignal.any([signal,timeout]):timeout;
    const started=performance.now();
    try {
      await this.verify(combined);
      // The API rejects temperature when the model reasons first.
      const result=await this.#request('responses',{model:this.config.model,...prompt,store:false,stream:false,truncation:'disabled',max_output_tokens:this.config.maxOutputTokens,reasoning:{effort:this.config.reasoningEffort},...(this.config.reasoningEffort==='none'?{temperature:0}:{}),text:{format:{type:'json_schema',name:'cloudrag_selections',strict:true,schema:hostedSelectionSchema(schema)}}},combined);
      if(result.model!==this.config.model)throw new GenerationError('MODEL_IDENTITY_MISMATCH','OpenAI response model differs from the profile.');
      if(result.status!=='completed')throw new GenerationError(result.status==='incomplete'?'OUTPUT_LIMIT':'PROVIDER_FAILED','OpenAI did not complete the structured response.');
      const inputTokens=result.usage?.input_tokens,outputTokens=result.usage?.output_tokens;
      if(!Number.isSafeInteger(inputTokens)||inputTokens<1||inputTokens>bound||!Number.isSafeInteger(outputTokens)||outputTokens<0||outputTokens>this.config.maxOutputTokens)throw new GenerationError('TOKEN_BUDGET_MISMATCH','OpenAI token usage exceeds the validated budget.');
      const content=result.output?.flatMap(o=>o.content??[])??[];
      const refused=content.some(c=>c.type==='refusal');
      const text=content.filter(c=>c.type==='output_text').map(c=>c.text).join('');
      if(text.length>40000)throw new GenerationError('INVALID_RESPONSE','Oversized hosted output.');
      const value=refused?{status:'abstained',selections:[]}:JSON.parse(text);
      await this.verify(combined);
      return {value,usage:{inputTokens,outputTokens,durationMs:performance.now()-started,cachedInputTokens:result.usage.input_tokens_details?.cached_tokens??0,provider:'openai',refused}};
    }catch(error){
      if(signal?.aborted)throw new GenerationError('CLIENT_CANCELLED','Generation cancelled.');
      if(timeout.aborted)throw new GenerationError('GENERATION_TIMEOUT','OpenAI generation timed out.');
      if(error instanceof GenerationError)throw error;
      throw new GenerationError('PROVIDER_FAILED','OpenAI structured generation failed.');
    }
  }
}
