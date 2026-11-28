'use strict';
(function(g){
 const LIMIT_SECONDS=300;
 const options={video:true,audio:{suppressLocalAudioPlayback:false},selfBrowserSurface:'exclude',systemAudio:'include',surfaceSwitching:'exclude'};
 const stop=stream=>{for(const t of stream?.getTracks?.()??[])t.stop();};
 async function select(devices,onEnd,AudioStream=globalThis.MediaStream,onMute){
  if(typeof devices?.getDisplayMedia!=='function')throw Error('这个浏览器不支持共享音频。请用桌面 Chrome／Edge，并选择播放视频的标签页。');
  const source=await devices.getDisplayMedia(options);
  try{
   const tracks=source.getTracks(),audio=source.getAudioTracks().find(t=>t.readyState==='live');
   if(!audio)throw Error('没有收到共享音频。请选视频所在标签页，并勾选「同时分享标签页音频」；整机音频取决于系统和浏览器。');
   // Browsers require asking for a display surface. Disable video and never give it to a consumer.
   for(const t of source.getVideoTracks())t.enabled=false;
   let closed=false;
   const muted=()=>onMute?.(true),unmuted=()=>onMute?.(false);
   const close=()=>{if(closed)return;closed=true;for(const t of tracks)t.removeEventListener('ended',ended);audio.removeEventListener('mute',muted);audio.removeEventListener('unmute',unmuted);stop(source);};
   const ended=()=>{if(!closed){close();onEnd?.();}};
   for(const t of tracks)t.addEventListener('ended',ended);audio.addEventListener('mute',muted);audio.addEventListener('unmute',unmuted);
   const stream=new AudioStream([audio]);
   return {stream,close,get live(){return !closed&&audio.readyState==='live';}};
  }catch(e){stop(source);throw e;}
 }
 function assemble(chunks,n,ch=1){
  const channels=Array.from({length:ch},()=>new Float32Array(n));
  for(const {offset,pcm,pcmChannels} of chunks){
   const source=pcmChannels??[pcm]; if(offset<0||offset>=n)continue;
   channels.forEach((dest,i)=>{const a=source[i]??source[0]; if(a)dest.set(a.subarray(0,n-offset),offset);});
  }
  return channels;
 }
 if(typeof module!=='undefined')module.exports={select,assemble,LIMIT_SECONDS};
 else g.StudioSystemAudio={select,assemble,LIMIT_SECONDS};
})(typeof window==='undefined'?null:window);
