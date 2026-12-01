'use strict';
const page=document.querySelector('#page'),canvas=document.querySelector('#art'),ctx=canvas.getContext('2d'),typing=document.querySelector('#typing'),entry=document.querySelector('#entry'),about=document.querySelector('#about');
let state={letters:[],attempts:[],pending:null};
const gaps=[-24,-12,6,20,38],scale=.48,lineHeight=180,width=1720;
let glyphs,sheets,punctuationSheets,ready=false;
const TRAIL_CONFIG={startMs:600,maxMs:3000,maxPx:56};
let pauseTrails=[],liveTrail=null;
const GHOST_CONFIG={durationMs:5000,initialOpacity:.70,blurPx:3};
let deletionGhosts=[],deletingRun=false;
const positions=new Map();
const spriteCache=new Map(),fusionCache=new Map();
function sheetFor(item,tier=item.tier){return glyphs[item.ch].punctuation?punctuationSheets[tier]:sheets[tier*3+item.attempt];}
function sprite(item){
  const key=`${item.ch}:${item.tier}:${item.attempt}`;if(spriteCache.has(key))return spriteCache.get(key);
  const g=glyphs[item.ch],c=document.createElement('canvas');c.width=Math.round(g.w*scale);c.height=Math.round(g.h*scale);
  const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(sheetFor(item),g.x,g.y,g.w,g.h,0,0,c.width,c.height);
  const result=LiquidFusion.prepare(c);spriteCache.set(key,result);return result;
}
function drawGroup(group){
 if(group.length===1){const [item,b]=group[0],g=glyphs[item.ch];ctx.drawImage(sheetFor(item),g.x,g.y,g.w,g.h,b.x,b.y,b.w,b.h);return;}
 const left=Math.floor(Math.min(...group.map(([,b])=>b.x))),top=Math.floor(Math.min(...group.map(([,b])=>b.y)));
 const key=group.map(([a,b])=>`${a.ch},${a.tier},${a.attempt},${Math.round(b.x-left)},${Math.round(b.y-top)}`).join(';');
 let merged=fusionCache.get(key);
 if(!merged){const w=Math.ceil(Math.max(...group.map(([,b])=>b.x+b.w))-left),h=Math.ceil(Math.max(...group.map(([,b])=>b.y+b.h))-top);
 merged=LiquidFusion.merge(group.map(([a,b])=>({s:sprite(a),tier:a.tier,x:Math.round(b.x-left),y:Math.round(b.y-top)})),w,h,scale);
 if(fusionCache.size>64)fusionCache.clear();fusionCache.set(key,merged);}
 ctx.drawImage(merged,left,top);
}
function updateTrail(now){
  const item=state.letters[state.pending];
  if(!item||!glyphs[item.ch])return;
  const amount=Math.min(1,Math.max(0,(now-item.start-TRAIL_CONFIG.startMs)/(TRAIL_CONFIG.maxMs-TRAIL_CONFIG.startMs)));
  if(!amount)return;
  if(!liveTrail)liveTrail={item,tier:item.tier,amount:0,box:positions.get(item)};
  liveTrail.amount=amount;
}
function freezeTrail(now){updateTrail(now);if(liveTrail){liveTrail.length=trailLength(liveTrail,now);liveTrail.frozenAt=now;pauseTrails.push(liveTrail);liveTrail=null;}}
function trailLength(trace,now){
 if(trace.length!==undefined)return trace.length;
 const tier=trace.item.done?trace.item.tier:tierFor(Math.max(0,now-trace.item.start));
 return Math.max(0,gaps[tier]-6);
}
function drawTrail(trace,now,target=ctx,fixedBox=null){
  const box=fixedBox||positions.get(trace.item)||trace.box;if(!box)return;if(!fixedBox)trace.box=box;
  const g=glyphs[trace.item.ch],length=trailLength(trace,now);if(!length)return;
  target.save();
  const right=box.x+(g.inkLeft+g.advance)*scale+length;
  target.beginPath();target.rect(box.x-24,box.y-24,Math.max(0,right-box.x+24),box.h+48);target.clip();
  target.filter=`blur(${3+trace.amount*4}px)`;
  for(let i=16;i>=1;i--){const t=i/16;target.globalAlpha=(.035+.075*trace.amount)*(1-t*.85);target.drawImage(sheetFor(trace.item,trace.tier),g.x,g.y,g.w,g.h,box.x+t*length,box.y,box.w,box.h);}
  target.restore();
}
function ghostOpacity(ghost,now){return GHOST_CONFIG.initialOpacity*Math.pow(Math.max(0,1-(now-ghost.deletedAt)/GHOST_CONFIG.durationMs),1.25);}
function drawGhosts(now){
 ctx.save();ctx.globalCompositeOperation='source-over';ctx.filter=`blur(${GHOST_CONFIG.blurPx}px)`;
 for(const ghost of deletionGhosts){ctx.globalAlpha=ghostOpacity(ghost,now);ctx.drawImage(ghost.image,ghost.x,ghost.y);}
 ctx.restore();
}
function animate(now){
 if(ready){updateTrail(now);const hadGhost=deletionGhosts.length>0;deletionGhosts=deletionGhosts.filter(g=>now-g.deletedAt<GHOST_CONFIG.durationMs);
 if(liveTrail||hadGhost||animate.hadTrail)render();animate.hadTrail=!!liveTrail;}
 requestAnimationFrame(animate);
}
function fit(){const s=Math.min(innerWidth/2000,innerHeight/1294);page.style.transform=`scale(${s})`;page.style.left=Math.max(0,(innerWidth-2000*s)/2)+'px';page.style.top=Math.max(0,(innerHeight-1294*s)/2)+'px';const v=document.querySelector('#viewport');v.style.height=innerHeight+'px';v.style.width=innerWidth+'px';if(ready)render();}
addEventListener('resize',fit);fit();
function tierFor(ms){return ms<200?0:ms<400?1:ms<600?2:ms<800?3:4;}
function finish(now){freezeTrail(now);if(state.pending!==null){const item=state.letters[state.pending];if(item){item.ms=Math.max(0,now-item.start);item.tier=tierFor(item.ms);item.done=true;}state.pending=null;}}
function inputChar(ch,now=performance.now()){
  deletingRun=false;
  if(ch==='"'){const count=state.letters.filter(a=>a.ch==='“'||a.ch==='”').length;ch=count%2?'”':'“';}
  finish(now);
  const pos=state.letters.length,attempt=state.attempts[pos]||0;
  state.attempts[pos]=attempt+1;
  const item={ch,attempt:Math.min(attempt,2),tier:0,start:now,ms:null,done:false};
  state.letters.push(item);
  if(ch!==' '&&ch!=='\n')state.pending=pos;
  render(true);
}
function erase(){
 if(!state.letters.length)return;
 const now=performance.now(),item=state.letters.at(-1),box=positions.get(item);freezeTrail(now);
 const owned=pauseTrails.filter(t=>t.item===item);
 if(!deletingRun&&box&&glyphs[item.ch]){
  const padding=24,image=document.createElement('canvas');image.width=Math.ceil(box.w+TRAIL_CONFIG.maxPx+padding*2);image.height=Math.ceil(box.h+padding*2);
  const gx=image.getContext('2d'),local={x:padding,y:padding,w:box.w,h:box.h};
  gx.globalCompositeOperation='multiply';owned.forEach(t=>drawTrail(t,now,gx,local));gx.globalCompositeOperation='source-over';
  const g=glyphs[item.ch];gx.drawImage(sheetFor(item),g.x,g.y,g.w,g.h,local.x,local.y,local.w,local.h);
  deletionGhosts.push({image,x:box.x-padding,y:box.y-padding,deletedAt:now});
 }
 deletingRun=true;
 pauseTrails=pauseTrails.filter(t=>t.item!==item);
 state.letters.pop();state.pending=null;render(true);
}
function commit(now=performance.now()){finish(now);render();}
function measure(item){const g=glyphs[item.ch];return g?g.advance*scale: item.ch===' '?48:0;}
function render(scroll=false){
  if(!ready)return;
  const lines=[[]];let used=0;
  for(let i=0;i<state.letters.length;i++){const item=state.letters[i],w=measure(item),gap=glyphs[item.ch]?gaps[item.tier]:0;
    if(item.ch!==' '&&(i===0||state.letters[i-1].ch===' ')){
      let wordWidth=0;for(let j=i;j<state.letters.length&&state.letters[j].ch!==' ';j++){const a=state.letters[j];wordWidth+=measure(a)+(glyphs[a.ch]?gaps[a.tier]:0);}
      if(used+wordWidth>width-100&&wordWidth<=width-100&&lines.at(-1).length){lines.push([]);used=0;}
    }
    if(item.ch==='\n'){lines.push([]);used=0;continue;}
    if(w===0)continue;
    if(used+w>width-100&&lines.at(-1).length){lines.push([]);used=0;}
    lines.at(-1).push({item,x:used,w});used+=w+gap;
  }
  const viewportHeight=typing.clientHeight;
  const height=Math.max(viewportHeight,lines.length*lineHeight+80,...deletionGhosts.map(g=>g.y+g.image.height)),ratio=Math.max(1,devicePixelRatio*Math.min(innerWidth/2000,innerHeight/1294));
  if(canvas.width!==Math.ceil(width*ratio)||canvas.height!==Math.ceil(height*ratio)){canvas.width=Math.ceil(width*ratio);canvas.height=Math.ceil(height*ratio);canvas.style.height=height+'px';}ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,width,height);
  const top=height===viewportHeight?(viewportHeight-lines.length*lineHeight)/2:40;
  // Multiplication preserves the extracted image hues when adjacent transparent fringes overlap on white.
  ctx.globalCompositeOperation='multiply';
  positions.clear();const blanks=[];
  lines.forEach((line,row)=>{const end=line.at(-1),total=end?end.x+end.w:0;const left=(width-total)/2;
    line.forEach(({item,x,w})=>{const g=glyphs[item.ch];if(!g){if(item.ch===' ')blanks.push({x:left+x,y:top+row*lineHeight,w,h:lineHeight});return;}positions.set(item,{x:left+x-g.inkLeft*scale,y:top+row*lineHeight+125-g.baseline*scale,w:g.w*scale,h:g.h*scale});});
  });
  const now=performance.now();pauseTrails.forEach(t=>drawTrail(t,now));if(liveTrail)drawTrail(liveTrail,now);
  blanks.forEach(b=>ctx.clearRect(b.x,b.y,b.w,b.h));
  ctx.globalCompositeOperation='source-over';
  drawGhosts(now);
  let group=[],previous=null;
  for(const item of state.letters){const b=positions.get(item);
    if(!b){if(group.length)drawGroup(group);group=[];previous=null;continue;}
    if(previous&&(previous[0].tier>1||Math.abs(previous[1].y-b.y)>1)){drawGroup(group);group=[];}
    group.push([item,b]);previous=[item,b];
  }
  if(group.length)drawGroup(group);
  const placeholder=document.querySelector('#placeholder'),caret=document.querySelector('#caret');
  placeholder.hidden=state.letters.length>0;const last=state.letters.at(-1),box=positions.get(last);caret.hidden=!box;
  if(box){const g=glyphs[last.ch];caret.style.left=(box.x+(g.inkLeft+g.advance)*scale+8)+'px';caret.style.top=(box.y+g.baseline*scale-85)+'px';}
  if(scroll)typing.scrollTop=typing.scrollHeight;
}
function focusInput(){if(ready)entry.focus({preventScroll:true});}
typing.addEventListener('click',focusInput);typing.addEventListener('focus',focusInput);
entry.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey||e.isComposing)return;
  if(e.key==='Backspace'||e.key==='Delete'){e.preventDefault();erase();}
  else if(e.key==='Enter'){e.preventDefault();commit();}
  else if(e.key==='Tab'){return;}
  else if(e.key.length===1){e.preventDefault();inputChar(e.key);}
});
entry.addEventListener('paste',e=>e.preventDefault());
entry.addEventListener('input',()=>{entry.value='';});
async function load(){try{
  const res=await fetch('assets/baseline-glyphs.json?v=1');if(!res.ok)throw Error('Missing glyph data');glyphs=await res.json();
  sheets=await Promise.all(Array.from({length:15},(_,i)=>new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=`assets/${i%3===2?'updated-third-sheet':i===12?'updated-first-sheet':i%3===0?'original-first-sheet':'baseline-sheet'}-${i}.png?v=layout-10`;})));
  const punctuationResponse=await fetch('assets/punctuation-glyphs.json?v=1');if(!punctuationResponse.ok)throw Error('Missing punctuation data');Object.assign(glyphs,await punctuationResponse.json());
  punctuationSheets=await Promise.all(Array.from({length:5},(_,i)=>new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=`assets/punctuation-${i}.png?v=1`;})));
  ready=true;document.querySelector('#status').textContent='';render();focusInput();requestAnimationFrame(animate);
}catch(err){document.querySelector('#status').textContent='The letter images could not load. Please refresh the page.';console.error(err);}}
load();

const quotations=[
 '“Ein Käfig ging einen Vogel suchen.”',
 '“But the truth is it is scary to look down at\nyour foot that is no longer yours and see attached\na long long leg.”',
 '“Kunst gibt nicht das Sichtbare wieder,\nsondern macht sichtbar.”',
 '“But of all this daily drama of the\nbody there is no record.”'
];
let currentQuotation=0;
const records=quotations.map(()=>({state:{letters:[],attempts:[],pending:null},trails:[],ghosts:[],scroll:0}));
records[0].state=state;
function switchQuotation(delta){
 if(!ready)return;
 finish(performance.now());
 records[currentQuotation]={state,trails:pauseTrails,ghosts:deletionGhosts,scroll:typing.scrollTop};
 currentQuotation=(currentQuotation+delta+quotations.length)%quotations.length;
 const record=records[currentQuotation];state=record.state;pauseTrails=record.trails;deletionGhosts=record.ghosts.filter(g=>performance.now()-g.deletedAt<GHOST_CONFIG.durationMs);liveTrail=null;deletingRun=false;
 const quote=document.querySelector('.quote');quote.textContent=quotations[currentQuotation];quote.style.whiteSpace='pre-line';
 document.body.dataset.quotation=String(currentQuotation+1);positions.clear();render();typing.scrollTop=record.scroll;focusInput();
}
document.querySelector('.prev').addEventListener('click',()=>switchQuotation(-1));
document.querySelector('.next').addEventListener('click',()=>switchQuotation(1));
function preparePrint(){
 if(!ready)return;
 commit();
 document.querySelector('#print-art').src=canvas.toDataURL('image/png');
}
addEventListener('beforeprint',preparePrint);
document.querySelector('#print').addEventListener('click',async()=>{
 preparePrint();const img=document.querySelector('#print-art');await img.decode();window.print();
});
