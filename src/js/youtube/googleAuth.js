/* =========================================================================
   SESIÓN CON GOOGLE (Google Identity Services, flujo de token en el navegador)
   - Sin backend y sin clave de API: cada petición a YouTube la autoriza el token del usuario.
   - El Client ID es público por diseño (no es un secreto). El "secreto del cliente" NO se usa.
   - El token dura ~1 hora y solo vive en memoria (nunca en localStorage). Al caducar se pide
     otro; si el usuario ya dio permiso, Google lo concede con un clic sin volver a preguntar.
   - Proyecto de Google Cloud: djmusicyt (pantalla de consentimiento en modo Prueba: solo
     pueden entrar los usuarios de prueba añadidos allí).
   ========================================================================= */
import { notificar } from '../ui/notifications.js';

export var CLIENT_ID_GOOGLE = '844186334039-63t3p2cuc78b3jvtceue3g57tuc5b2g5.apps.googleusercontent.com';
export var PERMISO_YOUTUBE_LECTURA = 'https://www.googleapis.com/auth/youtube.readonly';
var PERMISOS_INICIO = 'openid email profile ' + PERMISO_YOUTUBE_LECTURA;
var URL_SCRIPT_GOOGLE = 'https://accounts.google.com/gsi/client';
var URL_PERFIL = 'https://www.googleapis.com/oauth2/v3/userinfo';
var MARGEN_CADUCIDAD_MS = 60 * 1000; // renovar un minuto antes de que caduque de verdad

var sesion = { token: null, expiraEn: 0, perfil: null };
var clienteToken = null;
var esperando = []; // promesas de obtenerTokenGoogle() pendientes de la ventana de Google
var oyentes = [];
var cargaScript = null;

// Carga la librería de Google una sola vez (se llama al arrancar la app: así, al pulsar el botón,
// la ventana de Google se abre en el mismo clic y el navegador no la bloquea como popup)
export function cargarGoogleIdentity() {
    if (cargaScript) return cargaScript;
    cargaScript = new Promise(function (resolve, reject) {
        if (window.google && window.google.accounts && window.google.accounts.oauth2) { resolve(); return; }
        var script = document.createElement('script');
        script.src = URL_SCRIPT_GOOGLE;
        script.async = true;
        script.onload = function () { resolve(); };
        script.onerror = function () {
            cargaScript = null; // permitir reintentar (p. ej. al volver la conexión)
            reject(new Error('No se pudo cargar Google Identity Services'));
        };
        document.head.appendChild(script);
    });
    return cargaScript;
}

function crearClienteToken() {
    if (clienteToken) return clienteToken;
    if (!(window.google && window.google.accounts && window.google.accounts.oauth2)) return null;
    clienteToken = window.google.accounts.oauth2.initTokenClient({
        client_id: CLIENT_ID_GOOGLE,
        scope: PERMISOS_INICIO,
        callback: alRecibirToken,
        error_callback: alFallarVentana
    });
    return clienteToken;
}

function resolverEsperando(error, token) {
    var lista = esperando;
    esperando = [];
    lista.forEach(function (p) {
        if (error) p.reject(error); else p.resolve(token);
    });
}

function crearError(codigo, mensaje) {
    var err = new Error(mensaje);
    err.codigo = codigo;
    return err;
}

function alRecibirToken(respuesta) {
    if (!respuesta || respuesta.error) {
        resolverEsperando(crearError('rechazado', (respuesta && respuesta.error) || 'Sin respuesta de Google'));
        return;
    }
    // Con el consentimiento por permisos, el usuario puede desmarcar la casilla de YouTube
    if (!window.google.accounts.oauth2.hasGrantedAllScopes(respuesta, PERMISO_YOUTUBE_LECTURA)) {
        resolverEsperando(crearError('sin_permiso_youtube', 'No se concedió el acceso a YouTube'));
        return;
    }
    var segundos = Number(respuesta.expires_in) || 3600;
    sesion.token = respuesta.access_token;
    sesion.expiraEn = Date.now() + segundos * 1000 - MARGEN_CADUCIDAD_MS;
    resolverEsperando(null, sesion.token);
    if (!sesion.perfil) cargarPerfil();
    avisarOyentes();
}

// type: 'popup_closed' (el usuario cerró la ventana), 'popup_failed_to_open' (popup bloqueado)...
function alFallarVentana(error) {
    var tipo = (error && error.type) || 'unknown';
    resolverEsperando(crearError(tipo, 'Ventana de Google: ' + tipo));
}

function cargarPerfil() {
    var token = sesion.token;
    return fetch(URL_PERFIL, { headers: { Authorization: 'Bearer ' + token } })
        .then(function (res) { return res.ok ? res.json() : null; })
        .then(function (datos) {
            if (!datos || sesion.token !== token) return;
            sesion.perfil = { nombre: datos.name || datos.email || 'Google', email: datos.email || '', foto: datos.picture || '' };
            avisarOyentes();
        })
        .catch(function () {});
}

export function tokenGoogleValido() {
    return !!sesion.token && Date.now() < sesion.expiraEn;
}

// La sesión sigue "iniciada" aunque el token caduque: la próxima búsqueda pide otro sin más
export function haySesionGoogle() {
    return !!(sesion.token || sesion.perfil);
}

export function perfilGoogle() {
    return sesion.perfil;
}

// Devuelve una Promise con un token válido. Si hace falta pedirlo, abre la ventana de Google:
// debe llamarse dentro de un clic o una tecla del usuario (si no, el navegador bloquea el popup).
export function obtenerTokenGoogle() {
    if (tokenGoogleValido()) return Promise.resolve(sesion.token);
    var cliente = crearClienteToken();
    if (!cliente) {
        cargarGoogleIdentity().catch(function () {});
        return Promise.reject(crearError('sin_libreria', 'Google Identity Services no está cargado'));
    }
    return new Promise(function (resolve, reject) {
        // Si ya había una petición pendiente, se vuelve a abrir la ventana igualmente: Google no
        // siempre avisa cuando el usuario la cierra (Cross-Origin-Opener-Policy) y, sin esto, no se
        // podría volver a intentar. La primera respuesta que llegue resuelve todas las pendientes.
        esperando.push({ resolve: resolve, reject: reject });
        var opciones = {};
        if (sesion.perfil && sesion.perfil.email) opciones.login_hint = sesion.perfil.email;
        cliente.requestAccessToken(opciones);
    });
}

// Tras un 401 de la API: el token ya no sirve aunque aún no haya pasado la hora
export function invalidarTokenGoogle() {
    sesion.token = null;
    sesion.expiraEn = 0;
    avisarOyentes();
}

export function cerrarSesionGoogleSilencioso() {
    var token = sesion.token;
    sesion = { token: null, expiraEn: 0, perfil: null };
    if (token && window.google && window.google.accounts && window.google.accounts.oauth2) {
        try { window.google.accounts.oauth2.revoke(token, function () {}); } catch (e) {}
    }
    avisarOyentes();
}

// Mensaje para el usuario según el error de obtenerTokenGoogle() (null = no hace falta avisar)
export function mensajeErrorSesion(err) {
    var codigo = err && err.codigo;
    if (codigo === 'popup_closed') return null; // lo cerró el propio usuario
    if (codigo === 'popup_failed_to_open') return 'El navegador bloqueó la ventana de Google. Permite las ventanas emergentes para este sitio.';
    if (codigo === 'sin_permiso_youtube') return 'Para buscar hay que marcar el permiso "Ver tu cuenta de YouTube" al iniciar sesión.';
    if (codigo === 'sin_libreria') return 'No se pudo conectar con Google. Revisa tu conexión e inténtalo de nuevo.';
    if (codigo === 'rechazado' && /access_denied/.test(err.message)) return 'Google denegó el acceso. ¿Tu cuenta está en la lista de usuarios de prueba?';
    return 'No se pudo iniciar sesión con Google.';
}

export function iniciarSesionGoogle() {
    return obtenerTokenGoogle()
        .then(function () { notificar('Sesión iniciada: ya puedes buscar en YouTube 🔎', 'exito'); })
        .catch(function (err) {
            var msg = mensajeErrorSesion(err);
            if (msg) notificar(msg, 'error');
        });
}

// fn(estado) se llama cada vez que cambia la sesión: { conectado, perfil }
export function alCambiarSesionGoogle(fn) {
    oyentes.push(fn);
}

function avisarOyentes() {
    var estado = { conectado: haySesionGoogle(), perfil: sesion.perfil };
    oyentes.forEach(function (fn) {
        try { fn(estado); } catch (e) { console.error(e); }
    });
}

// Solo para los tests: volver al estado inicial
export function _reiniciarSesionGoogle() {
    sesion = { token: null, expiraEn: 0, perfil: null };
    clienteToken = null;
    esperando = [];
    cargaScript = null; // los oyentes se mantienen: se registran una sola vez al importar los módulos
}
