/* =========================================================================
   COLA COMÚN (la comparten las tres vistas)
   Hay UNA sola lista de canciones: store.ytmQueue (la que se ve en YT Music).
   Cada canción recuerda a qué deck va (t.deck = 'A' | 'B'). Las colas de los decks
   (store.playlists.A / B, vistas Clásica y Hardware) son la lista común filtrada
   por deck, en el mismo orden.
   - Si al añadir se elige deck (+ A / + B, o el campo de un deck), va a ese deck.
   - Si no (YT Music), va al que tenga menos, empezando por el A: así, añadiendo
     sin elegir, se alternan A, B, A, B... y el ping-pong de los decks suena en el
     mismo orden que la lista.
   Todo cambio pasa por la lista común y luego se llama a repartirCola().
   ========================================================================= */
import { store } from './store.js';

var DECKS = ['A', 'B'];

function esDeck(d) {
    return d === 'A' || d === 'B';
}

// Deck con menos canciones (empate: el A)
function deckConMenos(cola) {
    var enA = 0, enB = 0;
    cola.forEach(function (t) {
        if (t.deck === 'A') enA++;
        else if (t.deck === 'B') enB++;
    });
    return enB < enA ? 'B' : 'A';
}

// Objeto de pista completo (mismo formato en todas las vistas)
export function nuevaPista(p) {
    var id = p.id;
    return {
        id: id,
        deck: esDeck(p.deck) ? p.deck : null,
        url: 'https://www.youtube.com/watch?v=' + id,
        title: p.title || ('YouTube Track (' + id + ')'),
        author: p.author || 'YouTube Music',
        thumbnail: p.thumbnail || ('https://img.youtube.com/vi/' + id + '/mqdefault.jpg'),
        duration: (p.duration && p.duration !== '--:--') ? p.duration : '04:00'
    };
}

// Pista actual de cada deck. Se toma ANTES de cambiar la lista para recolocar después su índice.
export function actualesDecks() {
    var r = {};
    DECKS.forEach(function (d) {
        r[d] = store.playlists[d][store.currentTrackIndex[d]] || null;
    });
    return r;
}

// Rehace store.playlists.A/B a partir de la lista común y recoloca la pista actual de cada deck.
// Las canciones sin deck (listas de antes de elegir deck) se reparten en orden: A, B, A, B...
export function repartirCola(actuales) {
    var cola = store.ytmQueue;
    cola.forEach(function (t) {
        if (!esDeck(t.deck)) t.deck = deckConMenos(cola);
    });
    DECKS.forEach(function (d) {
        store.playlists[d] = cola.filter(function (t) { return t.deck === d; });
    });
    DECKS.forEach(function (d) {
        var lista = store.playlists[d];
        if (lista.length === 0) {
            store.currentTrackIndex[d] = -1;
            return;
        }
        var actual = actuales && actuales[d];
        var i = actual ? lista.indexOf(actual) : -1;
        // Si se quitó (o no había), el mismo número de posición, dentro de la lista
        store.currentTrackIndex[d] = (i !== -1) ? i : Math.min(Math.max(store.currentTrackIndex[d], 0), lista.length - 1);
    });
}

// Añade al final de la lista común. deck: 'A' | 'B' para elegirlo (o p.deck en cada pista);
// sin él, al que tenga menos.
// Devuelve los objetos creados.
export function anadirACola(pistas, deck) {
    var actuales = actualesDecks();
    var nuevas = pistas.map(function (p) {
        var t = nuevaPista(p);
        if (esDeck(deck)) t.deck = deck;
        else if (!t.deck) t.deck = deckConMenos(store.ytmQueue);
        store.ytmQueue.push(t);
        return t;
    });
    repartirCola(actuales);
    return nuevas;
}

// Quita una pista (objeto) de la lista común y mantiene marcada la canción actual de YT Music
export function quitarDeCola(pista) {
    var idx = store.ytmQueue.indexOf(pista);
    if (idx === -1) return;
    var actuales = actualesDecks();
    store.ytmQueue.splice(idx, 1);
    if (idx < store.ytmCurrentLinearIndex) {
        store.ytmCurrentLinearIndex--;
    } else if (idx === store.ytmCurrentLinearIndex && store.ytmCurrentLinearIndex >= store.ytmQueue.length) {
        store.ytmCurrentLinearIndex = 0;
    }
    repartirCola(actuales);
}

// deck: 'A' | 'B' quita solo las de ese deck; sin él, vacía la lista entera
export function vaciarCola(deck) {
    if (esDeck(deck)) {
        var actuales = actualesDecks();
        var actualYtm = store.ytmQueue[store.ytmCurrentLinearIndex];
        store.ytmQueue = store.ytmQueue.filter(function (t) { return t.deck !== deck; });
        store.ytmCurrentLinearIndex = Math.max(0, store.ytmQueue.indexOf(actualYtm));
        repartirCola(actuales);
        return;
    }
    store.ytmQueue = [];
    store.ytmCurrentLinearIndex = 0;
    repartirCola(null);
}

// Arrastrar en la lista de YT Music (cada canción sigue en su deck)
export function moverEnCola(desde, hasta) {
    var actuales = actualesDecks();
    var actualYtm = store.ytmQueue[store.ytmCurrentLinearIndex];
    var item = store.ytmQueue.splice(desde, 1)[0];
    store.ytmQueue.splice(hasta, 0, item);
    store.ytmCurrentLinearIndex = Math.max(0, store.ytmQueue.indexOf(actualYtm));
    repartirCola(actuales);
}

// Arrastrar en la cola de un deck: se reordenan solo sus canciones, en los huecos que ya ocupan
// en la lista común (las del otro deck no se mueven)
export function moverEnDeck(deck, desde, hasta) {
    var actuales = actualesDecks();
    var actualYtm = store.ytmQueue[store.ytmCurrentLinearIndex];
    var lista = store.playlists[deck].slice();
    var item = lista.splice(desde, 1)[0];
    lista.splice(hasta, 0, item);
    var huecos = [];
    store.ytmQueue.forEach(function (t, i) { if (t.deck === deck) huecos.push(i); });
    huecos.forEach(function (pos, k) { store.ytmQueue[pos] = lista[k]; });
    store.ytmCurrentLinearIndex = Math.max(0, store.ytmQueue.indexOf(actualYtm));
    repartirCola(actuales);
}

// Al cambiar de vista: marcar como actual lo que cada deck tiene cargado de verdad
export function sincronizarActualesConDecks() {
    DECKS.forEach(function (d) {
        var vid = store.deckVideoId[d];
        if (!vid) return;
        var lista = store.playlists[d];
        var i = store.currentTrackIndex[d];
        if (lista[i] && lista[i].id === vid) return;
        for (var k = 0; k < lista.length; k++) {
            if (lista[k].id === vid) { store.currentTrackIndex[d] = k; return; }
        }
    });
    var activo = (store.volumeB > store.volumeA) ? 'B' : 'A';
    var vidActivo = store.deckVideoId[activo];
    var cur = store.ytmQueue[store.ytmCurrentLinearIndex];
    if (vidActivo && (!cur || cur.id !== vidActivo)) {
        for (var j = 0; j < store.ytmQueue.length; j++) {
            if (store.ytmQueue[j].id === vidActivo) { store.ytmCurrentLinearIndex = j; break; }
        }
    }
}

// Sesiones guardadas cuando las listas eran independientes: se juntan en una sola sin repetir
// (primero las de los decks, intercaladas A, B, A... y cada una en su deck; luego las de YT Music)
export function unirListasAntiguas(playlists, colaYtm) {
    var cola = [];
    var vistos = {};
    function meter(t, deck) {
        if (!t || vistos[t.id]) return;
        vistos[t.id] = true;
        t.deck = deck;
        cola.push(t);
    }
    var a = (playlists && playlists.A) || [], b = (playlists && playlists.B) || [];
    for (var i = 0; i < Math.max(a.length, b.length); i++) {
        meter(a[i], 'A');
        meter(b[i], 'B');
    }
    (colaYtm || []).forEach(function (t) { meter(t, null); }); // sin deck: se reparten al que tenga menos
    return cola;
}
