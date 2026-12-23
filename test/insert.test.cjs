const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { fileURLToPath, pathToFileURL } = require('node:url');
const { registerInsertProviders } = require('../out/insert.js');
const { formatDirective, MAX_BYTES } = require('../out/directives.js');

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAFAAAAAoCAIAAADmAupWAAAAS0lEQVR4nO3PAQkAIBDAQGtYzf5gDWMI+4MF2K27z6jW9wNgYGBgYGDgMQHXA64HXA+4HnA94HrA9YDrAdcDrgdcD7gecD3gesD1HlEH5fGPoylSAAAAAElFTkSuQmCC', 'base64');
const uri = fsPath => ({ scheme: 'file', fsPath });
const image = (bytes = png) => ({ asFile: () => ({ name: '../untrusted.png', data: async () => bytes }) });
const string = value => ({ asString: async () => value, asFile: () => undefined });

function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'comment-image-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const root = path.join(dir, 'workspace');
  fs.mkdirSync(root);
  const doc = { uri: uri(path.join(root, 'index.js')), languageId: 'javascript', lineAt: () => ({ isEmptyOrWhitespace: true }) };
  const settings = {};
  const workspace = {
    isTrusted: true,
    getWorkspaceFolder: () => ({ uri: uri(root) }),
    getConfiguration: () => ({ get: (key, fallback) => settings[key] ?? fallback })
  };
  const window = { showWarningMessage() {} };
  const pos = { line: 0, character: 0 };
  const token = { isCancellationRequested: false };
  const selection = [{ isEmpty: true, start: pos }];
  let pasteProvider, dropProvider;
  class Edit { constructor(text) { this.insertText = text; } }
  registerInsertProviders({ subscriptions: [] }, {
    workspace, window,
    Uri: { file: uri, parse: url => uri(fileURLToPath(url)) },
    WorkspaceEdit: class { createFile(target, options) { this.created = { target, options }; } },
    DocumentDropOrPasteEditKind: { Empty: { append: () => ({}) } },
    DocumentPasteTriggerKind: { Automatic: 0 },
    DocumentPasteEdit: Edit, DocumentDropEdit: Edit,
    languages: {
      registerDocumentPasteEditProvider(_, provider) { pasteProvider = provider; },
      registerDocumentDropEditProvider(_, provider) { dropProvider = provider; }
    }
  });
  const paste = (data, triggerKind = 0) => pasteProvider.provideDocumentPasteEdits(doc, selection, data, { triggerKind }, token);
  const drop = url => dropProvider.provideDocumentDropEdits(doc, pos, new Map([['text/uri-list', string(url)]]), token);
  return { dir, root, paste, drop, token, selection, workspace, doc, settings, window };
}

test('clipboard images use a short, unique .images path and a deferred, undoable edit', async t => {
  const { root, paste } = setup(t);
  const clipboard = new Map([['image/png', image()]]);
  const [first] = await paste(clipboard);
  const [second] = await paste(clipboard);
  const { target, options } = first.additionalEdit.created;
  assert.equal(target.fsPath, path.join(root, '.images', 'image.png'));
  assert.equal(second.additionalEdit.created.target.fsPath, path.join(root, '.images', 'image-2.png'));
  assert.equal(options.overwrite, false);
  assert.deepEqual(options.contents, png);
  assert.equal(first.insertText, '// @img ./.images/image.png 100%');
  assert.deepEqual(fs.readdirSync(root), []);
});

test('custom folders resolve relative to the source file with portable references', async t => {
  const { root, doc, settings, paste } = setup(t);
  fs.mkdirSync(path.join(root, 'src'));
  doc.uri = uri(path.join(root, 'src', 'main.py'));
  doc.languageId = 'python';
  const data = new Map([['image/png', image()]]);
  settings.pasteFolder = './docs\\screens/';
  const [nested] = await paste(data);
  assert.equal(nested.insertText, '# @img ./docs/screens/image.png 100%');
  assert.equal(nested.additionalEdit.created.target.fsPath, path.join(root, 'src', 'docs', 'screens', 'image.png'));
  settings.pasteFolder = '.';
  const [sibling] = await paste(data);
  assert.equal(sibling.insertText, '# @img ./image.png 100%');
  assert.deepEqual(fs.readdirSync(path.join(root, 'src')), []);
});

test('both prompted and automatic names avoid existing files, even with case differences', async t => {
  const { root, settings, window, paste } = setup(t);
  const folder = path.join(root, '.images');
  fs.mkdirSync(folder);
  for (const existing of ['image.png', 'IMAGE-2.PNG', '오류 화면.png']) {
    fs.writeFileSync(path.join(folder, existing), 'keep');
  }
  const data = new Map([['image/png', image()]]);
  assert.equal((await paste(data))[0].insertText, '// @img ./.images/image-3.png 100%');
  settings.promptForName = true;
  let options;
  window.showInputBox = async box => { options = box; return '오류 화면.PNG'; };
  const [named] = await paste(data);
  assert.equal(named.insertText, '// @img ./.images/오류 화면-2.png 100%');
  assert.equal(named.additionalEdit.created.options.overwrite, false);
  assert.equal(fs.readFileSync(path.join(folder, '오류 화면.png'), 'utf8'), 'keep');
  assert.equal(options.validateInput('login.v2'), undefined);
  assert.equal(options.validateInput('login.png'), undefined);
  for (const name of ['..', ' ', 'file.png/', 'a:b', '../test', 'a\\b', 'foo\nbar', 'a.jpg', 'NUL', 'CON.draft', 'x'.repeat(252)]) {
    assert.ok(options.validateInput(name), name);
  }
  window.showInputBox = async () => 'login';
  assert.equal((await paste(data))[0].insertText, '// @img ./.images/login.png 100%');
});

test('closing the name prompt, stale input or token cancellation leaves the source folder alone', async t => {
  const { root, settings, window, paste, doc, token } = setup(t);
  settings.promptForName = true;
  const data = new Map([['image/png', image()]]);
  for (const answer of [undefined, '', '../unsafe', 'unsafe\\name', 'bad-->']) {
    window.showInputBox = async () => answer;
    assert.equal(await paste(data), undefined);
  }
  window.showInputBox = async () => { doc.version = 4; return 'stale'; };
  assert.equal(await paste(data), undefined);
  window.showInputBox = async () => { doc.isClosed = true; return 'closed'; };
  assert.equal(await paste(data), undefined);
  doc.isClosed = false;
  window.showInputBox = async () => { token.isCancellationRequested = true; return 'cancelled'; };
  assert.equal(await paste(data), undefined);
  assert.deepEqual(fs.readdirSync(root), []);
});

test('folder traversal, file in place of a directory and symlinked ancestors are rejected', async t => {
  const { root, dir, doc, settings, paste } = setup(t);
  const outside = path.join(dir, 'outside');
  fs.mkdirSync(outside);
  fs.symlinkSync(outside, path.join(root, 'linked'), 'junction');
  fs.writeFileSync(path.join(root, 'file'), 'data');
  const data = new Map([['image/png', image()]]);
  for (const folder of ['', '..', '../outside', 'ok/../../outside', 'C:\\tmp', '/tmp', '\\\\server\\dir',
    'linked', 'linked/sub', 'file', 'nested//folder', 'a\nb', 'dir*/', 'x-->', 'aux', 'NUL.txt']) {
    settings.pasteFolder = folder;
    assert.equal(await paste(data), undefined, folder);
  }
  doc.uri = uri(path.join(root, 'linked', 'index.js'));
  settings.pasteFolder = '.images';
  assert.equal(await paste(data), undefined);
  assert.deepEqual(fs.readdirSync(outside), []);
});

test('mixed text/image clipboard uses ordinary paste unless Paste As is requested', async t => {
  const { paste, doc, selection } = setup(t);
  const mixed = new Map([['image/png', image()], ['text/plain', string('Keep text')]]);
  assert.equal(await paste(mixed), undefined);
  assert.equal((await paste(mixed, 1)).length, 1);
  selection[0].isEmpty = false;
  assert.equal(await paste(mixed, 1), undefined);
  selection[0].isEmpty = true;
  doc.lineAt = () => ({ isEmptyOrWhitespace: false });
  assert.equal(await paste(mixed, 1), undefined);
});

test('dropping a local workspace image inserts a relative link and never copies the image', async t => {
  const { root, drop, settings } = setup(t);
  settings.promptForName = true;
  const local = path.join(root, 'image one.png');
  fs.writeFileSync(local, png);
  const result = await drop(pathToFileURL(local).href);
  assert.equal(result.insertText, formatDirective('javascript', 'image one.png'));
  assert.equal(result.additionalEdit, undefined);
});

test('rejects remote, outside, missing, oversized, cancelled and untrusted inputs', async t => {
  const { dir, root, paste, drop, token, workspace } = setup(t);
  const outside = path.join(dir, 'outside.png');
  fs.writeFileSync(outside, png);
  assert.equal(await drop(pathToFileURL(outside).href), undefined);
  assert.equal(await drop('https://example.org/image.png'), undefined);
  assert.equal(await drop(pathToFileURL(path.join(root, 'missing.png')).href), undefined);
  for (const bytes of [Buffer.from('not an image'), Buffer.concat([png, Buffer.alloc(MAX_BYTES)])]) {
    assert.equal(await paste(new Map([['image/png', image(bytes)]])), undefined);
  }
  const data = new Map([['image/png', image()]]);
  token.isCancellationRequested = true;
  assert.equal(await paste(data), undefined);
  token.isCancellationRequested = false;
  workspace.isTrusted = false;
  assert.equal(await paste(data), undefined);
  assert.deepEqual(fs.readdirSync(root), []);
});

test('ignores stale clipboard reads and a workspace link that resolves outside the workspace', async t => {
  const { doc, dir, root, paste, drop } = setup(t);
  const changing = { asFile: () => ({ data: async () => { doc.version = 2; return png; } }) };
  assert.equal(await paste(new Map([['image/png', changing]])), undefined);

  const outside = path.join(dir, 'outside');
  fs.mkdirSync(outside);
  fs.writeFileSync(path.join(outside, 'target.png'), png);
  fs.symlinkSync(outside, path.join(root, 'linked'), 'junction');
  assert.equal(await drop(pathToFileURL(path.join(root, 'linked', 'target.png')).href), undefined);
});

test('paste and drop both require a supported raster signature and safe dimensions', async t => {
  const { root, paste, drop } = setup(t);
  const local = path.join(root, 'disguised.png');
  const tooLarge = Buffer.from(png);
  tooLarge.writeUInt32BE(1_000_000, 16);
  const zeroHeight = Buffer.from(png);
  zeroHeight.writeUInt32BE(0, 20);
  const invalidHeader = Buffer.from(png);
  invalidHeader[0] = 0;
  for (const bytes of [png.subarray(0, 8), png.subarray(0, 24), Buffer.from('GIF89a'), Buffer.from('RIFF0000WEBP'),
    Buffer.from('ffd8ff', 'hex'), Buffer.from('not an image'), tooLarge, zeroHeight, invalidHeader]) {
    fs.writeFileSync(local, bytes);
    assert.equal(await drop(pathToFileURL(local).href), undefined);
    assert.equal(await paste(new Map([['image/png', image(bytes)]])), undefined);
  }
});
