const fs = require('node:fs');
const path = require('node:path');
const { runTests } = require('@vscode/test-electron');

const root = process.env.CIV_DEMO;
const folder = path.join(root, 'Audio');
const profile = path.join(root, 'profile');
fs.mkdirSync(folder);
fs.mkdirSync(path.join(root, 'frames'));
fs.mkdirSync(path.join(profile, 'User'), { recursive: true });
fs.copyFileSync(path.join(__dirname, 'echo.png'), path.join(folder, 'echo.png'));
fs.writeFileSync(path.join(folder, 'delay.js'), `
const delayMs = 250;
const feedback = 0.45;
const mix = 0.10;

function blend(dry, wet) {
    return dry * (1 - mix) + wet * mix;
}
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
  'editor.hover.enabled': true,
  'editor.hover.delay': 10000,
  'editor.quickSuggestions': false,
  'editor.suggestOnTriggerCharacters': false,
  'editor.lightbulb.enabled': 'off',
  'editor.occurrencesHighlight': 'off',
  'editor.selectionHighlight': false,
  'editor.inlineSuggest.enabled': false,
  'editor.matchBrackets': 'never',
  'breadcrumbs.enabled': false,
  'comments.openView': 'never'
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
