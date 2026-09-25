import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { store } from '../src/js/core/store.js';
import {
    dispararHotCue, clickHotCue, pintarHotCues, normalizarHotCues, toggleAutoLoop, marcarLoop, salirLoop
} from '../src/js/dj/hotCues.js';
import { reiniciarStore, prepararDecks, ID } from './apoyo/estado.js';

const texto = id => document.getElementById(id).textContent;
const clases = id => document.getElementById(id).className;

beforeEach(() => { reiniciarStore(); vi.useFakeTimers(); });
afterEach(() => { salirLoop('A', true); salirLoop('B', true); vi.useRealTimers(); });

describe('Hot cues', () => {
    it('la primera pulsación guarda el punto y la siguiente salta a él', () => {
        const { A } = prepararDecks(ID.a, null);
        A._estado.tiempo = 12.345;
        dispararHotCue('A', 1, false);
        expect(store.hotCues[ID.a][1]).toBe(12.35);
        expect(texto('hotCueA1')).toBe('1 · 00:12');
        A._estado.tiempo = 80;
        dispararHotCue('A', 1, false);
        expect(A.seekTo).toHaveBeenLastCalledWith(12.35, true);
    });

    it('se guardan por vídeo: el otro deck con la misma canción los ve', () => {
        const { A } = prepararDecks(ID.a, ID.a);
        A._estado.tiempo = 30;
        dispararHotCue('A', 2, false);
        pintarHotCues('B');
        expect(texto('hotCueB2')).toBe('2 · 00:30');
    });

    it('Shift + clic lo borra', () => {
        const { A } = prepararDecks(ID.a, null);
        A._estado.tiempo = 5;
        dispararHotCue('A', 1, false);
        clickHotCue({ shiftKey: true }, 'A', 1);
        expect(store.hotCues).toEqual({});
        expect(texto('hotCueA1')).toBe('1');
    });

    it('el pad HOT CUE de Hardware se enciende cuando el cue 1 está guardado', () => {
        prepararDecks(ID.a, null);
        expect(clases('hwPadCueA')).not.toContain('is-set');
        dispararHotCue('A', 1, false);
        expect(clases('hwPadCueA')).toContain('is-set');
    });

    it('sin canción cargada no guarda nada', () => {
        store.playerA = null;
        dispararHotCue('A', 1, false);
        expect(store.hotCues).toEqual({});
    });

    it('normalizarHotCues descarta datos guardados inválidos', () => {
        expect(normalizarHotCues({ A: {}, B: {}, [ID.c]: { 1: 5, 2: 'x', 3: -1, 9: 3 }, [ID.d]: {} }))
            .toEqual({ [ID.c]: { 1: 5 } });
        expect(normalizarHotCues(null)).toEqual({});
    });
});

describe('Loops', () => {
    it('pad LOOP: bucle de 4 s que vuelve al inicio al llegar al final', () => {
        const { A } = prepararDecks(ID.a, null);
        A._estado.tiempo = 30;
        toggleAutoLoop('A');
        expect(clases('hwPadLoopA')).toContain('is-active');
        A._estado.tiempo = 33.9;
        vi.advanceTimersByTime(60);
        expect(A._estado.tiempo).toBe(33.9); // aún dentro del bucle
        A._estado.tiempo = 34.05;
        vi.advanceTimersByTime(60);
        expect(A._estado.tiempo).toBe(30);   // volvió al inicio
    });

    it('cerca del final el bucle se desplaza hacia atrás para caber entero', () => {
        const { A } = prepararDecks(ID.a, null);
        A._estado.duracion = 100;
        A._estado.tiempo = 98;
        toggleAutoLoop('A');
        expect(A.seekTo).toHaveBeenLastCalledWith(95.5, true);
    });

    it('pulsar LOOP otra vez sale del bucle', () => {
        const { A } = prepararDecks(ID.a, null);
        toggleAutoLoop('A');
        toggleAutoLoop('A');
        expect(clases('hwPadLoopA')).not.toContain('is-active');
        expect(texto('loopExitA')).toBe('EXIT');
    });

    it('si el deck cambia de vídeo, el bucle se cancela', () => {
        const { A } = prepararDecks(ID.a, null);
        toggleAutoLoop('A');
        A._estado.videoId = ID.c;
        vi.advanceTimersByTime(60);
        expect(clases('hwPadLoopA')).not.toContain('is-active');
    });

    it('IN / OUT: OUT sin IN no crea bucle; con IN crea el bucle entre ambos', () => {
        const { A } = prepararDecks(ID.a, null);
        marcarLoop('A', 'out');
        expect(clases('loopExitA')).not.toContain('is-active');
        A._estado.tiempo = 10;
        marcarLoop('A', 'in');
        A._estado.tiempo = 18;
        marcarLoop('A', 'out');
        expect(clases('loopExitA')).toContain('is-active');
        expect(A.seekTo).toHaveBeenLastCalledWith(10, true);
    });
});
