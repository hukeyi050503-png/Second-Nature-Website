'use strict';
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let exploring=false;
addEventListener('opening-complete',()=>setTimeout(enterInformation,3500),{once:true});
function enterInformation(){
 exploring=true;document.body.dataset.stage='information';
 const info=document.querySelector('#information');info.classList.add('active');info.inert=false;info.removeAttribute('aria-hidden');
 const opening=document.querySelector('#opening');opening.classList.add('leaving');opening.setAttribute('aria-hidden','true');opening.inert=true;
 warmth.fill(0);touched.fill(0);stationary=0;
 if(pointer.seen)pointer.active=true;
 setTimeout(()=>opening.hidden=true,reduced?0:1000);
}
const canvas=document.querySelector('#heat'),ctx=canvas.getContext('2d',{alpha:false});
let heatImage;
let w=0,h=0,fw=0,fh=0,last=0,stationary=0;
const pointer={x:innerWidth*.5,y:innerHeight*.62,tx:innerWidth*.5,ty:innerHeight*.62,active:false,seen:false};
let warmth, touched;
function resize(){w=innerWidth;h=innerHeight;const dpr=Math.min(devicePixelRatio,2);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);fw=Math.min(640,Math.ceil(w/2.5));fh=Math.round(fw*h/w);heatImage=ctx.createImageData(fw,fh);warmth=new Float32Array(fw*fh);touched=new Float64Array(fw*fh);}
addEventListener('resize',resize);resize();
addEventListener('pointermove',e=>{const distance=Math.hypot(e.clientX-pointer.tx,e.clientY-pointer.ty);if(distance>3)stationary=0;pointer.tx=e.clientX;pointer.ty=e.clientY;if(!pointer.seen){pointer.x=e.clientX;pointer.y=e.clientY;}pointer.active=true;pointer.seen=true;},{passive:true});
document.documentElement.addEventListener('pointerleave',()=>pointer.active=false);addEventListener('blur',()=>pointer.active=false);
// Original radial profile, evaluated in floating point to avoid quantized edges.
const stops=[[0,[227,254,211]],[.38,[80,111,187]],[.78,[242,175,218]],[.94,[239,93,38]],[1,[239,93,38]]];
const lut=Array.from({length:256},(_,n)=>{const t=n/255;let i=0;while(i<stops.length-2&&t>stops[i+1][0])i++;const a=stops[i],b=stops[i+1],q=(t-a[0])/(b[0]-a[0]);return a[1].map((c,j)=>c+(b[1][j]-c)*q)});
const coloured=document.createElement('canvas');
const grain=document.createElement('canvas');grain.width=grain.height=160;
const gx=grain.getContext('2d'),noise=gx.createImageData(160,160);
let seed=173;for(let i=0;i<noise.data.length;i+=4){seed=(seed*1664525+1013904223)>>>0;const v=seed>>>24;noise.data[i]=noise.data[i+1]=noise.data[i+2]=v;noise.data[i+3]=255;}
gx.putImageData(noise,0,0);const grainPattern=ctx.createPattern(grain,'repeat');
function frame(now){const dt=Math.min(50,last?now-last:16);last=now;if(!exploring){requestAnimationFrame(frame);return;}stationary+=dt;
 pointer.x+=(pointer.tx-pointer.x)*(1-Math.exp(-dt/95));pointer.y+=(pointer.ty-pointer.y)*(1-Math.exp(-dt/95));
 const radius=Math.min(w,h)*(.085+.085*Math.min(1,stationary/2200));
 const fieldRadius=radius*fw/w;
 const px=pointer.x*fw/w,py=pointer.y*fh/h;
 const strength=(1-Math.exp(-dt/95))*(.38+.62*Math.min(1,stationary/2200));
 const decay=Math.exp(-dt/3000);
 const heat=heatImage,pixels=heat.data;
 for(let index=0;index<warmth.length;index++){
 const i=index*4,dx=index%fw-px,dy=Math.floor(index/fw)-py;
 const distance=Math.hypot(dx,dy)/fieldRadius;
 const profile=distance<.32?1-.28*distance/.32:distance<.75?.72-.56*(distance-.32)/.43:distance<1?.16*(1-distance)/.25:0;
 const deposit=pointer.active?strength*profile:0;
 const age=now-touched[index];
 warmth[index]=age>=10000?0:warmth[index]*decay;
 // Retain the original accumulation; only eliminate 8-bit deposit rounding.
 if(deposit>0){warmth[index]+=deposit*(1-warmth[index]);touched[index]=now;}
 const remaining=now-touched[index],fade=remaining>7000?Math.max(0,(10000-remaining)/3000):1;
 const a=Math.round(warmth[index]*255),color=lut[a],opacity=Math.min(1,Math.pow(warmth[index],.55)*1.18)*fade;for(let j=0;j<3;j++)pixels[i+j]=255*(1-opacity)+color[j]*opacity;pixels[i+3]=255;}
 if(coloured.width!==fw||coloured.height!==fh){coloured.width=fw;coloured.height=fh;}coloured.getContext('2d').putImageData(heat,0,0);ctx.fillStyle='white';ctx.fillRect(0,0,w,h);ctx.save();ctx.filter='blur(9px)';ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(coloured,0,0,w,h);ctx.restore();
 // A fixed fine-grain overlay lends the moving pigment a printed texture.
 ctx.save();ctx.globalAlpha=.11;ctx.globalCompositeOperation='soft-light';ctx.fillStyle=grainPattern;ctx.fillRect(0,0,w,h);ctx.restore();
 requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
