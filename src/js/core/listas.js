/* =========================================================================
   LISTAS DE DJFLOW: "Música que me gusta" y las listas que crea el usuario
   - Viven en store.listas y se guardan en localStorage (clave propia, aparte de la sesión):
     solo el ID del vídeo y los datos visibles, nunca contenido de YouTube.
   - "Me gusta" es de DJFlow: no toca la cuenta de YouTube (el login solo tiene permiso de lectura).
   - La lista "Me gusta" se maneja como una lista más con el id especial 'megusta'.
   ========================================================================= */
import { store } from './store.js';

var CLAVE = 'djflow_listas_v1';
export var ID_ME_GUSTA = 'megusta';
var ID_VALIDO = /^[a-zA-Z0-9_-]{11}$/;

// Copia limpia de una pista (sin el deck ni nada propio de la cola)
export function copiaPista(t) {
    return {
        id: t.id,
        title: String(t.title || ('YouTube Track (' + t.id + ')')),
        author: String(t.author || 'YouTube'),
        thumbnail: 'https://img.youtube.com/vi/' + t.id + '/mqdefault.jpg',
        duration: String(t.duration || '--:--')
    };
}

function limpiarPistas(lista) {
    if (!Array.isArray(lista)) return [];
    var vistos = {};
    return lista.filter(function (t) {
        if (!t || typeof t.id !== 'string' || !ID_VALIDO.test(t.id) || vistos[t.id]) return false;
        vistos[t.id] = true;
        return true;
    }).map(copiaPista);
}

export function cargarListas() {
    var datos = null;
    try { datos = JSON.parse(localStorage.getItem(CLAVE)); } catch (e) {}
    datos = (datos && typeof datos === 'object') ? datos : {};
    store.listas.meGusta = limpiarPistas(datos.meGusta);
    store.listas.propias = (Array.isArray(datos.propias) ? datos.propias : [])
        .filter(function (l) { return l && typeof l.id === 'string' && l.id !== ID_ME_GUSTA; })
        .map(function (l) {
            return { id: l.id, nombre: String(l.nombre || 'Lista sin nombre').slice(0, 60), pistas: limpiarPistas(l.pistas) };
        });
}

export function guardarListas() {
    try {
        localStorage.setItem(CLAVE, JSON.stringify({ meGusta: store.listas.meGusta, propias: store.listas.propias }));
    } catch (e) {}
}

// { id, nombre, pistas } o null
export function listaPorId(id) {
    if (id === ID_ME_GUSTA) return { id: ID_ME_GUSTA, nombre: 'Música que me gusta', pistas: store.listas.meGusta };
    for (var i = 0; i < store.listas.propias.length; i++) {
        if (store.listas.propias[i].id === id) return store.listas.propias[i];
    }
    return null;
}

export function estaEnLista(listaId, videoId) {
    var l = listaPorId(listaId);
    return !!l && l.pistas.some(function (t) { return t.id === videoId; });
}

export function esMeGusta(videoId) {
    return estaEnLista(ID_ME_GUSTA, videoId);
}

// Añade si no está, quita si está. Devuelve true si queda dentro.
export function alternarEnLista(listaId, pista) {
    var l = listaPorId(listaId);
    if (!l || !pista) return false;
    var i = l.pistas.findIndex(function (t) { return t.id === pista.id; });
    if (i === -1) l.pistas.push(copiaPista(pista));
    else l.pistas.splice(i, 1);
    guardarListas();
    return i === -1;
}

export function alternarMeGusta(pista) {
    return alternarEnLista(ID_ME_GUSTA, pista);
}

// Añade varias sin repetir. Devuelve cuántas eran nuevas.
export function agregarALista(listaId, pistas) {
    var l = listaPorId(listaId);
    if (!l) return 0;
    var nuevas = 0;
    (pistas || []).forEach(function (p) {
        if (!p || !ID_VALIDO.test(p.id) || l.pistas.some(function (t) { return t.id === p.id; })) return;
        l.pistas.push(copiaPista(p));
        nuevas++;
    });
    guardarListas();
    return nuevas;
}

export function quitarDeLista(listaId, indice) {
    var l = listaPorId(listaId);
    if (!l || indice < 0 || indice >= l.pistas.length) return;
    l.pistas.splice(indice, 1);
    guardarListas();
}

export function crearLista(nombre, pistas) {
    nombre = String(nombre || '').trim().slice(0, 60);
    if (!nombre) return null;
    var lista = { id: 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), nombre: nombre, pistas: [] };
    store.listas.propias.push(lista);
    agregarALista(lista.id, pistas || []); // también guarda
    return lista;
}

export function borrarLista(id) {
    store.listas.propias = store.listas.propias.filter(function (l) { return l.id !== id; });
    guardarListas();
}
