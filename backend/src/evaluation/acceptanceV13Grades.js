import { EVERYDAY_PASSES_NEEDED, gradeV10 } from './acceptanceV10Grades.js';

// The v10 rule with two additions agreed before any v13 question was written:
// an error is one missed question instead of a void run, and scores are also
// split by whether the app was ever corrected on the same fact.
export function gradeV13({ spec, capture, captureSha256, ledgers }) {
  const graded = gradeV10({ spec, capture, captureSha256, ledgers });
  const everyQuestionAsked = capture.cases.every(entry => entry.status !== 'unexecuted');
  const byFactHistory = Object.fromEntries(['new', 'used', 'corrected'].map(value => {
    const cases = graded.cases.filter((entry, index) => spec.cases[index].factHistory === value);
    return [value, { passed: cases.filter(entry => entry.fullPass).length, total: cases.length }];
  }));
  return { ...graded, result: { ...graded.result, byFactHistory, errorCases: capture.cases.filter(entry => entry.status === 'error').map(entry => entry.id),
    passMarkMet: graded.result.everyday.passed >= EVERYDAY_PASSES_NEEDED && !graded.result.badStatementCases.length && everyQuestionAsked } };
}
