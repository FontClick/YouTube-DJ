/* Entorno común de los tests: el HTML real de la app y versiones falsas de lo que viene de fuera
   (API de YouTube, Toastify, SweetAlert2, red). Se ejecuta antes de cada archivo de test. */
import fs from 'node:fs';
import path from 'node:path';
import { vi } from 'vitest';
import { crearReproductorFalso } from './reproductor.js';

// 0. jsdom no implementa innerText (los navegadores sí y la app lo usa mucho): equivalente con textContent
if (!('innerText' in HTMLElement.prototype) || Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'innerText') === undefined) {
    Object.defineProperty(HTMLElement.prototype, 'innerText', {
        get: function () { return this.textContent; },
        set: function (v) { this.textContent = v; },
        configurable: true,
    });
}

// 1. El <body> real de src/index.html (sin sus <script>), para que los módulos encuentren sus elementos
const html = fs.readFileSync(path.resolve(process.cwd(), 'src/index.html'), 'utf8'); // vitest se ejecuta desde la raíz
document.body.innerHTML = html.match(/<body[^>]*>([\s\S]*)<\/body>/)[1].replace(/<script[\s\S]*?<\/script>/g, '');

// 2. API de YouTube: estados y un constructor que devuelve un reproductor falso
globalThis.YT = {
    PlayerState: { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 },
    Player: function (contenedor, opciones) {
        var reproductor = crearReproductorFalso(opciones.videoId);
        if (opciones.events && opciones.events.onReady) {
            queueMicrotask(function () { opciones.events.onReady({ target: reproductor }); });
        }
        return reproductor;
    },
};

// 3. Librerías de CDN: solo lo que usa la app
globalThis.Toastify = vi.fn(function () { return { showToast: function () { return this; }, hideToast: function () {} }; });
globalThis.Swal = {
    fire: vi.fn(function () { return Promise.resolve({ isConfirmed: true }); }),
    isVisible: function () { return false; },
};

// 4. Sin red en los tests (noembed y similares)
globalThis.fetch = vi.fn(function () { return Promise.reject(new Error('Sin red en los tests')); });
