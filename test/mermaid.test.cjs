const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseMermaid, mermaidAt, renderMermaid } = require('../out/mermaid.js');

function svgOf(result) {
  assert.equal(result.error, undefined);
  const parts = /^!\[Mermaid diagram\]\(data:image\/svg\+xml;base64,([\w+\/=]+)\|width=(\d+),height=(\d+)\)$/.exec(result.markdown);
  assert.ok(parts);
  const [, data, width, height] = parts;
  const svg = Buffer.from(data, 'base64').toString();
  assert.match(svg, /^<svg /);
  assert.doesNotMatch(svg, /@import|fonts\.googleapis|<script|foreignObject|href=|url\((?!#)/i);
  assert.ok(+width > 0 && +height > 0 && +height <= 280);
  return { svg, width: +width };
}

test('inline Mermaid comments yield a self-contained diagram in the displayed order', async () => {
  const line = '// @mermaid flowchart LR; Cart --> Checkout --> Paid';
  const block = parseMermaid([line], 0, 'javascript');
  assert.deepEqual(block, { source: 'flowchart LR; Cart --> Checkout --> Paid', end: 0 });
  const { svg, width } = svgOf(await renderMermaid(block.source, 420));
  assert.match(svg, />Cart<.*>Checkout<.*>Paid</s);
  assert.equal(width, 420);
  const smaller = svgOf(await renderMermaid('flowchart LR; Cart-->Checkout-->Paid', 180));
  assert.equal(smaller.svg, svg);
  assert.equal(smaller.width, 180);
});

test('only a standalone comment marker in a supported language starts a diagram', () => {
  for (const text of ['// @mermaids text', 'let a = "// @mermaid graph LR; A --> B";', '# @mermaid graph LR; A --> B']) {
    assert.equal(parseMermaid([text], 0, 'javascript'), undefined);
  }
  assert.equal(parseMermaid(['/* @mermaid graph LR; A --> B */'], 0, 'css').source, 'graph LR; A --> B');
  assert.equal(parseMermaid(['// @mermaid graph LR; A --> B'], 0, 'plaintext'), undefined);
});

test('hover and inline rendering agree from the first through last line of a comment block', async () => {
  const lines = ['# Intro', '  # @mermaid', '# graph LR', '# A[주문] --> B[결제]', '# @endmermaid', '# unrelated'];
  const doc = { lineCount: lines.length, languageId: 'python', lineAt: n => ({ text: lines[n] }) };
  const block = parseMermaid(lines, 1, 'python');
  assert.deepEqual(block, { source: 'graph LR\nA[주문] --> B[결제]', end: 4 });
  for (let n = 1; n <= 4; ++n) { assert.deepEqual(mermaidAt(doc, n), block); }
  assert.equal(mermaidAt(doc, 0), undefined);
  assert.equal(mermaidAt(doc, 5), undefined);
  assert.match(svgOf(await renderMermaid(block.source, 420)).svg, />주문<.*>결제</s);
  lines[3] = 'pay()';
  assert.equal(mermaidAt(doc, 3), undefined);
  assert.match((await renderMermaid(parseMermaid(lines, 1, 'python').source, 420)).error, /@endmermaid/);
});

test('offline renderer handles supported diagrams, including branching graph and sequence labels', async () => {
  for (const [source, expected] of [
    ['flowchart TD; A{Valid?} -->|Yes| B[Done]; A -->|No| C[Retry]', 'Retry'],
    ['sequenceDiagram; Client->>Server: Submit; Server-->>Client: Saved', 'Saved'],
    ['stateDiagram-v2\n[*] --> Idle\nIdle --> [*]', 'Idle'],
    ['classDiagram\nAnimal <|-- Duck', 'Duck'],
    ['erDiagram\nORDER ||--|{ LINE : contains', 'contains']
  ]) {
    assert.ok(svgOf(await renderMermaid(source, 420)).svg.includes(expected));
  }
});

test('invalid, oversized and interactive input returns a bounded message rather than SVG', async () => {
  for (const source of ['', 'graph TD', 'flowchart LR; A -->', 'unrecognized; A --> B',
    'flowchart LR; A --> B; click A "https://example.com"', 'graph TD; A[<script>alert(1)</script>]',
    'graph TD; A --> B; style A fill:url(file:///etc/hosts)', 'graph LR; A[' + 'b'.repeat(4100) + ']',
    'flowchart LR; ' + Array.from({length: 42}, (_, n) => 'node' + n).join(' --> '),
    'graph LR; ' + 'A --> B;'.repeat(68)]) {
    const result = await renderMermaid(source, 420);
    assert.ok(result.error && result.error.length < 200, source);
    assert.equal(result.markdown, undefined);
  }
});
