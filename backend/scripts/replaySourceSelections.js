import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import Ajv from 'ajv/dist/2020.js';
import { root } from './validateBaseline.js';
import { saveJson } from '../src/retrieval/runtime.js';
import { passageChoices, expandDraft, compactSchema, SELECTION_PROTOCOL } from '../src/generation/compact.js';
import { validateGrounding, renderAnswer } from '../src/generation/grounding.js';

// Reconstruct only IDs whose exact complete quote was in a captured selection.
// This exercises deterministic postprocessing; it is not fresh model inference.
const labels=['source-selection-regression','source-selection-new','source-selection-remaining'];
try {
  const schema=JSON.parse(await readFile(resolve(root,'backend/schemas/GeneratedAnswer.schema.json'),'utf8'));
  const validate=new Ajv({strict:true}).compile(schema); const cases=[];
  for (const label of labels) {
    const recorded=JSON.parse(await readFile(resolve(root,`evaluation/results/answer-quality-${label}.json`),'utf8'));
    for (const entry of recorded.cases) {
      if (!entry.result) throw new Error(`No captured result for ${entry.id}`);
      const original=entry.result; let output=original;
      if (original.status==='answered') {
        const choices=passageChoices(original.sources);
        const selections=original.blocks.map((block)=> {
          if (block.citations.length!==1) throw new Error('Expected one copied passage per block');
          const citation=block.citations[0];
          const choice=choices.find((item)=>item.sourceId===citation.sourceId && item.text===citation.quote);
          if (!choice) throw new Error('Captured quote is not an exact complete selectable passage');
          return choice.selectionId;
        });
        const draft={status:'answered',selections};
        if (!new Ajv({strict:true}).compile(compactSchema(original.sources))(draft)) throw new Error('Reconstructed draft violates selection contract');
        output=validateGrounding(expandDraft(draft,original.sources,entry.question),original.sources,validate);
      }
      cases.push({id:entry.id,question:entry.question,expected:entry.expected,requiredPoints:entry.requiredPoints,originReport:`answer-quality-results-${label}.json`,status:output.status,reason:output.reason,answer:output.answer ?? renderAnswer(output),blocks:output.blocks,matchesExpectedStatus:output.status===entry.expected,sourceMap:original.sources.map(({sourceId,evidenceId,canonicalUrl})=>({sourceId,evidenceId,canonicalUrl}))});
    }
  }
  await saveJson(resolve(root,'docs/source-selection-replay.json'),{verifiedAt:new Date().toISOString(),kind:'deterministic-postprocessor-replay',answerProtocol:SELECTION_PROTOCOL,modelInferenceRun:false,latencyClaim:false,cases});
  console.log(`Replayed ${cases.length} recorded cases with ${SELECTION_PROTOCOL}; ${cases.filter((entry)=>entry.matchesExpectedStatus).length} expected statuses. Source grading still required.`);
} catch(error) { console.error(error.message); process.exitCode=1; }
