"use strict";
// Dedicated to the project path. Other sites on the same GitHub Pages origin are out of scope.
const scope = self.registration.scope;
const shellPrefix = 'meducation.library.shell.';
const version = shellPrefix+'e64a4949f94eedae';
const copies = 'meducation.library.copy.';
const shell=['','calculators.js','calculators.css','practice/','library.js','library.css','practice.js','participate.js','acquisition.js','measurement.js','practice.css','personal.js',
             'logo.svg','icon.svg','app.webmanifest','icon-192.png','icon-512.png','search.json','directory.json'];
const urls=shell.map(path=>scope+path);
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const cache=await caches.open(version);
  await cache.addAll(urls.map(url=>new Request(url,{cache:'reload',credentials:'omit'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  await self.clients.claim();
  for(const name of await caches.keys()) if(name.startsWith(shellPrefix) && name!==version) await caches.delete(name);
})()));
async function offline(url,nav) {
  if(urls.includes(url)) {
    const response=await (await caches.open(version)).match(url);
    if(response) return response;
  }
  for(const name of await caches.keys()) if(name.startsWith(copies)) {
    const hit=await (await caches.open(name)).match(url);
    if(hit) return hit;
  }
  if(!nav) return Response.error();
  return new Response('<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Материал недоступен</title><main style="font:18px/1.55 system-ui;margin:12% auto;width:min(90%,640px)"><h1>Нужен интернет</h1><p>Этой страницы нет на устройстве. Когда появится связь, откройте её и нажмите «В избранное».</p><a style="color:#b3005b" href="'+scope+'#saved">Открыть избранное</a></main></html>',{status:503,headers:{'Content-Type':'text/html; charset=utf-8'}});
}
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET'||!req.url.startsWith(scope))return;
  const url=new URL(req.url);
  url.search='';url.hash='';
  // Prefer the published revision. No query strings, form submissions or external responses are cached.
  e.respondWith(fetch(req).catch(()=>offline(url.href,req.mode==='navigate')));
});
// Write from this worker, including on browsers that isolate page and worker caches.
async function saveCopy(path,at) {
  const href=new URL(path,scope).href;
  const page=await fetch(href,{cache:'no-cache',credentials:'omit'});
  if(!page.ok || page.redirected)return false;
  const html=await page.clone().text();
  if(!html.includes('rel="canonical" href="https://meducation-ru.github.io'+path+'"'))return false;
  const assets=new Set();
  for(const [,file] of html.matchAll(/(?:src|href)="(\/open-library\/(?:images\/[a-z0-9-]+\.jpe?g|print\/[a-z0-9/-]+\.pdf))"/g)){
    assets.add(new URL(file,scope).href);
  }
  const cache=await caches.open(copies+path+'@'+at);
  const urls=[...assets];
  for(let i=0;i<urls.length;i+=4){
    await cache.addAll(urls.slice(i,i+4).map(url=>new Request(url,{credentials:'omit'})));
  }
  await cache.put(href,page);
  return !!(await cache.match(href));
}
self.addEventListener('message',e=>{
  const {action,path,at}=e.data||{};
  if(!e.source?.url.startsWith(scope) || !e.ports[0] || action!=='save' ||
     !Number.isSafeInteger(at) || !/^\/open-library\/(?:[a-z0-9-]+\/)+$/.test(path))return;
  e.waitUntil(saveCopy(path,at).then(ok=>e.ports[0].postMessage(ok),()=>e.ports[0].postMessage(false)));
});
