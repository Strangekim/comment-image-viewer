const {downloadAndUnzipVSCode,runVSCodeCommand}=require('@vscode/test-electron');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {execFileSync,spawn}=require('node:child_process');
const {chromium}=require('playwright-core');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'civ-'));
const project=path.join(root,'storefront'),profile=path.join(root,'profile'),out=process.env.CAPTURE_DIR;
const options=['--user-data-dir='+profile,'--extensions-dir='+path.join(root,'extensions')];
const x=(...args)=>execFileSync('xdotool',args.map(String),{encoding:'utf8',timeout:6000}).trim();
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(f,label,ms=12000){for(let i=Date.now();Date.now()-i<ms;){try{const z=await f();if(z)return z}catch{}await sleep(170)}throw Error(label)}
const local=f=>path.join(project,f);
const file=local('cart.ts');
fs.mkdirSync(project);fs.mkdirSync(path.join(profile,'User'),{recursive:true});
const code=[
 'type Item = { price: number; qty: number };',
 '',
 'export function lineTotal({ price, qty }: Item) {',
 '  // Bug: two bags still cost $24',
 '  ',
 '  return price;',
 '}',
 ''
].join('\n');
fs.writeFileSync(file,code);
for(const [name,txt] of Object.entries({
 'checkout.ts':"import { lineTotal } from './cart';\n",
 'cart.test.ts':"import { lineTotal } from './cart';\nconsole.assert(lineTotal({ price: 24, qty: 2 }) === 48);\n",
 'index.html':'<title>Storefront</title>\n',
 'style.css':'body { color: #171936; }\n',
 'package.json':'{"name":"storefront","private":true}\n'
}))fs.writeFileSync(local(name),txt);
fs.writeFileSync(path.join(profile,'User','settings.json'),JSON.stringify({
 'workbench.colorTheme':'Default Dark Modern','workbench.startupEditor':'none',
 'workbench.secondarySideBar.defaultVisibility':'hidden','workbench.tips.enabled':false,
 'workbench.reduceMotion':'on','workbench.layoutControl.enabled':false,
 'window.commandCenter':true,'window.newWindowDimensions':'maximized','window.menuBarVisibility':'compact',
 'window.titleBarStyle':'custom','window.dialogStyle':'custom','chat.disableAIFeatures':true,'update.mode':'none','security.workspace.trust.enabled':false,
 'telemetry.telemetryLevel':'off','editor.minimap.enabled':false,'editor.fontSize':22,'editor.lineHeight':31,
 'editor.fontFamily':"'JetBrains Mono', monospace",'editor.fontLigatures':false,'editor.fontWeight':'500',
 'editor.cursorBlinking':'solid','editor.smoothScrolling':false,'editor.stickyScroll.enabled':false,
 'editor.hover.enabled':false,'editor.quickSuggestions':false,'editor.suggestOnTriggerCharacters':false,
 'editor.lightbulb.enabled':'off','editor.occurrencesHighlight':'off','editor.selectionHighlight':false,
 'editor.inlineSuggest.enabled':false,'editor.matchBrackets':'never','editor.pasteAs.showPasteSelector':'never',
 'editor.guides.indentation':false,'editor.renderWhitespace':'none','editor.tabSize':2,'editor.padding.top':13,
 'editor.renderLineHighlight':'gutter','workbench.tree.indent':14,'workbench.list.openMode':'doubleClick',
 'breadcrumbs.enabled':true,'comments.openView':'never','git.enabled':false,'extensions.autoUpdate':false,
 'commentImageViewer.pasteFolder':'.images','commentImageViewer.promptForName':false,
 'commentImageViewer.maxWidth':480,'commentImageViewer.updateOnRename':true,'commentImageViewer.mode':'inline'
}));
let app,browser,p;
const log=[],record=(name,data={})=>{log.push({name,...data});fs.writeFileSync(path.join(out,'sequence.json'),JSON.stringify(log))};
async function snap(name,ms=120,point){
 await sleep(ms);
 await p.screenshot({path:path.join(out,name+'.png')});
 record(name,{point});
}
async function center(el){let b=await el.boundingBox({timeout:3000});assert.ok(b);return [b.x+b.width/2,b.y+b.height/2]}
async function hover(name,point){await p.mouse.move(...point);await snap(name,110,point)}
async function click(name,point){await hover(name,point);await p.mouse.click(...point)}
async function drag(name,a,b,n){
 await hover(name+'Start',a);await p.mouse.down();
 for(let i=1;i<=n;i++){
  const t=.5-.5*Math.cos(Math.PI*i/n),pos=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
  await p.mouse.move(...pos);await snap(name+i,40,pos);
 }
 await p.mouse.up();
}
async function main(){
 const exe=await downloadAndUnzipVSCode('1.151.1');
 await runVSCodeCommand([...options,'--install-extension',path.resolve('comment-image-viewer.vsix')]);
 app=spawn(exe,[...options,'--no-sandbox','--disable-gpu-sandbox','--force-device-scale-factor=1.5','--skip-welcome','--skip-release-notes','--disable-telemetry','--disable-updates','--disable-gpu','--disable-workspace-trust','--remote-debugging-address=127.0.0.1','--remote-debugging-port=9269',project,'--goto',file+':5:3'],{stdio:['ignore','pipe','pipe']});
 app.stderr.on('data',buf=>{if(/FATAL|ERROR|DevTools listening/.test(String(buf)))console.log(String(buf).split('ws:')[0].slice(0,150))});
 app.on('exit',code=>console.log('Editor exit',code));
 browser=await until(()=>chromium.connectOverCDP('http://127.0.0.1:9269',{timeout:1100}),'Connect to editor',23000);
 p=await until(()=>browser.contexts().flatMap(c=>c.pages()).find(q=>q.url().includes('workbench')),'VS Code workbench');
 p.setDefaultTimeout(5500);
 await p.bringToFront();await sleep(4300);
 const win=await until(()=>x('search','--onlyvisible','--name','cart[.]ts').split('\n')[0],'Find cart window');
 x('windowmove',win,0,0);x('windowsize',win,1920,1200);x('windowfocus',win);
 await sleep(800);
 console.log('Window',await p.evaluate(()=>[innerWidth,innerHeight,devicePixelRatio]));
 const key=k=>p.keyboard.press(k);
 await key('Escape');await key('Control+1');await key('Escape');await sleep(900);
 const line=s=>p.locator('.view-line:visible').filter({hasText:s}).first();
 const sidebar=s=>p.locator('.explorer-folders-view .monaco-list-row:visible').filter({hasText:s}).first();
 const img=p.locator('img[alt="Image preview"]:visible').first();
 const waitImg=()=>until(async()=>await img.count()&&await img.evaluate(i=>i.naturalWidth>0),'Inline image');
 const first=await line(/return.*price/).boundingBox();
 const pos=[first.x+233,first.y-14];
 await p.mouse.move(...pos);await p.mouse.click(...pos);await key('End');
 execFileSync('xclip',['-selection','clipboard','-t','image/png','-i',path.resolve('docs/images/cart.png')],{stdio:'ignore',timeout:5000});
 await snap('start',400,pos);
 await key('Control+v');await snap('paste',70);await waitImg();await key('Control+s');await snap('inline',480);
 console.log('Pasted',fs.readFileSync(file,'utf8'));
 assert.ok(fs.existsSync(local('.images/image.png')));
 try{
  if(!await sidebar('image.png').count()){
   await click('folder',await center(sidebar('.images')));await sleep(450);
   if(!await sidebar('image.png').count())await key('ArrowRight');
  }
  await snap('files',450);
  await click('select',await center(sidebar('image.png')));await sleep(180);
  await key('F2');await snap('rename',300);
  await p.locator('.explorer-folders-view input:visible').first().waitFor({state:'visible'});
  for(let i=0;i<4;i++){await p.keyboard.type('cart'[i]);await snap('name'+i,70)}
  await key('Enter');
  const renamed=local('.images/cart.png');
  const dialog=p.locator('.monaco-dialog-box:visible').first();
  await until(async()=>fs.existsSync(renamed)||await dialog.count(),'Rename dialog');
  if(!fs.existsSync(renamed)){
   const title=await dialog.innerText();
   console.log('Prompt',title);
   assert.match(title,/Comment Image Viewer/i);
   const ok=dialog.locator('.monaco-button:visible').filter({hasText:/^(&?OK|&?Yes|&?Apply)$/i}).first();
   await snap('confirm',220);
   if(await ok.count())await click('ok',await center(ok));else await key('Enter');
  }
  await until(()=>fs.existsSync(renamed),'Rename was not applied');
  await sleep(670);await key('Control+1');await key('Control+s');
  await waitImg();await snap('renamed',520);
  console.log('Rename',fs.readFileSync(file,'utf8'));
 }catch(e){console.log('Rename step:',e.message.slice(0,180));await snap('renameIssue');await key('Escape');await key('Control+1')}
 await waitImg();
 const zone=p.locator('.zone-widget:visible').filter({hasText:'Image preview'}).first();
 const widgets=await zone.locator('.action-label').evaluateAll(a=>a.map(v=>[v.className,v.title,v.getAttribute('aria-label')]));
 console.log('Thread controls',JSON.stringify(widgets).slice(0,450));
 const edit=zone.locator('.codicon-edit:visible,[aria-label*="Resize or Annotate"]:visible').first();
 await click('pencil',await center(edit));
 const frame=await until(async()=>{for(const f of p.frames())if(await f.locator('#grip:visible').count().catch(()=>0))return f},'Editor webview');
 const el=s=>frame.locator(s).first();
 await el('#apply:enabled').waitFor();await snap('opened',550);
 const rect=await el('canvas').boundingBox();console.log('Canvas',rect);
 const pt=(a,b)=>[rect.x+a*rect.width/456,rect.y+b*rect.height/223];
 await drag('box',pt(332,165),pt(444,211),17);
 await snap('boxed',110);
 await click('arrowTool',await center(el('[data-tool=arrow]')));
 await drag('arrow',pt(275,187),pt(320,187),12);
 await snap('arrowed');
 await click('textTool',await center(el('[data-tool=text]')));
 await click('textAt',pt(145,175));
 await el('#label:visible').waitFor();
 await snap('label');
 const label='Expected $48';
 for(let i=0;i<label.length;i++){await p.keyboard.type(label[i]);await snap('typing'+i,45)}
 await key('Enter');await snap('labeled',250);
 const grip=el('#grip');await grip.scrollIntoViewIfNeeded();
 const g=await center(grip);
 await drag('size',g,[g[0]-.11*rect.width,g[1]-.11*rect.height],24);
 const size=await el('#percent').inputValue();console.log('Size',size);
 await snap('resized',200);
 await click('apply',await center(el('#apply')));
 await sleep(1100);await waitImg();await key('Control+s');await snap('applied',500);
 const result=fs.readFileSync(file,'utf8');console.log('Annotation saved',result);
 assert.ok(result.includes('cart-marked.png'));
 const lineBox=await line(/return.*price/).boundingBox();
 await click('return',[lineBox.x+192,lineBox.y+15]);await key('End');await key('ArrowLeft');await snap('editLine');
 for(let i=0;i<6;i++){await p.keyboard.type(' * qty'[i]);await snap('code'+i,65)}
 await key('Control+s');await snap('fixed',450);
 console.log('Completed',fs.readFileSync(file,'utf8'));
 assert.ok(fs.readFileSync(file,'utf8').includes('return price * qty;'));
}
setTimeout(()=>{console.error("Capture timeout",log.at(-1)?.name);process.exit(2)},104000).unref();
main().catch(async e=>{console.error('FAILED',e.message,e.stack?.slice(0,450));process.exitCode=1;if(p)await snap('issue').catch(()=>{})}).finally(async()=>{if(app)app.kill();process.exit(process.exitCode||0)});
