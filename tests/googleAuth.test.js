import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
    obtenerTokenGoogle, haySesionGoogle, perfilGoogle, invalidarTokenGoogle, cerrarSesionGoogleSilencioso,
    mensajeErrorSesion, PERMISO_YOUTUBE_LECTURA, CLIENT_ID_GOOGLE, _reiniciarSesionGoogle
} from '../src/js/youtube/googleAuth.js';
import { instalarGoogleFalso, respuestaJson } from './apoyo/google.js';

const vaciarPromesas = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };

beforeEach(() => {
    _reiniciarSesionGoogle();
    globalThis.fetch = vi.fn(() => respuestaJson(200, { name: 'Hall King', email: 'hall@example.com', picture: 'https://foto' }));
});
afterEach(() => {
    delete window.google;
    vi.useRealTimers();
});

describe('Iniciar sesión con Google', () => {
    it('pide un token con el Client ID y el permiso de solo lectura de YouTube', async () => {
        const { google, cliente } = instalarGoogleFalso();
        const promesa = obtenerTokenGoogle();
        const config = google.accounts.oauth2.initTokenClient.mock.calls[0][0];
        expect(config.client_id).toBe(CLIENT_ID_GOOGLE);
        expect(config.scope.split(' ')).toEqual(expect.arrayContaining(['openid', 'email', 'profile', PERMISO_YOUTUBE_LECTURA]));
        expect(config.scope).not.toMatch(/youtube(\s|$)|force-ssl|upload|download/); // nada de escritura
        expect(cliente.requestAccessToken).toHaveBeenCalledTimes(1);
        cliente.aceptar('tok-1');
        await expect(promesa).resolves.toBe('tok-1');
    });

    it('reutiliza el token mientras es válido y pide otro cuando caduca', async () => {
        vi.useFakeTimers();
        const { cliente } = instalarGoogleFalso();
        const p1 = obtenerTokenGoogle();
        cliente.aceptar('tok-1', 3600);
        await p1;
        await expect(obtenerTokenGoogle()).resolves.toBe('tok-1');
        expect(cliente.requestAccessToken).toHaveBeenCalledTimes(1);

        vi.advanceTimersByTime(3600 * 1000); // una hora después
        const p2 = obtenerTokenGoogle();
        expect(cliente.requestAccessToken).toHaveBeenCalledTimes(2);
        cliente.aceptar('tok-2');
        await expect(p2).resolves.toBe('tok-2');
    });

    it('si Google no avisa de que se cerró la ventana, se puede volver a intentar', async () => {
        const { cliente } = instalarGoogleFalso();
        const a = obtenerTokenGoogle(); // el usuario cierra la ventana y Google no llama a error_callback
        const b = obtenerTokenGoogle(); // vuelve a pulsar: hay que abrirla otra vez
        expect(cliente.requestAccessToken).toHaveBeenCalledTimes(2);
        cliente.aceptar('tok-1');       // una sola respuesta resuelve las dos
        await expect(Promise.all([a, b])).resolves.toEqual(['tok-1', 'tok-1']);
    });

    it('carga el perfil (nombre, email, foto) al iniciar sesión', async () => {
        const { cliente } = instalarGoogleFalso();
        const p = obtenerTokenGoogle();
        cliente.aceptar('tok-1');
        await p;
        await vaciarPromesas();
        expect(fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer tok-1');
        expect(perfilGoogle()).toEqual({ nombre: 'Hall King', email: 'hall@example.com', foto: 'https://foto' });
        expect(haySesionGoogle()).toBe(true);
    });

    it('si el usuario desmarca el permiso de YouTube, no hay sesión', async () => {
        const { cliente } = instalarGoogleFalso({ conceder: false });
        const p = obtenerTokenGoogle();
        cliente.aceptar('tok-1');
        await expect(p).rejects.toMatchObject({ codigo: 'sin_permiso_youtube' });
        expect(haySesionGoogle()).toBe(false);
    });

    it('cerrar la ventana de Google rechaza sin mensaje de error; un popup bloqueado sí avisa', async () => {
        const { cliente } = instalarGoogleFalso();
        const p1 = obtenerTokenGoogle();
        cliente.fallar('popup_closed');
        const e1 = await p1.catch(e => e);
        expect(mensajeErrorSesion(e1)).toBeNull();

        const p2 = obtenerTokenGoogle();
        cliente.fallar('popup_failed_to_open');
        const e2 = await p2.catch(e => e);
        expect(mensajeErrorSesion(e2)).toMatch(/ventanas emergentes/);
    });

    it('sin la librería de Google (sin conexión) avisa en vez de colgarse', async () => {
        await expect(obtenerTokenGoogle()).rejects.toMatchObject({ codigo: 'sin_libreria' });
    });

    it('tras un 401, invalidar el token obliga a pedir otro pero mantiene la sesión', async () => {
        const { cliente } = instalarGoogleFalso();
        const p = obtenerTokenGoogle();
        cliente.aceptar('tok-1');
        await p;
        await vaciarPromesas();
        invalidarTokenGoogle();
        expect(haySesionGoogle()).toBe(true); // el avatar sigue: la próxima búsqueda pide token
        obtenerTokenGoogle();
        expect(cliente.requestAccessToken).toHaveBeenCalledTimes(2);
        expect(cliente.requestAccessToken.mock.calls[1][0]).toEqual({ login_hint: 'hall@example.com' });
    });

    it('cerrar sesión revoca el token en Google y lo olvida', async () => {
        const { google, cliente } = instalarGoogleFalso();
        const p = obtenerTokenGoogle();
        cliente.aceptar('tok-1');
        await p;
        cerrarSesionGoogleSilencioso();
        expect(google.accounts.oauth2.revoke).toHaveBeenCalledWith('tok-1', expect.any(Function));
        expect(haySesionGoogle()).toBe(false);
        expect(perfilGoogle()).toBeNull();
    });

    it('el token nunca se guarda en localStorage', async () => {
        const { cliente } = instalarGoogleFalso();
        const p = obtenerTokenGoogle();
        cliente.aceptar('tok-secreto');
        await p;
        await vaciarPromesas();
        const todo = Object.keys(localStorage).map(k => localStorage.getItem(k)).join('|');
        expect(todo).not.toContain('tok-secreto');
    });
});
