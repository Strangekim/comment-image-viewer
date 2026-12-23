import { lstat, readdir, realpath } from 'node:fs/promises';
import * as path from 'node:path';
import type * as vs from 'vscode';
import { isImagePath, within } from './directives';

function validPart(part: string): boolean {
  return !!part && part.trim() === part && !part.endsWith('.') && Buffer.byteLength(part) <= 255 &&
    !/[<>:"/\\|?*\p{Cc}\u2028\u2029]/u.test(part) &&
    !/^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(part);
}

function subfolder(value: string): string[] | undefined {
  if (!value || /^[/\\]/.test(value)) { return; }
  const parts = value.replace(/^\.([/\\]|$)/, '').replace(/[/\\]$/, '');
  if (!parts) { return []; }
  const segments = parts.split(/[/\\]/);
  if (segments.every(validPart)) { return segments; }
}

function imageStem(input: string, suffix: string): string | undefined {
  let name = input.trim();
  if (isImagePath(name)) {
    if (path.extname(name).slice(1).toLowerCase().replace(/^jpeg$/, 'jpg') !== suffix) { return; }
    name = name.slice(0, name.lastIndexOf('.'));
  }
  if (validPart(name) && Buffer.byteLength(name + '.' + suffix) <= 255) { return name; }
}

async function filesIn(root: string, source: string, parts: string[]): Promise<Set<string> | undefined> {
  if (!within(root, source) || !within(await realpath(root), await realpath(source))) { return; }
  let folder = source;
  try {
    for (const part of parts) {
      folder = path.join(folder, part);
      if (!(await lstat(folder)).isDirectory()) { return; }
    }
    return new Set((await readdir(folder)).map(name => name.normalize().toLowerCase()));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') { return new Set(); }
    throw error;
  }
}

export class PasteFiles {
  private readonly next = new Map<string, number>();

  async destination(api: typeof vs, doc: vs.TextDocument, root: string, suffix: string,
    token: vs.CancellationToken): Promise<string | undefined> {
    const config = api.workspace.getConfiguration('commentImageViewer', doc.uri);
    const parts = subfolder(config.get('pasteFolder', '.images'));
    if (!parts) {
      void api.window.showWarningMessage('Choose a subfolder in the Paste Folder setting or enter "." to save beside the source.');
      return;
    }
    const prompt = config.get('promptForName', false);
    let stem = 'image';
    if (prompt) {
      const input = await api.window.showInputBox({
        title: 'Save image in ' + (parts.join('/') || 'the source folder'),
        prompt: 'Enter a name for the .' + suffix + ' image. Duplicate names get a number.',
        value: stem,
        validateInput: value => imageStem(value, suffix) ? undefined : 'Enter a valid file name without a path.'
      }, token);
      const name = input && imageStem(input, suffix);
      if (!name || token.isCancellationRequested) { return; }
      stem = name;
    }

    const folder = path.dirname(doc.uri.fsPath);
    const existing = await filesIn(root, folder, parts);
    if (token.isCancellationRequested) { return; }
    if (!existing) {
      void api.window.showWarningMessage('Choose a folder inside the workspace without symbolic links for pasted images.');
      return;
    }

    const key = path.join(folder, ...parts, stem + '.' + suffix);
    let number = prompt ? 1 : this.next.get(key) ?? 1;
    let file: string;
    do {
      file = stem + (number === 1 ? '' : '-' + number) + '.' + suffix;
      number++;
    } while (existing.has(file.normalize().toLowerCase()));
    if (!validPart(file)) { return; }
    if (!prompt) { this.next.set(key, number); }
    return './' + [...parts, file].join('/');
  }
}
