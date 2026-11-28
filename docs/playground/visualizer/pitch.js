'use strict';
(function(g){
 const mod=(x,n)=>((x%n)+n)%n;
 const strong=[0,2,4,7,9,12];
 const five=[{name:'宫',element:'土',color:'#e8bf7e'},{name:'商',element:'金',color:'#ebead6'},{name:'角',element:'木',color:'#86d09e'},{name:'徵',element:'火',color:'#ff9a7f'},{name:'羽',element:'水',color:'#88c6ef'}];
 const names=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
 const hz=m=>440*2**((m-69)/12);
 function pitch(h,root){const m=Math.round(69+12*Math.log2(h/440)); const d=m-root,pc=mod(d,12),i=strong.findIndex((x,i)=>i<5&&pc>=x&&pc<strong[i+1]);return {m,oct:Math.floor(d/12)-1,pc,i,angle:-Math.PI/2+(i+(pc-strong[i])/(strong[i+1]-strong[i]))*2*Math.PI/5};}
 function peaks(a,bin,limit=25){
  let result=[];const stop=Math.min(a.length-1,Math.ceil(4800/bin)),start=Math.max(1,Math.floor(52/bin));
  for(let i=start;i<stop;i++){
   if(!Number.isFinite(a[i])||a[i]<-73||a[i]<=a[i-1]||a[i]<a[i+1])continue;
   const k=a[i-1]-2*a[i]+a[i+1], delta=k?0.5*(a[i-1]-a[i+1])/k:0;
   result.push({f:bin*(i+Math.max(-.5,Math.min(.5,delta))),db:a[i]});
  }
  return result.sort((a,b)=>b.db-a.db).slice(0,limit);
 }
 if(typeof module!=='undefined')module.exports={pitch,peaks,five,names,hz};else g.Pitch={pitch,peaks,five,names,hz};
})(typeof window==='undefined'?null:window);
