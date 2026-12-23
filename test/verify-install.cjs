const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { runVSCodeCommand } = require('@vscode/test-electron');
const { publisher, name, version } = require('../package.json');

async function verify() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'civ-install-'));
  try {
    const profile = ['--user-data-dir=' + path.join(root, 'data'), '--extensions-dir=' + path.join(root, 'extensions')];
    const run = (...args) => runVSCodeCommand([...profile, ...args]);
    await run('--install-extension', path.resolve(name + '.vsix'));
    const result = await run('--list-extensions', '--show-versions');
    const expected = (publisher + '.' + name + '@' + version).toLowerCase();
    assert.ok(result.stdout.toLowerCase().split(/\s+/).includes(expected), result.stdout);
    console.log('Clean installation verified', expected);
  } finally {
    await fs.rm(root, { recursive: true, force: true, maxRetries: 4 });
  }
}

verify().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
