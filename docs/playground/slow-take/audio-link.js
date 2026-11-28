'use strict';
(function(g){
 const MAX=80*1024**2, KB=80;
 function parse(value){
  let u;try{u=new URL(String(value).trim());}catch{throw Error('请输入完整的 HTTPS 音频直链。');}
  if(u.protocol!=='https:'||u.username||u.password)throw Error('只支持不含账号密码的 HTTPS 音频直链。');
  const host=u.hostname.toLowerCase().replace(/\.$/,'');
  if(host==='localhost'||host.endsWith('.localhost')||host.endsWith('.local')||host.startsWith('[')||/^(127\.|0\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host))throw Error('请使用公网音源，不要填本机或局域网地址。');
  u.hash='';return u;
 }
 async function read(value, fetcher=fetch,limit=MAX){
  const u=parse(value),ctrl=new AbortController();
  const timer=setTimeout(()=>ctrl.abort(),75000);
  let response=null;
  try{
   response=await fetcher(u.href,{mode:'cors',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:ctrl.signal});
   if(!response.ok)throw Error('音源返回 '+response.status+'，链接可能无效、过期或需要登录。');
   if(response.url)parse(response.url);
   const mime=(response.headers.get('content-type')??'').split(';')[0].trim().toLowerCase();
   if(mime&&!/^audio\//.test(mime)&&!['video/mp4','application/ogg','application/octet-stream','binary/octet-stream'].includes(mime))throw Error('这个地址返回的是网页或不支持的格式，请换成音频文件的直链。');
   if(+(response.headers.get('content-length')||0)>limit)throw Error('音频超过 '+KB+' MB，请先截取片段。');
   if(!response.body?.getReader)throw Error('浏览器不能安全读取这一音源，请换本地文件。');
   const reader=response.body.getReader(),blocks=[];let n=0;
   try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>limit){await reader.cancel();throw Error('音频超过 '+KB+' MB，请先截取片段。');}blocks.push(value);}}
   finally{reader.releaseLock();}
   if(!n)throw Error('音源没有返回音频。');
   const data=new Uint8Array(n);let at=0;for(const b of blocks){data.set(b,at);at+=b.byteLength;}return data.buffer;
  }catch(e){if(e?.name==='AbortError')throw Error('音源读取超时，请稍后再试或用本地文件。');if(e instanceof TypeError)throw Error('音源连接失败，或音源站不允许跨站读取。可以改用本地文件。');throw e;}
  finally{clearTimeout(timer);ctrl.abort();}
 }
 const api={parse,read};
 if(typeof module!=='undefined')module.exports=api;else g.StudioAudioLink=api;
})(typeof window==='undefined'?null:window);
