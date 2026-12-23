const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { registerImageRenames, replaceImageReference } = require('../out/rename.js');
const { within } = require('../out/directives.js');

function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'civ-rename-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const root = path.join(dir, 'workspace');
  const uri = relative => ({ fsPath: path.join(root, relative), scheme: 'file' });
  const folder = { uri: uri('.') };
  function file(name, content = 'image') {
    const filename = uri(name).fsPath;
    fs.mkdirSync(path.dirname(filename), { recursive: true });
    fs.writeFileSync(filename, content);
    return uri(name);
  }
  file('img/image.png');
  const document = (uri, text, languageId = 'javascript') =>
    ({ uri, getText: () => text, lineCount: text.split('\n').length, version: 1, languageId });
  const token = { isCancellationRequested: false };
  const files = [], loaded = [];
  let listener;
  const workspace = {
    textDocuments: [], isTrusted: true, enabled: true,
    getWorkspaceFolder: uri => within(root, uri.fsPath) ? folder : undefined,
    getConfiguration: () => ({ get: key => key === 'updateOnRename' && workspace.enabled }),
    findFiles: async () => files,
    openTextDocument: async uri => {
      loaded.push(uri.fsPath);
      return document(uri, fs.readFileSync(uri.fsPath, 'utf8'), uri.fsPath.endsWith('.py') ? 'python' : 'javascript');
    },
    onWillRenameFiles(handler) { listener = handler; }
  };
  registerImageRenames({ subscriptions: [] }, {
    workspace, RelativePattern: class {},
    Range: class {
      constructor(line, start, endLine, end) { Object.assign(this, { line, start, endLine, end }); }
    },
    TextEdit: { replace: (range, text) => ({ range, text }) },
    WorkspaceEdit: class extends Map {
      set(uri, edits) { return super.set(uri.fsPath, edits); }
    }
  });
  function plan(...pairs) {
    let result;
    listener({ files: pairs.map(([from, to]) => ({ oldUri: uri(from), newUri: uri(to) })),
      token, waitUntil: p => { result = p; } });
    return result;
  }
  return { root, file, uri, document, workspace, files, token, loaded, plan };
}

test('reference replacement preserves wrappers, indentation, alt text, scale and trailing spaces', () => {
  assert.equal(replaceImageReference('  // @img "./old.png"  65%   ', 'javascript', './new one.png'),
    '  // @img "./new one.png"  65%   ');
  assert.equal(replaceImageReference('/* ![old.png](  <./old.png> ) 90% */', 'css', '../new #1 (copy).png'),
    '/* ![old.png](  <../new%20%231%20%28copy%29.png> ) 90% */');
  assert.equal(replaceImageReference('<!-- ![a](old.png) -->', 'html', './50%.png'),
    '<!-- ![a](./50%25.png) -->');
  assert.equal(replaceImageReference('   #@img old.png', 'python', 'new.png'), '   #@img new.png');
  assert.equal(replaceImageReference('const x = "// @img old.png";', 'javascript', 'new.png'), undefined);
  for (const bad of ['/outside.png', 'x.png\n// y.png', 'https://host/b.png', 'x*/z.png', 'a-->z.png', 'x.svg']) {
    assert.equal(replaceImageReference('// @img x.png', 'javascript', bad), undefined);
  }
});

test('batch moves update dirty buffers and unopened files in one edit, never writing files directly', async t => {
  const { file, workspace, files, loaded, document, plan } = setup(t);
  const js = file('index.js', '// @img stale.png');
  const py = file('src/run.py', '# @img ../img/image.png 60%\r\n# ![old](../img/logo.jpg)\r\nprint("ok")');
  file('img/logo.jpg');
  file('images/.keep');
  files.push(js, py, file('empty.js', 'console.log("only code");'), file('bin.js', '\0@img'));
  workspace.textDocuments.push(document(js, [
    '// @img "./img/image.png" 50%', '// ![link](img/image.png)', 'const z = "img/image.png";',
    '// @img img/image.png.bak', '// @img img/other.png', '// @img https://host/img/image.png'
  ].join('\n')));
  const edit = await plan(['img/image.png', 'images/new one.png'], ['img/logo.jpg', 'img/header.jpg']);
  assert.equal(edit.size, 2);
  const jsChanges = edit.get(js.fsPath);
  assert.deepEqual(jsChanges.map(change => change.text), ['./images/new one.png', 'images/new%20one.png']);
  assert.deepEqual(jsChanges.map(c => [c.range.line, c.range.start, c.range.end]), [[0, 9, 24], [1, 11, 24]]);
  assert.deepEqual(edit.get(py.fsPath).map(change => change.text), ['../images/new one.png', '../img/header.jpg']);
  assert.deepEqual(loaded, [py.fsPath]);
  assert.equal(fs.readFileSync(js.fsPath, 'utf8'), '// @img stale.png');
  assert.equal(fs.readFileSync(py.fsPath, 'utf8').startsWith('# @img ../img/image.png'), true);
});

test('co-moving source files use their final location and leave unchanged references alone', async t => {
  const { files, file, plan } = setup(t);
  const doc = file('img/view.js', '// @img ./image.png 40%');
  const other = file('app.js', '// @img ./img/image.png');
  files.push(doc, other);
  file('img/detail/.keep');
  const move = ['img/view.js', 'img/detail/view.js'];
  const unchanged = await plan(move, ['img/image.png', 'img/detail/image.png']);
  assert.equal(unchanged.size, 1);
  assert.equal(unchanged.get(other.fsPath)[0].text, './img/detail/image.png');
  const renamed = await plan(['img/image.png', 'img/detail/cart.png'], move);
  assert.equal(renamed.get(doc.fsPath)[0].text, './cart.png');
  assert.equal(renamed.get(other.fsPath)[0].text, './img/detail/cart.png');
});

test('a folder rename matches only complete path components and accounts for sources inside the moved folder', async t => {
  const { file, files, plan } = setup(t);
  const main = file('index.js', '// @img img/image.png\n// @img img2/image.png\n// @img .\\img\\image.png');
  files.push(main, file('img/demo.js', '// @img ./image.png'));
  const edit = await plan(['img', 'media']);
  assert.equal(edit.size, 1);
  assert.deepEqual(edit.get(main.fsPath).map(change => change.text), ['media/image.png', '.\\media\\image.png']);
});

test('skips untrusted, disabled, cancelled, non-image, escaping and stale edits', async t => {
  const { file, files, workspace, plan, token } = setup(t);
  files.push(file('main.js', '// @img img/image.png'));
  const image = ['img/image.png', 'img/photo.png'];
  workspace.isTrusted = false;
  assert.equal(await plan(image), undefined);
  workspace.isTrusted = true;
  workspace.enabled = false;
  assert.equal(await plan(image), undefined);
  workspace.enabled = true;
  token.isCancellationRequested = true;
  assert.equal(await plan(image), undefined);
  token.isCancellationRequested = false;
  for (const to of ['../photo.png', 'img/image.zip', 'img/-->photo.png', 'img/photo\ncode.png']) {
    assert.equal(await plan(['img/image.png', to]), undefined);
  }
  const previous = workspace.openTextDocument;
  workspace.openTextDocument = async uri => {
    const doc = await previous(uri);
    const text = doc.getText();
    doc.getText = () => { queueMicrotask(() => doc.version++); return text; };
    return doc;
  };
  assert.equal(await plan(image), undefined);
  workspace.openTextDocument = async uri => {
    token.isCancellationRequested = true;
    return previous(uri);
  };
  assert.equal(await plan(image), undefined);
});

test('source or destination symlinks cannot escape the trusted workspace', async t => {
  const { root, files, file, plan, uri } = setup(t);
  const outside = file('../outside/demo.js', '// @img ../img/image.png');
  fs.symlinkSync(path.dirname(outside.fsPath), path.join(root, 'linked'), 'junction');
  files.push(uri('linked/demo.js'));
  assert.equal(await plan(['img/image.png', 'img/new.png']), undefined);
  files.push(file('main.js', '// @img ./img/image.png'));
  assert.equal(await plan(['img/image.png', 'linked/new.png']), undefined);
  for (const target of ['linked/main.js', '../main.js']) {
    assert.equal(await plan(['main.js', target], ['img/image.png', 'img/new.png']), undefined);
  }
});
