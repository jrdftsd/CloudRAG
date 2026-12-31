import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { readSse } from './sse.js';
import { answerTokens } from './answerText.js';
import { VersioningReview } from './VersioningReview.jsx';
import { PublicAccessReview } from './PublicAccessReview.jsx';
import { RetentionReview } from './RetentionReview.jsx';
import './style.css';
import './review.css';
import './reviewClarity.css';

const examples = ['How do I enable S3 versioning in Terraform?', 'What is the difference between blocking and ignoring public ACLs on an S3 bucket?', 'How do I configure an RDS Multi-AZ database using Terraform?'];
const reviewTools = {
  versioning: { label: 'Versioning review', title: 'Review a versioning change.', description: 'Check a proposed state change against the documented restriction and inspect its source.', Component: VersioningReview },
  'public-access': { label: 'Public-access review', title: 'Check your public-access flags.', description: 'Compare proposed bucket settings with your project requirement and inspect what each flag does.', Component: PublicAccessReview },
  retention: { label: 'Retention review', title: 'Review old-version retention.', description: 'Distinguish current-object expiration from noncurrent-version cleanup and compare your supplied age threshold.', Component: RetentionReview },
};

function InlineText({ tokens, onCitation }) {
  return tokens.map((token, index) => {
    if (token.type === 'code') return <code key={index}>{token.value}</code>;
    if (token.type === 'bold') return <strong key={index}><InlineText tokens={token.children} onCitation={onCitation}/></strong>;
    if (token.type === 'citation') return <button className="citation" key={index} onClick={() => onCitation(token.value)}>[{token.value}]</button>;
    return token.value;
  });
}

function AnswerText({ text, onCitation }) {
  return text.split(/(```[\s\S]*?```)/g).map((part, index) => part.startsWith('```')
    ? <pre key={index}><code>{part.replace(/^```[^\n]*\n?/, '').replace(/```$/, '').trimEnd()}</code></pre>
    : <div className="answer-prose" key={index}><InlineText tokens={answerTokens(part)} onCitation={onCitation}/></div>);
}

function Message({ message }) {
  const [openSource, setOpenSource] = useState(null);
  return <article className="message">
    <div className="question-label">YOUR QUESTION</div><h2>{message.question}</h2>
    <div className="answer-header"><span className={`pill ${message.status === 'abstained' ? 'muted' : ''}`}>{message.status === 'answered' ? 'Selected source passages' : message.status === 'abstained' ? 'Insufficient evidence' : message.stage ?? message.status}</span>{message.cache?.hit ? <span className="timing">Cached · {(message.elapsedMs / 1000).toFixed(1)}s</span> : message.usage && <span className="timing">{(message.elapsedMs / 1000).toFixed(1)}s · {message.usage.outputTokens} output tokens</span>}</div>
    {message.answer && <AnswerText text={message.answer} onCitation={setOpenSource}/>}
    {message.error && <p className="error" role="alert">{message.error}</p>}
    {message.sources?.length > 0 && <details className="sources" open={Boolean(openSource)}><summary>Sources · {message.sources.length} retrieved passages</summary><div className="source-grid">{message.sources.map((source) => <details key={source.sourceId} open={openSource === source.sourceId || undefined} className="source-card">
      <summary><span className="source-id">[{source.sourceId}]</span><span>{source.headingPath.at(-1)}<small>{source.sourceType === 'terraform' ? 'Terraform provider' : 'AWS guidance'}</small></span></summary>
      <a href={source.canonicalUrl} target="_blank" rel="noreferrer">Open official source ↗</a>
      <p className="revision">{source.evidenceId} · {source.sourceRevision}{source.retrievalOrigin === 'supplement' && <><br/>Added from a related document</>}{source.retrievalOrigin === 'index' && <><br/>Not in the top search results</>}</p><pre>{source.content}</pre>
      {message.blocks?.flatMap((b) => b.citations).filter((c) => c.sourceId === source.sourceId).map((c, i) => <blockquote key={i}>{c.quote}</blockquote>)}
    </details>)}</div></details>}
    {message.debug && <details className="debug"><summary>Inspect retrieval</summary><p>Original similarity ranking; it is not a confidence score. {message.debug.inputTokens} input tokens. K={message.debug.topK}.</p><table><thead><tr><th>Rank</th><th>Evidence</th><th>Similarity</th></tr></thead><tbody>{message.debug.rankings.map((r, i) => <tr key={r.pointId}><td>{i + 1}</td><td>{r.evidenceId}</td><td>{r.score.toFixed(3)}</td></tr>)}</tbody></table>{message.debug.answerContext?.addedPointIds.length > 0 && <p>Additional passages were retrieved from named documents. Inspect their source cards above. {message.debug.answerContext.budgetOmittedPointIds.length > 0 && 'Some passages did not fit the input budget.'}</p>}</details>}
  </article>;
}

function App() {
  const [mode, setMode] = useState('versioning');
  const reviewTool = reviewTools[mode]; const ReviewComponent = reviewTool?.Component;
  const [question, setQuestion] = useState(''); const [messages, setMessages] = useState([]); const [busy, setBusy] = useState(false); const [health, setHealth] = useState('Checking services'); const [generation, setGeneration] = useState(null); const current = useRef(null);
  const hosted = mode === 'questions' && generation?.provider === 'openai';
  useEffect(() => () => { current.current?.abort(); }, [mode]);
  useEffect(() => {
    // A readiness probe can collide with the answer's collection lock. Refresh
    // after the stream ends rather than retaining that temporary failure.
    if (mode === 'questions' && busy) { setHealth('Answer request in progress'); return; }
    const controller = new AbortController(); let retryTimer; setHealth('Checking services');
    const check = () => fetch(mode === 'questions' ? '/api/ready' : `/api/reviews/${mode}/ready`, { signal: controller.signal }).then((r) => r.json()).then((data) => {
      if (controller.signal.aborted) return;
      if (mode === 'questions' && data.provider && data.model) setGeneration({ provider: data.provider, model: data.model });
      setHealth(data.ready ? (mode === 'questions' ? 'Answer services ready' : 'Review sources verified') : data.reason ?? 'Services unavailable');
      // Stop returns before server cleanup finishes. Only retry the busy probe;
      // never retry generation or provider/billing errors automatically.
      if (mode === 'questions' && data.code === 'BUSY') retryTimer = setTimeout(check, 500);
    }).catch((e) => { if (e.name !== 'AbortError') setHealth('Start the local server'); });
    check();
    return () => { controller.abort(); clearTimeout(retryTimer); };
  }, [mode, busy]);
  const send = async (event) => {
    event.preventDefault(); const value = question.trim(); if (!value || busy || !generation) return;
    const id = crypto.randomUUID(); const controller = new AbortController(); current.current = controller;
    const update = (data) => setMessages((rows) => rows.map((row) => row.id === id ? { ...row, ...data } : row));
    setMessages((rows) => [...rows, { id, question: value, status: 'working', stage: 'Retrieving evidence', answer: '' }]); setQuestion(''); setBusy(true);
    let finished = false; let answer = '';
    try {
      const response = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: value }), signal: controller.signal });
      if (!response.ok || !response.body) throw new Error('The local server could not accept this question.');
      for await (const frame of readSse(response.body)) {
        if (frame.event === 'sources') update(frame.data);
        else if (frame.event === 'status') update({ stage: frame.data.stage === 'generating' ? 'Generating and checking citations' : 'Retrieving evidence' });
        else if (frame.event === 'delta') { answer += frame.data.text; update({ answer }); }
        else if (frame.event === 'done') { update(frame.data); finished = true; }
        else if (frame.event === 'error') throw new Error(frame.data.message);
      }
      if (!finished) throw new Error('The response ended before it completed. Please retry.');
    } catch (error) { update({ status: controller.signal.aborted ? 'stopped' : 'failed', stage: controller.signal.aborted ? 'Stopped' : 'Request failed', answer: '', error: controller.signal.aborted ? null : error.message }); }
    finally { setBusy(false); current.current = null; }
  };
  return <div className="shell"><aside className="sidebar"><a className="brand" href="/">☁ <span>CloudRAG</span></a><div className="sidebar-label">ENGINEERING WORKSPACE</div><div className="active-nav">{reviewTool ? `S3 ${reviewTool.label.toLowerCase()}` : 'S3 documentation assistant'}</div><section><h3>Your local corpus</h3><p>8 pinned documents<br/>16 evidence sections<br/>AWS + Terraform provider</p></section><div className="sidebar-footer"><span className="dot"/>{health}<p>{mode === 'questions' ? (generation ? <>{hosted ? 'OpenAI answers · Local retrieval' : 'Local Ollama · Qdrant'}<br/>{generation.model}</> : 'Checking answer provider') : 'Local documented-rule review'}<br/>Milestone 2</p></div></aside>
    <main><header><span>DOCUMENTATION / AMAZON S3</span><span className="local-badge">{mode === 'questions' ? (generation ? (hosted ? 'OPENAI' : 'LOCAL') : 'CONNECTING') : 'LOCAL'}</span></header><div className="workspace"><nav className="workspace-tools" aria-label="Workspace tools">{Object.entries(reviewTools).map(([key, tool]) => <button key={key} aria-pressed={mode === key} onClick={() => setMode(key)}>{tool.label}</button>)}<button aria-pressed={mode === 'questions'} onClick={() => setMode('questions')}>S3 questions</button></nav>{reviewTool ? <><div className="intro"><div className="eyebrow">FROM CHANGE TO EVIDENCE</div><h1>{reviewTool.title}</h1><p>{reviewTool.description}</p></div><ReviewComponent key={mode}/></> : <><div className="intro"><div className="eyebrow">FROM QUESTION TO SOURCE</div><h1>Build with evidence.</h1><p>Ask about S3 configuration and behavior. Inspect the passages behind each answer.</p></div>
      {!messages.length && <div className="examples">{examples.map((value) => <button key={value} onClick={() => setQuestion(value)}>{value}<span>↗</span></button>)}</div>}
      <div className="conversation">{messages.map((message) => <Message key={message.id} message={message}/>)}</div>
      <form className="composer" onSubmit={send}><label htmlFor="question">Ask an S3 question</label><textarea id="question" value={question} maxLength={2000} onChange={(e) => setQuestion(e.target.value)} placeholder="How do I enable versioning in Terraform?" disabled={busy}/><div className="composer-bottom"><span>{question.length}/2000 · Each question is independent</span>{busy ? <button type="button" className="stop" onClick={() => current.current?.abort()}>Stop generation</button> : <button type="submit" disabled={!question.trim() || !generation}>Ask CloudRAG →</button>}</div></form>
        {hosted && <p className="footnote">Questions and selected sources are sent to OpenAI. API usage is billed.</p>}
        <p className="footnote" role="status" aria-live="polite">{busy ? 'Selecting source passages. Answers appear after citation checks.' : 'Answers copy selected documentation. Check that it covers every part of your question.'}</p>
    </>}</div></main></div>;
}
createRoot(document.getElementById('root')).render(<App/>);
