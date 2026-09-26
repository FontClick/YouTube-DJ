import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { store } from '../src/js/core/store.js';
import {
    ytmAgregarTracks, ytmAvanzarSiguienteEnCola, ytmQuitarQueueItem, ytmEliminarQueueItem,
    renderizarYtmQueue, ytmTogglePlayActiveDeck, ytmLimpiarCola
} from '../src/js/ui/ytmusic.js';
import { iniciarReordenarColas } from '../src/js/ui/reordenar.js';
import { onPlayerStateChange } from '../src/js/youtube/youtubeApi.js';
import { reiniciarStore, prepararDecks, pista, ID } from './apoyo/estado.js';

const ids = () => store.ytmQueue.map(t => t.id);
const actual = () => store.ytmQueue[store.ytmCurrentLinearIndex].id;
const terminarMezcla = () => vi.advanceTimersByTime(1500);
const vaciarPromesas = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
function colaCon(...lista) {
    store.ytmQueue = lista.map(id => pista(id));
    store.ytmCurrentLinearIndex = 0;
}

beforeEach(() => {
    reiniciarStore();
    store.currentStudioViewMode = 'ytmusic';
    vi.useFakeTimers();
});
afterEach(() => { vi.useRealTimers(); });

describe('Añadir canciones', () => {
    it('llena la cola propia de YT Music sin tocar las colas de los decks', () => {
        prepararDecks(null, null);
        document.getElementById('ytmTrackUrlInput').value = `${ID.a}, https://youtu.be/${ID.b}, ${ID.c}`;
        ytmAgregarTracks();
        expect(ids()).toEqual([ID.a, ID.b, ID.c]);
        expect(store.playlists.A).toEqual([]);
        expect(store.playlists.B).toEqual([]);
        expect(store.deckVideoId.A).toBe(ID.a); // la primera queda cargada en el deck que suena
        expect(store.deckVideoId.B).toBe(ID.b); // y la siguiente precargada en el otro
        expect(store.playerA._estado.estado).not.toBe(1); // sin arrancar sola
    });
});

describe('Mezclar / siguiente canción', () => {
    it('modo lineal: 1 → 2 → 3 → vuelve a la 1', () => {
        prepararDecks(ID.a, null);
        colaCon(ID.a, ID.b, ID.c);
        const recorrido = [];
        for (let i = 0; i < 3; i++) {
            ytmAvanzarSiguienteEnCola(true);
            terminarMezcla();
            recorrido.push(actual());
        }
        expect(recorrido).toEqual([ID.b, ID.c, ID.a]);
    });

    it('pulsar Mezclar muchas veces seguidas no duplica canciones (error original)', () => {
        prepararDecks(ID.a, null);
        colaCon(ID.a, ID.b, ID.c);
        for (let i = 0; i < 5; i++) ytmAvanzarSiguienteEnCola(true);
        expect(ids()).toEqual([ID.a, ID.b, ID.c]);
        expect(actual()).toBe(ID.b); // solo avanzó una vez
        terminarMezcla();
        expect(ids()).toEqual([ID.a, ID.b, ID.c]);
        expect(store.playlists.A.length + store.playlists.B.length).toBe(0);
    });

    it('el botón Mezclar se desactiva durante la mezcla y se reactiva al terminar', () => {
        prepararDecks(ID.a, null);
        colaCon(ID.a, ID.b);
        const boton = document.getElementById('ytmBtnMixNow');
        ytmAvanzarSiguienteEnCola(true);
        expect(boton.disabled).toBe(true);
        expect(document.getElementById('ytmMixBtnText').textContent).toBe('MEZCLANDO...');
        terminarMezcla();
        expect(boton.disabled).toBe(false);
    });

    it('modo aleatorio: nunca repite la canción que suena', () => {
        prepararDecks(ID.a, null);
        colaCon(ID.a, ID.b, ID.c, ID.d, ID.e);
        store.ytmShuffleMode = true;
        store.ytmRepeatMode = false;
        let anterior = actual();
        for (let i = 0; i < 30; i++) {
            ytmAvanzarSiguienteEnCola(true);
            terminarMezcla();
            expect(actual()).not.toBe(anterior);
            anterior = actual();
        }
    }, 20000); // 30 mezclas completas: más margen que los 5 s por defecto

    it('al terminar una canción sin Auto-DJ pasa a la siguiente de la cola', () => {
        prepararDecks(ID.a, null);
        colaCon(ID.a, ID.b, ID.c);
        store.playerA._estado.estado = YT.PlayerState.ENDED;
        onPlayerStateChange('A', YT.PlayerState.ENDED);
        expect(actual()).toBe(ID.b);
    });

    it('Play reproduce la canción actual de la cola si el deck tenía otro vídeo', () => {
        prepararDecks(ID.e, null);
        store.playerA._estado.estado = YT.PlayerState.PAUSED;
        colaCon(ID.a, ID.b);
        ytmTogglePlayActiveDeck();
        expect(store.deckVideoId.A).toBe(ID.a);
        expect(store.playerA.loadVideoById).toHaveBeenCalledWith(ID.a, 0);
    });
});

describe('Borrar canciones', () => {
    it('si se borra la que suena, Mezclar va a la que seguía sin saltarse ninguna', () => {
        prepararDecks(ID.b, null);
        colaCon(ID.a, ID.b, ID.c, ID.d);
        store.ytmCurrentLinearIndex = 1;
        ytmQuitarQueueItem(1);
        expect(ids()).toEqual([ID.a, ID.c, ID.d]);
        expect(actual()).toBe(ID.c);
        ytmAvanzarSiguienteEnCola(true);
        terminarMezcla();
        expect(actual()).toBe(ID.c);
        expect(store.deckVideoId.B).toBe(ID.c);
    });

    it('borrar una canción anterior mantiene marcada la actual', () => {
        colaCon(ID.a, ID.b, ID.c);
        store.ytmCurrentLinearIndex = 2;
        ytmQuitarQueueItem(0);
        expect(actual()).toBe(ID.c);
    });

    it('si la cola cambia con la confirmación abierta, se borra la canción correcta', async () => {
        colaCon(ID.a, ID.b, ID.c);
        let responder;
        Swal.fire.mockImplementationOnce(() => new Promise(r => { responder = r; }));
        ytmEliminarQueueItem(1);                  // pide confirmar el borrado de b
        store.ytmQueue.unshift(pista(ID.d));      // mientras tanto, la cola cambia
        responder({ isConfirmed: true });
        await vaciarPromesas();
        expect(ids()).toEqual([ID.d, ID.a, ID.c]);
    });

    it('cancelar la confirmación no borra nada', async () => {
        colaCon(ID.a, ID.b);
        Swal.fire.mockImplementationOnce(() => Promise.resolve({ isConfirmed: false }));
        ytmEliminarQueueItem(0);
        await vaciarPromesas();
        expect(ids()).toEqual([ID.a, ID.b]);
    });
});

describe('Reordenar arrastrando', () => {
    let instancias;
    beforeEach(() => {
        instancias = {};
        globalThis.Sortable = { create: (el, opciones) => { instancias[el.id] = opciones; } };
        iniciarReordenarColas();
    });
    afterEach(() => { delete globalThis.Sortable; });

    it('cola de YT Music: mueve la canción y la actual sigue marcada', () => {
        colaCon(ID.a, ID.b, ID.c);
        store.ytmCurrentLinearIndex = 1;
        instancias.ytmQueueList.onEnd({ oldDraggableIndex: 2, newDraggableIndex: 0 });
        expect(ids()).toEqual([ID.c, ID.a, ID.b]);
        expect(actual()).toBe(ID.b);
    });

    it('colas de los decks (la misma lista en las vistas Clásica y Hardware)', () => {
        store.playlists.A = [pista(ID.a), pista(ID.b), pista(ID.c)];
        store.currentTrackIndex.A = 0;
        instancias.playlistItemsA.onEnd({ oldDraggableIndex: 0, newDraggableIndex: 2 });
        expect(store.playlists.A.map(t => t.id)).toEqual([ID.b, ID.c, ID.a]);
        expect(store.currentTrackIndex.A).toBe(2);
    });
});

describe('Pintar la cola', () => {
    it('escapa los títulos y la miniatura no reintenta en bucle', () => {
        const malicioso = '<img src=x onerror="alert(1)">';
        store.ytmQueue = [pista(ID.a, malicioso)];
        renderizarYtmQueue();
        const lista = document.getElementById('ytmQueueList');
        expect(lista.querySelectorAll('img').length).toBe(1); // solo la miniatura: el título no se interpretó como HTML
        expect(lista.querySelector('.ytm-item-title').textContent).toBe(malicioso);
        expect(lista.querySelector('img').getAttribute('onerror')).toContain('this.onerror=null');
    });
});

describe('Limpiar la cola', () => {
    it('pide confirmación y vacía la cola sin cortar lo que suena', async () => {
        const decks = prepararDecks(ID.a, null);
        colaCon(ID.a, ID.b, ID.c);
        ytmLimpiarCola();
        expect(Swal.fire).toHaveBeenCalled();
        await vaciarPromesas();
        expect(store.ytmQueue).toEqual([]);
        expect(store.ytmCurrentLinearIndex).toBe(0);
        expect(decks.A._estado.estado).toBe(1); // sigue sonando
        expect(document.getElementById('ytmQueueList').textContent).toContain('La lista está vacía');
    });

    it('si se cancela, no toca nada', async () => {
        prepararDecks(ID.a, null);
        colaCon(ID.a, ID.b);
        Swal.fire.mockReturnValueOnce(Promise.resolve({ isConfirmed: false }));
        ytmLimpiarCola();
        await vaciarPromesas();
        expect(ids()).toEqual([ID.a, ID.b]);
    });

    it('con la cola vacía no abre el diálogo', () => {
        Swal.fire.mockClear();
        ytmLimpiarCola();
        expect(Swal.fire).not.toHaveBeenCalled();
    });
});
