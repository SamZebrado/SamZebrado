/* Time-domain overlap/add with correlation-based window alignment; preserves pitch. */
'use strict';
function stretch(src,rate,sr,len=Math.max(1,Math.round(src[0].length/rate))){
 if(!Number.isFinite(rate)||rate<=0||!Number.isInteger(len)||len<1)throw Error('速度或时长无效');
 const n=src[0].length,out=src.map(()=>new Float32Array(len));
 if(rate===1){out.forEach((x,i)=>x.set(src[i].subarray(0,len)));return out;}
 const hop=Math.round(sr*.022), search=Math.round(sr*.012), ref=out[0], sig=src[0];
 for(let dst=0;dst<len;dst+=hop){
  const nominal=Math.round(dst*rate); if(nominal>=n)break;
  let start=nominal; const corrN=Math.min(hop,len-dst,n-nominal);
  if(dst>0&&corrN>=80){
   let energy=0;for(let j=0;j<corrN;j+=8)energy+=ref[dst+j]**2;
   if(energy>1e-8){
    const min=Math.max(0,nominal-search),max=Math.min(n-corrN,nominal+search);
    const score=(c)=>{let xx=0,xy=0;for(let j=0;j<corrN;j+=8){let v=sig[c+j];xx+=v*v;xy+=v*ref[dst+j];}return xy/Math.sqrt(xx*energy+1e-14)-.025*Math.abs(c-nominal)/search;};
    let best=score(nominal);for(let c=min;c<=max;c+=8){const s=score(c);if(s>best){best=s;start=c;}}
    const anchor=start;for(let c=Math.max(min,anchor-7);c<=Math.min(max,anchor+7);c++){const s=score(c);if(s>best){best=s;start=c;}}
   }
  }
  for(let k=0;k<src.length;k++){
   const o=out[k],s=src[k],end=Math.min(hop*2,len-dst,n-start);
   for(let j=0;j<end;j++){const x=s[start+j];if(dst&&j<hop){const w=j/hop;o[dst+j]=o[dst+j]*(1-w)+x*w;}else o[dst+j]=x;}
  }
 }
 return out;
}
function pitchShift(src,semitones,sr){
 if(!semitones||src.length<64)return src;
 const ratio=2**(semitones/12),n=Math.max(1,Math.round(src.length/ratio)),m=new Float32Array(n);
 for(let i=0;i<n;i++){const x=Math.min(src.length-1,i*ratio),a=Math.floor(x),f=x-a;m[i]=src[a]*(1-f)+src[Math.min(src.length-1,a+1)]*f;}
 return stretch([m],1/ratio,sr,src.length)[0];
}
function compose(voices,rate,sr,start,len,pitch=0){
 const o=new Float32Array(len);for(const v of voices){
  if(!v.gain||!v.pcm.length)continue;
  const at=Math.round((v.start-start)/rate),n=Math.max(1,Math.round(v.pcm.length*v.rate/rate));
  if(at>=len||at+n<=0)continue;
  const pitched=pitchShift(v.pcm,pitch,sr);
  const y=Math.abs(v.rate-rate)<1e-9?pitched:stretch([pitched],rate/v.rate,sr,n)[0];
  const lo=Math.max(0,-at),end=Math.min(y.length,len-at),fade=Math.round(sr*.006);
  for(let j=lo;j<end;j++){const f=Math.min(1,j/fade,(y.length-j-1)/fade);o[j+at]+=y[j]*v.gain*f;}
 }
 return o;
}
function makeWav(back,voice,sr,levels={}){
 const frames=voice.length, channels=back.length>1?2:1, bytes=frames*2*channels;
 const buf=new ArrayBuffer(44+bytes), d=new DataView(buf);
 const str=(off,s)=>{for(let i=0;i<s.length;i++)d.setUint8(off+i,s.charCodeAt(i));};
 str(0,'RIFF');d.setUint32(4,36+bytes,true);str(8,'WAVE');str(12,'fmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,channels,true);d.setUint32(24,sr,true);d.setUint32(28,sr*channels*2,true);d.setUint16(32,channels*2,true);d.setUint16(34,16,true);str(36,'data');d.setUint32(40,bytes,true);
 const at=(i,c)=>(back[c]?.[i]||0)*.42*(levels.back??1)+voice[i]*.84*(levels.voice??1);let max=.97;for(let i=0;i<frames;i++)for(let c=0;c<channels;c++)max=Math.max(max,Math.abs(at(i,c)));
 for(let i=0;i<frames;i++)for(let c=0;c<channels;c++){const x=at(i,c)*.97/max;d.setInt16(44+(i*channels+c)*2,Math.round(x*(x<0?32768:32767)),true);}
 return buf;
}
if(typeof module!=='undefined')module.exports={stretch,makeWav,compose,pitchShift};
else self.onmessage=({data:m})=>{try{
 if(m.kind==='stretch'){const out=stretch(m.src,m.rate,m.sr,m.len);postMessage({out},out.map(x=>x.buffer));}
 else {const voice=compose(m.voices,m.rate,m.sr,m.start,m.len,m.pitch);const out=m.kind==='guide'?voice:makeWav(m.back,voice,m.sr,m.levels);postMessage({out},[out.buffer??out]);}
 }catch(e){postMessage({error:String(e.message||e)});}};
