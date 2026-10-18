import { describe, it, expect, beforeEach } from 'vitest';
import { store } from '../src/js/core/store.js';
import { anadirACola, quitarDeCola, repartirCola, sincronizarActualesConDecks } from '../src/js/core/cola.js';
import { agregarPistasALista, limpiarPlaylist, quitarTrackDePlaylist } from '../src/js/ui/playlist.js';
import { reiniciarStore, prepararDecks, pista, ID } from './apoyo/estado.js';

const ids = lista => lista.map(t => t.id);
const vaciarPromesas = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };

beforeEach(() => { reiniciarStore(); });

describe('Lista común repartida entre los decks', () => {
    it('sin elegir deck, cada canción va al que tenga menos empezando por el A: A, B, A...', () => {
        anadirACola([ID.a, ID.b, ID.c, ID.d, ID.e].map(id => ({ id })));
        expect(ids(store.playlists.A)).toEqual([ID.a, ID.c, ID.e]);
        expect(ids(store.playlists.B)).toEqual([ID.b, ID.d]);
        expect(store.currentTrackIndex).toEqual({ A: 0, B: 0 });
    });

    it('las pistas son los mismos objetos en las tres colas (un título nuevo se ve en todas)', () => {
        anadirACola([{ id: ID.a }]);
        store.ytmQueue[0].title = 'Título real';
        expect(store.playlists.A[0].title).toBe('Título real');
    });

    it('eligiendo deck, la canción va a ese deck aunque tenga más', () => {
        anadirACola([{ id: ID.a }, { id: ID.b }], 'B');
        anadirACola([{ id: ID.c }]); // sin elegir: al que tenga menos (el A)
        expect(ids(store.playlists.A)).toEqual([ID.c]);
        expect(ids(store.playlists.B)).toEqual([ID.a, ID.b]);
        expect(ids(store.ytmQueue)).toEqual([ID.a, ID.b, ID.c]);
    });

    it('al quitar una, las demás siguen en su deck y cada deck en su canción', () => {
        anadirACola([ID.a, ID.b, ID.c, ID.d, ID.e].map(id => ({ id })));
        store.currentTrackIndex = { A: 2, B: 1 }; // A en e, B en d
        quitarDeCola(store.ytmQueue[2]); // c
        expect(ids(store.playlists.A)).toEqual([ID.a, ID.e]);
        expect(ids(store.playlists.B)).toEqual([ID.b, ID.d]);
        expect(store.currentTrackIndex).toEqual({ A: 1, B: 1 });
    });

    it('listas guardadas sin deck: se reparten A, B, A, B...', () => {
        store.ytmQueue = [pista(ID.a), pista(ID.b), pista(ID.c)];
        repartirCola(null);
        expect(ids(store.playlists.A)).toEqual([ID.a, ID.c]);
        expect(ids(store.playlists.B)).toEqual([ID.b]);
    });

    it('al cambiar de vista se marca como actual lo que suena de verdad', () => {
        anadirACola([ID.a, ID.b, ID.c, ID.d].map(id => ({ id })));
        prepararDecks(ID.c, ID.b); // YT Music dejó c en el A (dominante) y b en el B
        sincronizarActualesConDecks();
        expect(store.currentTrackIndex).toEqual({ A: 1, B: 0 });
        expect(store.ytmCurrentLinearIndex).toBe(2);
    });
});

describe('Vistas Clásica / Hardware', () => {
    it('añadir desde el campo de un deck va a ese deck y también a la lista de YT Music', () => {
        prepararDecks(null, null);
        agregarPistasALista([{ id: ID.a, title: 'Uno' }, { id: ID.b, title: 'Dos' }], 'B');
        expect(ids(store.playlists.B)).toEqual([ID.a, ID.b]);
        expect(store.playlists.A).toEqual([]);
        expect(store.deckVideoId).toEqual({ A: null, B: ID.a });
        expect(document.getElementById('playlistItemsB').textContent).toContain('Dos');
        expect(document.getElementById('ytmQueueList').textContent).toContain('Dos');
    });

    it('quitar la canción de un deck la quita también de YT Music', () => {
        prepararDecks(null, null);
        store.ytmQueue = [pista(ID.a), pista(ID.b), pista(ID.c)];
        repartirCola(null); // A: a, c · B: b
        quitarTrackDePlaylist('A', 1); // c
        expect(ids(store.ytmQueue)).toEqual([ID.a, ID.b]);
    });

    it('un deck sin canciones y parado muestra la portada de DJFlow Music', () => {
        const decks = prepararDecks(ID.a, null);
        agregarPistasALista([{ id: ID.a, title: 'Uno' }], 'A');
        const sinPista = d => document.getElementById('cardDeck' + d).classList.contains('deck-sin-pista');
        expect(sinPista('A')).toBe(false);
        expect(sinPista('B')).toBe(true);
        decks.A._estado.estado = 2;
        quitarTrackDePlaylist('A', 0);
        expect(sinPista('A')).toBe(true);
    });

    it('"Limpiar" en un deck quita solo sus canciones (con confirmación)', async () => {
        store.ytmQueue = [pista(ID.a), pista(ID.b), pista(ID.c)];
        repartirCola(null); // A: a, c · B: b
        limpiarPlaylist('B');
        await vaciarPromesas();
        expect(ids(store.ytmQueue)).toEqual([ID.a, ID.c]);
        expect(store.playlists.B).toEqual([]);
        expect(store.currentTrackIndex.B).toBe(-1);
    });
});
