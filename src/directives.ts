import * as path from 'node:path';

const slashes = ['javascript', 'javascriptreact', 'typescript', 'typescriptreact',
  'c', 'cpp', 'csharp', 'java', 'kotlin', 'dart', 'rust', 'go', 'swift', 'php'];
const hashes = ['python', 'ruby', 'r', 'shellscript', 'yaml'];
const markup = ['html', 'xml', 'vue', 'svelte'];
export const languages = [...slashes, ...hashes, ...markup, 'css'];
export const MAX_BYTES = 5 * 1024 * 1024;

export function formatDirective(languageId: string, relativePath: string): string {
  const text = `@img ${relativePath} 100%`;
  if (markup.includes(languageId)) { return `<!-- ${text} -->`; }
  if (languageId === 'css') { return `/* ${text} */`; }
  return `${hashes.includes(languageId) ? '#' : '//'} ${text}`;
}

export interface Directive {
  reference: string;
  scale: number;
}

export function commentBody(line: string, languageId: string): string | undefined {
  if (line.length > 4096) { return; }
  const text = line.trim();
  let body: string;
  if (slashes.includes(languageId) && text.startsWith('//')) {
    body = text.slice(2).trim();
  } else if (hashes.includes(languageId) && text.startsWith('#')) {
    body = text.slice(1).trim();
  } else if (markup.includes(languageId) && text.startsWith('<!--') && text.endsWith('-->')) {
    body = text.slice(4, -3).trim();
  } else if ((slashes.includes(languageId) || languageId === 'css') &&
    text.startsWith('/*') && text.endsWith('*/')) {
    body = text.slice(2, -2).trim();
  } else { return; }

  return body;
}

export function parseDirective(line: string, languageId: string): Directive | undefined {
  if (line.length > 4096 || (!line.includes('@img') && !line.includes('!['))) { return; }
  let body = commentBody(line, languageId);
  if (!body) { return; }
  const matched = /\s+(\d{1,3})%$/.exec(body);
  const scale = matched ? Number(matched[1]) : 100;
  if (scale < 1 || scale > 100) { return; }
  if (matched) { body = body.slice(0, matched.index); }
  const native = /^@img\s+(.+)$/.exec(body);
  const markdown = /^!\[[^\]]*\]\((.+)\)$/.exec(body);
  const match = native ?? markdown;
  if (!match) { return; }
  let reference = match[1].trim();
  if (markdown) {
    if (reference.startsWith('<') && reference.endsWith('>')) { reference = reference.slice(1, -1); }
    try { reference = decodeURIComponent(reference); } catch { return; }
  } else if (reference.startsWith('"') && reference.endsWith('"')) {
    reference = reference.slice(1, -1);
  }
  if (!isImagePath(reference)) { return; }
  return { reference, scale };
}

export function isImagePath(filename: string): boolean {
  return /\.(?:png|jpe?g|gif|webp)$/i.test(filename);
}

export function resolveLocalPath(sourceFile: string, reference: string): string | undefined {
  if (!isImagePath(reference) || /^[/\\]|[:\0\r\n\u2028\u2029]/.test(reference)) { return; }
  return path.resolve(path.dirname(sourceFile), reference.replace(/\\/g, '/'));
}

export function within(root: string, target: string): boolean {
  const rel = path.relative(root, target);
  return rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel);
}

export function previewSize(width: number, height: number, scale: number, limit: number) {
  const ratio = Math.min(scale / 100, limit / width, 280 / height);
  return { width: Math.max(1, Math.round(width * ratio)), height: Math.max(1, Math.round(height * ratio)) };
}
