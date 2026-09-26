/* Google Identity Services falso: la "ventana de Google" responde cuando el test lo decide */
import { vi } from 'vitest';

export function instalarGoogleFalso(opciones) {
    var cfg = Object.assign({ conceder: true }, opciones);
    var cliente = {
        config: null,
        requestAccessToken: vi.fn(),
        // Simula que el usuario acepta en la ventana de Google
        aceptar: function (token, segundos) {
            cliente.config.callback({ access_token: token || 'token-1', expires_in: segundos || 3599 });
        },
        // Simula que el usuario cierra la ventana o que el navegador la bloquea
        fallar: function (tipo) {
            cliente.config.error_callback({ type: tipo || 'popup_closed' });
        },
    };
    var google = {
        accounts: {
            oauth2: {
                initTokenClient: vi.fn(function (config) { cliente.config = config; return cliente; }),
                hasGrantedAllScopes: vi.fn(function () { return cfg.conceder; }),
                revoke: vi.fn(function (token, cb) { if (cb) cb(); }),
            },
        },
    };
    window.google = google;
    return { google: google, cliente: cliente };
}

// Respuesta de fetch: respuestaJson(200, {...})
export function respuestaJson(status, cuerpo) {
    return Promise.resolve({
        ok: status >= 200 && status < 300,
        status: status,
        json: function () { return Promise.resolve(cuerpo); },
    });
}

// Respuesta de search.list con vídeos { id, titulo, canal }
export function respuestaBusqueda(videos) {
    return {
        items: videos.map(function (v) {
            return {
                id: { kind: 'youtube#video', videoId: v.id },
                snippet: {
                    title: v.titulo,
                    channelTitle: v.canal || 'Canal',
                    thumbnails: { medium: { url: 'https://i.ytimg.com/vi/' + v.id + '/mqdefault.jpg' } },
                },
            };
        }),
    };
}

export function respuestaDuraciones(mapa) {
    return { items: Object.keys(mapa).map(function (id) { return { id: id, contentDetails: { duration: mapa[id] } }; }) };
}

export function errorApi(status, razon, mensaje) {
    return respuestaJson(status, { error: { code: status, message: mensaje || razon, errors: [{ reason: razon }] } });
}
