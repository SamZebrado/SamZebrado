'use strict';
(function(g){
 const MIN=70,MAX=4800,TICKS=[80,160,320,640,1280,2560,4800], logSpan=Math.log(MAX/MIN);
 const hzAt=k=>MIN*Math.exp(k*logSpan);
 const ratio=f=>Math.log(f/MIN)/logSpan;
 function rgb(a){
  const q=a/255;
  return q<.18?[15+60*q,22+90*q,36+270*q]:q<.65?[27+60*q,34+196*q,105+92*q]:[Math.round(66+174*(q-.65)/.35),Math.round(160+70*(q-.65)/.35),Math.round(164-75*(q-.65)/.35)];
 }
 class SpectrumViz{
  constructor(canvas,clock){this.el=canvas;this.clock=clock;this.history=document.createElement('canvas');this.turn=0;this.raf=0;this.columns=0;this.w=this.h=0;}
  setSize(){
   const w=this.el.clientWidth,h=this.el.clientHeight;if(w<80||h<70)return false;
   if(w!==this.w||h!==this.h){
    let backup=null;
    if(this.w>80&&this.h>70&&this.columns>0){backup=document.createElement('canvas');backup.width=this.history.width;backup.height=this.history.height;backup.getContext('2d').drawImage(this.history,0,0);}
    this.el.width=w;this.el.height=h;this.history.width=w-52;this.history.height=h-23;this.w=w;this.h=h;
    this.cols=this.history.getContext('2d',{alpha:false});this.cols.fillStyle='#111827';this.cols.fillRect(0,0,w-52,h-23);
    this.row=this.cols.createImageData(2,this.history.height);
    if(backup){const take=Math.min(backup.width,this.history.width);this.cols.drawImage(backup,backup.width-take,0,take,backup.height,this.history.width-take,0,take,this.history.height);}
    else{this.columns=0;this.lastFrame=-1;}
   }
   return true;
  }
  reset(){
   this.w=0;this.h=0;this.lastFrame=-1;this.columns=0;for(const k of ['samples','intensity','frame','peakHz'])delete this.el.dataset[k];
   if(this.setSize())this.paint();
   if(this.clock)this.clock.textContent='等待播放';
  }
  bind(ctx,analyser){
   this.reset();
   this.input=analyser?{node:analyser,bin:ctx.sampleRate/analyser.fftSize,freq:new Uint8Array(analyser.frequencyBinCount)}:null;
  }
  sample(elapsed){
   if(!this.setSize())return;
   if(this.input&&elapsed>=0){
    const frame=Math.floor(elapsed/.033);
    if(frame!==this.lastFrame){
     const {node,bin,freq}=this.input;node.getByteFrequencyData(freq);
     const h=this.history.height,w=this.history.width,d=this.row.data;
     const delta=Math.min(w,Math.max(2,(this.lastFrame<0?1:frame-this.lastFrame)*2));
     if(delta<w)this.cols.drawImage(this.history,delta,0,w-delta,h,0,0,w-delta,h);
     this.cols.fillStyle='#111827';this.cols.fillRect(w-delta,0,delta,h);
     let peak=0,peakBin=0;
     for(let y=0;y<h;y++){
      const high=hzAt(1-y/h),low=hzAt(1-(y+1)/h), a=Math.max(0,Math.round(low/bin)),b=Math.min(freq.length-1,Math.max(a,Math.round(high/bin)));
      let max=0;for(let k=a;k<=b;k++){if(freq[k]>max)max=freq[k];if(freq[k]>peak){peak=freq[k];peakBin=k;}}
      const av=rgb(max);for(let i=0;i<2;i++){const x=(y*2+i)*4;d[x]=av[0];d[x+1]=av[1];d[x+2]=av[2];d[x+3]=255;}
     }
     this.cols.putImageData(this.row,w-2,0);this.columns++;this.lastFrame=frame;
     Object.assign(this.el.dataset,{samples:this.columns,intensity:peak,frame,peakHz:Math.round(peakBin*bin)});
    }
   }
   this.paint();
  }
  start(ctx,analyser,t0,follower,followAnalyser,onFrame){
   this.stop();this.bind(ctx,analyser);follower?.bind(ctx,followAnalyser);
   if(!analyser&&!followAnalyser)return;
   const draw=()=>{
    const elapsed=ctx.currentTime-t0;
    if(this.el.clientWidth){
     this.sample(elapsed);follower?.sample(elapsed);onFrame?.(elapsed);
     const text=elapsed>=0?'实时 · '+Math.floor(elapsed)+' 秒':'等待开始';if(this.clock.textContent!==text)this.clock.textContent=text;
    }
    this.raf=requestAnimationFrame(draw);
   };draw();
  }
  paint(){
   const c=this.el.getContext('2d'),h=this.h-23,w=this.w, left=47, top=2;
   c.fillStyle='#101623';c.fillRect(0,0,w,this.h);c.drawImage(this.history,left,top);
   c.font='11px system-ui,sans-serif';c.textBaseline='middle';
   for(const f of TICKS){const y=Math.max(6,Math.min(h-5,top+h*(1-ratio(f))));c.fillStyle='#abb4cc';c.fillText(f>=1000?(f/1000).toFixed(1)+'k':String(f),3,y);c.strokeStyle='#ffffff2c';c.beginPath();c.moveTo(left,y);c.lineTo(w-5,y);c.stroke();}
   c.fillStyle='#abb4cc';c.fillText('Hz',4,this.h-10);c.fillText('过去',left,this.h-9);c.textAlign='right';c.fillText('现在',w-7,this.h-9);c.textAlign='left';
  }
  stop(){if(this.raf)cancelAnimationFrame(this.raf);this.raf=0;}
 }
 if(typeof module!=='undefined')module.exports={hzAt,ratio,rgb};else g.SpectrumViz=SpectrumViz;
})(typeof window==='undefined'?null:window);
