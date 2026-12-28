'use strict';
const $=id=>document.getElementById(id), player=$('result');
const spectrum=new SpectrumViz($('spectrumCanvas'),$('spectrumClock'));
const micSpectrum=new SpectrumViz($('micSpectrumCanvas'));
const wheelTonic=$('wheelTonic');Pitch.names.forEach((name,i)=>{const o=document.createElement('option');o.value=i;o.textContent=name;wheelTonic.append(o);});wheelTonic.value=0;
const studioWheel=new StudioWheel($('studioWheel'),wheelTonic);
const studioCats=window.CatBandView?new CatBandView.View($('studioCatCanvas'),$('studioCatControls')):null;
$('studioCatToggle').onclick=()=>{
 const panel=$('studioCatPanel');panel.hidden=!panel.hidden;
 $('studioCatToggle').setAttribute('aria-pressed',String(!panel.hidden));
 studioCats?.draw(null,true);
};
function studioVis(t,analyser){
 studioWheel.step(t);
 if(!$('studioCatPanel').hidden)studioCats?.draw(analyser);
}
function resetStudioCats(){studioCats?.draw(null,true);}
let systemAudio=null,offlineProject=null;
const levels=()=>({voice:+$('voiceMix').value/100,back:+$('backMix').value/100});
const MAX_KEPT=8,MAX_TEMP=2;let pendingTake=null;

let backingAnalyser;
const melody=new MelodyViz($('melodyCanvas'),$('melodyClock'),$('melodyHint'),undefined);
let ctx, track, title='', chartBound=false, mode='idle', prepared, cues=[], takes=[], takeSeq=0, lastRate=.3, recordRate=.3, voicePitch=0, playback, run, tick, workletReady, resultUrl;
const speedButtons=[...document.querySelectorAll('[data-speed]')], fxButtons=[...document.querySelectorAll('[data-pitch]')];
const pct=v=>Math.round(Math.max(10,Math.min(200,Number.isFinite(+v)&&String(v).trim()?+v:30))*10)/10;
const say=(s,error=false)=>{$('status').textContent=s;$('status').dataset.kind=error?'error':'';};
function controls(){
 const locked=mode!=='idle';$('settings').disabled=locked;
 const shared=!!systemAudio,systemTake=takes[0]?.system===true;
 $('systemPick').disabled=locked||shared;$('systemStop').disabled=!shared;
 $('captureSystem').disabled=locked||!shared;$('systemRestore').hidden=!offlineProject;$('systemRestore').disabled=locked;
 for(const k of ['range','speed','from','to'])$(k).disabled=shared;
 speedButtons.forEach(b=>b.disabled=shared);

 $('preview').disabled=locked||!track||shared;$('record').disabled=locked||(!track&&!shared);
 $('stop').disabled=!['preview','take'].includes(mode);$('estimatePitch').disabled=locked||!track;$('wholeTrack').disabled=locked||!track;$('cueText').disabled=locked;$('pitch').disabled=locked||!takes.length;fxButtons.forEach(b=>{b.disabled=locked||!takes.length;b.setAttribute('aria-pressed',String(+b.dataset.pitch===voicePitch));});$('guide').disabled=locked||shared;$('hearBack').disabled=locked||shared; $('tracks').querySelectorAll('input,button').forEach(e=>e.disabled=locked);
 for(const key of ['slow','original','replayRate','applyRate','mixBack','voiceMix','backMix'])$(key).disabled=locked||!takes.length;
 if(systemTake&&!takes[0].systemBack.length){$('mixBack').disabled=true;$('backMix').disabled=true;}

}
function layout(name){
 $('melodyPanel').dataset.layout=name;
 $('layoutRows').setAttribute('aria-pressed',String(name==='rows'));$('layoutColumns').setAttribute('aria-pressed',String(name==='columns'));
 if(mode==='idle'){spectrum.sample(-1);micSpectrum.sample(-1);studioWheel.paint(studioWheel.latest??[],studioWheel.time??0);}
}
function refreshMelody(){
 $('melodyPanel').hidden=!track&&!systemAudio;
 if(systemAudio){$('melodyClock').textContent='共享音频 · 实时';$('melodyHint').textContent='共享的是实时混音，请看频谱和五音谱盘；不把它当作已分离的人声。';return;}
 if(!ctx||!track)return;
 const v=$('from').valueAsNumber||0,end=$('to').valueAsNumber||track.duration;
 if(!chartBound)$('melodyHint').textContent='点「本地估音高」为这段音频生成参考线。';
 else melody.still(v,pct($('speed').value)/100,end);
 if(mode==='idle'){spectrum.sample(-1);micSpectrum.sample(-1);studioWheel.paint(studioWheel.latest??[],studioWheel.time??0);}
}
$('layoutRows').onclick=()=>layout('rows');$('layoutColumns').onclick=()=>layout('columns');
$('from').addEventListener('change',refreshMelody);$('to').addEventListener('change',refreshMelody);
function speed(v){const p=pct(v);$('speed').value=p;$('range').value=p;$('speedText').textContent=p+'%';speedButtons.forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.speed===p)));refreshMelody();}
$('speed').onchange=()=>speed($('speed').value);$('range').oninput=()=>speed($('range').value);speedButtons.forEach(b=>b.onclick=()=>speed(b.dataset.speed));speed(30);
function time(s){if(!Number.isFinite(s))return '0:00';return Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');}
async function context(){
 if(!ctx){const C=window.AudioContext||window.webkitAudioContext;if(!C)throw Error('浏览器不支持录音处理，请试试电脑 Chrome');ctx=new C({sampleRate:32000});}
 if(ctx.state!=='running')await ctx.resume();return ctx;
}
function state(m){mode=m;controls();}
function err(e){
 const k=e?.name;
 if(k==='NotAllowedError'||k==='PermissionDeniedError')return '麦克风未获允许。请在浏览器地址栏给本站开启麦克风权限，再试一次。';
 if(k==='NotFoundError'||k==='NotReadableError')return '没能打开麦克风。请检查电脑输入设备，或关闭正在独占麦克风的应用。';
 return e?.message||'未能处理，请重试。';
}
async function load(make,label,ready){
 if(takes.length&&!confirm('更换伴奏会清空当前声轨。确定更换吗？请先下载要保留的版本。'))return;
 state('loading');player.pause();say('正在读取伴奏…');
 try{
  await context();const input=await make(),audio=input.audio??input;if(!audio.length)throw Error('这段音频没有内容。');if(systemAudio)closeSystem(false);
  takes=[];takeSeq=0;voicePitch=0;$('pitch').value=0;clearResult();updateTracks();track=audio;chartBound=false;melody.data={bars:[],range:[0,0],midi:[52,88]};spectrum.reset();micSpectrum.reset();$('micState').hidden=false;$('micState').textContent='开始录音后才会采集';title=label;prepared=null;$('from').value=0;$('to').value='';$('to').placeholder='到结尾 '+audio.duration.toFixed(1)+' 秒';
  $('fileInfo').textContent=label+' · '+time(audio.duration);say('伴奏已就绪。可先试听，也可以直接录。');ready?.();refreshMelody();
 }catch(e){say('没能打开伴奏。'+err(e),true);}finally{state('idle');}
}
async function importAudioLink(){
 const raw=$('audioUrl').value;let url;
 try{url=StudioAudioLink.parse(raw);}catch(e){say(err(e),true);return;}
 await load(async()=>{
  const bytes=await StudioAudioLink.read(url.href);
  let audio;try{audio=await ctx.decodeAudioData(bytes);}catch{throw Error('浏览器无法解码这个音频；请试 MP3、WAV 或 M4A 直链。');}
  $('file').value='';return audio;
 },'在线音频 · '+url.hostname);
}
$('urlLoad').onclick=importAudioLink;
$('audioUrl').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();if(mode==='idle')importAudioLink();}};
$('file').onchange=()=>{const f=$('file').files[0];if(!f)return;if(f.size>80*1024**2){say('文件超过 80 MB。请先截取要练的音频片段。',true);return;}load(async()=>ctx.decodeAudioData(await f.arrayBuffer()),f.name);};
$('demo').onclick=()=>load(async()=>{
 $('file').value='';const sr=ctx.sampleRate,a=ctx.createBuffer(1,sr*6,sr),x=a.getChannelData(0);
 for(let i=0;i<x.length;i++){const t=i/sr,phase=t%.5;const n=[261.63,329.63,392,329.63][Math.floor(t*2)%4];x[i]=(Math.sin(2*Math.PI*n*t)*.17+Math.sin(2*Math.PI*2*n*t)*.025)*Math.min(1,phase/.015)*Math.exp(-9*phase);}
 return a;
},'内置节拍（非歌曲）');
$('blank').onclick=()=>load(()=>{ $('file').value='';return ctx.createBuffer(1,ctx.sampleRate*120,ctx.sampleRate);},'空白阿卡贝拉项目');
function worker(m, transfer, path='stretch.js'){
 return new Promise((resolve,reject)=>{
  const w=new Worker(path);
  const end=(f,v)=>{w.terminate();f(v);};
  w.onmessage=({data})=>data.error?end(reject,Error(data.error)):end(resolve,data.out);
  w.onerror=()=>end(reject,Error('音频处理没能完成，请试着缩短录唱片段。'));
  w.postMessage(m,transfer);
 });
}
function readSegment(){
 const first=$('from').valueAsNumber||0,end=$('to').value===''?track.duration:$('to').valueAsNumber;
 const a=Math.round(first*ctx.sampleRate),b=Math.min(track.length,Math.round(end*ctx.sampleRate)),rate=pct($('speed').value)/100;
 if(first<0||!Number.isFinite(end)||b<=a||end>track.duration+.11||a>=track.length)throw Error('请选择音频范围内的开始和结束时间。');
 if((b-a)/ctx.sampleRate/rate>600)throw Error('这段慢放后超过 10 分钟，请把范围缩短一点。');
 return {a,b,rate};
}
$('estimatePitch').onclick=async()=>{
 state('loading');say('正在浏览器里估计音高…');
 try{
  const {a,b}=readSegment(),hop=Math.round(ctx.sampleRate/8000),sr=ctx.sampleRate/hop;
  if((b-a)/ctx.sampleRate>300)throw Error('每次最多估 5 分钟的参考线，请先缩短片段。');
  const x=new Float32Array(Math.floor((b-a)/hop)),c0=track.getChannelData(0),c1=track.numberOfChannels>1?track.getChannelData(1):c0;
  let prev=0,hp=0;
  for(let k=0;k<x.length;k++){let v=0;for(let j=0;j<hop;j++){const i=a+k*hop+j;v+=(c0[i]+c1[i])*.5;}v/=hop;hp=.92*hp+v-prev;prev=v;x[k]=hp;}
  const estimate=await worker({x,sr,start:a/ctx.sampleRate},[x.buffer],'local-pitch.js');
  if(!estimate.bars.length)throw Error('这段没有估出稳定音高；实时频谱仍然可用。');
  melody.data=estimate;chartBound=true;refreshMelody();say('参考线已生成；混音里可能带伴奏，不是精确人声谱。');
 }catch(e){say(err(e),true);}finally{state('idle');}
};
const copy=a=>a.map(x=>x.slice());
async function prepare(){
 const {a,b,rate}=readSegment(),key=a+':'+b+':'+rate;
 if(prepared?.key===key)return prepared;
 const source=Array.from({length:Math.min(2,track.numberOfChannels)},(_,i)=>track.getChannelData(i).slice(a,b));
 const src=rate===1?source:copy(source),out=rate===1?source:await worker({kind:'stretch',src,rate,sr:ctx.sampleRate},src.map(x=>x.buffer));
 const buf=ctx.createBuffer(out.length,out[0].length,ctx.sampleRate);out.forEach((x,i)=>buf.copyToChannel(x,i));
 prepared={key,source,buf,rate,title,a,b};return prepared;
}
function stopStream(stream){for(const t of stream?.getTracks()??[])t.stop();}
function setSystemStatus(message){$('systemStatus').textContent=message;}
function showSharedAudio(micAnalyser=null){
 const s=systemAudio;if(!s||!s.share.live)return;
 $('melodyPanel').hidden=false;$('micState').hidden=!!micAnalyser;
 $('micState').textContent='开始录音后才会采集';
 studioWheel.bind(ctx,s.analyser,micAnalyser);
 spectrum.start(ctx,s.analyser,s.started,micSpectrum,micAnalyser,t=>studioVis(t,s.analyser));
 refreshMelody();
}
function closeSystem(notify=true){
 const s=systemAudio;if(!s)return;
 systemAudio=null;s.share.close();s.input.disconnect();s.analyser.disconnect();s.silent.disconnect();
 if(run?.system){requestSystemStop(run);}
 else {spectrum.stop();studioWheel.paint([],0);}resetStudioCats();
 if(notify){
  $('fileInfo').textContent='共享音频已断开';setSystemStatus('共享已停止，保留的录音仍可回放和下载。');
  $('spectrumClock').textContent='共享已停止';$('melodyClock').textContent='共享已断开';
 }
 controls();
}
$('systemStop').onclick=()=>closeSystem();
function rememberOffline(){
 const p={track,title,chartBound,prepared,cues,takes,takeSeq,voicePitch,lastRate,recordRate,
  data:melody.data,from:$('from').value,to:$('to').value,rate:$('speed').value,
  placeholder:$('to').placeholder,fileInfo:$('fileInfo').textContent,cueText:$('cueText').value,mix:$('mixBack').checked};

 return p;
}
$('systemRestore').onclick=()=>{
 if(!offlineProject||mode!=='idle')return;
 if(takes.length&&!confirm('返回原项目会关闭这次现场录音。请先下载要保留的现场录音，确定返回吗？'))return;
 closeSystem(false);const p=offlineProject;offlineProject=null;clearResult();
 ({track,title,chartBound,prepared,cues,takes,takeSeq,voicePitch,lastRate,recordRate}=p);

 melody.data=p.data;$('from').value=p.from;$('to').value=p.to;$('to').placeholder=p.placeholder;
 $('fileInfo').textContent=p.fileInfo;$('cueText').value=p.cueText;$('mixBack').checked=p.mix;$('pitch').value=voicePitch;
 setSystemStatus('已返回原练唱项目。');speed(p.rate);updateTracks();if(takes.length)render(lastRate);else say('已恢复原伴奏。');
};

$('systemPick').onclick=async()=>{
 if(mode!=='idle'||systemAudio)return;
 if(takes.length&&!track&&!confirm('重新共享会替换上一条现场录音。请先下载要保留的录音，继续吗？'))return;
 state('loading');say('请在浏览器里选择音源。');let share;
 try{
  share=await StudioSystemAudio.select(navigator.mediaDevices,()=>{if(systemAudio?.share===share)closeSystem();},undefined,
   muted=>{if(systemAudio?.share===share)setSystemStatus(muted?'浏览器暂时没有送入共享音频。确认源视频正常播放，或者重新共享。':'共享已连接，源视频仍在原页面播放。');});

  await context();if(!share.live)throw Error('尚未连接，音频共享已结束。');
  const input=ctx.createMediaStreamSource(share.stream),analyser=makeAnalyser(),silent=ctx.createGain();
  silent.gain.value=0;input.connect(analyser).connect(silent).connect(ctx.destination);
  if(track)offlineProject=rememberOffline();player.pause();clearResult();track=null;prepared=null;chartBound=false;title='共享音频';takes=[];takeSeq=0;voicePitch=0;$('pitch').value=0;
  $('file').value='';$('from').value=0;$('to').value='';$('progress').value=0;melody.stop();melody.data={bars:[],range:[0,0],midi:[52,88]};melody.still(0,1,0);
  systemAudio={share,input,analyser,silent,started:ctx.currentTime};
  $('fileInfo').textContent='正在使用共享音频 · 实时原速';setSystemStatus('共享已连接。系统会照常播放；这里不会再播放一遍。');showSharedAudio();updateTracks();say('共享就绪。请在原标签页播放视频，按原速跟唱。');
 }catch(e){share?.close();say(e?.name==='NotAllowedError'?'没有开启共享；原项目未改动。':err(e),true);}
 finally{state('idle');}
};

function makeAnalyser(){
 const a=ctx.createAnalyser();a.fftSize=4096;a.minDecibels=-90;a.maxDecibels=-26;a.smoothingTimeConstant=.32;return a;
}
function source(buf,volume=.65,analyse=false){
 const x=ctx.createBufferSource();x.buffer=buf;const g=ctx.createGain();g.gain.value=volume;
 if(analyse){backingAnalyser=makeAnalyser();x.connect(backingAnalyser).connect(g);}
 else x.connect(g);
 g.connect(ctx.destination);return x;
}
function readCues(){
 cues=$('cueText').value.split(/\r?\n/).map(l=>l.match(/^\[(\d{1,3}):(\d{2}(?:\.\d+)?)\]\s*(.+)/)).filter(Boolean).map(m=>({t:+m[1]*60+Number(m[2]),text:m[3]})).sort((a,b)=>a.t-b.t);
}
$('cueText').oninput=readCues;
$('wholeTrack').onclick=()=>{$('from').value=0;$('to').value='';refreshMelody();say('练唱范围已恢复为整首。');};
function meter(starts,duration,p,micAnalyser){
 if(chartBound&&p)melody.start(ctx,starts,p.a/ctx.sampleRate,p.rate,duration);
 $('micState').textContent='开始录音后才会采集';$('micState').hidden=!!micAnalyser;
 studioWheel.bind(ctx,backingAnalyser,micAnalyser);spectrum.start(ctx,backingAnalyser,starts,micSpectrum,micAnalyser,t=>studioVis(t,backingAnalyser));
 clearInterval(tick);tick=setInterval(()=>{
  const elapsed=ctx.currentTime-starts;
  $('progress').value=Math.max(0,Math.min(1,elapsed/duration));
  if(!p||elapsed<0)return;
  const t=p.a/ctx.sampleRate+elapsed*p.rate, active=cues.findLast(c=>c.t<=t);
  $('cue').hidden=!active;if(active&&$('cue').textContent!==active.text)$('cue').textContent=active.text;
 },90);
}
function endMeter(value=0){melody.stop();spectrum.stop();resetStudioCats();if(!$('micState').hidden){$('spectrumClock').textContent='采集已停止';if(!$('micSpectrumCanvas').dataset.samples){$('micState').hidden=false;$('micState').textContent='没有采集麦克风';}}clearInterval(tick);$('progress').value=value;$('cue').hidden=true;}
$('preview').onclick=async()=>{
 state('loading');player.pause();say('正在准备不变调伴奏…');
 try{
  await context();const p=await prepare();const x=source(p.buf,.65,true);playback=x;
  x.onended=()=>{if(playback!==x)return;playback=null;endMeter(1);state('idle');say('试听结束。');};
  x.start();meter(ctx.currentTime,p.buf.duration,p);state('preview');say('试听中 · '+Math.round(p.rate*1000)/10+'%');
 }catch(e){say(err(e),true);state('idle');}
};
function beep(t){
 const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=660;g.gain.value=0;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.13,t+.009);g.gain.exponentialRampToValueAtTime(.0001,t+.095);o.connect(g).connect(ctx.destination);o.start(t);o.stop(t+.105);return o;
}
function release(r){
 clearTimeout(r.count);clearTimeout(r.guard);try{r.src.onended=null;r.src.stop();}catch{}for(const o of [...(r.beeps??[]),r.guide]){try{o?.stop();}catch{}}
 for(const n of [r.mic,r.micAnalyser,r.node,r.mute]){try{n.disconnect();}catch{}}r.stream.getTracks().forEach(t=>t.stop());
}
$('record').onclick=async()=>{
 if(systemAudio){await recordSystem();return;}
 state('loading');player.pause();say('正在准备伴奏与麦克风…');let stream;
 try{
  await context();if(!navigator.mediaDevices?.getUserMedia||!ctx.audioWorklet)throw Error('当前页面不能用麦克风，请在电脑浏览器直接打开此网址。');
  if(takes.filter(v=>v.saved).length>=MAX_KEPT)throw Error('这个项目已保留 8 轨。请先下载成品，再删除不用的轨或开始新项目。');
  const p=await prepare();if(takes.reduce((n,x)=>n+x.voice.length,0)+p.buf.length>ctx.sampleRate*1800)throw Error('现有声轨加这次录音会超过 30 分钟，请缩短录唱片段。');let gbuf;const playGuide=$('guide').checked&&takes.some(v=>v.saved&&!v.mute&&v.gain);
  if(playGuide){const voices=packed(true);const sig=await worker({kind:'guide',voices,rate:p.rate,sr:ctx.sampleRate,start:p.a,len:p.buf.length},voices.map(x=>x.pcm.buffer));gbuf=ctx.createBuffer(1,sig.length,ctx.sampleRate);gbuf.copyToChannel(sig,0);}
  stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
  if(!workletReady)workletReady=ctx.audioWorklet.addModule('capture.js?v=system1').catch(e=>{workletReady=null;throw e;});await workletReady;
  await ctx.resume();const sr=ctx.sampleRate,start=Math.ceil((ctx.currentTime+1.85)*sr),t=start/sr,max=p.buf.length;
  const node=new AudioWorkletNode(ctx,'take-capture',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],channelCount:1,processorOptions:{start,end:start+max}});
  const mic=ctx.createMediaStreamSource(stream), micAnalyser=makeAnalyser(), mute=ctx.createGain();mute.gain.value=0;
  mic.connect(micAnalyser).connect(node).connect(mute).connect(ctx.destination);
  const src=source(p.buf,$('hearBack').checked?.65:0,true), guide=gbuf?source(gbuf,.5):null,r={p,node,mic,micAnalyser,mute,src,guide,stream,start,max,chunks:[],limit:max,beeps:[]};run=r;
  node.port.onmessage=({data})=>{if(run!==r)return;if(data.pcm)r.chunks.push(data);else if(data.done)finish(r);};
  node.onprocessorerror=()=>{if(run!==r)return;run=null;release(r);endMeter();state('idle');say('录音处理意外中断。请重试。',true);};
  for(const t0 of [t-1.5,t-1,t-.5])r.beeps.push(beep(t0));
  src.start(t);guide?.start(t);meter(t,p.buf.duration,p,micAnalyser);state('take');say('听三声提示，伴奏进来就唱…');
  r.count=setTimeout(()=>{if(run===r)say('正在录音 · '+Math.round(p.rate*1000)/10+'%');},Math.max(0,1000*(t-ctx.currentTime)));
  src.onended=()=>{if(run===r)r.guard=setTimeout(()=>{if(run===r)finish(r);},900);};
 }catch(e){if(run){release(run);run=null;}else stream?.getTracks().forEach(t=>t.stop());endMeter();state('idle');say(err(e),true);}
};
async function recordSystem(){
 const shared=systemAudio;if(!shared?.share.live||mode!=='idle')return;
 if(takes.length&&!confirm('这次现场录音会替换上一条。请先下载要保留的录音。继续吗？'))return;
 state('loading');player.pause();say('正在准备麦克风…');let stream;
 try{
  if(!navigator.mediaDevices?.getUserMedia||!ctx.audioWorklet)throw Error('浏览器无法在这里录麦克风，请用电脑 Chrome／Edge 直接打开。');
  stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
  if(!workletReady)workletReady=ctx.audioWorklet.addModule('capture.js?v=system1').catch(e=>{workletReady=null;throw e;});await workletReady;
  await ctx.resume();
  if(systemAudio!==shared||!shared.share.live)throw Error('共享音频已经停止；请重新共享再录音。');
  const sr=ctx.sampleRate,start=Math.ceil((ctx.currentTime+.04)*sr),max=sr*StudioSystemAudio.LIMIT_SECONDS;
  const getNode=channels=>new AudioWorkletNode(ctx,'take-capture',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],channelCount:channels,channelCountMode:'explicit',processorOptions:{start,end:start+max,channels}});
  const mic=ctx.createMediaStreamSource(stream),micAnalyser=makeAnalyser(),node=getNode(1),mute=ctx.createGain();
  const backNode=$('captureSystem').checked?getNode(2):null;mute.gain.value=0;
  const r={system:true,shared,stream,mic,micAnalyser,node,backNode,mute,start,max,limit:max,chunks:[],backChunks:[],done:new Set(),ended:false};
  mic.connect(micAnalyser).connect(node).connect(mute).connect(ctx.destination);
  if(backNode)shared.input.connect(backNode).connect(mute);
  run=r;
  const handler=(kind,chunks)=>({data})=>{
   if(run!==r)return;
   if(data.pcm||data.pcmChannels)chunks.push(data);
   if(data.done){r.done.add(kind);if(r.done.size===(backNode?2:1))finishSystem(r);}
  };
  node.port.onmessage=handler('mic',r.chunks);if(backNode)backNode.port.onmessage=handler('system',r.backChunks);
  const broken=()=>{if(run!==r)return;r.limit=Math.min(r.max,Math.max(0,Math.floor(ctx.currentTime*ctx.sampleRate)-r.start));finishSystem(r);};
  node.onprocessorerror=broken;if(backNode)backNode.onprocessorerror=broken;
  state('take');$('takeDialog').close?.();showSharedAudio(micAnalyser);$('progress').value=0;say(backNode?'正在录麦克风＋共享音频，两路分开。':'正在录麦克风；共享音频只显示、不写入。');
  r.clock=setInterval(()=>{$('progress').value=Math.min(1,Math.max(0,(ctx.currentTime*sr-start)/max));},100);
 }catch(e){stopStream(stream);if(run?.system){const r=run;run=null;releaseSystem(r);}if(systemAudio)showSharedAudio();state('idle');say(err(e),true);}
}
function requestSystemStop(r){
 if(r.ended||run!==r)return;r.ended=true;
 r.limit=Math.min(r.max,Math.max(0,Math.floor(ctx.currentTime*ctx.sampleRate)-r.start));
 $('stop').disabled=true;say('正在收尾…');
 for(const n of [r.node,r.backNode])n?.port.postMessage({stop:r.start+r.limit});
 r.guard=setTimeout(()=>finishSystem(r),750);
}
function releaseSystem(r){
 clearInterval(r.clock);clearTimeout(r.guard);
 try{if(r.backNode)r.shared.input.disconnect(r.backNode);}catch{}
 for(const n of [r.mic,r.micAnalyser,r.node,r.backNode,r.mute])try{n?.disconnect();}catch{}
 stopStream(r.stream);
}
function finishSystem(r){
 if(run!==r)return;run=null;releaseSystem(r);endMeter();
 if(systemAudio)showSharedAudio();
 const end=c=>c.offset+(c.pcm?.length??c.pcmChannels?.[0]?.length??0);
 const seen=r.chunks.reduce((n,c)=>Math.max(n,end(c)),0);
 const n=Math.min(r.limit,seen);
 if(n<ctx.sampleRate/8){state('idle');say('录音太短，上一条未清除。');return;}
 const [voice]=StudioSystemAudio.assemble(r.chunks,n);
 const systemBack=r.backNode?StudioSystemAudio.assemble(r.backChunks,n,2):[];
 const take={id:++takeSeq,name:'现场第 '+takeSeq+' 遍',voice,rate:1,start:0,gain:1,mute:false,saved:false,system:true,systemBack};
 takes=[take];$('mixBack').checked=!!systemBack.length;recordRate=1;pendingTake=take;updateTracks();render(1);
 if(!$('takeDialog').open)$('takeDialog').showModal();
}
function finish(r){
 if(run!==r)return;run=null;release(r);endMeter();
 const total=r.chunks.reduce((n,b)=>Math.max(n,b.offset+b.pcm.length),0),n=Math.min(total,r.limit);
 if(n<ctx.sampleRate/8){state('idle');say('这次没有录到足够的声音，可以再试一次。',true);return;}
 const voice=new Float32Array(n);for(const c of r.chunks){if(c.offset<n)voice.set(c.pcm.subarray(0,n-c.offset),c.offset);}
 takes.filter(x=>!x.saved).forEach(x=>x.mute=true);
 const take={id:++takeSeq,name:'第 '+takeSeq+' 遍',voice,rate:r.p.rate,start:r.p.a,gain:1,mute:false,saved:false};
 takes.push(take);const retained=new Set(takes.filter(x=>!x.saved).slice(-MAX_TEMP));takes=takes.filter(x=>x.saved||retained.has(x));
 recordRate=r.p.rate;pendingTake=take;updateTracks();render(recordRate);
 if(!$('takeDialog').open)$('takeDialog').showModal();
}
$('stop').onclick=()=>{
 if(mode==='preview'&&playback){const x=playback;playback=null;x.stop();endMeter();state('idle');say('试听已停止。');return;}
 if(mode!=='take'||!run)return;if(run.system){requestSystemStop(run);return;}const r=run;r.limit=Math.min(r.max,Math.max(0,Math.floor(ctx.currentTime*ctx.sampleRate)-r.start));
 if(r.limit===0){run=null;release(r);endMeter();state('idle');say('已取消，还没开始录。');return;}
 $('stop').disabled=true;clearTimeout(r.count);say('正在收尾…');r.node.port.postMessage({stop:r.start+r.limit});try{r.src.stop();}catch{}
 clearTimeout(r.guard);r.guard=setTimeout(()=>finish(r),600);
};
function clearResult(){
 player.pause();if(resultUrl)URL.revokeObjectURL(resultUrl);resultUrl=null;player.removeAttribute('src');player.hidden=true;$('download').hidden=true;
 $('takeInfo').textContent='录完会在这里出现试听和 WAV 下载。';
}
function updateTracks(){
 const target=$('tracks');target.replaceChildren();
 if(!takes.length){const p=document.createElement('p');p.className='hint';p.textContent='每录一次新增一轨，可自己叠唱。';target.append(p);controls();return;}
 const groups=[['已保留到当前项目',takes.filter(x=>x.saved)],['临时录音 · 最近两条',takes.filter(x=>!x.saved).reverse()]];
 for(const [heading,items] of groups){
  if(!items.length)continue;
  const label=document.createElement('p');label.className='trackSection';label.textContent=heading;target.append(label);
  for(const t of items){
  const row=document.createElement('div');row.className='trackrow';row.dataset.state=t.saved?'kept':'temp';
  const name=document.createElement('input');name.type='text';name.maxLength=36;name.value=t.name;name.setAttribute('aria-label','声部 '+t.id+' 名称');name.onchange=()=>{t.name=name.value.trim()||('声部 '+t.id);name.value=t.name;};
  const gain=document.createElement('input');gain.type='range';gain.min='0';gain.max='1.5';gain.step='.025';gain.value=t.gain;gain.setAttribute('aria-label','声部 '+t.id+' 音量');gain.onchange=()=>{t.gain=+gain.value;render(lastRate);};
  const label=document.createElement('label');label.className='check';const mute=document.createElement('input');mute.type='checkbox';mute.checked=t.mute;mute.setAttribute('aria-label','静音声部 '+t.id);mute.onchange=()=>{t.mute=mute.checked;render(lastRate);};label.append(mute,'静音');
  const del=document.createElement('button');del.type='button';del.textContent='删除';del.setAttribute('aria-label','删除声部 '+t.id);del.onclick=()=>{if(!confirm('删除「'+t.name+'」？'))return;takes=takes.filter(v=>v!==t);if(!takes.length)clearResult();updateTracks();if(takes.length)render(lastRate);};
  const actions=document.createElement('div');actions.className='trackTools';
  if(!t.saved){const keep=document.createElement('button');keep.type='button';keep.textContent='保留';keep.setAttribute('aria-label','保留 '+t.name);keep.onclick=()=>saveTake(t);actions.append(keep);}
  actions.append(del);row.append(name,gain,label,actions);target.append(row);
  }
 }controls();
}
function saveTake(t){if(!t||!takes.includes(t))return;if(takes.filter(x=>x.saved).length>=MAX_KEPT){say('已保留 8 轨，这条继续临时保留。',true);return;}t.saved=true;updateTracks();if(mode==='idle')say('已保留为当前项目的声轨。');}
$('keepTake').onclick=()=>{saveTake(pendingTake);$('takeDialog').close();};
$('tempTake').onclick=()=>$('takeDialog').close();
$('takeDialog').onclose=()=>{pendingTake=null;};
const packed=(onlySaved=false)=>takes.filter(v=>(!onlySaved||v.saved)&&!v.mute&&v.gain).map(v=>({pcm:v.voice.slice(),rate:v.rate,start:v.start,gain:v.gain}));
async function render(rate,keepPosition=false){
 if(!takes.length)return;state('render');if(!keepPosition)player.pause();say('正在合成各声部…');
 try{
  const sr=ctx.sampleRate,live=takes.filter(x=>!x.mute&&x.gain),extent=live.length?live:takes,start=Math.min(...extent.map(x=>x.start)),finish=Math.max(...extent.map(x=>x.start+x.voice.length*x.rate));
  const systemTake=takes[0]?.system?takes[0]:null;
  const originalEnd=Math.min(systemTake?systemTake.voice.length:track.length,Math.max(start+1,Math.round(finish))),len=Math.max(1,Math.round((originalEnd-start)/rate));
  if(len/sr>600)throw Error('回放超过 10 分钟，请提高回放速度。');
  let back=[];
  if($('mixBack').checked){
   const src=systemTake?systemTake.systemBack.map(x=>x.slice(start,originalEnd)):Array.from({length:Math.min(2,track.numberOfChannels)},(_,i)=>track.getChannelData(i).slice(start,originalEnd));
   if(src.length)back=rate===1?src:await worker({kind:'stretch',src,rate,sr,len},src.map(x=>x.buffer));
  }
  const voices=packed(),out=await worker({kind:'mix',back,voices,rate,sr,start,len,pitch:voicePitch,levels:levels()},[...voices.map(x=>x.pcm.buffer),...back.map(x=>x.buffer)]);
  const wasPlaying=keepPosition&&!player.paused, seek=keepPosition?player.currentTime:0, old=resultUrl;
  resultUrl=URL.createObjectURL(new Blob([out],{type:'audio/wav'}));
  if(keepPosition)player.addEventListener('loadedmetadata',()=>{player.currentTime=Math.max(0,Math.min(seek,player.duration-.02));if(wasPlaying)player.play().catch(()=>say('混音已更新，点播放继续。'));},{once:true});
  player.src=resultUrl;if(old)URL.revokeObjectURL(old);player.hidden=false;$('download').hidden=false;$('download').href=resultUrl;
  const num=Math.round(rate*1000)/10;$('replayRate').value=num;$('download').download='慢唱间-'+num+'pct'+(voicePitch?'_变声'+(voicePitch>0?'+':'')+voicePitch:'')+'.wav';lastRate=rate;
  $('takeInfo').textContent=takes.length+' 轨 · 回放 '+num+'% · '+time(len/sr)+(voicePitch?' · 人声 '+(voicePitch>0?'+':'')+voicePitch+' 半音':' · 原声')+'。保留的声轨仍在本页；刷新前请下载。';
  say('回放已就绪。');
 }catch(e){say(err(e),true);}finally{state('idle');}
}
$('slow').onclick=()=>render(recordRate);$('original').onclick=()=>render(1);$('mixBack').onchange=()=>render(lastRate);
$('applyRate').onclick=()=>{const v=$('replayRate').valueAsNumber;if(!Number.isFinite(v)||v<10||v>200){say('回放速度请输入 10% 到 200%。',true);return;}render(pct(v)/100);};
function setPitch(p){
 const v=Math.round(Number(p));if(!Number.isFinite(v)||v< -12||v>12){$('pitch').value=voicePitch;say('变声请输入 −12 至 +12 个半音。',true);return;}
 voicePitch=v;$('pitch').value=v;render(lastRate);
}
fxButtons.forEach(b=>b.onclick=()=>setPitch(b.dataset.pitch));$('pitch').onchange=()=>setPitch($('pitch').value);
for(const id of ['voiceMix','backMix']){
 const el=$(id);el.oninput=()=>$(id+'Value').textContent=el.value+'%';el.onchange=()=>render(lastRate,true);
}
$('download').addEventListener('click',e=>{if(mode==='render'){e.preventDefault();say('请等新混音生成再下载。');}});
window.addEventListener('pagehide',()=>{if(systemAudio)systemAudio.share.close();if(run){run.stream.getTracks().forEach(t=>t.stop());}if(resultUrl)URL.revokeObjectURL(resultUrl);});
controls();
