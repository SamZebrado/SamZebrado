'use strict';
class StudioWheel {
 constructor(el,tonic){this.el=el;this.tonic=tonic;this.frame=-1;this.inputs=[];tonic.onchange=()=>this.paint(this.latest??[],this.time??0);}
 bind(ctx,back,mic){this.inputs=[['backing',back],['mic',mic]].filter(x=>x[1]).map(([kind,node])=>({kind,node,data:new Float32Array(node.frequencyBinCount),bin:ctx.sampleRate/node.fftSize}));this.frame=-1;this.paint([],0);}
 step(t){if(t<0)return;const f=Math.floor(t*21);if(f===this.frame)return;this.frame=f;const points=this.inputs.flatMap(s=>{s.node.getFloatFrequencyData(s.data);return Pitch.peaks(s.data,s.bin,13).map(p=>({...p,kind:s.kind}));});this.paint(points,t);}
 paint(points,t){
  const e=this.el,w=e.clientWidth,h=e.clientHeight;if(!w||!h)return;this.latest=points;this.time=t;
  const d=Math.min(2,devicePixelRatio||1);if(e.width!==Math.round(w*d)||e.height!==Math.round(h*d)){e.width=Math.round(w*d);e.height=Math.round(h*d);}
  const c=e.getContext('2d');c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,w,h);
  const rotation=7*Math.PI/6; // 宫土从 12 点转到 7 点；刻度与实时弧线共用。
  const cx=w/2,cy=h/2,R=Math.min(w,h)*.385,rr=o=>R*(.19+.116*o),
    xy=(r,a)=>[cx+r*Math.cos(a),cy+r*Math.sin(a)], root=+this.tonic.value;
  c.lineWidth=1;c.textAlign='center';c.textBaseline='middle';
  for(let i=0;i<8;i++){c.strokeStyle=i%2?'#405748':'#3a494d';c.beginPath();c.arc(cx,cy,rr(i),0,2*Math.PI);c.stroke();}
  for(let i=0;i<12;i++){
   const a=Pitch.pitch(Pitch.hz(60+i),0).angle+rotation,main=[0,2,4,7,9].indexOf(i),start=xy(rr(0),a),end=xy(rr(7)+4,a);
   c.strokeStyle=main>=0?'#5f746b':'#2b3741';c.setLineDash(main<0?[2,3]:[]);c.beginPath();c.moveTo(...start);c.lineTo(...end);c.stroke();c.setLineDash([]);
   if(main>=0){c.fillStyle=Pitch.five[main].color;c.font='bold 12px system-ui';c.fillText(Pitch.five[main].name+Pitch.five[main].element,...xy(rr(7)+16,a));}
  }
  const unique=new Map();for(const p of points){const k=Pitch.pitch(p.f,root),id=p.kind+k.m;if(k.oct<1||k.oct>8||unique.has(id))continue;unique.set(id,{...p,...k});}
  const all=[...unique.values()].sort((a,b)=>(a.kind==='mic')-(b.kind==='mic')||a.db-b.db);
  for(const p of all){
   const v=Math.max(0,Math.min(1,(p.db+73)/45)),r=rr(p.oct-1),a=p.angle+rotation+Math.sin(t*8+p.m*.6)*.028*v;
   c.strokeStyle=p.kind==='mic'?'#ffa57e':'#77e7b8';c.lineWidth=2+v*.65;c.lineCap='round';c.globalAlpha=.2+.8*v;
   const arc=p.kind==='mic'?.14:.40;c.beginPath();c.arc(cx,cy,r,a-arc/2,a+arc/2);c.stroke();
  }c.globalAlpha=1;
  e.dataset.backing=all.filter(p=>p.kind==='backing').length;e.dataset.mic=all.filter(p=>p.kind==='mic').length;
 }
}
