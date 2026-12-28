/* SPDX-License-Identifier: Apache-2.0 */
'use strict';
const assert=require('node:assert/strict');
const {splitBands,strengths,distribute}=require('./cat-band.js');
for(const n of [4,16,64,128]){
 for(const mode of ['equal','unequal']){
  const edges=splitBands(n,mode),w=edges.slice(1).map((end,i)=>end-edges[i]);
  assert.equal(edges.length,n+1);
  assert.ok(Math.abs(edges[0]-80)<1e-10 && Math.abs(edges[n]-7600)<1e-10);
  assert.ok(w.every(x=>x>0));
  if(mode==='equal')assert.ok(Math.abs(w[0]-w[n-1])<1e-8);
  else assert.ok(w[0]<w[n-1]);
  const data=new Float32Array(8192).fill(-Infinity);
  assert.ok(strengths(data,3,edges).every(x=>x===0));
  data[Math.max(27,Math.ceil(edges[0]/3))]=-23;
  assert.ok(strengths(data,3,edges)[0]>0);
  for(const c of [1,7,32,48]){
   const p=distribute(Float32Array.from({length:n},()=>1),c);
   assert.equal(p.length,2*c);
   assert.equal(p.filter(x=>x===1).length,Math.min(n,2*c));
  }
 }
}
console.log('PASS 8 band cases × 4 independent cat counts; silence and real dB response.');
