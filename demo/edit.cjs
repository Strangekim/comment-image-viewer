const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const run = (...args)=>execFileSync('xdotool',args.map(String),{timeout:4000});
const move=(x,y)=>run('mousemove',Math.round(x),Math.round(y));
const click=(x,y)=>{move(x,y);run('click',1)};
async function readScreen(){
 const file=await fs.readFile(path.join(process.env.CIV_DEMO,'Xvfb_screen0'));
 const u=i=>file.readUInt32BE(i*4),offset=u(0)+u(19)*12,stride=u(12);
 return (c,region=()=>true)=>{
  const r=c>>16,g=(c>>8)&255,b=c&255;
  let l=1e6,t=1e6,bottom=0,right=0,n=0;
  for(let y=90;y<u(5)-35;y++) for(let x=60;x<u(4)-20;x++){
    let i=offset+y*stride+x*4;
    if(file[i]===b && file[i+1]===g && file[i+2]===r && region(x,y)){
     l=Math.min(x,l);t=Math.min(y,t);bottom=Math.max(y,bottom);right=Math.max(x,right);n++;
    }
  }
  assert.ok(n>4,'Color missing '+c.toString(16));
  return {l,t,w:right-l+1,h:bottom-t+1,x:(l+right)/2,y:(t+bottom)/2,n};
 }
}
async function editImage(editor,frame,cmd,sleep){
 move(1215,165);
 await frame('09-pencil',350);
 click(1215,165);
 move(1200,731);
 await frame('10-panel',2500);
 let color=await readScreen(), grip=color(0x52ffcf), apply=color(0x58e4cf);
 let box=color(0xf8f8ff);
 console.log('Screen',JSON.stringify({grip,box,apply}));
 const X=x=>box.l+box.w*x/456,Y=y=>box.t+box.h*y/223;
 const zoom=(box.w/678);
 const start=box.x*2-apply.l-apply.w;
 async function motion(name,x,y,u,v,steps=6){
  move(x,y);run('mousedown',1);
  for(let i=1;i<=steps;i++){
    move(x+(u-x)*i/steps,y+(v-y)*i/steps);
    await frame(name+'-'+i,90)
  }
  run('mouseup',1);
  await sleep(150);
 }
 await motion('11-box',X(332),Y(165),X(444),Y(211));
 await frame('12-box');
 click(start+143*zoom,apply.y+68*zoom);
 await motion('13-arrow',X(276),Y(187),X(321),Y(187),4);
 click(start+211*zoom,apply.y+68*zoom);
 await sleep(150);
 click(X(146),Y(174));
 await sleep(250);
 run('type','--delay','65','Expected $48');
 await frame('14-label',200);
 run('key','Return');
 move(grip.x,grip.y);
 await frame('15-marked',350);
 const label=(await readScreen())(0x101725,(x,y)=>x>X(142)&&x<X(274)&&y>Y(162)&&y<Y(214));
 assert.ok(label.n>100,'Missing text label');
 console.log('Verified label background on screenshot',label.n);
 await motion('16-drag',grip.x,grip.y,grip.x-box.w*.12,grip.y-box.h*.12,9);
 await frame('17-resized',350);
 click(apply.x,apply.y);
 await sleep(1600);
 move(1210,772);
 await frame('18-result',600);
 const source=editor.document.lineAt(0).text;
 console.log('Edited source',source);
 assert.match(source,/order-marked[.]png 7[01]%|order-marked[.]png 69%/);
 assert.equal(await editor.document.save(),true);
 const dir=path.join(process.env.CIV_DEMO,'Store','.images');
 const orig=await fs.readFile(path.join(dir,'order.png'));
 const marked=await fs.readFile(path.join(dir,'order-marked.png'));
 assert.ok(!orig.equals(marked));
 assert.deepEqual(orig.subarray(16,24),marked.subarray(16,24));
 await fs.writeFile(path.join(process.env.CIV_DEMO,'frames','marked.png'),marked);
 await frame('19-saved',450);
 const files=(await fs.readdir(dir)).sort();
 await cmd('commentImageViewer.edit');
 await frame('19b-reopen',1500);
 const colors=await readScreen();
 grip=colors(0x52ffcf);
 apply=colors(0x58e4cf);
 await motion('19c-full',grip.x,grip.y,grip.x+106,grip.y+52,5);
 click(apply.x,apply.y);
 move(1210,772);
 await frame('19d-reset',1550);
 assert.equal(editor.document.lineAt(0).text,'// @img ./.images/order-marked.png 100%');
 assert.deepEqual(files,(await fs.readdir(dir)).sort());
 assert.deepEqual(marked,await fs.readFile(path.join(dir,'order-marked.png')));
 assert.deepEqual(orig,await fs.readFile(path.join(dir,'order.png')));
 console.log('Verified size-only drag preserves both original and marked images');
 await editor.document.save();
}
module.exports={editImage};
