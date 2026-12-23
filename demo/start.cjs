const fs = require('node:fs');
const path = require('node:path');
const { runTests } = require('@vscode/test-electron');

const root = process.env.CIV_DEMO;
const folder = path.join(root, 'Store');
const profile = path.join(root, 'profile');
fs.mkdirSync(folder, { recursive: true });
fs.mkdirSync(path.join(root, 'frames'), { recursive: true });
fs.mkdirSync(path.join(profile, 'User'), { recursive: true });
fs.writeFileSync(path.join(folder, 'cart.js'), `
const price = 24;
const qty = 2;
const total = price;
`);
fs.writeFileSync(path.join(folder, 'flow.js'), `
const cart = getCart();
const order = checkout(cart);
await pay(order);
`);
fs.writeFileSync(path.join(profile, 'User', 'settings.json'), JSON.stringify({
  'workbench.colorTheme': 'Default Dark Modern',
  'workbench.startupEditor': 'none',
  'workbench.secondarySideBar.defaultVisibility': 'hidden',
  'workbench.tips.enabled': false,
  'workbench.reduceMotion': 'on',
  'workbench.layoutControl.enabled': false,
  'window.commandCenter': false,
  'window.zoomLevel': 0.5,
  'chat.disableAIFeatures': true,
  'telemetry.telemetryLevel': 'off',
  'editor.minimap.enabled': false,
  'editor.fontSize': 20,
  'editor.lineHeight': 30,
  'editor.cursorBlinking': 'solid',
  'editor.smoothScrolling': false,
  'editor.stickyScroll.enabled': false,
  'editor.hover.enabled': false,
  'editor.quickSuggestions': false,
  'editor.suggestOnTriggerCharacters': false,
  'editor.lightbulb.enabled': 'off',
  'editor.occurrencesHighlight': 'off',
  'editor.selectionHighlight': false,
  'editor.inlineSuggest.enabled': false,
  'editor.matchBrackets': 'never',
  'editor.pasteAs.showPasteSelector': 'never',
  'breadcrumbs.enabled': false,
  'comments.openView': 'never',
  'commentImageViewer.pasteFolder': '.images',
  'commentImageViewer.promptForName': true,
  'commentImageViewer.updateOnRename': true,
  'commentImageViewer.mode': 'inline'
}));

runTests({
  version: '1.151.1',
  extensionDevelopmentPath: path.join(root, 'extension'),
  extensionTestsPath: path.join(__dirname, 'record.js'),
  launchArgs: [folder, '--disable-extensions', '--user-data-dir=' + profile,
    '--extensions-dir=' + path.join(root, 'extensions')]
}).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
