const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const vscode = require('vscode');

const root = process.env.CIV_DEMO;
const folder = path.join(root, 'Store');
const command = (name, ...args) => vscode.commands.executeCommand(name, ...args);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const x = (...args) => execFileSync('xdotool', args, { encoding: 'utf8', timeout: 5000 });
const key = name => x('key', '--clearmodifiers', name);
const file = name => vscode.Uri.file(path.join(folder, name));
const select = (editor, line, at) => { editor.selection = new vscode.Selection(line, at, line, at); };

async function frame(name, delay = 110) {
  await sleep(delay);
  const display = await fs.readFile(path.join(root, 'Xvfb_screen0'));
  await fs.writeFile(path.join(root, 'frames', name + '.xwd'), display);
}

async function focusEditor(uri) {
  const editor = await vscode.window.showTextDocument(uri, { viewColumn: vscode.ViewColumn.One, preview: false });
  for (const id of ['workbench.action.closeSidebar', 'workbench.action.closeAuxiliaryBar',
    'workbench.action.closePanel', 'notifications.clearAll', 'notifications.hideToasts',
    'workbench.action.focusActiveEditorGroup']) {
    await command(id);
  }
  return editor;
}

async function verifyHover(editor, pattern) {
  const hovers = await command('vscode.executeHoverProvider', editor.document.uri, new vscode.Position(0, 5));
  const values = hovers.flatMap(h => h.contents.map(c => typeof c === 'string' ? c : c.value));
  assert.ok(values.some(markdown => pattern.test(markdown)), 'Expected preview. Hover text: ' + values.map(v => v.slice(0, 100)));
}

async function paste(editor) {
  select(editor, 0, 0);
  await sleep(2600);
  await command('notifications.clearAll');
  await command('notifications.hideToasts');
  const id = x('search', '--onlyvisible', '--name', 'cart[.]js').trim().split('\n')[0];
  x('windowfocus', id);
  x('mousemove', '1210', '772');
  const src = path.join(__dirname, 'cart.png');
  execFileSync('xclip', ['-selection', 'clipboard', '-t', 'image/png', '-i', src], { stdio: 'ignore', timeout: 5000 });
  await frame('00-start', 450);
  key('ctrl+v');
  await frame('01-prompt', 1700);
  key('ctrl+a');
  await sleep(190);
  assert.ok(editor.selection.isEmpty, 'Expected the filename prompt to have keyboard focus');
  for (const [i, char] of [...'cart'].entries()) {
    key(char);
    await frame('02-name-' + i, 100);
  }
  key('Return');
  await frame('03-insert', 135);
  const inserted = '// @img ./.images/cart.png 100%';
  for (let i = 0; i < 60 && editor.document.lineAt(0).text !== inserted; i++) { await sleep(100); }
  await frame('04-inline', 950);
  assert.equal(editor.document.lineAt(0).text, inserted);
  assert.equal(await editor.document.save(), true);
  const bytes = await fs.readFile(file('.images/cart.png').fsPath);
  const original = await fs.readFile(src);
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.deepEqual(bytes.subarray(16, 24), original.subarray(16, 24));
  assert.equal(await fs.readFile(editor.document.uri.fsPath, 'utf8'), editor.document.getText());
  await verifyHover(editor, /!\[Image preview\].*cart\.png/);
  await frame('05-saved', 350);
  console.log('Verified PNG clipboard paste and saved source', inserted, bytes.length);
}

async function rename(editor) {
  const source = file('.images/cart.png');
  const target = file('.images/order.png');
  const original = await fs.readFile(source.fsPath);
  const rename = new vscode.WorkspaceEdit();
  rename.renameFile(source, target, { overwrite: false });
  select(editor, 0, 22);
  await frame('06-before-rename', 250);
  assert.equal(await vscode.workspace.applyEdit(rename), true);
  await frame('07-renamed', 1200);
  assert.equal(editor.document.lineAt(0).text, '// @img ./.images/order.png 100%');
  assert.deepEqual(await fs.readFile(target.fsPath), original);
  await assert.rejects(fs.stat(source.fsPath), { code: 'ENOENT' });
  assert.equal(await editor.document.save(), true);
  await verifyHover(editor, /!\[Image preview\].*order\.png/);
  select(editor, 0, 9);
  await frame('08-saved', 500);
  console.log('Verified automatic path update', editor.document.lineAt(0).text);
}

async function fix() {
  const editor = await focusEditor(file('cart.js'));
  const old = 'const total = price;';
  assert.equal(editor.document.lineAt(3).text, old);
  select(editor, 3, old.indexOf(';'));
  await frame('20-cursor', 800);
  for (const [i, text] of [...' * qty'].entries()) {
    await command('type', { text });
    await frame('21-fix-' + i, 100);
  }
  assert.equal(editor.document.lineAt(3).text, 'const total = price * qty;');
  assert.equal(await editor.document.save(), true);
  await frame('22-fixed', 800);
  console.log('Verified quantity edit', editor.document.lineAt(3).text);
}

async function mermaid() {
  const editor = await focusEditor(file('flow.js'));
  select(editor, 0, 0);
  await frame('30-flow', 800);
  const directive = '// @mermaid flowchart LR; Cart --> Checkout --> Paid';
  for (const [i, text] of [...directive].entries()) {
    await command('type', { text });
    await frame('31-flow-' + String(i).padStart(2, '0'), 58);
  }
  assert.equal(editor.document.lineAt(0).text, directive);
  await frame('32-diagram', 1500);
  assert.equal(await editor.document.save(), true);
  await verifyHover(editor, /!\[Mermaid diagram\]\(data:image\//);
  select(editor, 2, 11);
  await frame('33-diagram-saved', 550);
  console.log('Verified Mermaid comment and rendered hover');
}

async function run() {
  const extension = vscode.extensions.getExtension('Strangekim.comment-image-viewer');
  await extension.activate();
  console.log('Recording VS Code', vscode.version, 'extension', extension.packageJSON.version);
  assert.ok(vscode.workspace.isTrusted);
  const editor = await focusEditor(file('cart.js'));
  const errors = [];
  async function failed(name, error) {
    console.error(name, error);
    errors.push(error);
    await frame('failed-' + name, 300);
    key('Escape');
    await sleep(300);
  }
  try { await paste(editor); } catch (error) { await failed('paste', error); }
  try { await rename(editor); } catch (error) { await failed('rename', error); }
  try {
    const { editImage } = require('./edit.cjs');
    await editImage(editor, frame, command, sleep);
  } catch (error) { await failed('image-editor', error); }
  try { await fix(); } catch (error) { await failed('fix', error); }
  try { await mermaid(); } catch (error) { await failed('mermaid', error); }
  if (errors.length) { throw new AggregateError(errors, 'One or more demonstration checks failed'); }
}

module.exports = { run };
