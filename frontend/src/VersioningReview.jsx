import React, { useEffect, useRef, useState } from 'react';
import { useRevealResult } from './useRevealResult.js';

const labels = {
  restriction_detected: 'Documented restriction', needs_information: 'More information needed',
  unsupported_version: 'Provider version not covered', no_restriction_detected: 'Rule did not match',
};

export function VersioningReview() {
  const [input, setInput] = useState({ providerVersion: '6.66.0', currentState: 'Unknown', proposedState: 'Disabled', inputLocation: '' });
  const [report, setReport] = useState(null); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const [showEvidence, setShowEvidence] = useState(false); const [clientMs, setClientMs] = useState(null);
  const request = useRef(null);
  const resultRef = useRevealResult(report, error);
  useEffect(() => () => request.current?.abort(), []);
  const change = (field, value) => { setInput((previous) => ({ ...previous, [field]: value })); setReport(null); setError(''); };
  const submit = async (event) => {
    event.preventDefault(); const controller = new AbortController(); request.current = controller;
    setBusy(true); setError(''); setReport(null); setShowEvidence(false);
    const started = performance.now();
    const body = { providerVersion: input.providerVersion.trim(), currentState: input.currentState, proposedState: input.proposedState };
    if (input.inputLocation.trim()) body.inputLocation = input.inputLocation.trim();
    try {
      const response = await fetch('/api/reviews/versioning', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? 'The versioning review failed.');
      setReport(result); setClientMs(performance.now() - started);
    } catch (failure) { if (!controller.signal.aborted) setError(failure.name === 'TimeoutError' ? 'The review timed out. Please retry.' : failure.message); }
    finally { if (!controller.signal.aborted) setBusy(false); request.current = null; }
  };
  return <section aria-label="S3 versioning review">
    <form className="review-form" onSubmit={submit}>
      <div className="review-form-header"><h2>Describe the change</h2><button type="button" className="example-button" disabled={busy} onClick={() => { setInput({ providerVersion: '6.66.0', currentState: 'Enabled', proposedState: 'Disabled', inputLocation: 'infra/storage.tf' }); setReport(null); setError(''); }}>Try Enabled → Disabled</button></div>
      <div className="review-fields">
        <label>Provider version<input required maxLength={32} value={input.providerVersion} disabled={busy} onChange={(event) => change('providerVersion', event.target.value)} placeholder="6.66.0"/></label>
        <label>Current state you observed<select value={input.currentState} disabled={busy} onChange={(event) => change('currentState', event.target.value)}><option value="Unknown">Unknown</option><option value="Enabled">Enabled</option><option value="Suspended">Suspended</option><option value="Disabled">Disabled (unversioned)</option></select></label>
        <label>Proposed state<select value={input.proposedState} disabled={busy} onChange={(event) => change('proposedState', event.target.value)}><option>Disabled</option><option>Enabled</option><option>Suspended</option></select></label>
        <label>File or resource label (optional)<input maxLength={200} value={input.inputLocation} disabled={busy} onChange={(event) => change('inputLocation', event.target.value)} placeholder="infra/storage.tf"/></label>
      </div>
      <p className="review-help">Enter the provider version selected for your project. Current state is supplied by you; AWS is not inspected.</p>
      <button className="review-submit" disabled={busy} type="submit">{busy ? 'Checking source…' : 'Review change →'}</button>
    </form>
    {error && <p className="error" role="alert" ref={resultRef} tabIndex={-1}>{error}</p>}
    {report && <article className="message review-result">
      <div className="answer-header"><span className={`pill ${report.status === 'restriction_detected' ? 'review-restriction' : 'muted'}`}>{labels[report.status]}</span><span className="timing">{Math.round(clientMs)} ms response</span></div>
      <h2 ref={resultRef} tabIndex={-1}>{report.summary}</h2>
      <p className="review-change">{report.input.currentState} → {report.input.proposedState} · AWS provider {report.input.providerVersion}</p>
      {report.input.inputLocation && <p className="review-location">Input label: {report.input.inputLocation}</p>}
      <p className="review-explanation">{report.explanation} {report.sources.length > 0 && <button type="button" className="citation" aria-label="Open versioning evidence V1" onClick={() => setShowEvidence(true)}>[V1]</button>}</p>
      {report.missingInformation.length > 0 && <div className="review-needed"><h3>What is needed</h3><ul>{report.missingInformation.map((item) => <li key={item}>{item}</li>)}</ul></div>}
      {report.sources.map((source) => <details className="sources" key={source.sourceId} open={showEvidence} onToggle={(event) => setShowEvidence(event.currentTarget.open)}><summary>Evidence · Terraform provider {source.providerVersion}</summary><a className="review-source-link" href={source.canonicalUrl} target="_blank" rel="noreferrer">Open official provider documentation ↗</a><p className="revision">{source.evidenceId} · {source.sourceRevision}</p><blockquote className="review-quote">{source.quote}</blockquote><pre>{source.content}</pre><p className="revision">Document SHA-256: {source.documentContentHash}</p></details>)}
      <div className="review-limits"><h3>Review scope</h3><ul>{report.limitations.map((item) => <li key={item}>{item}</li>)}</ul></div>
    </article>}
    <p className="footnote">One documented versioning check. Source coverage: AWS provider 6.66.0.</p>
  </section>;
}
