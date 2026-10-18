/* =========================================================================
   BÚSQUEDA EN YOUTUBE (YouTube Data API v3, autorizada con el token del usuario)
   Cuota del proyecto: 10.000 unidades al día para TODOS los usuarios juntos.
   - search.list cuesta 100 (unas 100 búsquedas al día) -> solo se busca al pulsar Enter
     y los resultados se guardan en memoria durante la sesión.
   - videos.list (duraciones) cuesta 1.
   Solo se piden vídeos insertables (videoEmbeddable): los demás no se pueden reproducir en el
   reproductor oficial de la app.
   ========================================================================= */

var API_YOUTUBE = 'https://www.googleapis.com/youtube/v3';
var MAX_RESULTADOS = 20;
var MAX_CACHE = 30;
var cache = new Map(); // texto normalizado -> resultados

// "PT1H2M3S" -> "1:02:03", "PT4M5S" -> "04:05" (mismo formato que el resto de la app)
export function duracionIsoATexto(iso) {
    var m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso || '');
    if (!m || iso === 'P' || iso === 'PT') return '--:--';
    var horas = Number(m[1] || 0) * 24 + Number(m[2] || 0);
    var min = Number(m[3] || 0);
    var seg = Number(m[4] || 0);
    if (horas + min + seg === 0) return '--:--'; // directos: "P0D"
    var dos = function (n) { return (n < 10 ? '0' : '') + n; };
    if (horas > 0) return horas + ':' + dos(min) + ':' + dos(seg);
    return dos(min) + ':' + dos(seg);
}

// La API devuelve los títulos con entidades HTML ("Guns N&#39; Roses", "R&amp;B")
export function decodificarEntidades(texto) {
    return String(texto == null ? '' : texto)
        .replace(/&#(\d+);/g, function (_, n) { return String.fromCharCode(Number(n)); })
        .replace(/&#x([0-9a-f]+);/gi, function (_, n) { return String.fromCharCode(parseInt(n, 16)); })
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&');
}

function crearError(codigo, mensaje) {
    var err = new Error(mensaje);
    err.codigo = codigo;
    return err;
}

// Convierte una respuesta de error de la API en un error con código para la interfaz
function errorDeRespuesta(res) {
    return res.json().catch(function () { return null; }).then(function (datos) {
        var detalle = (datos && datos.error) || {};
        var razones = (detalle.errors || []).map(function (e) { return e.reason; });
        if (res.status === 401) return crearError('sesion_caducada', 'La sesión de Google caducó');
        if (razones.indexOf('quotaExceeded') !== -1 || razones.indexOf('dailyLimitExceeded') !== -1 || razones.indexOf('rateLimitExceeded') !== -1) {
            return crearError('cuota_agotada', 'Cuota diaria de YouTube agotada');
        }
        if (res.status === 403) return crearError('sin_permiso', detalle.message || 'Sin permiso para usar YouTube');
        return crearError('api', detalle.message || ('Error ' + res.status + ' de YouTube'));
    });
}

function pedirJson(url, token) {
    return fetch(url, { headers: { Authorization: 'Bearer ' + token } })
        .catch(function () { throw crearError('red', 'Sin conexión con YouTube'); })
        .then(function (res) {
            if (!res.ok) return errorDeRespuesta(res).then(function (err) { throw err; });
            return res.json();
        });
}

// Duraciones de varios vídeos en una sola petición (1 unidad). Si falla, la búsqueda sigue sin ellas.
function pedirDuraciones(ids, token) {
    if (ids.length === 0) return Promise.resolve({});
    var url = API_YOUTUBE + '/videos?part=contentDetails&id=' + ids.join(',');
    return pedirJson(url, token)
        .then(function (datos) {
            var mapa = {};
            (datos.items || []).forEach(function (v) {
                mapa[v.id] = duracionIsoATexto(v.contentDetails && v.contentDetails.duration);
            });
            return mapa;
        })
        .catch(function (err) {
            if (err.codigo === 'sesion_caducada') throw err;
            return {};
        });
}

export function normalizarTextoBusqueda(texto) {
    return String(texto || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

// Devuelve una Promise con [{ id, title, author, thumbnail, duration }]
export function buscarVideosYoutube(texto, token) {
    var clave = normalizarTextoBusqueda(texto);
    if (!clave) return Promise.resolve([]);
    if (cache.has(clave)) return Promise.resolve(cache.get(clave));

    var params = new URLSearchParams({
        part: 'snippet',
        type: 'video',
        videoEmbeddable: 'true',
        maxResults: String(MAX_RESULTADOS),
        q: String(texto).trim()
    });
    return pedirJson(API_YOUTUBE + '/search?' + params.toString(), token)
        .then(function (datos) {
            var resultados = (datos.items || [])
                .filter(function (it) { return it.id && it.id.videoId; })
                .map(function (it) {
                    var sn = it.snippet || {};
                    var miniaturas = sn.thumbnails || {};
                    var mini = miniaturas.medium || miniaturas.high || miniaturas['default'];
                    return {
                        id: it.id.videoId,
                        title: decodificarEntidades(sn.title) || ('YouTube Track (' + it.id.videoId + ')'),
                        author: decodificarEntidades(sn.channelTitle) || 'YouTube',
                        thumbnail: (mini && mini.url) || ('https://img.youtube.com/vi/' + it.id.videoId + '/mqdefault.jpg'),
                        duration: '--:--'
                    };
                });
            return pedirDuraciones(resultados.map(function (r) { return r.id; }), token)
                .then(function (duraciones) {
                    resultados.forEach(function (r) { if (duraciones[r.id]) r.duration = duraciones[r.id]; });
                    guardarEnCache(clave, resultados);
                    return resultados;
                });
        });
}

/* =========================================================================
   TUS LISTAS DE YOUTUBE (solo lectura, con el permiso youtube.readonly del inicio de sesión)
   Cada página de 50 cuesta 1 unidad (una búsqueda cuesta 100). Se leen como mucho MAX_PISTAS_LISTA.
   ========================================================================= */
var MAX_PISTAS_LISTA = 200;
var POR_PAGINA = 50;

function pistaDeVideo(v) {
    var sn = v.snippet || {};
    var miniaturas = sn.thumbnails || {};
    var mini = miniaturas.medium || miniaturas.high || miniaturas['default'];
    return {
        id: v.id,
        title: decodificarEntidades(sn.title) || ('YouTube Track (' + v.id + ')'),
        author: decodificarEntidades(sn.channelTitle) || 'YouTube',
        thumbnail: (mini && mini.url) || ('https://img.youtube.com/vi/' + v.id + '/mqdefault.jpg'),
        duration: duracionIsoATexto(v.contentDetails && v.contentDetails.duration)
    };
}

// Solo los vídeos que se pueden reproducir en el reproductor de la app
function insertable(v) {
    return !v.status || v.status.embeddable !== false;
}

// Pide páginas mientras haya y no se pase del máximo. pagina(token) -> Promise<{ items, nextPageToken }>
function leerPaginas(pagina) {
    var todos = [];
    function siguiente(pageToken) {
        return pagina(pageToken).then(function (datos) {
            todos = todos.concat(datos.items || []);
            if (datos.nextPageToken && todos.length < MAX_PISTAS_LISTA) return siguiente(datos.nextPageToken);
            return todos.slice(0, MAX_PISTAS_LISTA);
        });
    }
    return siguiente('');
}

// Tus "Me gusta" de YouTube: Promise<[{ id, title, author, thumbnail, duration }]>
export function obtenerMeGustaYoutube(token) {
    return leerPaginas(function (pageToken) {
        var params = new URLSearchParams({ part: 'snippet,contentDetails,status', myRating: 'like', maxResults: String(POR_PAGINA) });
        if (pageToken) params.set('pageToken', pageToken);
        return pedirJson(API_YOUTUBE + '/videos?' + params.toString(), token);
    }).then(function (videos) {
        return videos.filter(insertable).map(pistaDeVideo);
    });
}

// Tus playlists: Promise<[{ id, nombre, total, miniatura }]>
export function obtenerPlaylistsYoutube(token) {
    return leerPaginas(function (pageToken) {
        var params = new URLSearchParams({ part: 'snippet,contentDetails', mine: 'true', maxResults: String(POR_PAGINA) });
        if (pageToken) params.set('pageToken', pageToken);
        return pedirJson(API_YOUTUBE + '/playlists?' + params.toString(), token);
    }).then(function (listas) {
        return listas.map(function (l) {
            var sn = l.snippet || {};
            var mini = (sn.thumbnails || {}).medium || (sn.thumbnails || {})['default'];
            return {
                id: l.id,
                nombre: decodificarEntidades(sn.title) || 'Playlist',
                total: (l.contentDetails && l.contentDetails.itemCount) || 0,
                miniatura: (mini && mini.url) || ''
            };
        });
    });
}

// Canciones de una playlist (sin las borradas, privadas o no insertables)
export function obtenerPistasPlaylistYoutube(playlistId, token) {
    return leerPaginas(function (pageToken) {
        var params = new URLSearchParams({ part: 'contentDetails', playlistId: playlistId, maxResults: String(POR_PAGINA) });
        if (pageToken) params.set('pageToken', pageToken);
        return pedirJson(API_YOUTUBE + '/playlistItems?' + params.toString(), token);
    }).then(function (items) {
        var ids = items.map(function (it) { return it.contentDetails && it.contentDetails.videoId; })
            .filter(function (id) { return !!id; });
        // Datos completos en grupos de 50 (1 unidad cada uno), en el orden de la playlist
        var grupos = [];
        for (var i = 0; i < ids.length; i += POR_PAGINA) grupos.push(ids.slice(i, i + POR_PAGINA));
        return Promise.all(grupos.map(function (g) {
            return pedirJson(API_YOUTUBE + '/videos?part=snippet,contentDetails,status&id=' + g.join(','), token);
        })).then(function (respuestas) {
            var porId = {};
            respuestas.forEach(function (r) { (r.items || []).forEach(function (v) { porId[v.id] = v; }); });
            return ids.filter(function (id) { return porId[id] && insertable(porId[id]); })
                .map(function (id) { return pistaDeVideo(porId[id]); });
        });
    });
}

// Explorar: vídeos musicales de moda en el país (categoría 10 = Música). 1 unidad; se guarda en la sesión.
// Si YouTube no tiene esa lista para el país, se usan las de Estados Unidos.
export function obtenerTendenciasMusica(token, region) {
    region = /^[A-Z]{2}$/.test(region || '') ? region : 'US';
    var clave = 'tendencias:' + region;
    if (cache.has(clave)) return Promise.resolve(cache.get(clave));
    var params = new URLSearchParams({
        part: 'snippet,contentDetails,status',
        chart: 'mostPopular',
        videoCategoryId: '10',
        regionCode: region,
        maxResults: '24'
    });
    return pedirJson(API_YOUTUBE + '/videos?' + params.toString(), token)
        .then(function (datos) {
            var pistas = (datos.items || []).filter(insertable).map(pistaDeVideo);
            if (pistas.length === 0 && region !== 'US') return obtenerTendenciasMusica(token, 'US');
            guardarEnCache(clave, pistas);
            return pistas;
        })
        .catch(function (err) {
            if (err.codigo === 'api' && region !== 'US') return obtenerTendenciasMusica(token, 'US');
            throw err;
        });
}

// País del navegador ('es-DO' -> 'DO'); sin país, 'US'
export function regionDelNavegador() {
    var idiomas = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language || ''];
    for (var i = 0; i < idiomas.length; i++) {
        var m = /-([A-Za-z]{2})$/.exec(idiomas[i] || '');
        if (m) return m[1].toUpperCase();
    }
    return 'US';
}

function guardarEnCache(clave, resultados) {
    if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value); // la más antigua
    cache.set(clave, resultados);
}

// Solo para los tests
export function _vaciarCacheBusqueda() {
    cache.clear();
}
