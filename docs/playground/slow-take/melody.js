'use strict';
(function(g){
 const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
 function windowAt(now,rate,width){
  const cursor=42+(width-53)*.23,scale=(width-53)*.77/(5.5*rate);
  return {cursor,scale,lo:now-(cursor-42)/scale,hi:now+(width-11-cursor)/scale,x:t=>cursor+(t-now)*scale};
 }
 const tf=t=>Math.floor(Math.max(0,t)/60)+':'+String(Math.floor(Math.max(0,t)%60)).padStart(2,'0')+'.'+Math.floor((Math.max(0,t)%1)*10+1e-6);
 class MelodyViz{
  constructor(canvas,clock,hint,data){this.canvas=canvas;this.clock=clock;this.hint=hint;this.data=data||{bars:[],range:[20,26],midi:[64,82]};this.af=0;this.last=null;new ResizeObserver(()=>{if(this.last)this.draw(...this.last);}).observe(canvas);}
  draw(now,rate,end,waiting=false){
   this.last=[now,rate,end,waiting];
   const e=this.canvas,w=e.clientWidth,h=e.clientHeight;if(!w||!h)return;
   const d=Math.min(2,devicePixelRatio||1);
   if(e.width!==Math.round(w*d)||e.height!==Math.round(h*d)){e.width=Math.round(w*d);e.height=Math.round(h*d);}
   const c=e.getContext('2d');c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,w,h);
   const v=windowAt(now,rate,w),inside=this.data.bars.filter(b=>b[1]>=v.lo&&b[0]<=Math.min(v.hi,end));
   const left=42,right=w-11,top=11,bottom=h-23;
   const [mn,mx]=this.data.midi, py=m=>bottom-(m-mn)/(mx-mn)*(bottom-top);
   c.font='12px system-ui,sans-serif';c.textBaseline='middle';c.fillStyle='#9faaC5';c.fillText('高',6,top+6);c.fillText('低',6,bottom-5);
   for(let i=0;i<=5;i++){const y=top+(bottom-top)*i/5;c.beginPath();c.moveTo(left,y);c.lineTo(right,y);c.strokeStyle='#2b364b';c.lineWidth=1;c.stroke();}
   const step=rate<.25?.25:rate<.7?.5:1;
   for(let t=Math.max(0,Math.ceil(v.lo/step)*step);t<=v.hi+1e-7;t+=step){const x=v.x(t);if(x<left-1||x>right+1)continue;c.beginPath();c.moveTo(x,top);c.lineTo(x,bottom);c.strokeStyle='#252e40';c.stroke();c.fillStyle='#9faac5';c.textAlign='center';c.fillText(tf(t),x,bottom+13);}
   c.textAlign='left';
   c.save();c.beginPath();c.rect(left,top-3,right-left,bottom-top+6);c.clip();
   c.lineCap='round';
   for(const [a,b,m,quality=1] of inside){
    const y=py(m),x0=v.x(a),x1=v.x(Math.min(b,end)),xNow=v.cursor;
    const part=(lo,hi,color)=>{if(hi<=lo)return;c.strokeStyle=color;c.lineWidth=5;c.beginPath();c.moveTo(lo,y);c.lineTo(hi,y);c.stroke();};
    part(x0,Math.min(x1,xNow),quality?'#67868f':'#3b4e67');part(Math.max(x0,xNow),x1,quality?'#baf574':'#8e9ec5');
    if(now>=a&&now<=b&&now<=end){c.fillStyle=quality?'#f6ffed':'#bfcae7';c.beginPath();c.arc(xNow,y,4.7,0,Math.PI*2);c.fill();}
   }
   c.setLineDash(waiting?[4,4]:[]);c.strokeStyle='#ffbb87';c.lineWidth=1.7;c.beginPath();c.moveTo(v.cursor,top-4);c.lineTo(v.cursor,bottom+2);c.stroke();c.restore();
   const a='原曲 '+tf(now);if(this.clock.textContent!==a)this.clock.textContent=a;
   const label=waiting?'等提示音，先看右侧要唱的音。':inside.length?(inside.some(x=>x[3]===1)?'绿线是较清楚的人声估计；灰蓝线可能含伴奏。':'这段只有灰蓝混音参考，不一定是人声。'):'这一段没有可靠的音高估计。';
   if(this.hint.textContent!==label)this.hint.textContent=label;
  }
  still(at,rate,end){this.stop();this.draw(at,rate,end);}
  start(ctx,starts,offset,rate,dur){
   this.stop();const go=()=>{const elapsed=ctx.currentTime-starts;this.draw(offset+clamp(elapsed,0,dur)*rate,rate,offset+dur*rate,elapsed<0);this.af=requestAnimationFrame(go);};go();
  }
  stop(){if(this.af)cancelAnimationFrame(this.af);this.af=0;}
 }
 if(typeof module!=='undefined')module.exports={windowAt,tf};else g.MelodyViz=MelodyViz;
})(typeof window==='undefined'?null:window);
