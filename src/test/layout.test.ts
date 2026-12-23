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
  const rows = (rgb: number) => {
    const red = rgb >> 16, green = (rgb >> 8) & 255, blue = rgb & 255;
    let first: number | undefined;
    let last = 0;
    for (let y = 0; y < field(5); y++) {
      let hits = 0;
      for (let i = pixels + y * stride; i < pixels + (y + 1) * stride; i += 4) {
        if (Math.abs(frame[i] - blue) <= 3 && Math.abs(frame[i + 1] - green) <= 3 &&
            Math.abs(frame[i + 2] - red) <= 3 && ++hits >= 12) {
          first ??= y;
          last = y;
          break;
        }
      }
    }
    return first === undefined ? undefined : { first, last };
  };
  return { image: rows(0xe7195a), code: rows(0x1bd3af) };
}

suite('Editor layout on an isolated Xvfb display', () => {
  test('image is visible above the next line, then disappears on toggle', async function () {
    if (!directory) { return this.skip(); }
    await vscode.extensions.getExtension('Strangekim.comment-image-viewer')!.activate();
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
      const waitFor = async (show: boolean, before = Infinity) => {
        let result;
        for (let attempt = 0; attempt < 22; attempt++) {
          await new Promise(resolve => setTimeout(resolve, 200));
          result = await layout(directory);
          if (result.code && result.code.first < before && Boolean(result.image) === show &&
              (!result.image || result.image.last < result.code.first)) {
            console.log('Preview geometry', result);
            return result;
          }
        }
        const frame = await fs.readFile(path.join(directory, 'Xvfb_screen0'));
        const counts = new Map<string, number>();
        for (let i = 0; i < frame.length - 3; i += 16) {
          const pixel = frame.toString('hex', i, i + 4);
          counts.set(pixel, (counts.get(pixel) ?? 0) + 1);
        }
        console.log('Frame palette', [...counts].sort((a,b) => b[1]-a[1]).slice(0, 18));
        throw new Error(`Expected preview visible = ${show}, observed bands ${JSON.stringify(result)}`);
      };
      const visible = await waitFor(true);
      assert.ok(visible.image && visible.code && visible.image.last < visible.code.first, JSON.stringify(visible));
      await vscode.commands.executeCommand('commentImageViewer.toggle');
      hidden = true;
      const collapsed = await waitFor(false, visible.code.first);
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
