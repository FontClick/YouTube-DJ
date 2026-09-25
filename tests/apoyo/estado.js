import { store } from '../../src/js/core/store.js';
import { crearReproductorFalso } from './reproductor.js';

var inicial = structuredClone(store);

// Devuelve el store a sus valores iniciales (es un objeto compartido entre tests)
export function reiniciarStore() {
    Object.keys(store).forEach(function (k) { delete store[k]; });
    Object.assign(store, structuredClone(inicial));
    localStorage.clear();
}

export function pista(id, titulo) {
    return { id: id, title: titulo || 'Pista ' + id, author: 'YouTube Music', thumbnail: '', duration: '04:00' };
}

// IDs de vídeo válidos (11 caracteres) para los tests
export const ID = {
    a: 'aaaaaaaaaaa', b: 'bbbbbbbbbbb', c: 'ccccccccccc', d: 'ddddddddddd', e: 'eeeeeeeeeee',
};

// Deja la app como si la API de YouTube estuviera lista y el Deck A sonando `videoA`
export function prepararDecks(videoA, videoB) {
    store.isApiReady = true;
    store.playerA = crearReproductorFalso(videoA || null);
    store.playerB = crearReproductorFalso(videoB || null);
    store.deckVideoId.A = videoA || null;
    store.deckVideoId.B = videoB || null;
    if (videoA) store.playerA._estado.estado = 1; // sonando
    store.volumeA = 100;
    store.volumeB = 0;
    store.selectedTransitionFX = 'smooth';   // sin efectos de sonido
    store.fadeDurationSeconds = 1;
    return { A: store.playerA, B: store.playerB };
}
