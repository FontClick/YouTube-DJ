/* =========================================================================
   UTILIDADES: parser de enlaces de YouTube y formato de tiempo
   ========================================================================= */
export function extraerMultiplesIds(texto) {
    if (!texto) return [];
    var tokens = texto.split(/[\s,\n\r\t]+/);
    var ids = [];
    for (var i = 0; i < tokens.length; i++) {
        var token = tokens[i].trim();
        if (!token) continue;
        var id = extraerIdVideo(token);
        if (id && ids.indexOf(id) === -1) {
            ids.push(id);
        }
    }
    return ids;
}

/* =========================================================================
   UTILIDADES (PARSER DE YOUTUBE & FORMATO DE TIEMPO)
   ========================================================================= */
export function extraerIdVideo(urlStr) {
    if (!urlStr) return null;
    var idVideo = null;
    try {
        var url = new URL(urlStr);
        if (url.hostname.includes("youtu.be")) {
            idVideo = url.pathname.split("/")[1];
        } else if (url.hostname.includes("youtube.com")) {
            if (url.searchParams.get("v")) {
                idVideo = url.searchParams.get("v");
            } else {
                var partes = url.pathname.split("/").filter(Boolean);
                if (["shorts", "embed", "live"].includes(partes[0])) {
                    idVideo = partes[1];
                }
            }
        }
    } catch (e) {
        idVideo = urlStr;
    }

    if (!idVideo) return null;
    idVideo = idVideo.substring(0, 11);
    if (!/^[A-Za-z0-9_-]{11}$/.test(idVideo)) return null;
    return idVideo;
}

export function formatearSegundos(segundosTotales) {
    if (isNaN(segundosTotales) || segundosTotales < 0) return "00:00";
    var minutos = Math.floor(segundosTotales / 60);
    var segundos = Math.floor(segundosTotales % 60);
    return (minutos < 10 ? "0" : "") + minutos + ":" + (segundos < 10 ? "0" : "") + segundos;
}

// Escapa texto para insertarlo en HTML (títulos y autores vienen de un servicio externo)
export function escaparHtml(texto) {
    return String(texto == null ? '' : texto)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
