const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { MAX_BYTES } = require('../out/directives.js');
const { withScale, copyName, annotationReference, readAnnotation } = require('../out/edits.js');

test('resizing replaces just the scale in native, quoted and Markdown references', () => {
  assert.equal(withScale('   // @img "./cart.png"   90%  ', 'javascript', 50),
    '   // @img "./cart.png"   50%  ');
  assert.equal(withScale('/* @img ../card.png */', 'css', 1), '/* @img ../card.png 1% */');
  assert.equal(withScale('<!-- ![10% discount](<./sale%20card.png>) 20% -->', 'html', 100),
    '<!-- ![10% discount](<./sale%20card.png>) 100% -->');
  assert.equal(withScale('# @img a.png', 'python', 100), '# @img a.png');
});

test('resizing rejects non-directives, invalid percentages and unparseable edits', () => {
  for (const value of [undefined, '80', 0, 101, -2, 33.5, NaN]) {
    assert.equal(withScale('// @img x.png', 'javascript', value), undefined);
  }
  assert.equal(withScale('const label = "@img cart.png";', 'javascript', 15), undefined);
  assert.equal(withScale('// @img x.png 120%', 'javascript', 80), undefined);
  assert.equal(withScale('// @img x.png'.padStart(4096), 'javascript', 35), undefined);
});

test('marked copies preserve the original and avoid collisions across extensions, case and repeated edits', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'civ-copy-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const file = name => path.join(dir, name);
  await fs.writeFile(file('cart.jpg'), 'original');
  assert.equal(await copyName(file('cart.jpg')), file('cart-marked.png'));
  await fs.writeFile(file('cart-MARKED.PNG'), 'first');
  await fs.writeFile(file('cart-marked-2.png'), 'second');
  assert.equal(await copyName(file('cart.jpg')), file('cart-marked-3.png'));
  assert.equal(await copyName(file('cart-marked-2.png')), file('cart-marked-3.png'));
  assert.equal(await copyName(file('x'.repeat(221) + '.png')), file('image-marked.png'));
  assert.equal(await fs.readFile(file('cart.jpg'), 'utf8'), 'original');
  assert.equal((await fs.readdir(dir)).length, 3);
});

test('marked paths stay relative to the open workspace across directory aliases', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'civ-alias-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const actual = path.join(dir, 'shop');
  const root = path.join(dir, 'alias');
  await fs.mkdir(path.join(actual, '고객 화면'), { recursive: true });
  await fs.symlink(actual, root, process.platform === 'win32' ? 'junction' : 'dir');
  const image = path.join(root, '고객 화면', 'cart.png');
  await fs.writeFile(image, 'original');
  const target = await copyName(await fs.realpath(image));
  const source = path.join(root, 'cart.js');
  assert.equal(await annotationReference(root, source, target), './고객 화면/cart-marked.png');
  assert.equal(await annotationReference(root, path.join(root, 'src', 'cart.js'), target),
    '../고객 화면/cart-marked.png');
  assert.equal(await annotationReference(root, source, path.join(await fs.realpath(dir), 'other.png')), undefined);
  assert.equal(await annotationReference(root, path.join(dir, 'other.js'), target), undefined);
});

test('annotation data must be a bounded, complete PNG with the original pixel dimensions', () => {
  const prefix = 'data:image/png;base64,';
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAFAAAAAoCAIAAADmAupWAAAAS0lEQVR4nO3PAQkAIBDAQGtYzf5gDWMI+4MF2K27z6jW9wNgYGBgYGDgMQHXA64HXA+4HnA94HrA9YDrAdcDrgdcD7gecD3gesD1HlEH5fGPoylSAAAAAElFTkSuQmCC';
  const bytes = Buffer.from(png, 'base64');
  assert.deepEqual(readAnnotation(prefix + png, 80, 40), bytes);
  assert.equal(readAnnotation(prefix + png, 40, 80), undefined);
  assert.equal(readAnnotation(prefix + png, 80, 41), undefined);
  for (const input of [null, {}, png, 'data:image/jpeg;base64,' + png, prefix + 'AAAA',
    prefix + bytes.subarray(0, -12).toString('base64'), prefix + 'A'.repeat(4 * Math.ceil(MAX_BYTES / 3) + 4)]) {
    assert.equal(readAnnotation(input, 80, 40), undefined);
  }
});
