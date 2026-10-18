/* =========================================================================
   REORDENAR COLAS ARRASTRANDO (SortableJS)
   Cola de YT Music y colas de los decks: todas son la lista común (core/cola.js).
   Al soltar se mueve en la lista común y se vuelven a pintar todas.
   ========================================================================= */
import { moverEnCola, moverEnDeck } from '../core/cola.js';
import { renderizarColas } from './playlist.js';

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
    // (se vuelve a repartir entre los decks según la nueva posición)
    crearSortable(document.getElementById('ytmQueueList'), '.ytm-queue-item', function (desde, hasta) {
        moverEnCola(desde, hasta);
        renderizarColas();
    });

    // Colas de los decks: se reordenan solo las canciones de ese deck
    ['A', 'B'].forEach(function (deck) {
        crearSortable(document.getElementById('playlistItems' + deck), '.queue-item', function (desde, hasta) {
            moverEnDeck(deck, desde, hasta);
            renderizarColas();
        });
    });
}

document.addEventListener('DOMContentLoaded', iniciarReordenarColas);
