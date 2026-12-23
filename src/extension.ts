import * as path from 'node:path';
import * as vscode from 'vscode';
import { languages, parseDirective, previewSize, resolveLocalPath } from './directives';
import { ImageInfo, ImageResult, inspectImage } from './images';
import { registerInsertProviders } from './insert';
import { registerImageRenames } from './rename';
import { registerImageEditor } from './editor';
import { parseMermaid, mermaidAt, renderMermaid } from './mermaid';

const section = 'commentImageViewer';
const maxThreads = 16;
const delay = 160;
const config = (doc: vscode.TextDocument) => vscode.workspace.getConfiguration(section, doc.uri);

function supported(doc: vscode.TextDocument) {
  return vscode.workspace.isTrusted && doc.uri.scheme === 'file' && !doc.uri.authority &&
    languages.includes(doc.languageId);
}

function inspect(doc: vscode.TextDocument, reference: string) {
  const root = vscode.workspace.getWorkspaceFolder(doc.uri)?.uri.fsPath ?? path.dirname(doc.uri.fsPath);
  return inspectImage(root, doc.uri.fsPath, reference);
}

function markdown(doc: vscode.TextDocument, image: ImageInfo, scale: number) {
  const limit = config(doc).get<number>('maxWidth', 420);
  const { width, height } = previewSize(image.width, image.height, scale, limit);
  const url = vscode.Uri.file(image.filename).toString().replace(/\(/g, '%28').replace(/\)/g, '%29');
  return new vscode.MarkdownString(`![Image preview](${url}|width=${width},height=${height})`);
}

type Entry = { thread: vscode.CommentThread; key: string; modified: number };
type Preview = {
  range: vscode.Range; body: vscode.MarkdownString; name: string; modified: number; diagram?: boolean;
};

class Previews implements vscode.Disposable {
  private entries: Entry[] = [];
  private timer?: NodeJS.Timeout;
  private revision = 0;
  private cache = new Map<string, Promise<ImageResult>>();
  private referencedLines = new Set<number>();

  constructor(private doc: vscode.TextDocument, private controller: vscode.CommentController) {}

  dispose() {
    ++this.revision;
    clearTimeout(this.timer);
    this.cache.clear();
    for (const { thread } of this.entries) { thread.dispose(); }
    this.entries = [];
  }

  edited(changes: readonly vscode.TextDocumentContentChangeEvent[]) {
    if (changes.some(change => {
      if (!change.range.isSingleLine || /[\r\n]/.test(change.text)) { return true; }
      const line = change.range.start.line;
      if (line >= this.doc.lineCount || this.referencedLines.has(line)) { return true; }
      const text = this.doc.lineAt(line).text;
      return /@img|!\[|@(?:end)?mermaid/.test(text);
    })) { this.schedule(); }
  }

  imageChanged(uri: vscode.Uri) {
    let refresh = false;
    for (const reference of this.cache.keys()) {
      const resolved = resolveLocalPath(this.doc.uri.fsPath, reference);
      if (resolved && !path.relative(resolved, uri.fsPath)) {
        this.cache.delete(reference);
        refresh = true;
      }
    }
    if (refresh) { this.schedule(); }
  }

  schedule(reset = false) {
    clearTimeout(this.timer);
    if (reset) { this.cache.clear(); }
    const revision = ++this.revision;
    this.timer = setTimeout(() => {
      this.update(revision).catch(err => console.error('Comment Image Viewer refresh failed', err));
    }, delay);
  }

  private async update(revision: number) {
    const doc = this.doc;
    if (doc.isClosed || !supported(doc)) { return; }
    const pending: Promise<Preview | undefined>[] = [];
    this.referencedLines.clear();
    const cache = new Map<string, Promise<ImageResult>>();
    if (doc.lineCount <= 50000 && doc.offsetAt(doc.lineAt(doc.lineCount - 1).range.end) <= 2000000) {
      const lines = doc.getText().split(/\r\n|\n|\r/);
      for (let i = 0; i < lines.length && pending.length < maxThreads; i++) {
        if (lines[i].includes('@mermaid')) {
          const block = parseMermaid(lines, i, doc.languageId);
          if (block) {
            for (let n = i; n <= block.end; n++) { this.referencedLines.add(n); }
            i = block.end;
            const range = doc.lineAt(i).range;
            pending.push(renderMermaid(block.source, config(doc).get('maxWidth', 420)).then(result =>
              'error' in result ? undefined : {
                range, diagram: true, name: 'Mermaid', modified: 0, body: new vscode.MarkdownString(result.markdown)
              }));
            continue;
          }
        }
        const directive = parseDirective(lines[i], doc.languageId);
        if (!directive) { continue; }
        this.referencedLines.add(i);
        const { reference, scale } = directive;
        const range = doc.lineAt(i).range;
        const lookup = cache.get(reference) ?? this.cache.get(reference) ?? inspect(doc, reference);
        cache.set(reference, lookup);
        pending.push(lookup.then(image => 'error' in image ? undefined : {
          range, name: path.basename(reference), modified: image.modified, body: markdown(doc, image, scale)
        }));
      }
    }
    this.cache = cache;
    const rows = await Promise.all(pending);
    if (doc.isClosed || this.revision !== revision) { return; }
    const remaining = new Set(this.entries);
    const next: Entry[] = [];
    for (const row of rows) {
      if (!row) { continue; }
      const { name, body, range, modified, diagram } = row;
      const key = body.value;
      const previous = this.entries.find(e => remaining.has(e) && e.key === key && e.modified === modified);
      if (previous) {
        if (!previous.thread.range?.isEqual(range)) { previous.thread.range = range; }
        remaining.delete(previous);
        next.push(previous);
      } else {
        const thread = this.controller.createCommentThread(doc.uri, range, [{
          body, mode: vscode.CommentMode.Preview, author: { name }
        }]);
        thread.canReply = false;
        thread.label = diagram ? 'Diagram preview' : 'Image preview';
        if (!diagram) { thread.contextValue = 'commentImageViewer.image'; }
        thread.collapsibleState = vscode.CommentThreadCollapsibleState.Expanded;
        next.push({ thread, key, modified });
      }
    }
    for (const item of remaining) { item.thread.dispose(); }
    this.entries = next;
  }
}

export function activate(context: vscode.ExtensionContext) {
  let enabled = true;
  const controller = vscode.comments.createCommentController(section, 'Comment Image Viewer');
  const sessions = new Map<vscode.TextDocument, Previews>();
  const selector = languages.map(language => ({ language, scheme: 'file' }));
  const active = (doc: vscode.TextDocument) => enabled && supported(doc) && config(doc).get('mode') !== 'off';

  function sync(reset = false) {
    const visible = new Set(vscode.window.visibleTextEditors.map(e => e.document)
      .filter(doc => active(doc) && config(doc).get('mode', 'inline') === 'inline'));
    for (const [doc, session] of sessions) {
      if (!visible.has(doc)) {
        session.dispose();
        sessions.delete(doc);
      }
    }
    for (const doc of visible) {
      let session = sessions.get(doc);
      if (!session) {
        session = new Previews(doc, controller);
        sessions.set(doc, session);
        session.schedule();
      } else if (reset) { session.schedule(true); }
    }
  }

  const watcher = vscode.workspace.createFileSystemWatcher('**/*.{[pP][nN][gG],[jJ][pP][gG],[jJ][pP][eE][gG],[gG][iI][fF],[wW][eE][bB][pP]}');
  const reload = () => sync(true);
  const imageChanged = (uri: vscode.Uri) => {
    for (const session of sessions.values()) { session.imageChanged(uri); }
  };
  context.subscriptions.push(
    { dispose() { for (const session of sessions.values()) { session.dispose(); } sessions.clear(); } },
    controller, watcher, watcher.onDidCreate(imageChanged), watcher.onDidChange(imageChanged), watcher.onDidDelete(imageChanged),
    vscode.workspace.onDidGrantWorkspaceTrust(reload),
    vscode.workspace.onDidChangeWorkspaceFolders(reload),
    vscode.workspace.onDidChangeConfiguration(e => { if (e.affectsConfiguration(section)) { reload(); } }),
    vscode.window.onDidChangeVisibleTextEditors(() => sync()),
    vscode.workspace.onDidChangeTextDocument(e => {
      if (e.contentChanges.length > 0) { sessions.get(e.document)?.edited(e.contentChanges); }
    }),
    vscode.workspace.onDidCloseTextDocument(doc => {
      sessions.get(doc)?.dispose();
      sessions.delete(doc);
    }),
    vscode.commands.registerCommand(section + '.toggle', () => { enabled = !enabled; sync(); }),
    vscode.commands.registerCommand(section + '.refresh', reload),
    vscode.commands.registerCommand(section + '.open', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) { return; }
      const doc = editor.document;
      const directive = supported(doc) && parseDirective(doc.lineAt(editor.selection.active.line).text, doc.languageId);
      if (!directive) { void vscode.window.showInformationMessage('Place the cursor on a local image comment.'); return; }
      const image = await inspect(doc, directive.reference);
      if ('error' in image) { void vscode.window.showWarningMessage(image.error); return; }
      await vscode.commands.executeCommand('vscode.open', vscode.Uri.file(image.filename), vscode.ViewColumn.Beside);
    }),
    vscode.languages.registerHoverProvider(selector, {
      async provideHover(doc, position, token) {
        if (!active(doc)) { return; }
        const line = doc.lineAt(position.line);
        const directive = parseDirective(line.text, doc.languageId);
        const version = doc.version;
        if (!directive) {
          const block = mermaidAt(doc, position.line);
          if (!block) { return; }
          const result = await renderMermaid(block.source, config(doc).get('maxWidth', 420));
          if (doc.version !== version || token.isCancellationRequested || !active(doc)) { return; }
          return new vscode.Hover('error' in result ? result.error : new vscode.MarkdownString(result.markdown), line.range);
        }
        const image = await inspect(doc, directive.reference);
        if (doc.version !== version || token.isCancellationRequested || !active(doc)) { return; }
        return new vscode.Hover('error' in image ? image.error : markdown(doc, image, 100), line.range);
      }
    })
  );
  registerInsertProviders(context);
  registerImageRenames(context);
  registerImageEditor(context, supported);
  sync();
}
