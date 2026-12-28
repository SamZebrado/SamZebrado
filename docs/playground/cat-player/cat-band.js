/* SPDX-License-Identifier: Apache-2.0
 * Cat Player: a reusable canvas visualization. No network or media permissions.
 */
(function(root){
'use strict';
const LO=80,HI=7600,CAT_MIN=1,CAT_MAX=48,BAND_MIN=4,BAND_MAX=128;
const coats=['#f1a456','#a48065','#535365','#f9efcf','#a7bfc9','#e4cda7','#c99182','#e6ddd1'];
const marks=['#b45031','#604a43','#2d2a39','#db974e','#556e8d','#77545a','#805563','#aa9b94'];
const accents=['#72d0aa','#eda67c','#c5a5ee','#e3c06d','#6dccd8','#ef9ba8','#9dc6ed','#afda90'];
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const count=(v,l,h,fallback)=>Number.isFinite(Number(v))&&String(v).trim()!==''?clamp(Math.round(Number(v)),l,h):fallback;
function splitBands(n,m,low=LO,high=HI){
 n=count(n,BAND_MIN,BAND_MAX,64);
 const r=[];
 for(let i=0;i<=n;i++){
  const x=i/n;
  r.push(m==='unequal'?low+.24*(high-low)*x+.76*(low*Math.pow(high/low,x)-low):low+(high-low)*x);
 }
 return r;
}
function strengths(db,hzPerBin,edges){
 const v=new Float32Array(edges.length-1);
 for(let i=0;i<v.length;i++){
  const l=Math.max(0,Math.ceil(edges[i]/hzPerBin)),h=Math.min(db.length,Math.ceil(edges[i+1]/hzPerBin));
  let energy=0;
  for(let j=l;j<h;j++)if(Number.isFinite(db[j]))energy+=10**(db[j]/10);
  const raw=l<h&&energy>0?10*Math.log10(energy/(h-l)):-Infinity;
  v[i]=clamp((raw+78)/52,0,1);
 }
 return v;
}
function distribute(levels,cats){
 const paws=new Float32Array(cats*2);
 // Adjacent groups of frequency bands belong to nearby paws. If cats
 // outnumber half the bands, unsupported paws stay idle, not duplicated.
 for(let i=0;i<levels.length;i++){
  const p=Math.min(paws.length-1,Math.floor(i*paws.length/levels.length));
  paws[p]=Math.max(paws[p],levels[i]);
 }
 return paws;
}
function oval(c,x,y,w,h,col,outline=false){
 c.beginPath();c.ellipse(x,y,w,h,0,0,2*Math.PI);c.fillStyle=col;c.fill();
 if(outline){c.strokeStyle='#212e32';c.lineWidth=1.7;c.stroke();}
}
function shape(c,p,color,outline=false){
 c.beginPath();c.moveTo(...p[0]);for(let i=1;i<p.length;i++)c.lineTo(...p[i]);c.closePath();
 c.fillStyle=color;c.fill();if(outline){c.strokeStyle='#212e32';c.lineJoin='round';c.lineWidth=2;c.stroke();}
}
function stroke(c,pix,color,width){
 c.beginPath();c.moveTo(...pix[0]);for(let i=1;i<pix.length;i++)c.lineTo(...pix[i]);
 c.lineCap='round';c.lineJoin='round';c.lineWidth=width;c.strokeStyle=color;c.stroke();
}
function kitty(c,j,l,r,less){
 const k=j%8,v=Math.floor(j/8),fur=coats[k],mark=marks[k],a=accents[(k+3*v)%8],tail=k%2===0?1:-1,
       cream='#fff3d7',pink='#ce827e',eye='#24363e';
 oval(c,0,24,25,4,'#0d2021');
 const tailLine=[[12*tail,7],[29*tail,5],[34*tail,-3],[31*tail,-9]];
 stroke(c,tailLine,'#223031',8);stroke(c,tailLine,fur,5.1);
 oval(c,0,5,22,17,fur,true);oval(c,0,10,10,9,cream);
 shape(c,[[-22,-10],[-24,-30],[-18,-30],[-5,-17]],fur,true);
 shape(c,[[22,-10],[24,-30],[18,-30],[5,-17]],fur,true);
 shape(c,[[-21,-16],[-21,-26],[-12,-18]],pink);
 shape(c,[[21,-16],[21,-26],[12,-18]],pink);
 oval(c,0,-9,26,18,fur,true);
 switch(k){
  case 0:case 1:case 4:
   for(const x of [-1,1]){
    shape(c,[[x*3,-26],[x*11,-24],[x*5,-15]],mark);
    shape(c,[[x*24,-16],[x*25,-10],[x*15,-7]],mark);
   }break;
  case 2:case 5:
   oval(c,0,-5,16,10,mark);break;
  case 3:case 6:
   oval(c,-13,-17,9,6,mark);oval(c,13,-14,10,6,k===3?'#494553':mark);break;
  default:
   oval(c,-14,-18,6,2.5,mark);oval(c,14,-18,6,2.5,mark);
 }
 oval(c,0,-1,14,6,cream);
 for(const x of [-11,11]){
  if(v%5===1&&x===11){stroke(c,[[7,-9],[11,-11],[15,-9]],eye,1.6);}
  else {oval(c,x,-11,2.4,3.1,eye);oval(c,x-.8,-12,0.6,.7,cream);}
  oval(c,x*1.6,-4,3,1.2,pink);
 }
 shape(c,[[-3,-4],[3,-4],[0,-1]],pink);
 stroke(c,[[-5,0],[-3,2],[0,1],[3,2],[5,0]],eye,1);
 if(v%3===0){stroke(c,[[-7,8],[8,8],[14,12]],a,3);}
 else if(v%3===1){shape(c,[[-7,7],[7,7],[0,14]],a,true);}
 else{oval(c,17,-24,3.1,3.1,a,true);}
 const pressures=[l,r];
 for(let i=0;i<2;i++){
  const side=i===0?-1:1,p=pressures[i],x=side*12,y=less?15:13+6*p;
  c.globalAlpha=.25+.72*p;oval(c,x,22,8,2.8,p>.6?'#ffdc84':'#a1e5c4');c.globalAlpha=1;
  stroke(c,[[side*18,5],[side*15,10],[x,y]],'#253335',6.7);
  stroke(c,[[side*18,5],[side*15,10],[x,y]],fur,4.3);oval(c,x,y,5,3.9,cream,true);
 }
}
class View {
 constructor(canvas,controls){
  this.canvas=canvas; this.c=canvas.getContext('2d'); this.controls=controls;
  this.lessen=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):{matches:false};
  this.last=0;this.pool=new WeakMap();this.empty=new Float32Array(0);this.press=null;
  this.sync=()=>{this.edge=splitBands(this.bands,this.mode);this.press=null;this.last=0;this.draw(this.current,true);};
  controls.addEventListener('input',()=>this.sync());
  if(typeof ResizeObserver==='function')new ResizeObserver(()=>this.draw(this.current,true)).observe(canvas);
  this.edge=splitBands(this.bands,this.mode);
 }
 get cats(){return count(this.controls.querySelector('[data-cat-count]').value,CAT_MIN,CAT_MAX,32);}
 get bands(){return count(this.controls.querySelector('[data-band-count]').value,BAND_MIN,BAND_MAX,64);}
 get mode(){return this.controls.querySelector('[data-band-shape]').value;}
 draw(input=null,force=false){
  this.current=input;
  const cn=this.canvas,rect=cn.getBoundingClientRect(),w=Math.round(rect.width),h=Math.round(rect.height);
  // The older chart views call this only when visible. Avoid render loops and
  // avoid device/mic access; an existing analyser is an optional data input.
  if(w<1||h<1)return;
  const now=performance.now(),reduced=this.lessen.matches;
  if(!force&&input&&now-this.last<(reduced?240:34))return;
  this.last=now;
  const list=Array.isArray(input)?input:(input?[input]:[]);
  if(!list.length&&!force&&!this.hadSound&&cn.dataset.catCount===String(this.cats))return;
  const levels=new Float32Array(this.bands);
  for(const analyser of list){
   if(!analyser?.frequencyBinCount)continue;
   let buffer=this.pool.get(analyser);
   if(!buffer||buffer.length!==analyser.frequencyBinCount){buffer=new Float32Array(analyser.frequencyBinCount);this.pool.set(analyser,buffer);}
   analyser.getFloatFrequencyData(buffer);
   const energy=strengths(buffer,analyser.context.sampleRate/analyser.fftSize,this.edge);
   for(let i=0;i<levels.length;i++)levels[i]=Math.max(levels[i],energy[i]);
  }
  const paws=distribute(levels,this.cats);
  if(!this.press||this.press.length!==paws.length)this.press=paws;
  else for(let i=0;i<paws.length;i++)this.press[i]=input&&paws[i]<this.press[i] && !reduced ? .64*this.press[i]+.36*paws[i] : paws[i];
  this.hadSound=list.length>0;
  cn.dataset.catCount=String(this.cats);cn.dataset.bands=String(this.bands);cn.dataset.shape=this.mode;
  cn.dataset.activePaws=String(paws.filter(p=>p>.08).length);
  const dpr=Math.min(root.devicePixelRatio||1,2);
  if(cn.width!==Math.round(w*dpr)||cn.height!==Math.round(h*dpr)){cn.width=Math.round(w*dpr);cn.height=Math.round(h*dpr);}
  const c=this.c;c.setTransform(dpr,0,0,dpr,0,0);
  c.fillStyle='#142623';c.fillRect(0,0,w,h);
  const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#284239');g.addColorStop(1,'#122428');c.fillStyle=g;c.fillRect(0,0,w,h);
  const barsY=19,barsH=7;
  for(let i=0;i<levels.length;i++){
   const x0=11+(w-22)*(this.edge[i]-LO)/(HI-LO),x1=11+(w-22)*(this.edge[i+1]-LO)/(HI-LO);
   c.globalAlpha=.22+.75*levels[i];c.fillStyle=i%2?'#aedabd':'#7acfad';c.fillRect(x0,barsY,Math.max(.6,x1-x0-.55),barsH);
  }c.globalAlpha=1;
  const n=this.cats, roomH=h-37,cols=Math.min(n,Math.max(1,Math.floor(Math.sqrt(n*w/Math.max(roomH,1)*.91)+.4))),rows=Math.ceil(n/cols);
  const dx=(w-12)/cols,dy=roomH/rows,z=Math.max(.15,Math.min(1.34,dx/76,dy/65));
  for(let j=0;j<n;j++){
   const row=Math.floor(j/cols),rowN=Math.min(cols,n-row*cols),col=j%cols;
   c.save();c.translate((w-dx*rowN)*.5+(col+.5)*dx,32+(row+.53)*dy);c.scale(z,z);
   kitty(c,j,this.press[2*j],this.press[2*j+1],reduced);c.restore();
  }
 }
}
const api=Object.freeze({View,splitBands,strengths,distribute});
if(typeof module==='object'&&module.exports)module.exports=api;
else root.CatBandView=api;
})(typeof window==='object'?window:globalThis);
