import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { languages, parseDirective } from './directives';
import { inspectImage, inspectRaster } from './images';
import { copyName, readAnnotation, withScale } from './edits';
import { replaceImageReference } from './rename';

const editCommand = 'commentImageViewer.edit';
const title = 'Resize or Annotate Image';
type Source = { doc: vscode.TextDocument; line: number };

function locate(arg?: vscode.CommentThread | Source): Source | undefined {
  if (arg && 'doc' in arg) { return arg; }
  if (arg?.uri && arg.range) {
    const doc = vscode.workspace.textDocuments.find(d => d.uri.toString() === arg.uri.toString());
    if (doc) { return { doc, line: arg.range.start.line }; }
    return;
  }
  const editor = vscode.window.activeTextEditor;
  if (editor) { return { doc: editor.document, line: editor.selection.active.line }; }
}

export function registerImageEditor(context: vscode.ExtensionContext, supported: (doc: vscode.TextDocument) => boolean) {
  context.subscriptions.push(
    vscode.commands.registerCommand(editCommand, async (arg?: vscode.CommentThread | Source) => {
      const target = locate(arg);
      if (!target || !supported(target.doc) || target.doc.isClosed || target.line >= target.doc.lineCount ||
          !parseDirective(target.doc.lineAt(target.line).text, target.doc.languageId)) {
        void vscode.window.showInformationMessage('Place the cursor on an image comment.');
        return;
      }
      try { await openEditor(context, target); }
      catch (error) { void vscode.window.showErrorMessage(String(error)); }
    }),
    vscode.languages.registerCodeActionsProvider(languages.map(language => ({ language, scheme: 'file' })), {
      provideCodeActions(doc, range) {
        const line = range.start.line;
        if (!supported(doc) || !parseDirective(doc.lineAt(line).text, doc.languageId)) { return; }
        const action = new vscode.CodeAction(title, vscode.CodeActionKind.Refactor);
        action.command = { command: editCommand, title, arguments: [{ doc, line }] };
        return [action];
      }
    }, { providedCodeActionKinds: [vscode.CodeActionKind.Refactor] })
  );
}

async function openEditor(context: vscode.ExtensionContext, { doc, line }: Source) {
  const version = doc.version;
  const source = doc.lineAt(line);
  const original = parseDirective(source.text, doc.languageId)!;
  const root = vscode.workspace.getWorkspaceFolder(doc.uri)?.uri.fsPath ?? path.dirname(doc.uri.fsPath);
  const image = await inspectImage(root, doc.uri.fsPath, original.reference);
  if ('error' in image) { throw new Error(image.error); }
  const media = vscode.Uri.joinPath(context.extensionUri, 'media');
  const [bytes, html] = await Promise.all([
    readFile(image.filename), readFile(path.join(media.fsPath, 'editor.html'), 'utf8')
  ]);
  const type = inspectRaster(bytes);
  if (!type) { throw new Error('Image is too large or unreadable.'); }
  const panel = vscode.window.createWebviewPanel('commentImageViewer.editor',
    'Edit ' + path.basename(image.filename), vscode.ViewColumn.Active,
    { enableScripts: true, localResourceRoots: [media], retainContextWhenHidden: true });
  context.subscriptions.push(panel);
  const view = panel.webview;
  const nonce = randomBytes(18).toString('base64');
  let busy = false;
  const listener = view.onDidReceiveMessage(async message => {
    if (!message || busy) { return; }
    if (message.type === 'ready') {
      const mime = type.suffix === 'jpg' ? 'jpeg' : type.suffix;
      await view.postMessage({ type: 'open', url: 'data:image/' + mime + ';base64,' + bytes.toString('base64'),
        scale: original.scale, limit: vscode.workspace.getConfiguration('commentImageViewer', doc.uri).get('maxWidth', 420) });
      return;
    }
    if (message.type === 'cancel') { panel.dispose(); return; }
    if (message.type !== 'apply') { return; }
    busy = true;
    try {
      let changed = withScale(source.text, doc.languageId, message.scale);
      if (!changed) { throw new Error('Choose a scale from 1% to 100%.'); }
      const edit = new vscode.WorkspaceEdit();
      if (message.png !== undefined) {
        const data = readAnnotation(message.png, image.width, image.height);
        if (!data) { throw new Error('Could not save this PNG. Use an image under 5 MiB with its original dimensions.'); }
        const target = await copyName(image.filename);
        let name = path.relative(path.dirname(doc.uri.fsPath), target).split(path.sep).join('/');
        if (!name.startsWith('../')) { name = './' + name; }
        changed = replaceImageReference(changed, doc.languageId, name);
        if (!changed) { throw new Error('Could not update this image path.'); }
        edit.createFile(vscode.Uri.file(target), { contents: data, overwrite: false });
      }
      const current = await inspectImage(root, doc.uri.fsPath, original.reference);
      if ('error' in current || current.filename !== image.filename || current.modified !== image.modified ||
          !vscode.workspace.isTrusted || doc.isClosed || doc.version !== version) {
        throw new Error('The image or source changed. Reopen the editor from the current comment.');
      }
      if (changed !== source.text) {
        edit.replace(doc.uri, source.range, changed);
        if (!await vscode.workspace.applyEdit(edit)) { throw new Error('Save failed. Check folder permissions and try again.'); }
      }
      panel.dispose();
      await vscode.window.showTextDocument(doc, { preserveFocus: false });
    } catch (error) {
      busy = false;
      void view.postMessage({ type: 'error', text: error instanceof Error ? error.message : 'Could not save the image.' });
    }
  });
  panel.onDidDispose(() => listener.dispose());
  view.html = html.replaceAll('CIV_NONCE', nonce)
    .replace('CIV_SCRIPT', view.asWebviewUri(vscode.Uri.joinPath(media, 'editor.js')).toString());
}
