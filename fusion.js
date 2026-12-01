'use strict';
// Signed-distance union and local colour diffusion, shared by all three attempts.
const LiquidFusion=(()=>{
 const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
 function distance(mask,w,h,inside){const d=new Float32Array(w*h);for(let i=0;i<d.length;i++)d[i]=(!!mask[i]===inside)?1000:0;
 for(let y=1;y<h;y++)for(let x=1;x<w-1;x++){const i=y*w+x;d[i]=Math.min(d[i],d[i-1]+1,d[i-w]+1,d[i-w-1]+1.414,d[i-w+1]+1.414)}
 for(let y=h-2;y>=0;y--)for(let x=w-2;x>0;x--){const i=y*w+x;d[i]=Math.min(d[i],d[i+1]+1,d[i+w]+1,d[i+w+1]+1.414,d[i+w-1]+1.414)}return d;}
 function prepare(c){const w=c.width,h=c.height,raw=c.getContext('2d').getImageData(0,0,w,h).data,mask=new Uint8Array(w*h);for(let i=0;i<mask.length;i++)mask[i]=raw[i*4+3]>40;
 const a=distance(mask,w,h,true),b=distance(mask,w,h,false),d=new Float32Array(w*h),sums=Array.from({length:150},()=>[0,0,0,0]);
 for(let i=0;i<d.length;i++){d[i]=a[i]-b[i];const n=Math.round(d[i])+30;if(n<0||n>=150)continue;const p=sums[n],alpha=raw[i*4+3]/255;for(let j=0;j<3;j++)p[j]+=raw[i*4+j]*alpha+255*(1-alpha);p[3]++}
 let last=[255,255,255];const palette=sums.map(p=>{if(p[3])last=p.slice(0,3).map(v=>v/p[3]);return last});return {c,w,h,raw,d,palette};}
 function colour(f,d){const v=Math.max(0,Math.min(148,d+30)),i=Math.floor(v),t=v-i;return f.palette[i].map((c,j)=>c*(1-t)+f.palette[i+1][j]*t)}
 function merge(entries,w,h,scale){const c=document.createElement('canvas');c.width=w;c.height=h;const cx=c.getContext('2d',{willReadFrequently:true});cx.fillStyle='white';cx.fillRect(0,0,w,h);for(const e of entries)cx.drawImage(e.s.c,e.x,e.y);
 const out=cx.getImageData(0,0,w,h),blurMask=new Float32Array(w*h),k=24*scale/.85,cw=44*scale/.85;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let first=null,second=null,a=-1000,b=-1000;
 for(const e of entries){const xx=x-e.x,yy=y-e.y;if(xx<0||yy<0||xx>=e.s.w||yy>=e.s.h)continue;const d=e.s.d[yy*e.s.w+xx];if(d>a){b=a;second=first;a=d;first=e}else if(d>b){b=d;second=e}}
 if(!second)continue;const n=y*w+x,delta=a-b,near=b,bridge=Math.max(0,1-delta/k),union=a+bridge*bridge*k*.25;
 const mix=(range,zone)=>{if(zone<=0)return;const weight=smooth(-range,range,delta),ca=colour(first.s,union),cb=colour(second.s,union);for(let j=0;j<3;j++)out.data[n*4+j]=out.data[n*4+j]*(1-zone)+(ca[j]*weight+cb[j]*(1-weight))*zone};
 mix(k,(1-smooth(k*.65,k*1.7,delta))*smooth(-12*scale/.85,0,near));
 if(first.tier!==second.tier){const zone=(1-smooth(cw*.6,cw*1.7,delta))*smooth(-28*scale/.85,1*scale/.85,near)*smooth(-4*scale/.85,3*scale/.85,union);mix(cw,zone);blurMask[n]=zone*smooth(2*scale/.85,10*scale/.85,union)}
 }
 cx.putImageData(out,0,0);const bc=document.createElement('canvas');bc.width=w;bc.height=h;const bx=bc.getContext('2d');bx.filter=`blur(${3*scale/.85}px)`;bx.drawImage(c,0,0);const blurred=bx.getImageData(0,0,w,h).data;
 for(let i=0;i<w*h;i++){for(let j=0;j<3;j++)out.data[i*4+j]=out.data[i*4+j]*(1-blurMask[i])+blurred[i*4+j]*blurMask[i];
 // Remove the white matte so trails remain visible outside the glyphs.
 const alpha=255-Math.min(out.data[i*4],out.data[i*4+1],out.data[i*4+2]);for(let j=0;j<3;j++)out.data[i*4+j]=alpha?255-(255-out.data[i*4+j])*255/alpha:0;out.data[i*4+3]=alpha;
 }cx.putImageData(out,0,0);return c;}
 return {prepare,merge};
})();
