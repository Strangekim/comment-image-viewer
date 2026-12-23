import * as assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as vscode from 'vscode';

const directory = process.env.CIV_XVFB_FRAME_DIR;
const marker = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAFAAAAAoCAIAAADmAupWAAAAS0lEQVR4nO3PAQkAIBDAQGtYzf5gDWMI+4MF2K27z6jW9wNgYGBgYGDgMQHXA64HXA+4HnA94HrA9YDrAdcDrgdcD7gecD3gesD1HlEH5fGPoylSAAAAAElFTkSuQmCC', 'base64');

// The dedicated CI display uses XWD headers in network order and BGRX pixels.
async function layout(dir: string) {
  const screen = (await fs.readdir(dir)).find(name => name === 'Xvfb_screen0');
  assert.ok(screen, 'The Xvfb framebuffer is missing');
  const frame = await fs.readFile(path.join(dir, screen));
  const field = (i: number) => frame.readUInt32BE(i * 4);
  assert.equal(field(11), 32);
  const pixels = field(0) + field(19) * 12;
  const stride = field(12);
  const rows = (color: string) => {
    const band = Buffer.from((color + '00').repeat(4), 'hex');
    const first = frame.indexOf(band, pixels);
    const last = frame.lastIndexOf(band);
    if (first < 0) { return undefined; }
    return { first: Math.floor((first - pixels) / stride), last: Math.floor((last - pixels) / stride) };
  };
  return { image: rows('5a19e7'), code: rows('afd31b') };
}

suite('Editor layout on an isolated Xvfb display', () => {
  test('image is visible above the next line, then disappears on toggle', async function () {
    if (!directory) { return this.skip(); }
    const root = vscode.workspace.workspaceFolders![0].uri.fsPath;
    const folder = await fs.mkdtemp(path.join(root, 'image-layout-'));
    const line = vscode.window.createTextEditorDecorationType({ backgroundColor: '#1bd3af' });
    const file = path.join(folder, 'screen.js');
    const source = '// @img ./sample (1).png 100%\nconst value = "          keep editing here";\n';
    let hidden = false;
    try {
      await fs.writeFile(file, source);
      await fs.writeFile(path.join(folder, 'sample (1).png'), marker);
      const editor = await vscode.window.showTextDocument(vscode.Uri.file(file));
      editor.setDecorations(line, [editor.document.lineAt(1).range]);
      await vscode.commands.executeCommand('workbench.action.closePanel');
      const waitFor = async (show: boolean) => {
        let result;
        for (let attempt = 0; attempt < 22; attempt++) {
          await new Promise(resolve => setTimeout(resolve, 200));
          result = await layout(directory);
          if (result.code && Boolean(result.image) === show) { return result; }
        }
        throw new Error(`Expected preview visible = ${show}, observed bands ${JSON.stringify(result)}`);
      };
      const visible = await waitFor(true);
      assert.ok(visible.image && visible.code && visible.image.last < visible.code.first, JSON.stringify(visible));
      await vscode.commands.executeCommand('commentImageViewer.toggle');
      hidden = true;
      const collapsed = await waitFor(false);
      assert.ok(collapsed.code && collapsed.code.first < visible.code.first, 'Hiding the preview should release space');
      assert.equal(editor.document.getText(), source);
      assert.equal(editor.document.isDirty, false);
    } finally {
      if (hidden) { await vscode.commands.executeCommand('commentImageViewer.toggle'); }
      line.dispose();
      await vscode.commands.executeCommand('workbench.action.closeActiveEditor');
      await fs.rm(folder, { recursive: true, force: true });
    }

  });
});
