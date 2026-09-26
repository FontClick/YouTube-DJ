import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { store } from '../src/js/core/store.js';
import { ytmBuscarOAgregar, ytmAgregarTracks } from '../src/js/ui/ytmusic.js';
import { agregarTrackOLista } from '../src/js/ui/playlist.js';
import { busquedaAbierta, cerrarBusqueda, agregarResultadoBusqueda, reintentarBusqueda } from '../src/js/ui/busqueda.js';
import { _reiniciarSesionGoogle, cerrarSesionGoogleSilencioso } from '../src/js/youtube/googleAuth.js';
import { _vaciarCacheBusqueda } from '../src/js/youtube/busquedaYoutube.js';
import { reiniciarStore, prepararDecks, ID } from './apoyo/estado.js';
import { instalarGoogleFalso, respuestaJson, respuestaBusqueda, respuestaDuraciones, errorApi } from './apoyo/google.js';

const vaciarPromesas = async () => { for (let i = 0; i < 5; i++) await new Promise(r => setTimeout(r, 0)); };
const lista = () => document.getElementById('panelBusquedaLista');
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
        expect(busquedaAbierta()).toBe(true);
        expect(cliente.requestAccessToken).toHaveBeenCalledTimes(1);
        expect(lista().querySelectorAll('li')).toHaveLength(2);
        expect(lista().textContent).toContain('Tema Uno');
        expect(lista().textContent).toContain('03:00');
        expect(lista().textContent).toContain('+ Cola');
        expect(lista().textContent).not.toContain('+ A');
        expect(document.getElementById('panelBusquedaInput').value).toBe('daft punk');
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
        expect(lista().querySelectorAll('li')).toHaveLength(2);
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
        expect(busquedaAbierta()).toBe(false);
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
