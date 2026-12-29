/* MindStack sin internet. Solo se instala cuando alguien guarda algo con «Guardar para el viaje» y se quita cuando ya no queda nada.
   Con señal todo sale de internet, como siempre; lo guardado se usa si no hay señal o si tarda demasiado. */
var CAJA='mindstack-viaje',API='https://mindstack-api.skmiloplata.workers.dev',lento=0;
self.addEventListener('install',function(){self.skipWaiting();});
self.addEventListener('activate',function(e){e.waitUntil(self.clients.claim());});
function de(clave,op){return caches.match(clave,Object.assign({cacheName:CAJA},op));} /* no crea la caja si ya se borró */
/* internet primero; si tarda más de ms o falla, la copia. Tras un fallo, un minuto directo a la copia */
function redOcopia(req,clave,op,ms,bien){
  return de(clave,op).then(function(copia){
    if(!copia)return fetch(req);
    if(Date.now()<lento)return copia;
    var falla=function(){lento=Date.now()+6e4;return copia;};
    return Promise.race([
      fetch(req).then(function(r){if(!r.ok)return copia;if(bien)bien(r.clone());return r;},falla),
      new Promise(function(ok){setTimeout(ok,ms);}).then(function(){return falla();})
    ]);
  });
}
/* el audio se pide por pedazos: hay que contestar el pedazo exacto */
function audio(req,ruta){
  return de(ruta).then(function(r){
    if(!r)return new Response('',{status:404});
    return r.blob().then(function(b){
      var t=b.size,m=/bytes=(\d*)-(\d*)/.exec(req.headers.get('range')||''),h={'Content-Type':'audio/mp4','Accept-Ranges':'bytes'};
      if(!m){h['Content-Length']=String(t);return new Response(b,{status:200,headers:h});}
      var i=m[1]?+m[1]:Math.max(0,t-+m[2]),f=m[1]&&m[2]?Math.min(+m[2],t-1):t-1;
      if(i>=t||i>f)return new Response('',{status:416,headers:{'Content-Range':'bytes */'+t}});
      h['Content-Range']='bytes '+i+'-'+f+'/'+t;h['Content-Length']=String(f-i+1);
      return new Response(b.slice(i,f+1,'audio/mp4'),{status:206,headers:h});
    });
  });
}
self.addEventListener('fetch',function(e){
  var q=e.request,u=new URL(q.url),base=new URL(self.registration.scope);
  if(q.method!=='GET')return;
  if(u.origin===base.origin&&u.pathname.indexOf(base.pathname)===0){
    var p=u.pathname.slice(base.pathname.length);
    if(p.indexOf('viaje/')===0)return e.respondWith(audio(q,base.pathname+p));
    if(q.mode==='navigate'&&(p===''||p==='index.html'))return e.respondWith(redOcopia(q,base.pathname,{},4000,function(r){e.waitUntil(caches.has(CAJA).then(function(hay){return hay&&caches.open(CAJA).then(function(c){return c.put(base.pathname,r);});}));}));
    return e.respondWith(redOcopia(q,q.url,{ignoreSearch:true},4000));
  }
  if(u.origin===API&&(u.pathname==='/courses'||u.pathname.indexOf('/blocks/')===0))return e.respondWith(redOcopia(q,q.url,{},4000));
  if(/^fonts\.(googleapis|gstatic)\.com$/.test(u.host))return e.respondWith(de(q.url).then(function(r){return r||fetch(q);}));
  if(q.destination==='image'&&/amazonaws\.com$|notion/.test(u.host))return e.respondWith(fetch(q).catch(function(){return de(q.url,{ignoreSearch:true}).then(function(r){return r||Response.error();});}));
});
