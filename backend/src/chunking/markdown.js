const openingFence = (line) => {
  const match = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
  if (!match || (match[1][0] === '`' && match[2].includes('`'))) return undefined;
  return match[1];
};
const closesFence = (line, fence) => {
  const match = line.match(/^ {0,3}(`{3,}|~{3,})\s*$/);
  return match && match[1][0] === fence[0] && match[1].length >= fence.length;
};

export function sourceSections(markdown) {
  const lines = markdown.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  const offsets = [];
  let offset = 0;
  for (const line of lines) { offsets.push(offset); offset += line.length + 1; }
  let frontmatter = lines[0] === '---';
  let fence;
  const stack = [];
  const sections = [];
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    if (frontmatter) {
      if (index > 0 && line === '---') frontmatter = false;
      continue;
    }
    if (fence) {
      if (closesFence(line, fence)) fence = undefined;
      continue;
    }
    const marker = openingFence(line);
    if (marker) { fence = marker; continue; }
    const match = line.match(/^ {0,3}(#{1,6})[ \t]+(.+?)\s*$/);
    if (!match) continue;
    const title = match[2].replace(/[ \t]+#+[ \t]*$/, '').trim();
    if (!title) continue;
    const level = match[1].length;
    while (stack.length && stack.at(-1).level >= level) stack.pop();
    stack.push({ level, title });
    sections.push({ level, headingPath: stack.map((entry) => entry.title), headingLevels: stack.map((entry) => entry.level), start: index });
  }
  if (fence) throw new Error('Unclosed fenced code block');
  if (frontmatter) throw new Error('Unclosed frontmatter');
  return { lines, sections, offsets, text: lines.join('\n') };
}

function locateEvidence(markdown, evidence) {
  const parsed = sourceSections(markdown);
  const { sections, offsets, text } = parsed;
  const matches = sections.filter((section) => JSON.stringify(section.headingPath) === JSON.stringify(evidence.headingPath));
  if (matches.length !== 1) throw new Error(`${evidence.evidenceId}: expected one exact heading path, found ${matches.length}`);
  const section = matches[0];
  const after = sections.filter((entry) => entry.start > section.start);
  const next = evidence.includeDescendants ? after.find((entry) => entry.level <= section.level) : after[0];
  let start = offsets[section.start + 1] ?? text.length;
  let end = next ? offsets[next.start] : text.length;
  if (evidence.startText) {
    const body = text.slice(start, end);
    const marker = body.indexOf(evidence.startText);
    if (marker < 0 || body.indexOf(evidence.startText, marker + 1) !== -1) throw new Error(`${evidence.evidenceId}: start marker missing or ambiguous`);
    start += marker;
  }
  if (evidence.endText) {
    const body = text.slice(start, end);
    const marker = body.indexOf(evidence.endText);
    if (marker <= 0 || body.indexOf(evidence.endText, marker + 1) !== -1) throw new Error(`${evidence.evidenceId}: end marker missing or ambiguous`);
    end = start + marker;
  }
  if (!text.slice(start, end).trim()) throw new Error(`${evidence.evidenceId}: empty selected evidence`);
  return { ...parsed, section, start, end };
}

export function selectEvidence(markdown, evidence) {
  const { text, start, end } = locateEvidence(markdown, evidence);
  return text.slice(start, end);
}

export function evidenceSections(markdown, evidence) {
  const { text, sections, offsets, section, start, end } = locateEvidence(markdown, evidence);
  return sections.filter((entry) => entry.start >= section.start && offsets[entry.start] < end)
    .map((entry) => {
      const next = sections[sections.indexOf(entry) + 1];
      const bodyStart = Math.max(start, offsets[entry.start + 1] ?? text.length);
      const bodyEnd = Math.min(end, next ? offsets[next.start] : text.length);
      return { headingPath: entry.headingPath, headingLevels: entry.headingLevels, content: text.slice(bodyStart, Math.max(bodyStart, bodyEnd)) };
    }).filter((entry) => entry.content.trim());
}

// Paragraphs/list items are prose atoms. Fences are indivisible code atoms.
export function markdownBlocks(content) {
  const lines = content.replace(/\r\n?/g, '\n').split('\n');
  const blocks = [];
  let prose = [];
  const flush = () => {
    const text = prose.join('\n').trim();
    if (text) blocks.push({ kind: 'prose', text });
    prose = [];
  };
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    const fence = openingFence(line);
    if (fence) {
      flush();
      const code = [line];
      let closed = false;
      while (++index < lines.length) {
        code.push(lines[index]);
        if (closesFence(lines[index], fence)) { closed = true; break; }
      }
      if (!closed) throw new Error('Unclosed fenced code block');
      blocks.push({ kind: 'code', text: code.join('\n') });
    } else if (!line.trim()) {
      flush();
    } else {
      // Keep continuation lines with their list item, but separate sibling items.
      if (/^ {0,3}(?:[-+*]|\d+[.)])[ \t]+/.test(line)) flush();
      prose.push(line);
    }
  }
  flush();
  return blocks;
}
