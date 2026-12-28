'use strict';
const $=id=>document.getElementById(id),audioPlayer=$('player'),videoPlayer=$('videoPlayer'),canvas=$('viz'),s=$('status'), tonic=$('tonic'), c=canvas.getContext('2d');
const {pitch,peaks,five,names,hz}=window.Pitch;
const catView=window.CatBandView?new CatBandView.View($('catCanvas'),$('catControls')):null;
let player=audioPlayer, ctx,analyser,bins,mediaNodes,videoSpec,videoBins,objectUrl,mode='wheel',trackName='',running=false,af=0,reading='mix',stems={backing:null,vocals:null},duo=null,duoOffset=0,duoStart=0,duoLength=0;
names.forEach((n,i)=>{const o=document.createElement('option');o.value=i;o.textContent=n;tonic.append(o);});
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
function update(msg){s.textContent=msg;}
function graph(){
 if(ctx)return;
 const A=window.AudioContext||window.webkitAudioContext;if(!A)throw Error('找不到浏览器音频分析功能。');
 ctx=new A();analyser=makeAnalyser();bins=new Float32Array(analyser.frequencyBinCount);
 mediaNodes=new Map([[audioPlayer,ctx.createMediaElementSource(audioPlayer)],[videoPlayer,ctx.createMediaElementSource(videoPlayer)]]);
 for(const node of mediaNodes.values())node.connect(analyser);
 analyser.connect(ctx.destination);
 videoSpec=ctx.createAnalyser(); videoSpec.fftSize=4096; videoSpec.smoothingTimeConstant=0;
 videoBins=new Float32Array(videoSpec.frequencyBinCount);
 mediaNodes.get(videoPlayer).connect(videoSpec);
}
function makeAnalyser(){
 const a=ctx.createAnalyser();a.fftSize=32768;a.minDecibels=-100;a.maxDecibels=-10;a.smoothingTimeConstant=.70;return a;
}
function stemControls(){
 const ready=!!(stems.backing&&stems.vocals);
 $('stemsPlay').disabled=!ready||!!duo;$('stemsPause').disabled=!duo;$('stemsReset').disabled=!ready;
}
function stopStems(save=false){
 if(duo){
  if(save)duoOffset=Math.min(duoLength,duoOffset+Math.max(0,ctx.currentTime-duoStart));
  else duoOffset=0;
  const old=duo;duo=null;
  for(const item of old){try{item.src?.stop();item.src?.disconnect();item.node.disconnect();item.gain.disconnect();}catch{}}
 }
 if(reading==='stems')running=false;
 stemControls();redraw();
}
for(const key of ['backing','vocals'])$(key).onchange=async e=>{
 const f=e.target.files[0];if(!f)return;
 $('stemsStatus').textContent='正在解码 '+f.name;
 try{
  stopStems();graph();const buf=await ctx.decodeAudioData(await f.arrayBuffer());
  stems[key]={name:f.name,buf};duoOffset=0;stemControls();
  $('stemsStatus').textContent=[stems.backing?.name,stems.vocals?.name].filter(Boolean).join(' ／ ')+(stems.backing&&stems.vocals?' · 可播放':' · 等另一轨');
 }catch(e){$('stemsStatus').textContent='无法解码：'+e.message;}
};
async function playStems(){
 if(!stems.backing||!stems.vocals||duo)return;
 try{
  player.pause();graph();await ctx.resume(); reading='stems'; $('spectrogram').hidden=true;duoLength=Math.max(stems.backing.buf.duration,stems.vocals.buf.duration);
  if(duoOffset>=duoLength)duoOffset=0;
  duoStart=ctx.currentTime+.045;
  duo=['backing','vocals'].map(key=>{
   const node=makeAnalyser(),gain=ctx.createGain(),buf=stems[key].buf;gain.gain.value=.47;node.connect(gain).connect(ctx.destination);
   if(duoOffset>=buf.duration)return {key,node,gain,src:null};
   const src=ctx.createBufferSource();src.buffer=buf;src.connect(node);src.start(duoStart,duoOffset);
   return {key,node,gain,src,bins:new Float32Array(node.frequencyBinCount)};
  });
  running=true;$('dropHint').hidden=true;
  $('stemsStatus').textContent='两轨同步播放 · 伴奏长弧／人声短弧';
  stemControls();redraw();
 }catch(e){stopStems();$('stemsStatus').textContent='未能开始分轨：'+e.message;}
}
$('stemsPlay').onclick=playStems;
$('stemsPause').onclick=()=>{stopStems(true);$('stemsStatus').textContent='分轨已暂停。';};
$('stemsReset').onclick=()=>{stopStems();duoOffset=0;playStems();};
const stage=$('drop').closest('.stage'), waterfall=$('waterfall'), wc=waterfall.getContext('2d');
const columns=192, rows=144, history=new Array(columns), specRaster=document.createElement('canvas');
specRaster.width=columns;specRaster.height=rows;
const rasterCtx=specRaster.getContext('2d'), rgba=rasterCtx.createImageData(columns,rows);
let seq=null, clipVersion=0;
const scaleFor=()=> $('specRange').value==='voice' ? [100,2400,-83,-29] : [80,8000,-93,-24];
function resetSpectrogram(){
 history.fill(null); seq=null; waterfall.dataset.columns='0'; paintSpectrogram();
}
function collectSpectrogram(){
 if(!videoSpec||videoPlayer.seeking||videoPlayer.readyState<2)return;
 const next=Math.floor(videoPlayer.currentTime*24);
 if(next===seq)return;
 if(seq!==null&&(next<seq||next-seq>columns))resetSpectrogram();
 if(seq!==null){for(let k=seq+1;k<next;k++)history[k%columns]=null;}
 videoSpec.getFloatFrequencyData(videoBins);
 history[next%columns]={seq:next, spectrum:videoBins.slice()};
 seq=next; waterfall.dataset.columns=String(history.filter(Boolean).length);
}
function paintSpectrogram(){
 if($('spectrogram').hidden)return;
 const w=waterfall.clientWidth,h=waterfall.clientHeight,d=Math.min(2,window.devicePixelRatio||1);
 if(w<100||h<100)return;
 if(waterfall.width!==Math.round(w*d)||waterfall.height!==Math.round(h*d)){waterfall.width=Math.round(w*d);waterfall.height=Math.round(h*d);}
 wc.setTransform(d,0,0,d,0,0);wc.fillStyle='#0c171a';wc.fillRect(0,0,w,h);
 const [lo,hi,mindb,maxdb]=scaleFor(), left=46, right=w-14, top=12, bottom=h-29;
 rgba.data.fill(0);
 const ff=(r)=>hi*Math.pow(lo/hi,r/(rows-1)), y=(f)=>top+Math.log(hi/f)/Math.log(hi/lo)*(bottom-top);
 const palette=PALETTES[$('specRange').value];
 if(seq!==null&&ctx){
  const kbin=videoSpec.fftSize/ctx.sampleRate;
  for(let j=0;j<columns;j++){
   const k=seq-columns+1+j;
   if(k<0)continue;
   const entry=history[k%columns];if(!entry||entry.seq!==k)continue;
   for(let r=0;r<rows;r++){
    const fb=ff(r)*kbin,a=Math.floor(fb),q=fb-a;
    const vals=entry.spectrum;
    const energy=Number.isFinite(vals[a])?(q&&Number.isFinite(vals[a+1])?vals[a]*(1-q)+vals[a+1]*q:vals[a]):mindb;
    const p=Math.round(clamp((energy-mindb)/(maxdb-mindb),0,1)*63);
    if(p===0)continue;
    const ix=(r*columns+j)*4;rgba.data.set(palette[p],ix);
   }
  }
 }
 rasterCtx.putImageData(rgba,0,0);wc.imageSmoothingEnabled=false;wc.drawImage(specRaster,left,top,right-left,bottom-top);
 wc.font='11px system-ui';wc.textBaseline='middle';
 const hzTicks=lo===100?[100,200,400,800,1600,2400]:[80,200,500,1000,2000,4000,8000];
 for(const f of hzTicks){const py=y(f);wc.fillStyle='#c2d2cd';wc.textAlign='right';wc.fillText(f>=1000?f/1000+'k':String(f),left-5,py);wc.fillStyle='rgba(181,211,206,.23)';wc.fillRect(left,py,right-left,1);}
 [-8,-6,-4,-2,0].forEach((tick,i)=>{const x=left+(right-left)*i/4; wc.fillStyle=i===4?'#e9d3a7':'rgba(181,211,206,.2)';wc.fillRect(x,top,1,bottom-top);wc.fillStyle='#c2d2cd';wc.textAlign=i===0?'left':i===4?'right':'center';wc.fillText(i===4?'现在':tick+' s',x,bottom+16);});
}
function makePalette(stops){return Array.from({length:64},(_,i)=>{const p=i/63*(stops.length-1), k=Math.min(stops.length-2,Math.floor(p));return [...stops[k].map((a,ch)=>Math.round(a+(p-k)*(stops[k+1][ch]-a))),255];});}
const PALETTES={all:makePalette([[12,23,26],[19,61,80],[67,154,161],[236,238,179]]),voice:makePalette([[12,23,26],[41,41,88],[174,79,111],[255,229,164]])};
$('specRange').onchange=paintSpectrogram;
new ResizeObserver(paintSpectrogram).observe(waterfall);
async function load(blob,label){
 const version=++clipVersion;
 try{
  stopStems();reading='mix';running=false;const old=player;old.pause();
  old.removeAttribute('src');old.load();old.hidden=true;
  if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=null;}
  graph();
  const isVideo=blob.type.startsWith('video/')||/\.(mp4|m4v|mov|webm|ogv|mkv)$/i.test(blob.name||'')&&!blob.type.startsWith('audio/');
  player=isVideo?videoPlayer:audioPlayer;
  objectUrl=URL.createObjectURL(blob);trackName=label;
  stage.classList.toggle('hasVideo',isVideo);$('mediaPanel').hidden=false;player.hidden=false;
  $('spectrogram').hidden=!isVideo;resetSpectrogram();
  player.src=objectUrl;$('dropHint').hidden=true;update(label);
  await ctx.resume();if(version!==clipVersion)return;await player.play();
 }catch(e){if(version===clipVersion)update(e.name==='NotAllowedError'?'点击播放器开始。':('无法播放这个文件：'+e.message));}
}
$('file').onchange=e=>{const f=e.target.files[0];if(f)load(f,f.name);e.target.value='';};
let dragDepth=0;
stage.addEventListener('dragenter',e=>{if(!Array.from(e.dataTransfer.types).includes('Files'))return;e.preventDefault();dragDepth++;stage.classList.add('dragging');});
stage.addEventListener('dragover',e=>{if(Array.from(e.dataTransfer.types).includes('Files')){e.preventDefault();e.dataTransfer.dropEffect='copy';}});
stage.addEventListener('dragleave',()=>{dragDepth=Math.max(0,dragDepth-1);if(!dragDepth)stage.classList.remove('dragging');});
stage.addEventListener('drop',e=>{const f=e.dataTransfer.files[0];if(!f)return;e.preventDefault();dragDepth=0;stage.classList.remove('dragging');load(f,f.name);});
for(const el of [audioPlayer,videoPlayer]){
 el.onplay=async()=>{if(!ctx||player!==el)return;if(duo)stopStems();reading='mix';
  $('spectrogram').hidden=el!==videoPlayer;await ctx.resume();
  if(player!==el||el.paused)return;update(trackName+' · 播放中');running=true;redraw();
 };
 el.onpause=()=>{if(reading==='stems'||player!==el)return;running=false;redraw();if(trackName)update(trackName+' · 已暂停');};
 el.onended=()=>{if(reading==='stems'||player!==el)return;running=false;redraw();update(trackName+' · 已结束');};
 el.onerror=()=>{if(player!==el||!el.getAttribute('src'))return;running=false;update(el===videoPlayer?'此浏览器无法播放这段视频。可试用 H.264 + AAC 的 MP4。':'浏览器无法解码这份音频。请试 MP3、WAV 或 M4A。');};
}
videoPlayer.addEventListener('seeking',resetSpectrogram);
videoPlayer.addEventListener('seeked',()=>paintSpectrogram());
$('demo').onclick=()=>load(demo(+tonic.value),'示例 · 五音、插入半音与跨八度');
function demo(root){
 const rate=22050,length=rate*16,buffer=new ArrayBuffer(44+length*2),v=new DataView(buffer),byte=(a,b)=>v.setUint32(a,b,true),short=(a,b)=>v.setUint16(a,b,true);
 const str=(a,t)=>{for(let i=0;i<t.length;i++)v.setUint8(a+i,t.charCodeAt(i));};
 str(0,'RIFF');byte(4,36+length*2);str(8,'WAVEfmt ');byte(16,16);short(20,1);short(22,1);byte(24,rate);byte(28,rate*2);short(32,2);short(34,16);str(36,'data');byte(40,length*2);
 const phrase=[0,2,4,7,9,12,13,16,19,24,21,17,14,9,4,0];
 for(let i=0;i<length;i++){const t=i/rate,j=Math.floor(t),u=t-j, f=hz(60+root+phrase[j]);const a=Math.min(1,u*42)*Math.min(1,(1-u)*23)*Math.exp(-2.9*u);const z=Math.sin(2*Math.PI*f*u)*.46+Math.sin(4*Math.PI*f*u)*.075;v.setInt16(44+i*2,z*a*32760,true);}
 return new Blob([buffer],{type:'audio/wav'});
}
function setMode(m){mode=m;for(const [id,view] of [['wheelBtn','wheel'],['fftBtn','fft'],['catBtn','cat']])$(id).setAttribute('aria-pressed',String(m===view));$('drop').hidden=m==='cat';$('catPanel').hidden=m!=='cat';if(m!=='cat')catView?.draw(null,true);redraw();}
$('wheelBtn').onclick=()=>setMode('wheel');$('fftBtn').onclick=()=>setMode('fft');$('catBtn').onclick=()=>setMode('cat');tonic.onchange=redraw;
window.addEventListener('resize',redraw);
function wheel(w,h,p){
 const cx=w/2,cy=h/2,R=Math.min(w,h)*.38,base=R*.19,inc=R*.13;
 const xy=(r,a)=>[cx+r*Math.cos(a),cy+r*Math.sin(a)], ring=o=>base+inc*o;
 const point=(r,a)=>{const [x,y]=xy(r,a);c.lineTo(x,y);};
 for(let o=1;o<=8;o++){const r=ring(o-1);c.strokeStyle=o%2?'#41514a':'#526455';c.lineWidth=1;c.beginPath();c.arc(cx,cy,r,0,7);c.stroke();}
 for(let k=0;k<12;k++){
  const d=pitch(hz(60+k),0),a=d.angle,i=d.i,main=[0,2,4,7,9].includes(k),r=ring(7);
  c.beginPath();point(ring(0),a);point(r+4,a);c.strokeStyle=main?'#728779':'#34483e';c.setLineDash(main?[]:[3,5]);c.stroke();c.setLineDash([]);
  const [x,y]=xy(r+(main?21:12),a);c.textAlign='center';c.textBaseline='middle';c.font=main?'bold 15px system-ui':'12px system-ui';c.fillStyle=main?five[i].color:'#a4baae';c.fillText(main?five[i].name+'·'+five[i].element+' '+['▰','◆','♧','▲','◒'][i]:names[(k+ +tonic.value)%12],x,y);
 }
 const strongest=new Map();
 for(const v of p){const d=pitch(v.f,+tonic.value),key=(v.lane||'mix')+d.m;if(d.oct<1||d.oct>8)continue;if(!strongest.has(key))strongest.set(key,{...v,...d});}
 const laneOrder={backing:0,mix:1,vocals:2};
 for(const d of Array.from(strongest.values()).sort((a,b)=>(laneOrder[a.lane||'mix']-laneOrder[b.lane||'mix'])||(a.db-b.db))){
  const m=clamp((d.db+73)/44,0,1),r=ring(d.oct-1);
  const move=Math.sin((ctx?.currentTime||0)*7+d.m*.62)*.028*m, a=d.angle+move;
  const reach=d.lane==='backing'?.39:d.lane==='vocals'?.13:.23;
  c.globalAlpha=.17+m*.80;
  const chroma=d.lane==='backing'?'#5ff5cf':d.lane==='vocals'?'#58a9ff':five[d.i].color;
  const target=[1,3,5].map(k=>parseInt(chroma.slice(k,k+2),16));
  c.strokeStyle='rgb('+target.map(k=>Math.round(125+(k-125)*m)).join(',')+')';
  c.lineCap='round';c.lineWidth=d.lane==='vocals'?4.5:2.3;
  c.beginPath();c.arc(cx,cy,r,a-reach*.5,a+reach*.5);c.stroke();c.globalAlpha=1;
 }
 c.fillStyle='#bccebe';c.font='13px system-ui';c.fillText('由低至高',cx,cy-7);c.fillText('第 1–8 环',cx,cy+11);
}
function fft(w,h,p){
 const left=49,right=w-20,bottom=h-33,top=23,from=52,to=4800;
 const xx=x=>left+Math.log(x/from)/Math.log(to/from)*(right-left),yy=y=>bottom-(y+95)/85*(bottom-top);
 c.font='12px system-ui';c.textBaseline='middle';for(const f of [55,110,220,440,880,1760,3520]){const x=xx(f);c.strokeStyle='#3c5047';c.beginPath();c.moveTo(x,top);c.lineTo(x,bottom);c.stroke();c.fillStyle='#b6cbbc';c.textAlign='center';c.fillText(f+' Hz',x,bottom+16);}
 if(running&&bins&&reading==='mix'){const bin=ctx.sampleRate/analyser.fftSize;c.beginPath();for(let j=Math.ceil(from/bin);j<Math.min(bins.length,Math.floor(to/bin));j++){const x=xx(j*bin),y=yy(clamp(bins[j],-95,-10));j===Math.ceil(from/bin)?c.moveTo(x,y):c.lineTo(x,y);}c.strokeStyle='#89cf9c';c.lineWidth=1.55;c.stroke();}
 for(const d of p){const x=xx(d.f);c.fillStyle=d.lane==='backing'?'#a8e4d1':d.lane==='vocals'?'#7dbbff':'#f4cb86';c.beginPath();c.arc(x,yy(clamp(d.db,-95,-10)),3,0,7);c.fill();}
}
function redraw(){
 if(af)cancelAnimationFrame(af);af=0;const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(2,devicePixelRatio||1);
 if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);}
 c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,w,h);
 let p=[];if(running&&analyser){
  if(reading==='stems'&&duo){
   if(ctx.currentTime>=duoStart+duoLength-duoOffset){stopStems();$('stemsStatus').textContent='分轨播放完毕。';return;}
   p=duo.flatMap(d=>{if(!d.bins)return [];d.node.getFloatFrequencyData(d.bins);return peaks(d.bins,ctx.sampleRate/d.node.fftSize,18).map(v=>({...v,lane:d.key}));});
  }else{analyser.getFloatFrequencyData(bins);p=peaks(bins,ctx.sampleRate/analyser.fftSize);}
 }
 canvas.dataset.peaks=String(p.length);canvas.dataset.backing=String(p.filter(x=>x.lane==='backing').length);canvas.dataset.vocals=String(p.filter(x=>x.lane==='vocals').length);
 if(mode==='wheel')wheel(w,h,p);else if(mode==='fft')fft(w,h,p);else catView?.draw(running?(reading==='stems'?duo?.map(d=>d.node)||null:analyser):null, !running);
 if(running&&reading==='mix'&&player===videoPlayer&&seq!==Math.floor(player.currentTime*24)){collectSpectrogram();paintSpectrogram();}
 if(running)af=requestAnimationFrame(redraw);
}
redraw();
