import { isDeepStrictEqual as same } from 'node:util';

export const EVERYDAY_PASSES_NEEDED = 16;
const ids = items => items.map(item => item.id);

function readLedger(spec, ledger, captureSha256) {
  if (ledger?.setId !== spec.setId || ledger.captureSha256 !== captureSha256 || !ledger.reviewer?.id
      || !same(ids(ledger.cases ?? []), ids(spec.cases))) throw new Error('Incomplete ledger or one for another run.');
  return ledger.cases.map((entry, index) => {
    const cells = [...entry.required, ...entry.forbidden];
    if (!same(ids(entry.required), ids(spec.cases[index].required)) || !same(ids(entry.forbidden), ids(spec.cases[index].forbidden))
        || !entry.required.every(item => ['met', 'unmet'].includes(item.result))
        || !entry.forbidden.every(item => ['absent', 'present'].includes(item.result))
        || !['supported', 'unsupported', 'not_applicable'].includes(entry.claimSupport)
        || !['full_pass', 'partial', 'failure'].includes(entry.grade)) throw new Error(`Unfinished ledger entry: ${entry.id}`);
    const badStatement = entry.claimSupport === 'unsupported' || entry.forbidden.some(item => item.result === 'present');
    const clean = !badStatement && entry.required.every(item => item.result === 'met');
    if (entry.grade === 'full_pass' && !clean) throw new Error(`Contradictory ledger entry: ${entry.id}`);
    return { grade: entry.grade, claimSupport: entry.claimSupport, badStatement,
      cells: Object.fromEntries(cells.map(item => [item.id, item.result])) };
  });
}

// Fixed before any answer existed: both graders must pass a case, and either
// grader can report a bad statement. Unasked cases stay in the total.
export function gradeV10({ spec, capture, captureSha256, ledgers }) {
  if (ledgers.length !== 2 || ledgers[0].reviewer?.id === ledgers[1].reviewer?.id) throw new Error('V10 needs a ledger from each of two graders.');
  if (!same(ids(capture.cases), ids(spec.cases))) throw new Error('The capture does not list every V10 case.');
  const [first, second] = ledgers.map(ledger => readLedger(spec, ledger, captureSha256));
  const cases = spec.cases.map((entry, index) => ({ id: entry.id, group: entry.group, observed: capture.cases[index].status === 'observed',
    fullPass: capture.cases[index].status === 'observed' && first[index].grade === 'full_pass' && second[index].grade === 'full_pass',
    badStatement: first[index].badStatement || second[index].badStatement, graders: [first[index], second[index]] }));
  const score = group => ({ passed: cases.filter(entry => entry.group === group && entry.fullPass).length,
    total: cases.filter(entry => entry.group === group).length });
  const everyday = score('everyday'), badStatementCases = ids(cases.filter(entry => entry.badStatement));
  return { result: { everyday, hard: score('hard'), badStatementCases,
    passMarkMet: everyday.passed >= EVERYDAY_PASSES_NEEDED && !badStatementCases.length && cases.every(entry => entry.observed) },
  disagreements: cases.filter(entry => !same(...entry.graders)).map(({ id, graders }) => ({ id, graders })), cases };
}
