/* ⭐ 24.86 — MyBar devient MyBoutiQ.
   L'ancien service worker gardait toute l'app MyBar en cache et la servait
   sans réseau. Celui-ci prend sa place tout de suite (skipWaiting), vide ses
   caches, et ne garde plus rien : la page d'adieu (index.html) s'affiche,
   et elle laisse les données du bar intactes dans le téléphone. */
const CACHE_NAME='mybar-adieu-v1';
self.addEventListener('install',function(){self.skipWaiting();});
self.addEventListener('activate',function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.filter(function(k){return k.indexOf('mybar')===0;}).map(function(k){return caches.delete(k);}));
  }).then(function(){return self.clients.claim();}));
});
self.addEventListener('fetch',function(){ /* le réseau, simplement */ });
