import { describe, it, expect, beforeEach, vi } from 'vitest';
import { store } from '../src/js/core/store.js';
import { guardarEstadoAhora, restaurarEstado } from '../src/js/utils/storage.js';
import { reiniciarStore, pista, ID } from './apoyo/estado.js';
import { repartirCola } from '../src/js/core/cola.js';

const CLAVE = 'djflow_state_v1';

// Simula una recarga: store a cero, pero con lo guardado en localStorage
function recargarCon(guardado) {
    reiniciarStore();
    if (guardado !== undefined) localStorage.setItem(CLAVE, guardado);
    restaurarEstado();
}

beforeEach(() => { reiniciarStore(); restaurarEstado(); });

describe('Guardar y restaurar la sesión', () => {
    it('lo guardado vuelve igual tras recargar', () => {
        store.ytmQueue = [pista(ID.a), pista(ID.c), pista(ID.b), pista(ID.d), pista(ID.e)];
        repartirCola(null);
        store.currentTrackIndex = { A: 1, B: 0 };
        store.ytmCurrentLinearIndex = 1;
        store.ytmShuffleMode = true;
        store.autoDJActive = false;
        store.triggerSecondsBeforeEnd = 10;
        store.fadeDurationSeconds = 5;
        store.selectedTransitionFX = 'drop_slam';
        store.hotCues = { [ID.a]: { 1: 12.5 } };
        guardarEstadoAhora();

        recargarCon(localStorage.getItem(CLAVE));
        expect(store.ytmQueue.map(t => t.id)).toEqual([ID.a, ID.c, ID.b, ID.d, ID.e]);
        expect(store.playlists.A.map(t => t.id)).toEqual([ID.a, ID.b, ID.e]);
        expect(store.playlists.B.map(t => t.id)).toEqual([ID.c, ID.d]);
        expect(store.currentTrackIndex).toEqual({ A: 1, B: 0 });
        expect(store.ytmCurrentLinearIndex).toBe(1);
        expect([store.ytmShuffleMode, store.ytmRepeatMode]).toEqual([true, false]);
        expect(store.autoDJActive).toBe(false);
        expect([store.triggerSecondsBeforeEnd, store.fadeDurationSeconds, store.selectedTransitionFX]).toEqual([10, 5, 'drop_slam']);
        expect(store.hotCues).toEqual({ [ID.a]: { 1: 12.5 } });
    });

    it('sesiones guardadas antes de la etapa 9 (sin cola propia): la cola se reconstruye como se veía', () => {
        recargarCon(JSON.stringify({
            playlists: { A: [pista(ID.a), pista(ID.c)], B: [pista(ID.b)] },
            currentTrackIndex: { A: 0, B: 0 },
            ytmCurrentLinearIndex: 1,
        }));
        expect(store.ytmQueue.map(t => t.id)).toEqual([ID.a, ID.b, ID.c]); // A0, B0, A1
        expect(store.ytmCurrentLinearIndex).toBe(1);
        expect(store.playlists.A.map(t => t.id)).toEqual([ID.a, ID.c]); // las colas de los decks se conservan
        expect(store.playlists.B.map(t => t.id)).toEqual([ID.b]);
    });

    it('sesiones con las listas separadas (etapas 9 a 13): se juntan en una sin repetir', () => {
        recargarCon(JSON.stringify({
            playlists: { A: [pista(ID.a), pista(ID.c)], B: [pista(ID.b), pista(ID.d)] },
            currentTrackIndex: { A: 1, B: 0 },
            ytmQueue: [pista(ID.e), pista(ID.a)],
            ytmCurrentLinearIndex: 0,
        }));
        expect(store.ytmQueue.map(t => t.id)).toEqual([ID.a, ID.b, ID.c, ID.d, ID.e]);
        expect(store.playlists.A.map(t => t.id)).toEqual([ID.a, ID.c, ID.e]);
        expect(store.playlists.B.map(t => t.id)).toEqual([ID.b, ID.d]);
        expect(store.currentTrackIndex).toEqual({ A: 1, B: 0 }); // siguen en la misma canción
        const guardado = () => JSON.parse(localStorage.getItem(CLAVE));
        guardarEstadoAhora();
        expect(guardado().colaComun).toBe(true);
    });

    it('datos corruptos: arranca vacía sin errores', () => {
        expect(() => recargarCon('{esto no es json')).not.toThrow();
        expect(store.playlists).toEqual({ A: [], B: [] });
        expect(store.ytmQueue).toEqual([]);
    });

    it('descarta IDs de vídeo inválidos y corrige índices fuera de rango', () => {
        recargarCon(JSON.stringify({
            playlists: { A: [{ id: '<script>' }, pista(ID.a)], B: 'no es una lista' },
            currentTrackIndex: { A: 99, B: 3 },
            ytmQueue: [pista(ID.b)],
            ytmCurrentLinearIndex: 7,
        }));
        expect(store.ytmQueue.map(t => t.id)).toEqual([ID.a, ID.b]);
        expect(store.playlists.A.map(t => t.id)).toEqual([ID.a]);
        expect(store.playlists.B.map(t => t.id)).toEqual([ID.b]);
        expect(store.currentTrackIndex).toEqual({ A: 0, B: 0 });
        expect(store.ytmCurrentLinearIndex).toBe(0);
    });

    it('no guarda nada antes de haber restaurado (no pisa la sesión al arrancar)', async () => {
        vi.resetModules(); // módulos recién cargados, como al abrir la página
        const storage = await import('../src/js/utils/storage.js');
        const { store: storeNuevo } = await import('../src/js/core/store.js');
        localStorage.setItem(CLAVE, '{"previa":true}');
        storeNuevo.playlists.A = [pista(ID.a)];
        storage.guardarEstadoAhora();
        expect(localStorage.getItem(CLAVE)).toBe('{"previa":true}');
    });
});
