import { readdir, realpath } from 'node:fs/promises';
import * as path from 'node:path';
import { commentBody, MAX_BYTES, parseDirective, within } from './directives';
import { inspectRaster } from './images';

export function withScale(line: string, language: string, scale: number) {
  const directive = parseDirective(line, language);
  if (!directive || !Number.isInteger(scale) || scale < 1 || scale > 100) { return; }
  if (directive.scale === scale) { return line; }
  const body = commentBody(line, language)!;
  const end = line.indexOf(body) + body.length;
  const suffix = /\d{1,3}%$/.exec(body);
  const updated = line.slice(0, end - (suffix?.[0].length ?? 0)) + (suffix ? '' : ' ') +
    scale + '%' + line.slice(end);
  const result = parseDirective(updated, language);
  if (result?.reference === directive.reference && result.scale === scale) { return updated; }
}

export async function copyName(filename: string) {
  const dir = path.dirname(filename);
  const names = new Set((await readdir(dir)).map(n => n.normalize().toLowerCase()));
  const base = path.parse(filename).name.replace(/-marked(?:-\d+)?$/i, '');
  const stem = Buffer.byteLength(base) <= 220 ? base : 'image';
  let name = stem + '-marked.png';
  for (let i = 2; names.has(name.normalize().toLowerCase()); i++) {
    name = stem + '-marked-' + i + '.png';
  }
  return path.join(dir, name);
}

export async function annotationReference(root: string, source: string, target: string) {
  const base = await realpath(root);
  if (!within(root, source) || !within(base, target)) { return; }
  const workspacePath = path.join(root, path.relative(base, target));
  const name = path.relative(path.dirname(source), workspacePath).split(path.sep).join('/');
  return name.startsWith('../') ? name : './' + name;
}

export function readAnnotation(input: unknown, width: number, height: number) {
  const prefix = 'data:image/png;base64,';
  if (typeof input !== 'string' || input.length > prefix.length + 4 * Math.ceil(MAX_BYTES / 3) ||
      !input.startsWith(prefix)) { return; }
  const data = Buffer.from(input.slice(prefix.length), 'base64');
  const raster = inspectRaster(data);
  if (raster?.suffix === 'png' && raster.width === width && raster.height === height &&
      data.subarray(-12).equals(Buffer.from('0000000049454e44ae426082', 'hex'))) { return data; }
}
