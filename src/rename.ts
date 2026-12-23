import { lstat, readFile, realpath } from 'node:fs/promises';
import * as path from 'node:path';
import type * as vs from 'vscode';
import { Directive, isImagePath, languages, parseDirective, resolveLocalPath, within } from './directives';

type VSCode = typeof vs;
type Move = { from: string; to: string; folder: boolean };
const sources = '**/*.{js,mjs,cjs,jsx,ts,mts,cts,tsx,c,h,cpp,cxx,cc,hpp,hxx,hh,cs,java,kt,kts,dart,rs,go,swift,php,py,pyw,rb,r,R,sh,bash,zsh,yaml,yml,html,htm,xml,vue,svelte,css}';
const excluded = '**/{.git,.hg,.svn,node_modules,vendor,.venv,dist,build,out,target,coverage,.vscode-test}/**';
const local = (uri: vs.Uri) => uri.scheme === 'file' && !uri.authority && !uri.query && !uri.fragment;

function moved(filename: string, moves: Move[]) {
  for (const { from, to, folder } of moves) {
    const relative = path.relative(from, filename);
    if (!relative || (folder && within(from, filename))) { return path.join(to, relative); }
  }
}

function replacement(source: string, destination: string, root: string, moves: Move[], line: string, language: string) {
  const directive = parseDirective(line, language);
  if (!directive) { return; }
  const { reference } = directive;
  const original = resolveLocalPath(source, reference);
  if (!original || !within(root, original)) { return; }
  const target = moved(original, moves);
  if (!target || !isImagePath(target) || !within(root, target)) { return; }

  let next = path.relative(path.dirname(destination), target).split(path.sep).join('/');
  if (/^[.][\/\\]/.test(reference) && !next.startsWith('../')) { next = './' + next; }
  if (reference.includes('\\') && !reference.includes('/')) { next = next.replaceAll('/', '\\'); }
  if (next === reference) { return; }
  const resolved = resolveLocalPath(destination, next);
  if (!resolved || path.relative(resolved, target)) { return; }
  return referenceEdit(line, language, directive, next);
}

function referenceEdit(line: string, language: string, directive: Directive, next: string) {
  if (/\*\/|-->/u.test(next) || !resolveLocalPath('', next)) { return; }
  const match = /@img\s+"?|!\[[^\]]*\]\(\s*(<?)/.exec(line);
  if (!match) { return; }
  const start = match.index + match[0].length;
  let end = start + directive.reference.length;
  let text = next;
  if (match[1] !== undefined) {
    end = line.slice(0, line.lastIndexOf(')')).trimEnd().length - match[1].length;
    text = next.split('/').map(s => encodeURIComponent(s).replaceAll('(', '%28').replaceAll(')', '%29')).join('/');
  }
  const result = line.slice(0, start) + text + line.slice(end);
  const updated = parseDirective(result, language);
  if (updated?.reference !== next || updated.scale !== directive.scale) { return; }
  return { start, end, text, result };
}

export function replaceImageReference(sourceLine: string, languageId: string, newReference: string): string | undefined {
  const directive = parseDirective(sourceLine, languageId);
  return directive && referenceEdit(sourceLine, languageId, directive, newReference)?.result;
}

async function plan(api: VSCode, event: vs.FileWillRenameEvent) {
  const { workspace } = api;
  const groups = new Map<string, { folder: vs.WorkspaceFolder; moves: Move[] }>();
  const destinations = new Map<string, vs.Uri>();
  for (const { oldUri, newUri } of event.files) {
    if (event.token.isCancellationRequested) { return; }
    if (!local(oldUri)) { continue; }
    destinations.set(oldUri.fsPath, newUri);
    if (!local(newUri)) { continue; }
    const folder = workspace.getWorkspaceFolder(oldUri);
    const root = folder?.uri.fsPath;
    if (!folder || !root || !local(folder.uri) || workspace.getWorkspaceFolder(newUri)?.uri.fsPath !== root ||
      !workspace.getConfiguration('commentImageViewer', folder.uri).get('updateOnRename', true)) { continue; }
    const from = oldUri.fsPath, to = newUri.fsPath;
    const file = await lstat(from).catch(() => undefined);
    if (!file || (!file.isDirectory() && !(file.isFile() && isImagePath(from) && isImagePath(to)))) { continue; }
    const base = await realpath(root);
    const dest = await realpath(path.dirname(to)).catch(() => undefined);
    if (!dest || !within(base, dest) || !within(base, await realpath(from))) { continue; }
    const group = groups.get(root) ?? { folder, moves: [] };
    group.moves.push({ from, to, folder: file.isDirectory() });
    groups.set(root, group);
  }

  const candidates = new Map<vs.TextDocument, { version: number; changes: vs.TextEdit[] }>();
  for (const [root, { folder, moves }] of groups) {
    moves.sort((a, b) => b.from.length - a.from.length);
    const base = await realpath(root);
    const open = new Map(workspace.textDocuments.filter(doc => local(doc.uri) && languages.includes(doc.languageId))
      .map(doc => [doc.uri.fsPath, doc]));
    const uris = new Map([...open.values()].map(doc => [doc.uri.fsPath, doc.uri]));
    const query = new api.RelativePattern(folder, sources);
    for (const uri of await workspace.findFiles(query, excluded, 3000, event.token)) { uris.set(uri.fsPath, uri); }

    async function collect(uri: vs.Uri) {
      if (!local(uri) || workspace.getWorkspaceFolder(uri)?.uri.fsPath !== root) { return; }
      const filename = uri.fsPath;
      const stat = await lstat(filename);
      if (!stat.isFile() || stat.size > 2_000_000 || !within(base, await realpath(filename))) { return; }
      const to = destinations.get(filename);
      if (to && (!local(to) || workspace.getWorkspaceFolder(to)?.uri.fsPath !== root ||
        !within(base, await realpath(path.dirname(to.fsPath))))) { return; }
      const destination = to?.fsPath ?? moved(filename, moves) ?? filename;
      let doc = open.get(filename);
      if (!doc) {
        const bytes = await readFile(filename);
        if (bytes.includes(0) || (!bytes.includes('@img') && !bytes.includes('!['))) { return; }
        doc = await workspace.openTextDocument(uri);
      }
      if (doc.isClosed || !languages.includes(doc.languageId) || doc.lineCount > 50000 || event.token.isCancellationRequested) { return; }
      const text = doc.getText();
      if (text.length > 2_000_000) { return; }
      const changes: vs.TextEdit[] = [];
      const lines = text.split(/\r\n|\n|\r/);
      for (let i = 0; i < lines.length; i++) {
        const update = replacement(filename, destination, root, moves, lines[i], doc.languageId);
        if (update) {
          const range = new api.Range(i, update.start, i, update.end);
          changes.push(api.TextEdit.replace(range, update.text));
        }
      }
      if (changes.length) { candidates.set(doc, { version: doc.version, changes }); }
    }

    const queue = uris.values();
    await Promise.all(Array.from({ length: 8 }, async () => {
      for (const uri of queue) {
        if (event.token.isCancellationRequested) { return; }
        await collect(uri).catch(() => undefined);
      }
    }));
  }

  if (!workspace.isTrusted || event.token.isCancellationRequested) { return; }
  const edits = new api.WorkspaceEdit();
  for (const [doc, { version, changes }] of candidates) {
    if (!doc.isClosed && doc.version === version) { edits.set(doc.uri, changes); }
  }
  return edits.size ? edits : undefined;
}

export function registerImageRenames(context: vs.ExtensionContext, api: VSCode = require('vscode')) {
  context.subscriptions.push(api.workspace.onWillRenameFiles(event => {
    if (api.workspace.isTrusted) { event.waitUntil(plan(api, event).catch(() => undefined)); }
  }));
}
