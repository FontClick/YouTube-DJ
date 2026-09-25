import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { store } from '../src/js/core/store.js';
import { aplicarNivelesVolumen, moverCrossfaderManual, ejecutarCrossfade } from '../src/js/dj/crossfader.js';
import { reiniciarStore, prepararDecks, ID } from './apoyo/estado.js';

beforeEach(() => { reiniciarStore(); vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('aplicarNivelesVolumen', () => {
    it('limita los volúmenes a 0–100 y los aplica a los reproductores', () => {
        const { A, B } = prepararDecks(ID.a, ID.b);
        aplicarNivelesVolumen(150, -20);
        expect(store.volumeA).toBe(100);
        expect(store.volumeB).toBe(0);
        expect(A.setVolume).toHaveBeenLastCalledWith(100);
        expect(B.setVolume).toHaveBeenLastCalledWith(0);
    });
});

describe('moverCrossfaderManual', () => {
    it('reparte el volumen según la posición (0 = todo A, 100 = todo B)', () => {
        prepararDecks(ID.a, ID.b);
        moverCrossfaderManual(25);
        expect([store.volumeA, store.volumeB]).toEqual([75, 25]);
        moverCrossfaderManual(100);
        expect([store.volumeA, store.volumeB]).toEqual([0, 100]);
    });
});

describe('ejecutarCrossfade', () => {
    it('sin reproductores avisa y no deja la mezcla bloqueada', () => {
        store.playerA = null;
        store.playerB = null;
        ejecutarCrossfade('A', 'B', 'manual');
        expect(store.isCrossfading).toBe(false);
        expect(globalThis.Toastify).toHaveBeenCalledWith(expect.objectContaining({ text: expect.stringContaining('ambos Decks') }));
    });

    it('mezcla suave A -> B: al terminar suena B al 100 % y A queda en pausa', () => {
        const { A, B } = prepararDecks(ID.a, ID.b);
        ejecutarCrossfade('A', 'B', 'manual');
        expect(store.isCrossfading).toBe(true);
        vi.advanceTimersByTime(500);
        expect(store.volumeA).toBeLessThan(100);
        expect(store.volumeB).toBeGreaterThan(0);
        vi.advanceTimersByTime(1000);
        expect(store.isCrossfading).toBe(false);
        expect([store.volumeA, store.volumeB]).toEqual([0, 100]);
        expect(A.pauseVideo).toHaveBeenCalled();
        expect(B.playVideo).toHaveBeenCalled();
    });

    it('una segunda mezcla mientras hay otra en curso se ignora', () => {
        prepararDecks(ID.a, ID.b);
        ejecutarCrossfade('A', 'B', 'manual');
        const intervalo = store.crossfadeInterval;
        ejecutarCrossfade('A', 'B', 'manual');
        expect(store.crossfadeInterval).toBe(intervalo);
    });
});
