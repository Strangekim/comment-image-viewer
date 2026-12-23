const v=require('vscode'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {chromium}=require('playwright-core');
const root=process.env.WINDOWS_CHECK_DIR,folder=path.join(root,'shop');
const uri=f=>v.Uri.file(path.join(folder,f)),cmd=(...args)=>v.commands.executeCommand(...args);
const wait=n=>new Promise(r=>setTimeout(r,n));
const until=async (fn,why,ms=9000)=>{
 for(let start=Date.now();Date.now()-start<ms;){const r=await fn();if(r)return r;await wait(150)}
 throw Error(why);
};
async function run(){
 const ext=v.extensions.getExtension('Strangekim.comment-image-viewer');
 assert.ok(ext);assert.equal(ext.packageJSON.version,'0.2.0');assert.equal(path.relative(fs.realpathSync.native(path.join(root,'extensions')),fs.realpathSync.native(path.dirname(ext.extensionPath))), '');
 await ext.activate();
 console.log('Windows desktop',v.version,'installed extension',ext.packageJSON.version);
 assert.ok(v.workspace.isTrusted);
 let browser=await chromium.connectOverCDP('http://127.0.0.1:9247',{timeout:12000});
 const page=await until(()=>browser.contexts().flatMap(c=>c.pages()).find(p=>p.url().includes('workbench')),'Workbench not found');
 await page.bringToFront();
 page.setDefaultTimeout(6500);
 const snap=async name=>{await wait(300);await page.screenshot({path:path.join(process.env.WINDOWS_SHOTS,name+'.png')})};
 const open=async name=>{
  const ed=await v.window.showTextDocument(uri(name),{preview:false,viewColumn:v.ViewColumn.One});
  for(let id of ['workbench.action.closeSidebar','workbench.action.closeAuxiliaryBar','workbench.action.closePanel','notifications.clearAll','notifications.hideToasts','workbench.action.focusActiveEditorGroup'])await cmd(id);
  ed.selection=new v.Selection(0,0,0,0); await wait(900);return ed;
 };
 const issues=[];
 const check=async(name,fn)=>{try{await fn();console.log('Verified',name)}catch(e){
   console.error('FAILED',name,String(e).slice(0,450));issues.push(name);
   await snap('failed-'+name).catch(()=>{});await page.keyboard.press('Escape').catch(()=>{});await wait(500)
 }};
 const preview=async alt=>until(async()=>{
  const img=page.locator('img[alt="'+alt+'"]:visible, .zone-widget img:visible').first();
  if(!await img.count()) return;
  const info=await img.evaluate(i=>({n:i.naturalWidth,w:i.width,h:i.height}));
  if(info.n>0&&info.w>90) return img.boundingBox();
 },'Missing '+alt);
 try{
  let ed=await open('cart.js');
  await wait(1500);
  await check('Windows-clipboard',async()=>{
   execFileSync('powershell.exe',['-NoProfile','-STA','-NonInteractive','-Command',
    "$ErrorActionPreference='Stop';Add-Type -AssemblyName System.Windows.Forms;Add-Type -AssemblyName System.Drawing;$img=[System.Drawing.Image]::FromFile((Join-Path $env:WINDOWS_CHECK_DIR 'sample.png'));try{[System.Windows.Forms.Clipboard]::SetImage($img); if(-not [System.Windows.Forms.Clipboard]::ContainsImage()){throw 'empty clipboard'}} finally {$img.Dispose()}"],{timeout:13000});
   await page.keyboard.press('Control+v');
   const input=page.locator('.quick-input-widget input:visible').first();
   await input.waitFor({state:'visible'});await input.fill('장바구니 2');await snap('01-name');
   await page.keyboard.press('Enter');
   await until(()=>ed.document.lineAt(0).text.includes('장바구니 2.png'),'No pasted reference');
   assert.equal(ed.document.lineAt(0).text,'// @img ./.images/장바구니 2.png 100%');
   const pasted=uri('.images/장바구니 2.png').fsPath, started=Date.now();
   await until(()=>fs.statSync(pasted,{throwIfNoEntry:false})?.size>24,'Clipboard image was not written',4000);
   console.log('Clipboard file available within',Date.now()-started,'ms of reference check');
   const png=fs.readFileSync(pasted);
   assert.equal(png.subarray(1,4).toString(),'PNG');
   assert.equal(png.readUInt32BE(16),456);
   assert.equal(png.readUInt32BE(20),223);
   await preview('Image preview');assert.ok(await ed.document.save());await wait(800);await snap('02-paste');
  });
  const file=uri('.images/장바구니 2.png');
  if(!fs.existsSync(file.fsPath)||!ed.document.lineAt(0).text.includes('장바구니 2.png')){
   throw Error('Missing pasted image or reference');
  }
  await check('inline-layout',async()=>{
   const img=await preview('Image preview');
   const code=page.locator('.view-line:visible').filter({hasText:/const.*price/}).first();
   const before=await code.boundingBox();assert.ok(before&&before.y>=img.y+img.height);
   const text=ed.document.getText();await cmd('commentImageViewer.toggle');
   try{
    await wait(850);const hidden=await code.boundingBox();
    assert.ok(hidden.y<before.y-img.height/2);
    assert.equal(await page.locator('img[alt="Image preview"]:visible').count(),0);
    console.log('Windows geometry: image bottom',img.y+img.height,'next line',before.y,'hidden line',hidden.y);
    await snap('03-hidden');
   }finally{await cmd('commentImageViewer.toggle');await wait(800)}
   assert.equal(ed.document.getText(),text);
  });
  await check('rename-in-Korean-subfolder',async()=>{
   fs.mkdirSync(uri('고객 화면').fsPath,{recursive:true});const target=uri('고객 화면/cart.png');
   const edit=new v.WorkspaceEdit();
   edit.renameFile(file,target,{overwrite:false});assert.ok(await v.workspace.applyEdit(edit));
   await until(()=>ed.document.lineAt(0).text.includes('고객 화면/cart.png'),'Reference did not follow move');
   assert.equal(ed.document.lineAt(0).text,'// @img ./고객 화면/cart.png 100%');
   assert.ok(await ed.document.save());await wait(950);
   await preview('Image preview');await snap('04-move');
  });
  await check('annotation-and-resize',async()=>{
   const original=uri('고객 화면/cart.png').fsPath;const bytes=fs.readFileSync(original);
   ed.selection=new v.Selection(0,5,0,5);await cmd('commentImageViewer.edit');
   const frame=await until(async()=>{
    for(const f of page.frames())if(await f.locator('#grip:visible').count().catch(()=>0))return f;
   },'No editor webview',13000);
   const canvas=frame.locator('canvas').first();
   await frame.locator('#apply:enabled').waitFor({state:'visible'});await wait(400);
   const r=await canvas.boundingBox(),point=(x,y)=>[r.x+r.width*x/456,r.y+r.height*y/223];
   const drag=async(a,b)=>{await page.mouse.move(...a);await page.mouse.down();await page.mouse.move(...b,{steps:8});await page.mouse.up()};
   await drag(point(332,165),point(444,211));
   await frame.locator('[data-tool=arrow]').click();await drag(point(276,187),point(321,187));
   await frame.locator('[data-tool=text]').click();await page.mouse.click(...point(146,174));
   await frame.locator('#label').fill('Expected $48');await frame.locator('#label').press('Enter');
   await frame.locator('#undo').click();await frame.locator('#redo').click();
   const handle=frame.locator('#grip');await handle.scrollIntoViewIfNeeded();
   const box=await handle.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
   await drag([x,y],[x-r.width*.12,y-r.height*.12]);
   const percent=await frame.locator('#percent').inputValue();assert.ok(+percent>=68&&+percent<=72,percent);
   await snap('05-annotate');await frame.locator('#apply').click();
   await until(()=>ed.document.lineAt(0).text.includes('cart-marked.png'),'No saved edit');
   assert.equal(ed.document.lineAt(0).text,'// @img ./고객 화면/cart-marked.png '+percent+'%');
   assert.ok(await ed.document.save());
   assert.deepEqual(fs.readFileSync(original),bytes);
   const marked=fs.readFileSync(uri('고객 화면/cart-marked.png').fsPath);
   assert.notDeepEqual(marked,bytes);assert.deepEqual(marked.subarray(16,24),bytes.subarray(16,24));
   fs.writeFileSync(path.join(process.env.WINDOWS_SHOTS,'marked.png'),marked);
   console.log('Verified scale',percent,'and preserved original bytes');
   await wait(1200);await preview('Image preview');await snap('06-saved');
  });
  await check('reopen-saved-comment',async()=>{
   const saved=fs.readFileSync(uri('cart.js').fsPath,'utf8');
   const line=saved.split('\r\n')[0];
   assert.match(line,/^\/\/ @img \.\/고객 화면\/cart-marked\.png (?:6[89]|7[012])%$/);
   await cmd('workbench.action.closeActiveEditor');
   const reopened=await open('cart.js');
   assert.equal(reopened.document.lineAt(0).text,line);
   const b=await preview('Image preview');
   const scale=Number(line.match(/(\d+)%$/)[1])/100;
   assert.ok(Math.abs(b.width-456*scale)<2 && Math.abs(b.height-223*scale)<2,JSON.stringify(b));
   console.log('Reopened marked preview', b.width,b.height);
   await snap('08-reopened');
  });
  await check('Mermaid',async()=>{
   await open('checkout.js');const b=await preview('Mermaid diagram');assert.ok(b.width>200&&b.height>30);
   console.log('Windows Mermaid size',b.width,b.height);await snap('07-Mermaid');
  });
 }finally{await browser.close()}
 if(issues.length)throw Error('Windows UI checks failed: '+issues.join(', '));
}
module.exports={run};
