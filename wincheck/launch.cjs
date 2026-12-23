const {downloadAndUnzipVSCode,runTests,runVSCodeCommand} = require('@vscode/test-electron');
const path=require('node:path'), os=require('node:os'),fs=require('node:fs');
const assert=require('node:assert/strict');
async function main() {
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vs-windows-'));
 const profile=path.join(dir,'profile'), extensions=path.join(dir,'extensions'),work=path.join(dir,'shop');
 const opts=['--user-data-dir='+profile,'--extensions-dir='+extensions];
 const exe=await downloadAndUnzipVSCode();
 fs.mkdirSync(path.join(profile,'User'),{recursive:true});
 fs.mkdirSync(work);
 const harness=path.join(dir,'harness');
 fs.mkdirSync(harness);
 fs.writeFileSync(path.join(harness,'package.json'),JSON.stringify({name:'visual-check-runner',publisher:'test',version:'0.0.1',engines:{vscode:'^1.99.0'}}));
 fs.writeFileSync(path.join(profile,'User','settings.json'),JSON.stringify({
   'workbench.startupEditor':'none','workbench.colorTheme':'Default Dark Modern',
   'workbench.secondarySideBar.defaultVisibility':'hidden','workbench.tips.enabled':false,'workbench.reduceMotion':'on',
   'window.restoreWindows':'none','window.newWindowDimensions':'maximized','chat.disableAIFeatures':true,
   'telemetry.telemetryLevel':'off','editor.minimap.enabled':false,'editor.fontSize':17,'editor.lineHeight':26,
   'editor.cursorBlinking':'solid','editor.lightbulb.enabled':'off','editor.hover.enabled':false,
   'editor.quickSuggestions':false,'editor.inlineSuggest.enabled':false,'editor.stickyScroll.enabled':false,
   'comments.openView':'never','commentImageViewer.promptForName':true,'editor.pasteAs.showPasteSelector':'never'
 }));
 fs.writeFileSync(path.join(work,'cart.js'),'\r\nconst price = 24;\r\nconst qty = 2;\r\nconst total = price;\r\n');
 fs.writeFileSync(path.join(work,'checkout.js'),'// @mermaid flowchart LR; Cart --> Checkout --> Paid\r\nconst order = checkout(cart);\r\n');
 fs.copyFileSync(path.resolve('docs/images/cart.png'),path.join(dir,'sample.png'));
 await runVSCodeCommand([...opts,'--install-extension',path.resolve('comment-image-viewer.vsix')]);
 const r=await runVSCodeCommand([...opts,'--list-extensions','--show-versions']);
 assert.match(r.stdout,/strangekim\.comment-image-viewer@0\.2\.0/i);
 console.log('Verified Windows profile contains preview');
 const output=path.join(process.env.RUNNER_TEMP,'windows-shots');
 fs.mkdirSync(output,{recursive:true});
 await runTests({vscodeExecutablePath:exe,extensionDevelopmentPath:harness,extensionTestsPath:path.join(__dirname,'checks.cjs'),
  launchArgs:[work,...opts,'--remote-debugging-address=127.0.0.1','--remote-debugging-port=9247','--disable-gpu','--disable-telemetry'],
  extensionTestsEnv:{WINDOWS_CHECK_DIR:dir,WINDOWS_SHOTS:output}});
}
main().catch(err=>{console.error(err);process.exitCode=1});
