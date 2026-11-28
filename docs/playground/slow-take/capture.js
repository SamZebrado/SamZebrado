'use strict';
class TakeCapture extends AudioWorkletProcessor{
 constructor(options){
  super(); const p=options.processorOptions; this.start=p.start; this.end=p.end; this.block=new Float32Array(4096);this.used=0;this.offset=0;this.done=false;
  this.port.onmessage=({data})=>{if(data.stop!==undefined){this.end=Math.min(this.end,data.stop);if(currentFrame>=this.end)this.finish();}};
 }
 flush(){if(!this.used)return; const pcm=this.block.slice(0,this.used);this.port.postMessage({pcm,offset:this.offset},[pcm.buffer]);this.used=0;}
 finish(){if(this.done)return;this.flush();this.done=true;this.port.postMessage({done:true});}
 process(inputs,outputs){
  const frames=outputs[0]?.[0]?.length||128;
  if(this.done)return false;
  if(currentFrame+frames<=this.start)return true;
  const a=Math.max(0,this.start-currentFrame),b=Math.min(frames,this.end-currentFrame);
  const mic=inputs[0]?.[0];for(let i=a;i<b;i++){if(!this.used)this.offset=currentFrame+i-this.start;this.block[this.used++]=mic?.[i]||0;if(this.used===4096)this.flush();}
  if(currentFrame+frames>=this.end){this.finish();return false;}return true;
 }
}
registerProcessor('take-capture',TakeCapture);
