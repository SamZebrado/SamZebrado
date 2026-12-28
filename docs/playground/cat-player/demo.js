/* SPDX-License-Identifier: Apache-2.0 */
(()=>{'use strict';
const cv=document.querySelector('#fixedCatCanvas'), controls=document.querySelector('#fixedCatControls');
const view=new window.CatBandView.View(cv,controls), play=document.querySelector('#ventPlay'),
      stop=document.querySelector('#ventStop'),note=document.querySelector('#ventStatus');
let ctx,anal,buffer,source,raf,busy=false;
const message='演示音源：程序合成的换气扇测试声，不是实地录音。';
function synth(c){
 // One reproducible fan-like layer built from filtered noise and motor tones.
 // No inputs, recordings, notes, or media files.
 const size=c.sampleRate*12,b=c.createBuffer(1,size,c.sampleRate),y=b.getChannelData(0),twopi=2*Math.PI;
 let seed=20061228,air=0,body=0;
 for(let i=0;i<size;i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const white=seed/2147483648-1,t=i/c.sampleRate;
  air=.36*white+.64*air;body=.076*white+.924*body;
  const sweep=.8+.165*Math.sin(twopi*.67*t)+.035*Math.sin(twopi*1.75*t);
  const fan=Math.sin(twopi*58*t)*.055+Math.sin(twopi*116*t)*.034+Math.sin(twopi*174*t)*.012;
  const fade=Math.max(0,Math.min(1,t*4,(12-t)*5));
  y[i]=fade*(sweep*(.16*body+.095*air+.026*white)+fan);
 }
 return b;
}
function frame(){if(!source)return;view.draw(anal);raf=requestAnimationFrame(frame);}
function halted(){
 if(!source)return;
 const x=source;source=null;x.onended=null;try{x.stop();}catch{}x.disconnect();
 cancelAnimationFrame(raf);view.draw(null,true);play.disabled=false;stop.disabled=true;note.textContent=message;
}
stop.onclick=halted;
play.onclick=async()=>{
 if(busy||source)return;
 busy=true;play.disabled=true;
 try{
  if(!ctx){
   const audio=window.AudioContext||window.webkitAudioContext;
   if(!audio)throw Error('此浏览器不支持在本地合成声音。');
   ctx=new audio();anal=ctx.createAnalyser();anal.fftSize=8192;anal.smoothingTimeConstant=.46;
   const volume=ctx.createGain();volume.gain.value=.75;anal.connect(volume).connect(ctx.destination);buffer=synth(ctx);
  }
  if(ctx.state!=='running')await ctx.resume();
  source=ctx.createBufferSource();source.buffer=buffer;source.connect(anal);source.onended=halted;source.start();
  stop.disabled=false;note.textContent='播放中 · '+message;frame();
 }catch(e){note.textContent='没能播放示例：'+e.message;play.disabled=false;}
 finally{busy=false;}
};
window.addEventListener('pagehide',halted);view.draw(null,true);
})();
