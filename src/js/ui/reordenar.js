/* =========================================================================
   REORDENAR COLAS ARRASTRANDO (SortableJS)
   Cola de YT Music y colas de los decks (vista Clásica y cajón de Hardware).
   Al soltar se mueve el elemento en el store y se vuelve a pintar la lista.
   ========================================================================= */
import { store } from '../core/store.js';
import { renderizarPlaylistUI } from './playlist.js';
import { renderizarYtmQueue } from './ytmusic.js';

function moverElemento(lista, desde, hasta) {
    var item = lista.splice(desde, 1)[0];
    lista.splice(hasta, 0, item);
}

function crearSortable(contenedor, selectorItem, alSoltar) {
    if (!contenedor || typeof Sortable === 'undefined') return; // Sin la librería, las colas siguen funcionando sin arrastrar
    Sortable.create(contenedor, {
        animation: 150,
        draggable: selectorItem,        // el mensaje de "cola vacía" no se arrastra
        filter: 'button',               // la ✕ no inicia un arrastre...
        preventOnFilter: false,         // ...pero su clic sigue funcionando
        delay: 150,
        delayOnTouchOnly: true,         // en pantallas táctiles, mantener pulsado para arrastrar (deja hacer scroll)
        ghostClass: 'is-drag-ghost',
        chosenClass: 'is-drag-chosen',
        onEnd: function (ev) {
            var desde = ev.oldDraggableIndex, hasta = ev.newDraggableIndex;
            if (desde === hasta || desde == null || hasta == null) return;
            alSoltar(desde, hasta);
        }
    });
}

export function iniciarReordenarColas() {
    // Cola de YT Music: la canción actual sigue marcada aunque cambie de posición
    crearSortable(document.getElementById('ytmQueueList'), '.ytm-queue-item', function (desde, hasta) {
        var actual = store.ytmQueue[store.ytmCurrentLinearIndex];
        moverElemento(store.ytmQueue, desde, hasta);
        store.ytmCurrentLinearIndex = Math.max(0, store.ytmQueue.indexOf(actual));
        renderizarYtmQueue();
    });

    // Colas de los decks (cada deck tiene la lista de la vista Clásica y la del cajón de Hardware)
    ['A', 'B'].forEach(function (deck) {
        ['playlistItems' + deck, 'hwPlaylistItems' + deck].forEach(function (id) {
            crearSortable(document.getElementById(id), '.queue-item', function (desde, hasta) {
                var lista = store.playlists[deck];
                var actual = lista[store.currentTrackIndex[deck]];
                moverElemento(lista, desde, hasta);
                if (actual) store.currentTrackIndex[deck] = lista.indexOf(actual);
                renderizarPlaylistUI(deck);
            });
        });
    });
}

document.addEventListener('DOMContentLoaded', iniciarReordenarColas);
