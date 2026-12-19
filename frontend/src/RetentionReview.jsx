import React, { useEffect, useRef, useState } from 'react';
import { useRevealResult } from './useRevealResult.js';

const initial = () => ({ providerVersion: '6.66.0', versioningState: 'Unknown', requiredDays: '', currentDays: '', blockState: 'unknown', noncurrentDays: '', retainedState: 'unknown', retainedCount: '', inputLocation: '' });
const labels = { requirement_gap: 'Requirement not met', requirement_conflict: 'Project requirement conflict', threshold_matches: 'Supplied threshold matched', needs_information: 'More information needed', unsupported_version: 'Provider version not covered', unsupported_context: 'Context outside this check' };
const days = (value) => value.trim() === '' ? null : Number(value);
const valueText = (value) => value === null ? 'Not supplied / unknown' : value === 'not_configured' ? 'Not configured' : String(value);

export function RetentionReview() {
  const [input, setInput] = useState(initial); const [report, setReport] = useState(null);
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const [openSource, setOpenSource] = useState(null); const [clientMs, setClientMs] = useState(null); const request = useRef(null);
  const resultRef = useRevealResult(report, error);
  useEffect(() => () => request.current?.abort(), []);
  const update = (next) => { setInput((previous) => ({ ...previous, ...next })); setReport(null); setError(''); setOpenSource(null); };
  const example = (matching) => update({ ...initial(), versioningState: 'Enabled', requiredDays: '30', currentDays: '30', blockState: matching ? 'present' : 'absent', noncurrentDays: matching ? '30' : '', retainedState: 'not_configured', inputLocation: 'infra/storage.tf' });
  const submit = async (event) => {
    event.preventDefault(); if (busy) return;
    const controller = new AbortController(); request.current = controller; setBusy(true); setError(''); setReport(null); setOpenSource(null);
    const started = performance.now();
    const body = { providerVersion: input.providerVersion.trim(), versioningState: input.versioningState, requiredNoncurrentDays: days(input.requiredDays), currentExpirationDays: days(input.currentDays), noncurrentExpirationState: input.blockState, noncurrentDays: input.blockState === 'present' ? days(input.noncurrentDays) : null, newerNoncurrentVersions: input.blockState === 'absent' ? 'not_configured' : input.blockState === 'unknown' || input.retainedState === 'unknown' ? null : input.retainedState === 'not_configured' ? 'not_configured' : days(input.retainedCount) };
    if (input.inputLocation.trim()) body.inputLocation = input.inputLocation.trim();
    try {
      const response = await fetch('/api/reviews/retention', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error ?? 'The retention review failed.');
      setReport(result); setClientMs(performance.now() - started);
    } catch (failure) { if (!controller.signal.aborted) setError(failure.name === 'TimeoutError' ? 'The review timed out. Please retry.' : failure.message); }
    finally { if (!controller.signal.aborted) setBusy(false); request.current = null; }
  };
  const blockAbsent = input.blockState === 'absent'; const locked = input.blockState !== 'present';
  const numericInput = (label, field, extra = {}, className) => <label className={className}>{label}<input type="number" min="1" max="9007199254740991" step="1" value={input[field]} disabled={busy} onChange={(event) => update({ [field]: event.target.value })} placeholder="Unknown / not supplied" {...extra}/></label>;
  return <section aria-label="S3 noncurrent-version retention review">
    <form className="review-form" onSubmit={submit}>
      <div className="review-form-header"><h2>Describe your retention proposal</h2><div className="retention-examples"><button type="button" className="example-button" disabled={busy} onClick={() => example(false)}>Try current-only expiration</button><button type="button" className="example-button" disabled={busy} onClick={() => example(true)}>Try matching threshold</button></div></div>
      <div className="review-fields">
        <label>Provider version<input required maxLength={32} value={input.providerVersion} disabled={busy} onChange={(event) => update({ providerVersion: event.target.value })}/></label>
        <label>Observed versioning state<select value={input.versioningState} disabled={busy} onChange={(event) => update({ versioningState: event.target.value })}><option>Unknown</option><option>Enabled</option><option>Suspended</option><option>Disabled</option></select></label>
        {numericInput('Required noncurrent age (days)', 'requiredDays')}
        <label>File or resource label (optional)<input maxLength={200} value={input.inputLocation} disabled={busy} onChange={(event) => update({ inputLocation: event.target.value })} placeholder="infra/storage.tf"/></label>
      </div>
      <p className="review-help">A noncurrent version is an older version of a file that has been replaced or deleted. Enter how many days after that your project wants it to expire. This is an age, not an exact deletion date. The check assumes your project doesn't also keep a set number of old versions. It covers buckets with versioning Enabled; you supply that state.</p>
      <fieldset className="flag-fields"><legend>Settings in the reviewed proposal</legend><div className="review-fields">
        {numericInput('Current-object expiration.days', 'currentDays')}
        <label>Noncurrent expiration block<select value={input.blockState} disabled={busy} onChange={(event) => update({ blockState: event.target.value, noncurrentDays: '', retainedState: event.target.value === 'absent' ? 'not_configured' : 'unknown', retainedCount: '' })}><option value="unknown">Unknown / not reviewed</option><option value="absent">Absent in this proposal</option><option value="present">Present in this proposal</option></select></label>
        {numericInput('Proposed noncurrent_days', 'noncurrentDays', { disabled: busy || locked, ...(blockAbsent && { placeholder: 'Not applicable' }) }, locked ? 'locked-field' : undefined)}
        <label className={locked ? 'locked-field' : undefined}>newer_noncurrent_versions setting<select value={input.retainedState} disabled={busy || locked} onChange={(event) => update({ retainedState: event.target.value, retainedCount: '' })}><option value="unknown">Unknown / not reviewed</option><option value="not_configured">{blockAbsent ? 'Not applicable' : 'Explicitly not configured'}</option><option value="count">Configured to retain a count</option></select></label>
        {input.retainedState === 'count' && numericInput('Retained newer noncurrent versions', 'retainedCount')}
      </div>{locked && <p className="review-help">The last two fields are locked because they belong inside the noncurrent expiration block. If your proposal has that block, choose "Present in this proposal" to fill them in.</p>}</fieldset>
      <p className="review-help">Blank numbers stay unknown. Current-object expiration does not establish noncurrent-version expiration. Other lifecycle rules, activation and filters are not inspected.</p>
      <button type="submit" className="review-submit" disabled={busy}>{busy ? 'Checking sources…' : 'Review retention →'}</button>
    </form>
    {error && <p className="error" role="alert" ref={resultRef} tabIndex={-1}>{error}</p>}
    {report && <article className="message review-result">
      <div className="answer-header"><span className={`pill ${['requirement_gap', 'requirement_conflict'].includes(report.status) ? 'review-restriction' : 'muted'}`}>{labels[report.status]}</span><span className="timing">{Math.round(clientMs)} ms response</span></div>
      <h2 ref={resultRef} tabIndex={-1}>{report.summary}</h2><p className="review-change">AWS provider {report.input.providerVersion} · Versioning {report.input.versioningState}</p>
      {report.input.inputLocation && <p className="review-location">Input label: {report.input.inputLocation}</p>}
      <div className="project-requirement"><strong>Your project requirement</strong><p>{report.requirementLabel}</p><small>Supplied by you; this is not an AWS requirement.</small></div>
      <dl className="retention-values"><div><dt>Current expiration.days</dt><dd>{valueText(report.input.currentExpirationDays)}</dd></div><div><dt>Noncurrent block</dt><dd>{report.input.noncurrentExpirationState}</dd></div><div><dt>noncurrent_days</dt><dd>{report.input.noncurrentExpirationState === 'absent' ? 'Not applicable' : valueText(report.input.noncurrentDays)}</dd></div><div><dt>newer_noncurrent_versions</dt><dd>{report.input.noncurrentExpirationState === 'absent' ? 'Not applicable' : valueText(report.input.newerNoncurrentVersions)}</dd></div></dl>
      <p className="review-explanation">{report.explanation}</p>
      {report.issues.map((issue) => <div className="flag-finding" key={issue.code}><p>{issue.message} {issue.sourceIds.map((id) => <button type="button" key={id} className="citation" aria-label={`Open evidence ${id} for ${issue.code}`} onClick={() => setOpenSource(id)}>[{id}]</button>)}</p></div>)}
      {report.missingInformation.length > 0 && <div className="review-needed"><h3>What is needed</h3><ul>{report.missingInformation.map((item) => <li key={item}>{item}</li>)}</ul></div>}
      {report.sources.map((source) => <details className="sources" key={source.sourceId} open={openSource === source.sourceId} onToggle={(event) => { if (event.currentTarget.open) setOpenSource(source.sourceId); else setOpenSource((previous) => previous === source.sourceId ? null : previous); }}><summary>[{source.sourceId}] {source.sourceType === 'aws' ? 'AWS versioning/lifecycle guidance' : source.sourceId === 'L1' ? 'Current-object expiration' : 'Noncurrent expiration fields'}</summary><a className="review-source-link" href={source.canonicalUrl} target="_blank" rel="noreferrer">Open official source ↗</a><p className="revision">{source.sourceType === 'aws' ? 'AWS snapshot' : 'Terraform provider'} · {source.sourceVersion}<br/>{source.evidenceId} · {source.sourceRevision}</p><blockquote className="review-quote">{source.quote}</blockquote><pre>{source.content}</pre><p className="revision">Document SHA-256: {source.documentContentHash}</p></details>)}
      <div className="review-limits"><h3>Review scope</h3><ul>{report.limitations.map((item) => <li key={item}>{item}</li>)}</ul></div>
    </article>}
    <p className="footnote">One supplied-setting comparison. Provider coverage: 6.66.0. Rule activation and object coverage are not verified.</p>
  </section>;
}
