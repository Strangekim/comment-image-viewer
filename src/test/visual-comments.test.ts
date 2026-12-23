import * as assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as vscode from 'vscode';

async function hover(uri: vscode.Uri, line: number) {
  const results = await vscode.commands.executeCommand<vscode.Hover[]>('vscode.executeHoverProvider',
    uri, new vscode.Position(line, 5));
  return results.flatMap(h => h.contents).map(c => typeof c === 'string' ? c : c.value).join('\n');
}

suite('Visual comments in a workspace', () => {
  let root: string;
  let folder: string;
  const uri = (name: string) => vscode.Uri.file(path.join(folder, name));

  setup(async () => {
    const extension = vscode.extensions.getExtension('Strangekim.comment-image-viewer');
    assert.ok(extension);
    await extension.activate();
    root = vscode.workspace.workspaceFolders![0].uri.fsPath;
    folder = await fs.mkdtemp(path.join(root, 'visual-comments-'));
  });

  teardown(async () => {
    if (!folder) { return; }
    for (const doc of vscode.workspace.textDocuments) {
      if (doc.isDirty && doc.uri.fsPath.startsWith(folder + path.sep)) { await doc.save(); }
    }
    const tabs = vscode.window.tabGroups.all.flatMap(group => group.tabs).filter(tab =>
      tab.input instanceof vscode.TabInputText && tab.input.uri.fsPath.startsWith(folder + path.sep));
    if (tabs.length) { await vscode.window.tabGroups.close(tabs); }
    await fs.rm(folder, { recursive: true, force: true, maxRetries: 6, retryDelay: 100 });
  });

  test('Mermaid hover renders a diagram inside a block and reports malformed inline diagrams', async () => {
    const file = uri('checkout.js');
    const source = [
      '// @mermaid', '// flowchart LR', '// Cart --> Checkout --> Paid', '// @endmermaid',
      'const total = 10;', '// @mermaid graph LR; Cart -->'
    ].join('\n');
    await fs.writeFile(file.fsPath, source);
    const { document } = await vscode.window.showTextDocument(file);
    const result = await hover(file, 2);
    const diagram = /!\[Mermaid diagram\]\(data:image\/svg\+xml;base64,([\w+/=]+)/.exec(result);
    assert.ok(diagram, result.slice(0, 200));
    const svg = Buffer.from(diagram[1], 'base64').toString();
    assert.match(svg, />Cart<.*>Checkout<.*>Paid</s);
    assert.doesNotMatch(await hover(file, 4), /Mermaid diagram/);
    assert.match(await hover(file, 5), /Mermaid syntax/);
    assert.equal(document.getText(), source);
    assert.equal(document.isDirty, false);
  });

  test('workspace image moves update dirty and previously unopened sources, preserving syntax and scale', async () => {
    const active = uri('checkout.js'), hidden = uri('invoice.js');
    const before = uri('cart.png'), after = uri('screens/cart-panel.png');
    await fs.mkdir(path.dirname(after.fsPath));
    await fs.copyFile(path.join(root, 'sample2.png'), before.fsPath);
    await fs.writeFile(active.fsPath, '// @img "./cart.png" 65%\nconst count = 1;');
    await fs.writeFile(hidden.fsPath, '// ![Cart](./cart.png) 75%\n');
    const editor = await vscode.window.showTextDocument(active);
    assert.ok(await editor.edit(edit => edit.replace(editor.document.lineAt(1).range, 'const count = 2;')));
    assert.ok(editor.document.isDirty);
    assert.ok(!vscode.workspace.textDocuments.some(doc => doc.uri.fsPath === hidden.fsPath));

    const move = new vscode.WorkspaceEdit();
    move.renameFile(before, after);
    assert.ok(await vscode.workspace.applyEdit(move));
    const other = await vscode.workspace.openTextDocument(hidden);
    assert.equal(editor.document.lineAt(0).text, '// @img "./screens/cart-panel.png" 65%');
    assert.equal(editor.document.lineAt(1).text, 'const count = 2;');
    assert.equal(other.lineAt(0).text, '// ![Cart](./screens/cart-panel.png) 75%');
    assert.match(await hover(active, 0), /cart-panel\.png\|width=/);
    assert.ok((await fs.stat(after.fsPath)).isFile());
  });
});
