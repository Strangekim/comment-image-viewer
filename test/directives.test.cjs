const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { languages, parseDirective, formatDirective, resolveLocalPath, previewSize, MAX_BYTES } = require('../out/directives.js');
const { inspectImage, inspectRaster } = require('../out/images.js');

test('legacy @img directives, indentation, CRLF, quotes and spaces', () => {
  for (const text of ['// @img ./a b.PNG 60%', '  //@img "./a b.PNG" 60%  \r']) {
    assert.deepEqual(parseDirective(text, 'javascript'), { reference: './a b.PNG', scale: 60 });
  }
  assert.deepEqual(parseDirective('# @img a.jpg', 'python'), { reference: 'a.jpg', scale: 100 });
});

test('editor-generated directives round trip for all supported languages', () => {
  for (const language of languages) {
    const reference = '../images/UI step (3).webp';
    assert.deepEqual(parseDirective(formatDirective(language, reference), language), { reference, scale: 100 });
  }
});

test('single-line Markdown comments are decoded and restricted to image types', () => {
  assert.deepEqual(parseDirective('/* ![Diagram](<./a%20b(1).gif>) */', 'cpp'),
    { reference: './a b(1).gif', scale: 100 });
  assert.equal(parseDirective('<!-- ![a](%xx.png) -->', 'html'), undefined);
  assert.equal(parseDirective('// ![a](path.exe)', 'javascript'), undefined);
});

test('no accidental previews from normal code, unsupported styles or invalid sizes', () => {
  for (const text of ['const c = "// @img x.png";', '# @img x.png', '// @img a.png 0%',
    '// @img a.png 999%', '// @img foo.gif 20% and more', '// @img a.png 5px', '// @image x.png']) {
    assert.equal(parseDirective(text, 'javascript'), undefined, text);
  }
});

test('absolute paths, URL schemes and network paths never resolve', () => {
  for (const bad of ['/tmp/x.png', 'C:/a.png', '//server/a.png', '\\\\server\\abc.png', 'data:text/a.png',
    'https://host/a.png', 'command:foo.png', 'file:///a.png', 'a\0b.jpg']) {
    assert.equal(resolveLocalPath('/a/b.js', bad), undefined, bad);
  }
});

test('limit preview size while retaining aspect ratio and percentage', () => {
  assert.deepEqual(previewSize(800, 200, 50, 420), {width:400,height:100});
  assert.deepEqual(previewSize(1024, 1536, 100, 420), {width:187,height:280});
  assert.deepEqual(previewSize(1,1,1,100), {width:1,height:1});
});

test('JPEG preview and annotation dimensions match the EXIF-oriented canvas', () => {
  const header = Buffer.from('ffd8ffe100224578696600004d4d002a00000008000101120003000000010006000000000000' +
    'ffc00011080050002803012200021101031101', 'hex');
  for (let orientation = 1; orientation <= 8; orientation++) {
    header.writeUInt16BE(orientation, 30);
    const expected = orientation <= 4 ? { width: 40, height: 80 } : { width: 80, height: 40 };
    assert.deepEqual(inspectRaster(header), { ...expected, suffix: 'jpg' }, 'EXIF ' + orientation);
  }
});

test('loads original real fixture, missing, malformed and over-limit files fail gracefully', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'civ-image-'));
  t.after(() => fs.rmSync(dir, {recursive:true,force:true}));
  const source = path.join(dir,'index.js');
  const image = await inspectImage(__dirname,__filename,'sample2.png');
  assert.equal(image.width,1024);
  assert.equal(image.height,1536);
  const check = () => inspectImage(dir,source,'x.png');
  assert.ok((await check()).error);
  fs.writeFileSync(path.join(dir,'x.png'),'not an image');
  assert.ok((await check()).error);
  fs.truncateSync(path.join(dir,'x.png'),MAX_BYTES+1);
  assert.match((await check()).error,/5 MiB/);
});

test('parent paths work inside a workspace and symlinks cannot escape it', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'civ-root-'));
  t.after(() => fs.rmSync(dir, {recursive:true,force:true}));
  const subdir = path.join(dir,'src');
  fs.mkdirSync(subdir);
  fs.copyFileSync(path.join(__dirname,'sample2.png'),path.join(dir,'x.png'));
  const source = path.join(subdir,'demo.ts');
  assert.equal((await inspectImage(dir,source,'../x.png')).width,1024);
  assert.ok((await inspectImage(subdir,source,'../x.png')).error);
  if (process.platform !== 'win32') {
    fs.symlinkSync(path.join(dir,'x.png'),path.join(subdir,'link.png'));
    assert.ok((await inspectImage(subdir,source,'link.png')).error);
  }
});
