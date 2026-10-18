import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { store } from '../src/js/core/store.js';
import { ytmBuscarOAgregar, ytmAgregarTracks } from '../src/js/ui/ytmusic.js';
import { agregarTrackOLista } from '../src/js/ui/playlist.js';
import { busquedaAbierta, busquedaEnCentro, cerrarBusqueda, agregarResultadoBusqueda, reintentarBusqueda, buscarDesdeDecks,
    reproducirResultadoBusqueda, ytmMiniCerrar, ytmMiniAlCentro, explorarTendencias } from '../src/js/ui/busqueda.js';
import { _reiniciarSesionGoogle, cerrarSesionGoogleSilencioso } from '../src/js/youtube/googleAuth.js';
import { _vaciarCacheBusqueda } from '../src/js/youtube/busquedaYoutube.js';
import { reiniciarStore, prepararDecks, ID } from './apoyo/estado.js';
import { instalarGoogleFalso, respuestaJson, respuestaBusqueda, respuestaDuraciones, errorApi } from './apoyo/google.js';

const vaciarPromesas = async () => { for (let i = 0; i < 5; i++) await new Promise(r => setTimeout(r, 0)); };
// En YT Music los resultados van al centro (tarjetas); en Clásica / Hardware, a la ventana (filas)
const lista = () => document.getElementById(busquedaEnCentro() ? 'ytmResultadosLista' : 'panelBusquedaLista');
const resultadosVistos = () => lista().querySelectorAll('li, [data-resultado]');
const clase = c => document.body.classList.contains(c);
let cliente;

function simularApi() {
    globalThis.fetch = vi.fn((url) => {
        if (url.includes('/userinfo')) return respuestaJson(200, { name: 'Hall', email: 'hall@example.com', picture: '' });
        if (url.includes('/search?')) {
            return respuestaJson(200, respuestaBusqueda([
                { id: ID.a, titulo: 'Tema Uno', canal: 'Canal Uno' },
                { id: ID.b, titulo: 'Tema <b>Dos</b>', canal: 'Canal Dos' },
            ]));
        }
        if (url.includes('/videos?')) return respuestaJson(200, respuestaDuraciones({ [ID.a]: 'PT3M', [ID.b]: 'PT4M10S' }));
        return Promise.reject(new Error('inesperado: ' + url));
    });
}

// Busca `texto` desde el buscador de YT Music y acepta la ventana de Google si se abre
async function buscarEnYtm(texto) {
    document.getElementById('ytmGlobalSearchInput').value = texto;
    ytmBuscarOAgregar();
    if (cliente.requestAccessToken.mock.calls.length > 0 && !cliente._aceptado) {
        cliente.aceptar('tok-1');
        cliente._aceptado = true;
    }
    await vaciarPromesas();
}

beforeEach(() => {
    reiniciarStore();
    _reiniciarSesionGoogle();
    _vaciarCacheBusqueda();
    cerrarBusqueda();
    cliente = instalarGoogleFalso().cliente;
    simularApi();
});
afterEach(() => {
    cerrarSesionGoogleSilencioso();
    delete window.google;
});

describe('Buscar en YouTube desde la app', () => {
    it('escribir texto (no un enlace) en YT Music abre la ventana de Google y muestra resultados', async () => {
        store.currentStudioViewMode = 'ytmusic';
        await buscarEnYtm('daft punk');
        expect(busquedaEnCentro()).toBe(true);   // en el centro, no en la ventana
        expect(busquedaAbierta()).toBe(false);
        expect(cliente.requestAccessToken).toHaveBeenCalledTimes(1);
        expect(resultadosVistos()).toHaveLength(2);
        expect(lista().textContent).toContain('Tema Uno');
        expect(lista().textContent).toContain('03:00');
        expect(lista().textContent).toContain('+ Cola');
        expect(lista().textContent).not.toContain('+ A');
        expect(document.getElementById('ytmResultadosTitulo').textContent).toContain('daft punk');
    });

    it('los títulos se escapan (no se inyecta HTML de YouTube)', async () => {
        store.currentStudioViewMode = 'ytmusic';
        await buscarEnYtm('x');
        expect(lista().querySelector('b')).toBeNull();
        expect(lista().textContent).toContain('Tema <b>Dos</b>');
    });

    it('"+ Cola" añade la pista con su título real sin consultar noembed', async () => {
        store.currentStudioViewMode = 'ytmusic';
        prepararDecks(null, null);
        await buscarEnYtm('daft punk');
        const llamadas = fetch.mock.calls.length;
        agregarResultadoBusqueda(1, 'cola', null);
        expect(store.ytmQueue).toHaveLength(1);
        expect(store.ytmQueue[0]).toMatchObject({ id: ID.b, title: 'Tema <b>Dos</b>', author: 'Canal Dos', duration: '04:10' });
        expect(fetch.mock.calls.length).toBe(llamadas);
        expect(store.deckVideoId.A).toBe(ID.b); // queda cargada, como al pegar un enlace
    });

    it('en la vista Clásica, el campo del deck también busca y ofrece + A / + B', async () => {
        store.currentStudioViewMode = 'classic';
        prepararDecks(null, null);
        document.getElementById('urlInputA').value = 'techno';
        agregarTrackOLista('A');
        cliente.aceptar('tok-1');
        await vaciarPromesas();
        expect(lista().textContent).toContain('+ A');
        expect(lista().textContent).toContain('+ B');
        agregarResultadoBusqueda(0, 'B', null);
        expect(store.playlists.B[0]).toMatchObject({ id: ID.a, title: 'Tema Uno' });
        expect(store.playlists.A).toEqual([]);
        expect(store.ytmQueue.map(t => t.id)).toEqual([ID.a]); // también en la lista de YT Music
    });

    it('el buscador de las vistas Clásica / Hardware busca y deja elegir el deck', async () => {
        store.currentStudioViewMode = 'hardware';
        prepararDecks(null, null);
        document.getElementById('busquedaDecksInput').value = 'techno';
        buscarDesdeDecks();
        cliente.aceptar('tok-1');
        await vaciarPromesas();
        expect(lista().textContent).toContain('+ A');
        agregarResultadoBusqueda(0, 'A', null);
        expect(store.playlists.A[0]).toMatchObject({ id: ID.a, title: 'Tema Uno' });
    });

    it('en ese buscador, los enlaces se añaden sin buscar', () => {
        store.currentStudioViewMode = 'classic';
        prepararDecks(null, null);
        document.getElementById('busquedaDecksInput').value = `https://youtu.be/${ID.c}`;
        buscarDesdeDecks();
        expect(store.playlists.A.map(t => t.id)).toEqual([ID.c]);
        expect(cliente.requestAccessToken).not.toHaveBeenCalled();
        expect(document.getElementById('busquedaDecksInput').value).toBe('');
    });

    it('pegar enlaces sigue funcionando igual y no pide iniciar sesión', () => {
        store.currentStudioViewMode = 'ytmusic';
        prepararDecks(null, null);
        document.getElementById('ytmTrackUrlInput').value = `https://youtu.be/${ID.c}`;
        ytmAgregarTracks();
        expect(store.ytmQueue.map(t => t.id)).toEqual([ID.c]);
        expect(cliente.requestAccessToken).not.toHaveBeenCalled();
        expect(busquedaAbierta()).toBe(false);
    });

    it('con la sesión iniciada, buscar otra vez no vuelve a abrir la ventana de Google', async () => {
        store.currentStudioViewMode = 'ytmusic';
        await buscarEnYtm('uno');
        await buscarEnYtm('dos');
        expect(cliente.requestAccessToken).toHaveBeenCalledTimes(1);
    });

    it('cuota agotada: lo explica en el panel', async () => {
        store.currentStudioViewMode = 'ytmusic';
        globalThis.fetch = vi.fn((url) => url.includes('/userinfo')
            ? respuestaJson(200, { name: 'Hall' })
            : errorApi(403, 'quotaExceeded'));
        await buscarEnYtm('x');
        expect(lista().textContent).toContain('Se acabaron las búsquedas de hoy');
    });

    it('sesión caducada (401): ofrece volver a entrar y reintenta la búsqueda', async () => {
        store.currentStudioViewMode = 'ytmusic';
        globalThis.fetch = vi.fn((url) => url.includes('/userinfo')
            ? respuestaJson(200, { name: 'Hall', email: 'hall@example.com' })
            : errorApi(401, 'authError'));
        await buscarEnYtm('x');
        expect(lista().textContent).toContain('Tu sesión de Google caducó');

        simularApi();
        reintentarBusqueda(); // el botón "Iniciar sesión y buscar"
        expect(cliente.requestAccessToken).toHaveBeenCalledTimes(2);
        cliente.aceptar('tok-2');
        await vaciarPromesas();
        expect(resultadosVistos()).toHaveLength(2);
    });

    it('si el usuario cierra la ventana de Google, el panel ofrece intentarlo de nuevo', async () => {
        store.currentStudioViewMode = 'ytmusic';
        document.getElementById('ytmGlobalSearchInput').value = 'x';
        ytmBuscarOAgregar();
        cliente.fallar('popup_closed');
        await vaciarPromesas();
        expect(lista().textContent).toContain('Iniciar sesión con Google');
        expect(fetch).not.toHaveBeenCalled();
    });

    it('Escape cierra el panel', async () => {
        store.currentStudioViewMode = 'ytmusic';
        await buscarEnYtm('x');
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        expect(busquedaEnCentro()).toBe(false);
    });
});

describe('YT Music: resultados en el centro y vídeo flotante', () => {
    it('sin nada sonando, el vídeo simplemente se quita (no hay ventanita)', async () => {
        store.currentStudioViewMode = 'ytmusic';
        prepararDecks(null, null);
        await buscarEnYtm('x');
        expect(clase('ytm-busqueda-activa')).toBe(true);
        expect(clase('ytm-mini-visible')).toBe(false);
    });

    it('con una canción sonando, pasa a la ventanita; ✕ la pausa y cierra la ventanita', async () => {
        store.currentStudioViewMode = 'ytmusic';
        const decks = prepararDecks(ID.c, null); // sonando
        await buscarEnYtm('x');
        expect(clase('ytm-mini-visible')).toBe(true);
        expect(decks.A._estado.estado).toBe(1); // sigue sonando: el vídeo no se recarga
        ytmMiniCerrar();
        expect(decks.A._estado.estado).toBe(2);
        expect(clase('ytm-mini-visible')).toBe(false);
        expect(busquedaEnCentro()).toBe(true); // los resultados siguen a la vista
    });

    it('⤢ devuelve el vídeo al centro y cierra los resultados', async () => {
        store.currentStudioViewMode = 'ytmusic';
        prepararDecks(ID.c, null);
        await buscarEnYtm('x');
        ytmMiniAlCentro();
        expect(busquedaEnCentro()).toBe(false);
        expect(clase('ytm-mini-visible')).toBe(false);
    });

    it('tocar una tarjeta la reproduce ya y se ve en la ventanita', async () => {
        store.currentStudioViewMode = 'ytmusic';
        const decks = prepararDecks(null, null);
        await buscarEnYtm('x');
        reproducirResultadoBusqueda(1);
        expect(store.ytmQueue.map(t => t.id)).toEqual([ID.b]);
        expect(store.deckVideoId.A).toBe(ID.b);
        expect(decks.A._estado.estado).toBe(1);
        expect(clase('ytm-mini-visible')).toBe(true);
    });

    it('Explorar muestra la música de moda (1 unidad) y reintenta con EE. UU. si el país no la tiene', async () => {
        store.currentStudioViewMode = 'ytmusic';
        const pedidas = [];
        globalThis.fetch = vi.fn((url) => {
            if (url.includes('/userinfo')) return respuestaJson(200, { name: 'Hall' });
            if (url.includes('chart=mostPopular')) {
                pedidas.push(url);
                if (!url.includes('regionCode=US')) return errorApi(400, 'invalidValue');
                return respuestaJson(200, { items: [{ id: ID.a, snippet: { title: 'Éxito', channelTitle: 'Artista', thumbnails: {} }, contentDetails: { duration: 'PT3M' }, status: { embeddable: true } }] });
            }
            return Promise.reject(new Error('inesperado: ' + url));
        });
        Object.defineProperty(navigator, 'languages', { value: ['es-DO'], configurable: true });
        explorarTendencias();
        cliente.aceptar('tok-1');
        await vaciarPromesas();
        expect(pedidas[0]).toContain('regionCode=DO');
        expect(pedidas[0]).toContain('videoCategoryId=10');
        expect(pedidas[1]).toContain('regionCode=US');
        expect(busquedaEnCentro()).toBe(true);
        expect(document.getElementById('ytmResultadosTitulo').textContent).toContain('Explorar');
        expect(lista().textContent).toContain('Éxito');
        expect(document.getElementById('ytmNavExplorar').classList.contains('active')).toBe(true);
        cerrarBusqueda(); // lo que hace Inicio: vuelve al reproductor
        expect(busquedaEnCentro()).toBe(false);
        expect(document.getElementById('ytmNavInicio').classList.contains('active')).toBe(true);
    });

    it('en Clásica sigue usándose la ventana', async () => {
        store.currentStudioViewMode = 'classic';
        prepararDecks(null, null);
        document.getElementById('busquedaDecksInput').value = 'techno';
        buscarDesdeDecks();
        cliente.aceptar('tok-1');
        await vaciarPromesas();
        expect(busquedaAbierta()).toBe(true);
        expect(busquedaEnCentro()).toBe(false);
    });
});

describe('Botón de sesión en las cabeceras', () => {
    it('muestra "Iniciar sesión" y, tras entrar, el avatar con el nombre', async () => {
        const botones = () => [...document.querySelectorAll('.js-sesion-google button')];
        expect(botones()).toHaveLength(2); // cabecera Clásica/Hardware y cabecera de YT Music
        expect(botones()[0].textContent).toContain('Iniciar sesión');

        store.currentStudioViewMode = 'ytmusic';
        await buscarEnYtm('x');
        expect(botones()[1].textContent).not.toContain('Iniciar sesión');
        expect(botones()[1].title).toContain('Hall');
    });
});
