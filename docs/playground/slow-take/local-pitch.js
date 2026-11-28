'use strict';
function estimate(x,sr,start){
 const step=Math.round(sr*.025),width=Math.round(sr*.035),lagMax=Math.floor(sr/110),lagMin=Math.ceil(sr/1200),raw=[];
 for(let i=0;i+width+lagMax<x.length;i+=step){
  let power=0;for(let j=0;j<width;j++){const a=x[i+j];power+=a*a;}
  if(power/width<.00006){raw.push(null);continue;}
  const s=new Float32Array(lagMax+2);let max=0;
  for(let lag=lagMin;lag<=lagMax;lag++){
   let sum=0,p2=0;
   for(let j=0;j<width;j++){const b=x[i+j+lag];sum+=x[i+j]*b;p2+=b*b;}
   s[lag]=sum/Math.sqrt(power*p2+1e-12);max=Math.max(max,s[lag]);
  }
  let k=0;
  for(let lag=lagMin+1;lag<lagMax;lag++)if(s[lag]>=.66&&s[lag]>=max*.91&&s[lag]>=s[lag-1]&&s[lag]>s[lag+1]){k=lag;break;}
  if(!k){raw.push(null);continue;}
  const off=.5*(s[k-1]-s[k+1])/(s[k-1]-2*s[k]+s[k+1]||1);
  raw.push(69+12*Math.log2(sr/(k+Math.max(-.5,Math.min(.5,off)))/440));
 }
 const bars=[];
 for(let j=0;j<raw.length;j++){
  const y=raw[j];if(y===null)continue;
  const a=raw.slice(Math.max(j-1,0),j+2).filter(x=>x!==null&&Math.abs(x-y)<1.3).sort((a,b)=>a-b);
  if(a.length<2)continue;
  const v=Math.round(a[a.length>>1]*2)/2,t=start+j*step/sr+.5*width/sr,e=t+step/sr,r=bars.at(-1);
  if(r&&r[2]===v&&Math.abs(r[1]-t)<.0001)r[1]=e;else bars.push([t,e,v,0]);
 }
 const range=[start,start+x.length/sr],pitch=bars.map(x=>x[2]);
 return {range,midi:pitch.length?[Math.min(...pitch)-3,Math.max(...pitch)+3]:[52,88],bars};
}
if(typeof module!=='undefined')module.exports={estimate};
else self.onmessage=({data})=>{try{postMessage({out:estimate(data.x,data.sr,data.start)});}catch(e){postMessage({error:e.message});}};
