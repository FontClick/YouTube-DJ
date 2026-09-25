import { describe, it, expect, beforeEach, vi } from 'vitest';
import { store } from '../src/js/core/store.js';
import { guardarEstadoAhora, restaurarEstado } from '../src/js/utils/storage.js';
import { reiniciarStore, pista, ID } from './apoyo/estado.js';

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
        store.playlists.A = [pista(ID.a), pista(ID.b)];
        store.playlists.B = [pista(ID.c)];
        store.currentTrackIndex = { A: 1, B: 0 };
        store.ytmQueue = [pista(ID.d), pista(ID.e)];
        store.ytmCurrentLinearIndex = 1;
        store.ytmShuffleMode = true;
        store.autoDJActive = false;
        store.triggerSecondsBeforeEnd = 10;
        store.fadeDurationSeconds = 5;
        store.selectedTransitionFX = 'drop_slam';
        store.hotCues = { [ID.a]: { 1: 12.5 } };
        guardarEstadoAhora();

        recargarCon(localStorage.getItem(CLAVE));
        expect(store.playlists.A.map(t => t.id)).toEqual([ID.a, ID.b]);
        expect(store.playlists.B.map(t => t.id)).toEqual([ID.c]);
        expect(store.currentTrackIndex).toEqual({ A: 1, B: 0 });
        expect(store.ytmQueue.map(t => t.id)).toEqual([ID.d, ID.e]);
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
        expect(store.playlists.A.length + store.playlists.B.length).toBe(3); // las colas de los decks se conservan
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
        expect(store.playlists.A.map(t => t.id)).toEqual([ID.a]);
        expect(store.playlists.B).toEqual([]);
        expect(store.currentTrackIndex).toEqual({ A: 0, B: -1 });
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
