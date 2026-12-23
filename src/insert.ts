import { randomUUID } from 'node:crypto';
import { realpath, stat } from 'node:fs/promises';
import * as path from 'node:path';
import type * as vs from 'vscode';
import { formatDirective, isImagePath, languages, MAX_BYTES, resolveLocalPath, within } from './directives';

type VSCode = typeof vs;
type Insertion = { text: string; fileEdit?: vs.WorkspaceEdit };
const imageTypes = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];

function imageSuffix(bytes: Uint8Array): string | undefined {
  const head = Buffer.from(bytes.subarray(0, 12));
  if (head.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) { return 'png'; }
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) { return 'jpg'; }
  if (/^GIF8[79]a/.test(head.toString('latin1'))) { return 'gif'; }
  if (/^RIFF[\s\S]{4}WEBP/.test(head.toString('latin1'))) { return 'webp'; }
}

async function droppedUri(api: VSCode, list: vs.DataTransferItem): Promise<vs.Uri | undefined> {
  const entries = (await list.asString()).split(/\r?\n/).filter(line => line && !line.startsWith('#'));
  if (entries.length === 1) { return api.Uri.parse(entries[0], true); }
}

async function insertion(api: VSCode, doc: vs.TextDocument, position: vs.Position,
  data: vs.DataTransfer, token: vs.CancellationToken): Promise<Insertion | undefined> {
  const workspace = api.workspace;
  const root = workspace.getWorkspaceFolder(doc.uri)?.uri;
  if (!workspace.isTrusted || !root || root.scheme !== 'file' || root.authority || doc.uri.authority ||
    doc.uri.scheme !== 'file' || token.isCancellationRequested || !doc.lineAt(position.line).isEmptyOrWhitespace) {
    return;
  }

  try {
    const folder = path.dirname(doc.uri.fsPath);
    const workspaceRoot = await realpath(root.fsPath);
    if (!within(workspaceRoot, await realpath(folder))) { return; }

    const files = Array.from(data, ([, item]) => item.asFile()).filter((f): f is vs.DataTransferFile => !!f);
    if (files.length > 1) { return; }
    const file = files[0];
    const list = data.get('text/uri-list');
    const uri = list ? await droppedUri(api, list) : file?.uri;
    if (uri) {
      if (uri.scheme !== 'file' || uri.authority || uri.query || uri.fragment || !isImagePath(uri.fsPath) ||
        !within(root.fsPath, uri.fsPath) || !within(workspaceRoot, await realpath(uri.fsPath))) { return; }
      const reference = path.relative(folder, uri.fsPath).split(path.sep).join('/');
      const resolved = resolveLocalPath(doc.uri.fsPath, reference);
      if (!resolved || path.relative(resolved, uri.fsPath) || /[\r\n\u2028\u2029]|\*\/|-->/.test(reference)) { return; }
      const info = await stat(uri.fsPath);
      if (!info.isFile() || !info.size || info.size > MAX_BYTES || token.isCancellationRequested) { return; }
      return { text: formatDirective(doc.languageId, reference) };
    }

    if (!file || list || token.isCancellationRequested ||
      (!imageTypes.some(type => data.get(type)) && !isImagePath(file.name))) { return; }
    const bytes = await file.data();
    const suffix = imageSuffix(bytes);
    if (!suffix || bytes.length > MAX_BYTES || token.isCancellationRequested) { return; }
    const name = 'comment-image-' + randomUUID() + '.' + suffix;
    const fileEdit = new api.WorkspaceEdit();
    fileEdit.createFile(api.Uri.file(path.join(folder, name)), { contents: bytes, overwrite: false });
    return { text: formatDirective(doc.languageId, './' + name), fileEdit };
  } catch {
    return;
  }
}

export function registerInsertProviders(context: vs.ExtensionContext, api: VSCode = require('vscode')): void {
  const selector = languages.map(language => ({ scheme: 'file', language }));
  const kind = api.DocumentDropOrPasteEditKind.Empty.append('commentImageViewer', 'image');
  const mimeTypes = ['text/uri-list', ...imageTypes, 'files'];
  const title = 'Insert Image Comment';

  context.subscriptions.push(
    api.languages.registerDocumentPasteEditProvider(selector, {
      async provideDocumentPasteEdits(document, ranges, transfer, request, token) {
        if (ranges.length !== 1 || !ranges[0].isEmpty) { return; }
        if (request.triggerKind === api.DocumentPasteTriggerKind.Automatic && transfer.get('text/plain')) { return; }
        const version = document.version;
        const result = await insertion(api, document, ranges[0].start, transfer, token);
        if (!result || document.version !== version || token.isCancellationRequested) { return; }
        const edit = new api.DocumentPasteEdit(result.text, title, kind);
        edit.additionalEdit = result.fileEdit;
        return [edit];
      }
    }, { pasteMimeTypes: mimeTypes, providedPasteEditKinds: [kind] }),
    api.languages.registerDocumentDropEditProvider(selector, {
      async provideDocumentDropEdits(document, position, transfer, token) {
        const version = document.version;
        const result = await insertion(api, document, position, transfer, token);
        if (!result || document.version !== version || token.isCancellationRequested) { return; }
        const edit = new api.DocumentDropEdit(result.text, title, kind);
        edit.additionalEdit = result.fileEdit;
        return edit;
      }
    }, { dropMimeTypes: mimeTypes, providedDropEditKinds: [kind] })
  );
}
