import * as assert from 'node:assert/strict';
import * as path from 'node:path';
import * as vscode from 'vscode';

const settle = () => new Promise(resolve => setTimeout(resolve, 450));
const id = 'Strangekim.comment-image-viewer';
const command = 'commentImageViewer.toggle';
const execute = vscode.commands.executeCommand;

suite('Comment Image Viewer in VS Code', () => {
  let editor: vscode.TextEditor;
  let original: string;

  setup(async () => {
    const extension = vscode.extensions.getExtension(id);
    assert.ok(extension);
    await extension.activate();
    const fixture = vscode.Uri.file(path.join(extension.extensionPath, 'test', 'test.js'));
    editor = await vscode.window.showTextDocument(fixture);
    original = editor.document.getText();
    await settle();
  });

  teardown(async () => {
    await execute('workbench.action.revertAndCloseActiveEditor');
  });

  async function preview() {
    const hovers = await execute<vscode.Hover[]>('vscode.executeHoverProvider',
      editor.document.uri, new vscode.Position(0, 5));
    return hovers.flatMap(h => h.contents)
      .map(c => typeof c === 'string' ? c : c.value)
      .find(text => text.includes('![Image preview]'));
  }

  test('real image hover, toggle and refresh are read only', async () => {
    assert.match((await preview()) ?? '', /sample2\.png\|width=187,height=280/);
    try {
      await execute(command);
      assert.equal(await preview(), undefined);
    } finally {
      await execute(command);
    }
    await execute('commentImageViewer.refresh');
    await settle();
    assert.ok(await preview());
    assert.equal(editor.document.getText(), original);
    assert.equal(editor.document.isDirty, false);
  });

  test('typing twice below preview keeps both cursors and undo restores the source', async () => {
    editor.selections = [new vscode.Selection(1, 6, 1, 6), new vscode.Selection(2, 6, 2, 6)];
    await execute('type', { text: 'x' });
    await settle();
    assert.equal(editor.selections.length, 2);
    await execute('type', { text: 'y' });
    await settle();
    assert.equal(editor.document.lineAt(1).text, 'const xyvalue = "try editing this line";');
    assert.equal(editor.document.lineAt(2).text, 'const xysecond = "test";');
    await execute('undo');
    if (editor.document.getText() !== original) { await execute('undo'); }
    await settle();
    assert.equal(editor.document.getText(), original);
  });

  test('Enter and insertion in the middle of a line keep normal offsets', async () => {
    editor.selection = new vscode.Selection(1, 6, 1, 6);
    await execute('type', { text: '\n' });
    await settle();
    assert.equal(editor.selection.active.line, 2);
    assert.equal(editor.document.lineAt(2).text.trimStart(), 'value = "try editing this line";');
    const target = editor.document.lineAt(2).text.indexOf('value') + 2;
    editor.selection = new vscode.Selection(2, target, 2, target);
    await execute('type', { text: 'Z' });
    await settle();
    assert.match(editor.document.lineAt(2).text, /vaZlue/);
    assert.equal(editor.selection.active.character, target + 1);
    await execute('cursorLeft');
    await settle();
    assert.equal(editor.selection.active.character, target);
    await execute('cursorRight');
    await settle();
    assert.equal(editor.selection.active.character, target + 1);
  });

  test('a selection across code survives refresh and the next replacement', async () => {
    const selection = new vscode.Selection(1, 11, 1, 6);
    editor.selection = selection;
    await execute('commentImageViewer.refresh');
    await settle();
    assert.ok(editor.selection.isReversed && editor.selection.isEqual(selection));
    await execute('type', { text: 'other' });
    await settle();
    assert.equal(editor.document.lineAt(1).text, 'const other = "try editing this line";');
  });

  test('last-line directive and missing image do not add lines or modify text', async () => {
    const range = new vscode.Range(new vscode.Position(0, 0), editor.document.positionAt(original.length));
    const text = '  // ![diagram](./sample2.png)';
    await editor.edit(edit => edit.replace(range, text));
    await settle();
    assert.ok(await preview());
    assert.equal(editor.document.getText(), text);
    await editor.edit(edit => edit.replace(editor.document.lineAt(0).range, '// @img missing.png 50%'));
    await settle();
    const hovers = await execute<vscode.Hover[]>('vscode.executeHoverProvider',
      editor.document.uri, new vscode.Position(0, 5));
    assert.ok(hovers.flatMap(h => h.contents).some(c =>
      (typeof c === 'string' ? c : c.value).includes('Image not found')));
    assert.equal(editor.document.lineCount, 1);
  });

  test('deleting an image directive leaves no stale hover', async () => {
    assert.ok(await preview());
    await editor.edit(edit => edit.delete(editor.document.lineAt(0).rangeIncludingLineBreak));
    await settle();
    assert.equal(await preview(), undefined);
    await execute('undo');
    await settle();
    assert.ok(await preview());
  });
});
