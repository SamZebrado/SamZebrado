'use strict';
class TakeCapture extends AudioWorkletProcessor{
 constructor(options){
  super(); const p=options.processorOptions; this.start=p.start; this.end=p.end; this.channels=p.channels===2?2:1;this.block=Array.from({length:this.channels},()=>new Float32Array(4096));this.used=0;this.offset=0;this.done=false;
  this.port.onmessage=({data})=>{if(data.stop!==undefined){this.end=Math.min(this.end,data.stop);if(currentFrame>=this.end)this.finish();}};
 }
 flush(){if(!this.used)return; const pcmChannels=this.block.map(c=>c.slice(0,this.used));if(this.channels===1){const [pcm]=pcmChannels;this.port.postMessage({pcm,offset:this.offset},[pcm.buffer]);}else this.port.postMessage({pcmChannels,offset:this.offset},pcmChannels.map(c=>c.buffer));this.used=0;}
 finish(){if(this.done)return;this.flush();this.done=true;this.port.postMessage({done:true});}
 process(inputs,outputs){
  const frames=outputs[0]?.[0]?.length||128;
  if(this.done)return false;
  if(currentFrame+frames<=this.start)return true;
  const a=Math.max(0,this.start-currentFrame),b=Math.min(frames,this.end-currentFrame);
  const input=inputs[0]??[];for(let i=a;i<b;i++){if(!this.used)this.offset=currentFrame+i-this.start;for(let c=0;c<this.channels;c++)this.block[c][this.used]=(input[c]??input[0])?.[i]||0;this.used++;if(this.used===4096)this.flush();}
  if(currentFrame+frames>=this.end){this.finish();return false;}return true;
 }
}
registerProcessor('take-capture',TakeCapture);
