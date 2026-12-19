import React, { useEffect, useRef, useState } from 'react';
import { useRevealResult } from './useRevealResult.js';

const flags = ['block_public_acls', 'block_public_policy', 'ignore_public_acls', 'restrict_public_buckets'];
const initial = () => ({ providerVersion: '6.66.0', projectRequirement: 'not_specified', proposedFlags: Object.fromEntries(flags.map((flag) => [flag, null])), inputLocation: '' });
const labels = { requirement_conflict: 'Project requirement conflict', requirement_met: 'Supplied requirement matched', needs_information: 'More information needed', unsupported_version: 'Provider version not covered' };
const comparisons = { conflict: 'Conflicts with requirement', matches_requirement: 'Matches requirement', unknown: 'Value unknown', not_evaluated: 'Requirement not supplied' };

export function PublicAccessReview() {
  const [input, setInput] = useState(initial); const [report, setReport] = useState(null);
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const [openSource, setOpenSource] = useState(null); const [selectedQuote, setSelectedQuote] = useState(null); const [clientMs, setClientMs] = useState(null);
  const request = useRef(null);
  const resultRef = useRevealResult(report, error);
  useEffect(() => () => request.current?.abort(), []);
  const update = (next) => { setInput((previous) => ({ ...previous, ...next })); setReport(null); setError(''); setOpenSource(null); setSelectedQuote(null); };
  const submit = async (event) => {
    event.preventDefault(); if (busy) return;
    const controller = new AbortController(); request.current = controller;
    setBusy(true); setError(''); setReport(null); setOpenSource(null); setSelectedQuote(null);
    const started = performance.now();
    const body = { providerVersion: input.providerVersion.trim(), projectRequirement: input.projectRequirement, proposedFlags: input.proposedFlags };
    if (input.inputLocation.trim()) body.inputLocation = input.inputLocation.trim();
    try {
      const response = await fetch('/api/reviews/public-access', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? 'The public-access review failed.');
      setReport(result); setClientMs(performance.now() - started);
    } catch (failure) { if (!controller.signal.aborted) setError(failure.name === 'TimeoutError' ? 'The review timed out. Please retry.' : failure.message); }
    finally { if (!controller.signal.aborted) setBusy(false); request.current = null; }
  };
  return <section aria-label="S3 public-access requirement review">
    <form className="review-form" onSubmit={submit}>
      <div className="review-form-header"><h2>Describe your proposal</h2><button type="button" className="example-button" disabled={busy} onClick={() => update({ providerVersion: '6.66.0', projectRequirement: 'all_four_enabled', proposedFlags: { block_public_acls: true, block_public_policy: true, ignore_public_acls: false, restrict_public_buckets: true }, inputLocation: 'infra/storage.tf' })}>Try a requirement conflict</button></div>
      <div className="review-fields">
        <label>Provider version<input required maxLength={32} value={input.providerVersion} disabled={busy} onChange={(event) => update({ providerVersion: event.target.value })}/></label>
        <label>Project requirement<select value={input.projectRequirement} disabled={busy} onChange={(event) => update({ projectRequirement: event.target.value })}><option value="not_specified">Not supplied</option><option value="all_four_enabled">Keep all four flags enabled</option></select></label>
        <label>File or resource label (optional)<input maxLength={200} value={input.inputLocation} disabled={busy} onChange={(event) => update({ inputLocation: event.target.value })} placeholder="infra/storage.tf"/></label>
      </div>
      <p className="review-help">The requirement is supplied by your project. Select it only if it applies. No AWS state or project files are inspected.</p>
      <fieldset className="flag-fields"><legend>Proposed bucket-level flags</legend><div className="review-fields">{flags.map((flag) => <label key={flag}><code>{flag}</code><select aria-label={`Proposed ${flag}`} value={input.proposedFlags[flag] === null ? 'unknown' : String(input.proposedFlags[flag])} disabled={busy} onChange={(event) => update({ proposedFlags: { ...input.proposedFlags, [flag]: event.target.value === 'unknown' ? null : event.target.value === 'true' } })}><option value="unknown">Unknown / not supplied</option><option value="true">true — enabled</option><option value="false">false — disabled</option></select></label>)}</div></fieldset>
      <p className="review-help">Unknown stays unknown. A disabled flag alone does not tell us whether the bucket is public.</p>
      <button className="review-submit" disabled={busy} type="submit">{busy ? 'Checking source…' : 'Review public-access flags →'}</button>
    </form>
    {error && <p className="error" role="alert" ref={resultRef} tabIndex={-1}>{error}</p>}
    {report && <article className="message review-result">
      <div className="answer-header"><span className={`pill ${report.status === 'requirement_conflict' ? 'review-restriction' : 'muted'}`}>{labels[report.status]}</span><span className="timing">{Math.round(clientMs)} ms response</span></div>
      <h2 ref={resultRef} tabIndex={-1}>{report.summary}</h2><p className="review-change">AWS provider {report.input.providerVersion}</p>
      {report.input.inputLocation && <p className="review-location">Input label: {report.input.inputLocation}</p>}
      <div className="project-requirement"><strong>Your project requirement</strong><p>{report.requirementLabel}</p><small>Supplied by you; this is not an AWS requirement.</small></div>
      <p className="review-explanation">{report.explanation}</p>
      {report.findings.length > 0 && <div className="flag-findings">{report.findings.map((finding) => <section key={finding.flag} className="flag-finding"><h3><code>{finding.flag}</code></h3><p><strong>{finding.proposedValue === null ? 'Unknown' : String(finding.proposedValue)}</strong> · <span className={finding.comparison === 'conflict' ? 'pill review-restriction' : undefined}>{comparisons[finding.comparison]}</span></p>{finding.comparison === 'conflict' && <p>This protection is off in the proposal. That alone doesn't mean the bucket is public.</p>}<p>{finding.effectWhenEnabled} <button type="button" className="citation" aria-label={`Open evidence for ${finding.flag}`} onClick={() => { setSelectedQuote(finding.quote); setOpenSource(finding.sourceId); }}>[{finding.sourceId}]</button></p></section>)}</div>}
      {report.missingInformation.length > 0 && <div className="review-needed"><h3>What is needed</h3><ul>{report.missingInformation.map((item) => <li key={item}>{item}</li>)}</ul></div>}
      {report.sources.map((source) => <details className="sources" key={source.sourceId} open={openSource === source.sourceId} onToggle={(event) => { if (event.currentTarget.open) setOpenSource(source.sourceId); else setOpenSource((previous) => previous === source.sourceId ? null : previous); }}><summary>[{source.sourceId}] {source.sourceId === 'P1' ? 'Flag behavior' : 'Documentation example'} · provider {source.providerVersion}</summary><a className="review-source-link" href={source.canonicalUrl} target="_blank" rel="noreferrer">Open official provider documentation ↗</a><p className="revision">{source.evidenceId} · {source.sourceRevision}</p>{source.sourceId === 'P2' && <p className="review-help">This is an upstream example, not your project policy or a tested replacement configuration.</p>}<blockquote className="review-quote">{source.sourceId === 'P1' && selectedQuote ? selectedQuote : source.quote}</blockquote><pre>{source.content}</pre><p className="revision">Document SHA-256: {source.documentContentHash}</p></details>)}
      <div className="review-limits"><h3>Review scope</h3><ul>{report.limitations.map((item) => <li key={item}>{item}</li>)}</ul></div>
    </article>}
    <p className="footnote">One project-requirement check. Source coverage: AWS provider 6.66.0.</p>
  </section>;
}
