import type { TextDocument } from 'vscode';
import { commentBody, previewSize } from './directives';

const maxLines = 64;
const marker = /^@mermaid(?:\s+(.*))?$/;
type MermaidBlock = { source: string; end: number };
type Diagram = { markdown: string } | { error: string };

function readBlock(read: (i: number) => string | undefined, start: number, language: string): MermaidBlock | undefined {
  const first = marker.exec(commentBody(read(start) ?? '', language) ?? '');
  if (!first) { return; }
  if (first[1]) { return { source: first[1], end: start }; }
  const parts: string[] = [];
  for (let i = start + 1; i < start + maxLines; ++i) {
    const line = read(i);
    if (line === undefined) { break; }
    const body = commentBody(line, language);
    if (body === undefined || marker.test(body)) { break; }
    if (body === '@endmermaid') { return { source: parts.join('\n').trim(), end: i }; }
    parts.push(body);
  }
  return { source: '', end: start };
}

export function parseMermaid(lines: readonly string[], index: number, language: string) {
  if (!lines[index]?.includes('@mermaid')) { return; }
  return readBlock(i => lines[i], index, language);
}

export function mermaidAt(doc: Pick<TextDocument, 'lineAt' | 'lineCount' | 'languageId'>, index: number) {
  if (index < 0 || index >= doc.lineCount) { return; }
  for (let i = index; i >= 0 && i > index - maxLines; --i) {
    const body = commentBody(doc.lineAt(i).text, doc.languageId);
    if (body === undefined || (body === '@endmermaid' && i !== index)) { return; }
    if (marker.test(body)) {
      const block = readBlock(n => n < doc.lineCount ? doc.lineAt(n).text : undefined, i, doc.languageId);
      return block && index <= block.end ? block : undefined;
    }
  }
}

const syntaxError = 'Check your Mermaid syntax. Try `@mermaid flowchart LR; Cart --> Checkout --> Paid`.';
const tooComplex = 'Diagram too large for an inline preview. Use at most 64 lines, 4096 characters, 40 nodes and 64 edges.';

async function draw(source: string, limit: number): Promise<Diagram> {
  if (!source) {
    return { error: 'Add Mermaid source after `@mermaid` or end a block of comment lines with `@endmermaid`.' };
  }
  if (source.length > 4096) { return { error: tooComplex }; }
  const lines = source.replace(/"[^"\n]*"|;/g, part => part === ';' ? '\n' : part)
    .split('\n').map(line => line.trim()).filter(line => line && !line.startsWith('%%'));
  if (lines.length > maxLines || (source.match(/&/g)?.length ?? 0) > 16) { return { error: tooComplex }; }
  if (lines.length < 2 || !/^(?:(?:flowchart|graph) (?:LR|RL|TD|TB|BT)|stateDiagram(?:-v2)?|sequenceDiagram|classDiagram|erDiagram)$/i.test(lines[0])) {
    return { error: syntaxError };
  }
  if (lines.some(line => /^(?:click|style|classDef|linkStyle)\b/i.test(line)) ||
    /(?:@import|url\s*\(|javascript:|data:|https?:\/\/|<\/?[a-z][^>]*>|__proto__)/i.test(source)) {
    return { error: 'Use plain Mermaid comments without HTML, custom styles, links or actions.' };
  }

  const engine = await import('beautiful-mermaid');
  const flow = /^(?:graph|flowchart) /i.test(lines[0]);
  if (flow) {
    for (let i = 1; i < lines.length; ++i) {
      lines[i] = lines[i].replace(/([\w\])}])(-->|-\.->|---|-\.-)/g, '$1 $2');
      if (/(?:-->|-\.->|==>|---|-\.-|===)$/.test(lines[i])) { return { error: syntaxError }; }
    }
  }
  const text = lines.join('\n');
  if (flow || /^stateDiagram/i.test(lines[0])) {
    const graph = engine.parseMermaid(text);
    if (graph.nodes.size > 40 || graph.edges.length > 64) { return { error: tooComplex }; }
    if (!graph.nodes.size) { return { error: syntaxError }; }
  }
  let svg = await engine.renderMermaid(text, {
    font: 'Arial', padding: 18, layerSpacing: 34, bg: '#101d2b', fg: '#f1f8ff',
    surface: '#173549', border: '#46dac9', line: '#ffc260', accent: '#ffc260', muted: '#c5d9ed'
  });
  // The renderer includes Google Fonts imports even when using a local font.
  svg = svg.replace(/^\s*@import url\('[^'\n]*'\);/gm, '');
  if (Buffer.byteLength(svg) > 70000) { return { error: tooComplex }; }
  const size = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
  if (!size || !(+size[1] > 0 && +size[2] > 0) ||
    /<\s*(?:script|foreignObject|image|a|use)\b|@import|\bon\w+\s*=|href\s*=|url\s*\((?!#)/i.test(svg)) {
    return { error: syntaxError };
  }
  const { width, height } = previewSize(+size[1], +size[2], 150, limit);
  const data = Buffer.from(svg).toString('base64');
  return { markdown: `![Mermaid diagram](data:image/svg+xml;base64,${data}|width=${width},height=${height})` };
}

const cache = new Map<string, Promise<Diagram>>();

export function renderMermaid(source: string, limit: number): Promise<Diagram> {
  const key = `${limit}:${source}`;
  let pending = cache.get(key);
  if (!pending) {
    pending = draw(source, limit).catch(() => ({ error: syntaxError }));
    if (cache.size >= 16) { cache.delete(cache.keys().next().value!); }
    cache.set(key, pending);
  }
  return pending;
}
