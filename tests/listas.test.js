import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { store } from '../src/js/core/store.js';
import {
    ID_ME_GUSTA, alternarMeGusta, cargarListas, crearLista, esMeGusta, estaEnLista, listaPorId, borrarLista
} from '../src/js/core/listas.js';
import {
    abrirBiblioteca, cerrarBiblioteca, bibliotecaAbierta, bibliotecaAbrirLista, bibliotecaAgregar, bibliotecaCrearLista,
    bibliotecaMeGustaYoutube, bibliotecaPlaylistsYoutube, bibliotecaAbrirPlaylistYoutube, bibliotecaImportar,
    bibliotecaAlternarEnLista, alternarMeGustaDe, guardarPistaDe, bibliotecaGuardarCola, iniciarBiblioteca,
    ytmCambiarPestana, bibliotecaEn, bibliotecaReproducir, abrirListaDjflow
} from '../src/js/ui/biblioteca.js';
import { repartirCola } from '../src/js/core/cola.js';
import { ytmToggleLike, ytmAvanzarSiguienteEnCola, ytmAgregarPistasACola, ytmSelectQueueTrack } from '../src/js/ui/ytmusic.js';
import { _reiniciarSesionGoogle, cerrarSesionGoogleSilencioso } from '../src/js/youtube/googleAuth.js';
import { reiniciarStore, prepararDecks, pista, ID } from './apoyo/estado.js';
import { instalarGoogleFalso, respuestaJson, errorApi } from './apoyo/google.js';

const vaciarPromesas = async () => { for (let i = 0; i < 6; i++) await new Promise(r => setTimeout(r, 0)); };
const cuerpo = () => document.getElementById('panelBiblioteca').textContent;
const lateral = () => document.getElementById('ytmPestanaListas').textContent;
const ids = lista => lista.map(t => t.id);

function video(id, titulo, extra) {
    return Object.assign({
        id: id,
        snippet: { title: titulo, channelTitle: 'Canal', thumbnails: { medium: { url: 'https://i.ytimg.com/vi/' + id + '/mqdefault.jpg' } } },
        contentDetails: { duration: 'PT3M5S' },
        status: { embeddable: true },
    }, extra || {});
}

beforeEach(() => {
    reiniciarStore();
    cargarListas();
    cerrarBiblioteca();
});

describe('Listas de DJFlow (datos)', () => {
    it('Me gusta se marca y se desmarca, y se guarda en localStorage', () => {
        expect(alternarMeGusta(pista(ID.a))).toBe(true);
        expect(esMeGusta(ID.a)).toBe(true);
        store.listas.meGusta = [];
        cargarListas(); // como al recargar la página
        expect(esMeGusta(ID.a)).toBe(true);
        expect(alternarMeGusta(pista(ID.a))).toBe(false);
        expect(esMeGusta(ID.a)).toBe(false);
    });

    it('crear y borrar listas, sin canciones repetidas', () => {
        const l = crearLista('  Para bailar  ', [pista(ID.a), pista(ID.a), pista(ID.b)]);
        expect(l.nombre).toBe('Para bailar');
        expect(ids(listaPorId(l.id).pistas)).toEqual([ID.a, ID.b]);
        expect(crearLista('   ')).toBeNull();
        borrarLista(l.id);
        expect(listaPorId(l.id)).toBeNull();
    });

    it('datos guardados corruptos o con IDs inválidos: se descartan', () => {
        localStorage.setItem('djflow_listas_v1', JSON.stringify({ meGusta: [{ id: '<script>' }, pista(ID.c)], propias: 'x' }));
        cargarListas();
        expect(ids(store.listas.meGusta)).toEqual([ID.c]);
        expect(store.listas.propias).toEqual([]);
    });
});

describe('Panel Mis listas', () => {
    it('en Clásica / Hardware, una lista se añade entera al deck elegido', () => {
        store.currentStudioViewMode = 'classic';
        prepararDecks(null, null);
        const l = crearLista('Mi set', [pista(ID.a), pista(ID.b), pista(ID.c)]);
        abrirBiblioteca();
        bibliotecaAbrirLista(l.id);
        expect(cuerpo()).toContain('+ Todo al Deck A');
        expect(cuerpo()).toContain('+ Todo al Deck B');
        bibliotecaAgregar(-1, 'B', null);
        expect(ids(store.playlists.B)).toEqual([ID.a, ID.b, ID.c]);
        expect(store.playlists.A).toEqual([]);
        bibliotecaAgregar(0, 'A', null); // una sola canción al A
        expect(ids(store.playlists.A)).toEqual([ID.a]);
    });

    it('en YT Music se abre en la pestaña MIS LISTAS (no en la ventana) y la lista va a la cola', () => {
        store.currentStudioViewMode = 'ytmusic';
        prepararDecks(null, null);
        crearLista('Mi set', [pista(ID.a), pista(ID.b)]);
        abrirBiblioteca();
        expect(bibliotecaAbierta()).toBe(false);
        expect(document.getElementById('ytmPestanaCola').classList.contains('tw:hidden')).toBe(true);
        expect(document.getElementById('ytmTab_djflow').classList.contains('active')).toBe(true);
        bibliotecaAbrirLista(store.listas.propias[0].id);
        expect(lateral()).toContain('+ Todo a la cola');
        expect(lateral()).toContain('←'); // volver al inicio de la pestaña
        bibliotecaAgregar(-1, 'cola', null);
        expect(ids(store.ytmQueue)).toEqual([ID.a, ID.b]);
        ytmCambiarPestana('cola');
        expect(document.getElementById('ytmPestanaCola').classList.contains('tw:hidden')).toBe(false);
        expect(document.getElementById('ytmPestanaListas').classList.contains('tw:hidden')).toBe(true);
    });

    it('las pestañas MIS LISTAS y YOUTUBE muestran cada una lo suyo', () => {
        crearLista('Rock');
        ytmCambiarPestana('djflow');
        expect(lateral()).toContain('Música que me gusta');
        expect(lateral()).toContain('Rock');
        expect(lateral()).not.toContain('Mis playlists de YouTube');
        ytmCambiarPestana('youtube');
        expect(lateral()).toContain('Mis Me gusta de YouTube');
        expect(lateral()).toContain('Mis playlists de YouTube');
        expect(lateral()).not.toContain('Rock');
        ytmCambiarPestana('cola');
    });

    it('la ventana y la pestaña navegan cada una por su lado', () => {
        const l = crearLista('Rock', [pista(ID.a)]);
        ytmCambiarPestana('djflow');
        bibliotecaEn('lateral');
        bibliotecaAbrirLista(l.id);
        store.currentStudioViewMode = 'classic';
        abrirBiblioteca(); // ventana en su inicio
        expect(document.getElementById('panelBibliotecaTitulo').textContent).toBe('Mis listas');
        expect(lateral()).toContain('Rock'); // la pestaña sigue dentro de la lista
        alternarMeGusta(pista(ID.b));
        ytmCambiarPestana('cola');
    });

    it('YT Music: tocar una canción de una lista la reproduce SIN tocar la cola de A continuación', () => {
        store.currentStudioViewMode = 'ytmusic';
        const decks = prepararDecks(null, null);
        store.ytmQueue = [pista(ID.e), pista(ID.d)]; // la cola se queda como estaba
        repartirCola(null);
        const l = crearLista('Mi set', [pista(ID.a), pista(ID.b), pista(ID.c)]);
        abrirListaDjflow(l.id);
        bibliotecaReproducir(1);
        expect(ids(store.ytmQueue)).toEqual([ID.e, ID.d]);
        expect(store.ytmFuente.nombre).toBe('Mi set');
        expect(store.deckVideoId.A).toBe(ID.b);          // suena en el deck activo
        expect(decks.A._estado.estado).toBe(1);
        expect(store.deckVideoId.B).toBe(ID.c);          // y la siguiente DE LA LISTA preparada
        expect(document.getElementById('ytmSourceName').textContent).toContain('Mi set');
        expect(document.getElementById('ytmBottomTitle').textContent).toBe(pista(ID.b).title);
        // En A continuación no queda nada marcado (suena la lista)
        expect(document.querySelector('#ytmQueueList .ytm-queue-item.is-active')).toBeNull();
        // La que suena queda marcada en la lista abierta
        const marcada = [...document.querySelectorAll('#ytmPestanaListas li')].find(li => li.className.includes('tw:bg-white/10'));
        expect(marcada.textContent).toContain(pista(ID.b).title);
        ytmCambiarPestana('cola');
    });

    it('YT Music: con la lista sonando, siguiente / anterior van por la lista y tocar la cola vuelve a ella', () => {
        vi.useFakeTimers();
        store.currentStudioViewMode = 'ytmusic';
        prepararDecks(null, null);
        store.ytmQueue = [pista(ID.e), pista(ID.d)];
        store.ytmCurrentLinearIndex = 1;
        repartirCola(null);
        const l = crearLista('Mi set', [pista(ID.a), pista(ID.b), pista(ID.c)]);
        abrirListaDjflow(l.id);
        bibliotecaReproducir(0);
        ytmAvanzarSiguienteEnCola(true);       // "Siguiente"
        vi.advanceTimersByTime(1500);
        expect(store.ytmFuente.indice).toBe(1);
        expect(store.deckVideoId.B).toBe(ID.b);
        expect(store.ytmCurrentLinearIndex).toBe(1); // la posición en la cola no se movió
        // Añadir a la cola mientras suena la lista: espera en la cola sin tocar los decks
        ytmAgregarPistasACola([{ id: ID.c, title: 'Nueva' }]);
        expect(ids(store.ytmQueue)).toEqual([ID.e, ID.d, ID.c]);
        expect(store.deckVideoId.B).toBe(ID.b);
        // Tocar una canción de A continuación: la cola vuelve a sonar
        ytmSelectQueueTrack(0);
        vi.advanceTimersByTime(1500);
        expect(store.ytmFuente).toBeNull();
        expect(store.ytmCurrentLinearIndex).toBe(0);
        expect(store.deckVideoId.A).toBe(ID.e);
        vi.useRealTimers();
        ytmCambiarPestana('cola');
    });

    it('YT Music: si ya sonaba algo, entra mezclando y la lista sigue una por una', () => {
        vi.useFakeTimers();
        store.currentStudioViewMode = 'ytmusic';
        prepararDecks(ID.e, null); // sonando otra canción en el A
        store.ytmQueue = [pista(ID.e)];
        const l = crearLista('Mi set', [pista(ID.a), pista(ID.b)]);
        abrirListaDjflow(l.id);
        bibliotecaReproducir(0);
        expect(store.deckVideoId.B).toBe(ID.a); // entra por el otro deck
        vi.advanceTimersByTime(1500);           // termina la mezcla
        expect(store.ytmCurrentLinearIndex).toBe(0);
        vi.useRealTimers();
        ytmCambiarPestana('cola');
    });

    it('Clásica: ▶ Reproducir reparte la lista, suena el Deck A y el B queda preparado', () => {
        store.currentStudioViewMode = 'classic';
        const decks = prepararDecks(null, null);
        const l = crearLista('Mi set', [pista(ID.a), pista(ID.b), pista(ID.c)]);
        abrirBiblioteca();
        bibliotecaAbrirLista(l.id);
        expect(cuerpo()).toContain('▶ Reproducir');
        bibliotecaReproducir(0);
        expect(ids(store.playlists.A)).toEqual([ID.a, ID.c]);
        expect(ids(store.playlists.B)).toEqual([ID.b]);
        expect(store.deckVideoId).toEqual({ A: ID.a, B: ID.b });
        expect(decks.A._estado.estado).toBe(1);
        expect(decks.B._estado.estado).not.toBe(1);
        expect(bibliotecaAbierta()).toBe(false); // la ventana se cierra para ver los decks
    });

    it('crear una lista desde el panel', () => {
        abrirBiblioteca('nueva');
        document.getElementById('bibliotecaNombreNueva').value = 'Clásicos';
        bibliotecaCrearLista();
        expect(store.listas.propias.map(l => l.nombre)).toEqual(['Clásicos']);
        expect(document.getElementById('panelBibliotecaTitulo').textContent).toContain('Clásicos');
    });

    it('♡ en la cola de un deck marca Me gusta y se ve el corazón lleno', () => {
        store.ytmQueue = [pista(ID.a), pista(ID.b)];
        repartirCola(null);
        alternarMeGustaDe('A', 0, null);
        expect(esMeGusta(ID.a)).toBe(true);
        expect(document.getElementById('playlistItemsA').textContent).toContain('♥');
        expect(document.getElementById('ytmListasLaterales').textContent).toContain('1 canción');
    });

    it('guardar una canción de la cola en una lista (≡+)', () => {
        const l = crearLista('Para después');
        store.ytmQueue = [pista(ID.a), pista(ID.b)];
        guardarPistaDe('ytm', 1, null);
        expect(bibliotecaAbierta()).toBe(true);
        expect(cuerpo()).toContain('Para después');
        bibliotecaAlternarEnLista(l.id);
        expect(estaEnLista(l.id, ID.b)).toBe(true);
        bibliotecaAlternarEnLista(ID_ME_GUSTA);
        expect(esMeGusta(ID.b)).toBe(true);
    });

    it('el 👍 de YT Music guarda la canción que suena en Me gusta', () => {
        store.ytmQueue = [pista(ID.a), pista(ID.b)];
        store.ytmCurrentLinearIndex = 1;
        ytmToggleLike(true);
        expect(esMeGusta(ID.b)).toBe(true);
        expect(document.getElementById('ytmBtnLike').classList.contains('is-active')).toBe(true);
        ytmToggleLike(false); // 👎 la quita
        expect(esMeGusta(ID.b)).toBe(false);
    });

    it('"Guardar" guarda la cola como lista nueva', () => {
        store.ytmQueue = [pista(ID.a), pista(ID.b)];
        bibliotecaGuardarCola();
        expect(store.listas.propias).toHaveLength(1);
        expect(ids(store.listas.propias[0].pistas)).toEqual([ID.a, ID.b]);
    });

    it('la barra lateral de YT Music muestra Me gusta y las listas propias', () => {
        crearLista('Rock');
        iniciarBiblioteca();
        const lateral = document.getElementById('ytmListasLaterales').textContent;
        expect(lateral).toContain('Música que me gusta');
        expect(lateral).toContain('Rock');
        expect(lateral).toContain('Me gusta de YouTube');
    });
});

describe('Listas de YouTube (solo lectura)', () => {
    let cliente;
    beforeEach(() => {
        _reiniciarSesionGoogle();
        cliente = instalarGoogleFalso().cliente;
    });
    afterEach(() => {
        cerrarSesionGoogleSilencioso();
        delete window.google;
    });

    it('Mis Me gusta de YouTube: pide sesión, lee varias páginas y omite los no insertables', async () => {
        globalThis.fetch = vi.fn((url) => {
            if (url.includes('/userinfo')) return respuestaJson(200, { name: 'Hall' });
            if (url.includes('myRating=like') && !url.includes('pageToken')) {
                return respuestaJson(200, { items: [video(ID.a, 'Uno'), video(ID.b, 'Dos', { status: { embeddable: false } })], nextPageToken: 'p2' });
            }
            if (url.includes('pageToken=p2')) return respuestaJson(200, { items: [video(ID.c, 'Tres &amp; más')] });
            return Promise.reject(new Error('inesperado: ' + url));
        });
        store.currentStudioViewMode = 'hardware';
        abrirBiblioteca();
        bibliotecaMeGustaYoutube();
        expect(cliente.requestAccessToken).toHaveBeenCalledTimes(1);
        cliente.aceptar('tok-1');
        await vaciarPromesas();
        expect(cuerpo()).toContain('Uno');
        expect(cuerpo()).toContain('Tres & más');
        expect(cuerpo()).not.toContain('Dos');
        expect(cuerpo()).toContain('+ Todo al Deck A');
        // Guardar en DJFlow
        bibliotecaImportar();
        expect(store.listas.propias[0].nombre).toBe('Me gusta de YouTube');
        expect(ids(store.listas.propias[0].pistas)).toEqual([ID.a, ID.c]);
    });

    it('Mis playlists y las canciones de una (sin las borradas)', async () => {
        globalThis.fetch = vi.fn((url) => {
            if (url.includes('/userinfo')) return respuestaJson(200, { name: 'Hall' });
            if (url.includes('/playlists?')) {
                return respuestaJson(200, { items: [{ id: 'PL1', snippet: { title: 'Fiesta', thumbnails: {} }, contentDetails: { itemCount: 3 } }] });
            }
            if (url.includes('/playlistItems?')) {
                return respuestaJson(200, { items: [ID.b, ID.d, ID.a].map(id => ({ contentDetails: { videoId: id } })) });
            }
            if (url.includes('/videos?')) return respuestaJson(200, { items: [video(ID.a, 'Uno'), video(ID.b, 'Dos')] }); // ID.d: borrado
            return Promise.reject(new Error('inesperado: ' + url));
        });
        store.currentStudioViewMode = 'classic';
        prepararDecks(null, null);
        abrirBiblioteca();
        bibliotecaPlaylistsYoutube();
        cliente.aceptar('tok-1');
        await vaciarPromesas();
        expect(cuerpo()).toContain('Fiesta');
        bibliotecaAbrirPlaylistYoutube(0);
        await vaciarPromesas();
        bibliotecaAgregar(-1, 'A', null);
        expect(ids(store.playlists.A)).toEqual([ID.b, ID.a]); // en el orden de la playlist
    });

    it('si la sesión caducó, lo dice y ofrece reintentar', async () => {
        globalThis.fetch = vi.fn((url) => {
            if (url.includes('/userinfo')) return respuestaJson(200, { name: 'Hall' });
            return errorApi(401, 'authError');
        });
        abrirBiblioteca();
        bibliotecaMeGustaYoutube();
        cliente.aceptar('tok-1');
        await vaciarPromesas();
        expect(cuerpo()).toContain('caducó');
        expect(cuerpo()).toContain('Reintentar');
    });
});
