import { verifyAcceptance, prepareAcceptance, captureAcceptance, parseAcceptanceArguments } from '../src/evaluation/acceptance.js';

try {
  const { command, label, setId } = parseAcceptanceArguments(process.argv.slice(2));
  if (command === 'verify') {
    const { summary } = await verifyAcceptance(setId);
    console.log(`Verified ${setId}: ${summary.cases} frozen cases and ${summary.criteria} criteria offline. Independent acceptance remains pending; participants: 0.`);
  } else if (command === 'prepare') {
    const { directory } = await prepareAcceptance(setId);
    console.log(`Prepared offline source packet and blank review ledger in ${directory}. No inference or grades; participants: 0.`);
  } else {
    const { directory, capture } = await captureAcceptance(label, setId);
    console.log(`Saved ${capture.cases.length} observations in ${directory}. Capture complete: ${capture.complete}. Semantic review remains pending; participants: 0.`);
    if (!capture.complete) process.exitCode = 1;
  }
} catch (error) {
  // This workflow reads only pinned public files and never prints provider errors.
  console.error(error.code === 'ENOENT' ? 'An acceptance preparation file is missing.' : error.message);
  process.exitCode = 1;
}
