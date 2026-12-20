const PREFIX="selpdf-reader-";
const CACHE=PREFIX+"__BUILD_HASH__";
const FILES=__PRECACHE__;
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{
  const request=e.request,url=new URL(request.url);
  if(request.method!=="GET"||url.origin!==location.origin||!url.href.startsWith(self.registration.scope))return;
  e.respondWith((async()=>{
    const cache=await caches.open(CACHE),hit=await cache.match(request);
    if(hit)return hit;
    try{return await fetch(request);}catch{
      if(request.mode==="navigate")return await cache.match("./index.html")||Response.error();
      return Response.error();
    }
  })());
});
