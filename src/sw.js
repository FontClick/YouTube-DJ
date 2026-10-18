/* =========================================================================
   SERVICE WORKER — DjFlow Studio (PWA)
   - Archivos de la app: primero la red (siempre la última versión); sin conexión, la copia guardada.
   - Librerías de CDN y fuentes: se sirve la copia guardada y se actualiza en segundo plano.
   - Todo lo demás (YouTube, noembed...) NO se intercepta ni se guarda: la reproducción depende
     de YouTube y de internet, y su contenido nunca se almacena (política de YouTube y del plan).
   - Al cambiar VERSION se borran las copias antiguas cuando el nuevo service worker se activa.
   ========================================================================= */
var VERSION = 'djflow-v3';
var CACHE_APP = VERSION + '-app';
var CACHE_LIBRERIAS = VERSION + '-librerias';

// Mínimo imprescindible para arrancar sin conexión; el resto (módulos JS, iconos...) lo envía la página
// en cuanto el service worker está activo (ver js/core/pwa.js), así no hay una lista que mantener a mano.
var BASICOS = [
    './',
    'index.html',
    'manifest.json',
    'css/style.css',
    'css/tailwind.out.css',
    'css/diseno-tailwind.out.css',
    'js/core/app.js',
    'js/core/avisoFile.js',
    'assets/icons/icon-192.png',
    'assets/icons/favicon-32.png',
    'assets/portada-djflow.svg',
    'assets/portada-djflow-disco.svg'
];
var HOSTS_LIBRERIAS = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', function (event) {
    event.waitUntil(
        caches.open(CACHE_APP)
            .then(function (cache) { return cache.addAll(BASICOS); })
            .then(function () { return self.skipWaiting(); })
    );
});

self.addEventListener('activate', function (event) {
    event.waitUntil(
        caches.keys()
            .then(function (claves) {
                return Promise.all(claves.filter(function (c) { return c.indexOf(VERSION + '-') !== 0; })
                    .map(function (c) { return caches.delete(c); }));
            })
            .then(function () { return self.clients.claim(); })
    );
});

// La página envía la lista de archivos que ha cargado (módulos JS, CSS, iconos y librerías de CDN)
self.addEventListener('message', function (event) {
    var datos = event.data || {};
    if (datos.tipo !== 'guardar' || !Array.isArray(datos.urls)) return;
    var propias = [], librerias = [];
    datos.urls.forEach(function (u) {
        try {
            var url = new URL(u);
            if (url.origin === self.location.origin) propias.push(u);
            else if (HOSTS_LIBRERIAS.indexOf(url.hostname) !== -1) librerias.push(u);
        } catch (e) {}
    });
    var guardar = function (nombre, lista) {
        return caches.open(nombre).then(function (cache) {
            return Promise.all(lista.map(function (u) { return cache.add(u).catch(function () {}); }));
        });
    };
    event.waitUntil(Promise.all([guardar(CACHE_APP, propias), guardar(CACHE_LIBRERIAS, librerias)]));
});

self.addEventListener('fetch', function (event) {
    var req = event.request;
    if (req.method !== 'GET') return;
    var url = new URL(req.url);

    if (url.origin === self.location.origin) {
        event.respondWith(redPrimero(req));
    } else if (HOSTS_LIBRERIAS.indexOf(url.hostname) !== -1) {
        event.respondWith(copiaYActualiza(req));
    }
    // Cualquier otro origen (YouTube incluido): el navegador lo gestiona normalmente, sin caché propia
});

function redPrimero(req) {
    // cache: 'no-cache' obliga a revalidar con el servidor (evita servir versiones viejas de la caché HTTP)
    return fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
        .then(function (res) {
            if (res.ok) {
                var copia = res.clone();
                caches.open(CACHE_APP).then(function (cache) { cache.put(req.url, copia); });
            }
            return res;
        })
        .catch(function () {
            return caches.match(req.url, { ignoreSearch: true }).then(function (guardada) {
                if (guardada) return guardada;
                if (req.mode === 'navigate') return caches.match('index.html');
                return Response.error();
            });
        });
}

function copiaYActualiza(req) {
    return caches.open(CACHE_LIBRERIAS).then(function (cache) {
        return cache.match(req).then(function (guardada) {
            var deRed = fetch(req).then(function (res) {
                if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
                return res;
            }).catch(function () { return guardada || Response.error(); });
            return guardada || deRed;
        });
    });
}
