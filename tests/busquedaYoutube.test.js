import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
    duracionIsoATexto, decodificarEntidades, buscarVideosYoutube, _vaciarCacheBusqueda
} from '../src/js/youtube/busquedaYoutube.js';
import { respuestaJson, respuestaBusqueda, respuestaDuraciones, errorApi } from './apoyo/google.js';
import { ID } from './apoyo/estado.js';

beforeEach(() => {
    _vaciarCacheBusqueda();
});

describe('duracionIsoATexto', () => {
    it.each([
        ['PT4M5S', '04:05'],
        ['PT3M', '03:00'],
        ['PT45S', '00:45'],
        ['PT1H2M3S', '1:02:03'],
        ['PT10H', '10:00:00'],
        ['P1DT1H', '25:00:00'],
        ['P0D', '--:--'],     // directos
        ['', '--:--'],
        [undefined, '--:--'],
        ['basura', '--:--'],
    ])('%s -> %s', (entrada, esperado) => {
        expect(duracionIsoATexto(entrada)).toBe(esperado);
    });
});

describe('decodificarEntidades', () => {
    it('convierte las entidades HTML que devuelve la API', () => {
        expect(decodificarEntidades('Guns N&#39; Roses - R&amp;B &quot;Live&quot; &lt;3')).toBe('Guns N\' Roses - R&B "Live" <3');
        expect(decodificarEntidades('&#x41;&#66;')).toBe('AB');
        expect(decodificarEntidades(null)).toBe('');
    });

    it('no decodifica dos veces (&amp;lt; se queda en &lt; literal)', () => {
        expect(decodificarEntidades('&amp;lt;')).toBe('&lt;');
    });
});

describe('buscarVideosYoutube', () => {
    function simularApi() {
        globalThis.fetch = vi.fn((url) => {
            if (url.includes('/search?')) {
                return respuestaJson(200, respuestaBusqueda([
                    { id: ID.a, titulo: 'Daft Punk - One More Time', canal: 'Daft Punk' },
                    { id: ID.b, titulo: 'Rock &amp; Roll', canal: 'Led Zeppelin' },
                ]));
            }
            return respuestaJson(200, respuestaDuraciones({ [ID.a]: 'PT5M20S', [ID.b]: 'PT3M41S' }));
        });
    }

    it('pide solo vídeos insertables, con el token del usuario y sin clave de API', async () => {
        simularApi();
        await buscarVideosYoutube('daft punk', 'tok-123');
        const [url, opciones] = fetch.mock.calls[0];
        const params = new URL(url).searchParams;
        expect(url).toMatch(/^https:\/\/www\.googleapis\.com\/youtube\/v3\/search\?/);
        expect(params.get('q')).toBe('daft punk');
        expect(params.get('type')).toBe('video');
        expect(params.get('videoEmbeddable')).toBe('true');
        expect(params.has('key')).toBe(false);
        expect(opciones.headers.Authorization).toBe('Bearer tok-123');
    });

    it('devuelve pistas listas para la cola, con título limpio y duración', async () => {
        simularApi();
        const r = await buscarVideosYoutube('daft punk', 't');
        expect(r).toEqual([
            { id: ID.a, title: 'Daft Punk - One More Time', author: 'Daft Punk', thumbnail: `https://i.ytimg.com/vi/${ID.a}/mqdefault.jpg`, duration: '05:20' },
            { id: ID.b, title: 'Rock & Roll', author: 'Led Zeppelin', thumbnail: `https://i.ytimg.com/vi/${ID.b}/mqdefault.jpg`, duration: '03:41' },
        ]);
        expect(fetch.mock.calls[1][0]).toContain(`/videos?part=contentDetails&id=${ID.a},${ID.b}`);
    });

    it('repetir la misma búsqueda no gasta cuota (se guarda en memoria)', async () => {
        simularApi();
        await buscarVideosYoutube('Daft Punk', 't');
        const llamadas = fetch.mock.calls.length;
        const r = await buscarVideosYoutube('  daft   PUNK ', 't');
        expect(fetch.mock.calls.length).toBe(llamadas);
        expect(r).toHaveLength(2);
    });

    it('si fallan las duraciones, la búsqueda sigue funcionando', async () => {
        globalThis.fetch = vi.fn((url) => url.includes('/search?')
            ? respuestaJson(200, respuestaBusqueda([{ id: ID.a, titulo: 'X' }]))
            : errorApi(500, 'backendError'));
        const r = await buscarVideosYoutube('x', 't');
        expect(r[0].duration).toBe('--:--');
    });

    it('texto vacío: no llama a la API', async () => {
        globalThis.fetch = vi.fn();
        expect(await buscarVideosYoutube('   ', 't')).toEqual([]);
        expect(fetch).not.toHaveBeenCalled();
    });

    it.each([
        [() => errorApi(401, 'authError'), 'sesion_caducada'],
        [() => errorApi(403, 'quotaExceeded'), 'cuota_agotada'],
        [() => errorApi(403, 'insufficientPermissions', 'Request had insufficient authentication scopes.'), 'sin_permiso'],
        [() => errorApi(400, 'invalidParameter'), 'api'],
        [() => Promise.reject(new TypeError('Failed to fetch')), 'red'],
    ])('traduce los errores de la API a un código (%#)', async (respuesta, codigo) => {
        globalThis.fetch = vi.fn(respuesta);
        await expect(buscarVideosYoutube('x', 't')).rejects.toMatchObject({ codigo });
    });

    it('un error no se guarda en memoria: la siguiente búsqueda vuelve a intentarlo', async () => {
        globalThis.fetch = vi.fn(() => errorApi(403, 'quotaExceeded'));
        await expect(buscarVideosYoutube('x', 't')).rejects.toBeTruthy();
        simularApi();
        await expect(buscarVideosYoutube('x', 't')).resolves.toHaveLength(2);
    });
});
