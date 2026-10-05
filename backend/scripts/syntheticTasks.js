import { parseSyntheticArguments, verifySyntheticTasks, createSyntheticFreeze, prepareSyntheticTasks, captureSyntheticTasks } from '../src/evaluation/syntheticTasks.js';

try {
  const { command, label } = parseSyntheticArguments(process.argv.slice(2));
  if (command === 'freeze') {
    const { lock, freezeSha256 } = await createSyntheticFreeze();
    console.log(`Created ${lock.setId} freeze: ${lock.files.length} literal file hashes, ${lock.checkpointFiles.length} unchanged checkpoint proofs, SHA-256 ${freezeSha256}. No inference; participants: 0.`);
  } else if (command === 'verify') {
    const { summary, identity } = await verifySyntheticTasks();
    console.log(`Verified ${summary.cases} frozen synthetic tasks and ${summary.criteria} criteria offline against checkpoint ${identity.checkpointCommit}. V3 remains preserved; participants: 0.`);
  } else if (command === 'prepare') {
    const { directory } = await prepareSyntheticTasks();
    console.log(`Prepared reviewer-only source packet and blank ledger in ${directory}. No inference or grades; participants: 0.`);
  } else {
    const { directory, capture, captureSha256 } = await captureSyntheticTasks(label);
    console.log(`Saved ${capture.cases.length} scheduled observations in ${directory}; complete: ${capture.complete}; SHA-256 ${captureSha256}. Source grading pending; participants: 0.`);
    if (!capture.complete) process.exitCode = 1;
  }
} catch (error) {
  // Only offline identity/usage errors are displayed; provider failures are saved as safe codes.
  console.error(error.code === 'ENOENT' ? 'A synthetic preparation file is missing.' : error.message);
  process.exitCode = 1;
}
