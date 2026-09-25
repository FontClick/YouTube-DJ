import { describe, it, expect, beforeEach } from 'vitest';
import { store } from '../src/js/core/store.js';
import { stopDeck, toggleMuteDeck } from '../src/js/dj/deck.js';
import '../src/js/core/keyboardController.js';
import { reiniciarStore, prepararDecks, ID } from './apoyo/estado.js';

function tecla(key, destino) {
    (destino || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: key, bubbles: true }));
}

beforeEach(() => {
    reiniciarStore();
    store.currentStudioViewMode = 'classic';
    tecla('a'); // deck A seleccionado al empezar cada test
});

describe('Stop y Mute', () => {
    it('Stop pausa y vuelve a 00:00', () => {
        const { A } = prepararDecks(ID.a, null);
        A._estado.tiempo = 50;
        stopDeck('A');
        expect(A.pauseVideo).toHaveBeenCalled();
        expect(A._estado.tiempo).toBe(0);
        expect(document.getElementById('statusBadgeA').textContent).toBe('Detenido ⏹');
    });

    it('Mute silencia solo ese deck y sincroniza sus botones (Clásica y Hardware)', () => {
        const { A, B } = prepararDecks(ID.a, ID.b);
        toggleMuteDeck('A');
        expect(A.mute).toHaveBeenCalled();
        expect(B.mute).not.toHaveBeenCalled();
        const botones = [...document.querySelectorAll('.js-mute-deck-A')];
        expect(botones.length).toBe(2);
        botones.forEach(b => {
            expect(b.classList.contains('is-muted')).toBe(true);
            expect(b.getAttribute('aria-pressed')).toBe('true');
        });
        toggleMuteDeck('A');
        expect(A.unMute).toHaveBeenCalled();
    });
});

describe('Atajos de teclado', () => {
    it('Espacio hace Play/Pausa en el deck seleccionado; B cambia de deck', () => {
        const { A, B } = prepararDecks(ID.a, ID.b);
        A._estado.estado = 2;
        tecla(' ');
        expect(A.playVideo).toHaveBeenCalled();
        tecla('b');
        tecla(' ');
        expect(B.playVideo).toHaveBeenCalled();
    });

    it('las flechas avanzan y retroceden 5 s', () => {
        const { A } = prepararDecks(ID.a, null);
        A._estado.tiempo = 20;
        tecla('ArrowRight');
        expect(A._estado.tiempo).toBe(25);
        tecla('ArrowLeft');
        tecla('ArrowLeft');
        expect(A._estado.tiempo).toBe(15);
    });

    it('Q / W mueven el crossfader de 10 en 10', () => {
        prepararDecks(ID.a, ID.b);
        document.getElementById('masterCrossfader').value = '50';
        tecla('w');
        expect([store.volumeA, store.volumeB]).toEqual([40, 60]);
        tecla('q');
        tecla('q');
        expect([store.volumeA, store.volumeB]).toEqual([60, 40]);
    });

    it('no reaccionan mientras se escribe en un campo de texto', () => {
        const { A } = prepararDecks(ID.a, null);
        A._estado.estado = 2;
        tecla(' ', document.getElementById('urlInputA'));
        expect(A.playVideo).not.toHaveBeenCalled();
    });

    it('en YT Music, Q / W no tocan el crossfader', () => {
        prepararDecks(ID.a, ID.b);
        store.currentStudioViewMode = 'ytmusic';
        tecla('w');
        expect([store.volumeA, store.volumeB]).toEqual([100, 0]);
    });
});
