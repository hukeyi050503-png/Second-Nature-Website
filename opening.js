(()=>{
'use strict';
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
function fit(){document.documentElement.style.setProperty('--scale',Math.min(innerWidth/2880,innerHeight/1864))}addEventListener('resize',fit);fit();
const canvas=document.querySelector('#opening-heat'),gl=canvas.getContext('webgl',{alpha:false,antialias:false});
const vertex='attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const fragment=`precision highp float;
uniform float time;uniform vec2 resolution;
float heat(vec2 p,vec2 center,float growth,float phase){
 float t=time*.22;vec2 q=p-center;
 float spread=smoothstep(.15,.92,growth);
 float angle=.55*sin(t*.51+phase)+phase;
 q=mat2(cos(angle),-sin(angle),sin(angle),cos(angle))*q;
 // Restore the original small silhouette; deformation grows with expansion.
 float deform=spread;
 float radius=mix(.115,.39,growth);
 q/=radius*vec2(mix(1.05,1.65,spread),mix(.98,.82,spread));
 q.y+=deform*(.48*sin(q.x*2.15+t*.57+phase)
             +.17*sin(q.x*3.7-t*.36+phase));
 q.x+=deform*.16*sin(q.y*2.2+t*.41+phase);
 float pinch=exp(-pow((q.x-.16-.19*sin(t*.6+phase))/.43,2.));
 q.y*=1.+deform*.75*pinch;
 float theta=atan(q.y,q.x);
 float edge=1.+deform*(.13*sin(3.*theta+t*.44+phase)
                         +.09*cos(2.*theta-t*.53+phase));
 float r=length(q)/edge;
 float peak=mix(.43,1.,growth);
 // A broad low-energy tail diffuses the pink without enlarging the core.
 return peak*(.94*exp(-2.45*r*r)+.06*exp(-.78*r*r));
}
vec3 blendLight(vec3 a,vec3 b,float f){
 return pow(mix(pow(a,vec3(2.2)),pow(b,vec3(2.2)),clamp(f,0.,1.)),vec3(1./2.2));
}
vec3 palette(float h){
 vec3 blue=vec3(108.,169.,255.)/255.;
 vec3 pink=vec3(.86,.60,.83),red=vec3(.99,.43,.46);
 // Overlapping ramps remove flat colour bands; warm luminance rises inward.
 vec3 c=blendLight(blue,pink,smoothstep(.001,.13,h));
 c=blendLight(c,red,smoothstep(.055,.30,h));
 c=blendLight(c,vec3(1.,.63,.38),smoothstep(.20,.57,h));
 c=blendLight(c,vec3(1.,.82,.51),smoothstep(.38,.83,h));
 return blendLight(c,vec3(.60,.80,.75),smoothstep(.78,1.,h));
}
void main(){vec2 uv=gl_FragCoord.xy/resolution;vec2 p=vec2(uv.x*(resolution.x/resolution.y),uv.y);float t=time*.22;
 float a=.5+.5*sin(t*.91+.4),b=.5+.5*sin(t*.73+3.6),c=.5+.5*sin(t*.83+1.9);
 float h1=heat(p,vec2(.43+.30*sin(t*.65),.52+.25*cos(t*.8)),a,0.);
 float h2=heat(p,vec2(1.05+.30*cos(t*.75),.50+.30*sin(t*.61)),b,2.1);
 float h3=heat(p,vec2(.76+.42*sin(t*.47+2.2),.44+.27*cos(t*.72+1.)),c,4.5);
 float h=1.-(1.-h1)*(1.-h2)*(1.-h3);
 float grain=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5;
 gl_FragColor=vec4(palette(h)+grain*.022*smoothstep(0.,.1,h),1.);
}`;
if(gl){
 function shader(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
 const program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,vertex));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);const p=gl.getAttribLocation(program,'p');gl.enableVertexAttribArray(p);gl.vertexAttribPointer(p,2,gl.FLOAT,false,0,0);
 const resizeHeat=()=>{const ratio=Math.min(devicePixelRatio||1,2),width=Math.max(1,Math.round(innerWidth*ratio)),height=Math.max(1,Math.round(innerHeight*ratio));if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;gl.viewport(0,0,width,height)}gl.uniform2f(gl.getUniformLocation(program,'resolution'),canvas.width,canvas.height)};addEventListener('resize',resizeHeat);resizeHeat();const clock=gl.getUniformLocation(program,'time'),start=performance.now();
 const alternateVersion=true;
 // The retained version begins at 15s: its 40s frame is source time 55s.
 const backgroundStartSeconds=alternateVersion?55:15;
 const backgroundSpeed=alternateVersion?1.3:1;
 function frame(now){if(document.body.dataset.stage!=='opening')return;gl.uniform1f(clock,backgroundStartSeconds+(reduced?0:(now-start)/1000*backgroundSpeed));gl.drawArrays(gl.TRIANGLES,0,6);if(!reduced)requestAnimationFrame(frame)}requestAnimationFrame(frame);
}
function complete(){document.body.dataset.complete='true';dispatchEvent(new Event('opening-complete'));}
document.fonts.load('150px LetterGothic').then(()=>document.fonts.ready).then(()=>{
 const letters=[];document.querySelectorAll('[data-type]').forEach((el,row)=>{const text=el.textContent;el.textContent='';for(const char of text){const span=document.createElementNS('http://www.w3.org/2000/svg','tspan');span.textContent=char;span.classList.add('letter');el.append(span);letters.push({span,char,row})}});
 let index=0,next=performance.now()+350;
 function type(now){if(reduced){letters.forEach(l=>l.span.classList.add('visible'));complete();return}if(now>=next&&index<letters.length){const item=letters[index++];item.span.classList.add('visible');next=now+(item.char===' '?18:'.,”'.includes(item.char)?155:30)+(letters[index]?.row!==item.row?260:0)}if(index<letters.length)requestAnimationFrame(type);else complete()}requestAnimationFrame(type);
});

})();