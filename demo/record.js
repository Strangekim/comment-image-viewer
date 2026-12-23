const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const vscode = require('vscode');

const root = process.env.CIV_DEMO;
const command = (name, ...args) => vscode.commands.executeCommand(name, ...args);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function frame(name, delay = 110) {
  await sleep(delay);
  const display = await fs.readFile(path.join(root, 'Xvfb_screen0'));
  await fs.writeFile(path.join(root, 'frames', name + '.xwd'), display);
}

async function run() {
  const extension = vscode.extensions.getExtension('Strangekim.comment-image-viewer');
  await extension.activate();
  console.log('Recording VS Code', vscode.version, 'extension', extension.packageJSON.version);
  const editor = await vscode.window.showTextDocument(vscode.Uri.file(path.join(root, 'Audio', 'delay.js')));
  const select = (line, start, end = start) => {
    editor.selection = new vscode.Selection(line, start, line, end);
  };
  await command('workbench.action.closeSidebar');
  await command('workbench.action.closeAuxiliaryBar');
  await command('workbench.action.closePanel');
  await command('workbench.action.focusActiveEditorGroup');
  select(0, 0);
  await frame('00-start', 2800);

  const directive = '// @img ./echo.png 100%';
  for (const [i, text] of [...directive].entries()) {
    await command('type', {text});
    await frame('01-type-' + String(i).padStart(2, '0'), 65);
  }
  assert.equal(editor.document.lineAt(0).text, directive);
  await frame('02-inline', 1000);
  const oldValue = editor.document.lineAt(3).text.indexOf('10');
  select(3, oldValue, oldValue + 2);
  await frame('03-selected', 350);
  await command('type', {text: '3'});
  await frame('04-edit');
  await command('type', {text: '5'});
  await frame('05-edited', 400);
  assert.equal(editor.document.lineAt(3).text, 'const mix = 0.35;');
  const percent = directive.indexOf('100');
  select(0, percent, percent + 3);
  await frame('06-percent', 300);
  await command('type', {text: '65'});
  await frame('07-replaced', 75);
  await frame('08-smaller', 900);
  select(0, percent, percent + 2);
  await frame('09-select', 250);
  await command('type', {text: '100'});
  await frame('10-restored', 900);
  select(3, oldValue + 2);
  await command('workbench.action.files.save');
  await frame('11-saved', 500);

  const source = editor.document.getText();
  await command('workbench.action.quickOpen', '>Toggle Image Previews');
  await frame('12-command', 650);
  await command('workbench.action.closeQuickOpen');
  await command('commentImageViewer.toggle');
  await frame('13-hidden', 700);
  await command('commentImageViewer.toggle');
  await frame('14-shown', 900);
  assert.equal(editor.document.getText(), source);
  assert.equal(editor.document.isDirty, false);

  const config = vscode.workspace.getConfiguration('commentImageViewer', editor.document.uri);
  await config.update('mode', 'hover', vscode.ConfigurationTarget.Workspace);
  select(0, 12);
  await frame('15-compact', 800);
  await command('editor.action.showHover');
  await frame('16-hover', 1100);
  await command('editor.action.hideHover');
  await command('commentImageViewer.open');
  await frame('17-side', 2500);
}

module.exports = { run };
