# Plan de implementación por etapas — DjFlow Studio

Guía para que un agente de IA (Gemini, Claude, etc.) lleve el proyecto actual hacia lo que pide `InstruccionesBasicas.md`, **solo frontend** (sin backend ni base de datos).

---

## 0. Reglas para el agente (leer antes de cada etapa)

1. **Una etapa por sesión.** No mezclar etapas. Al terminar una etapa: probar, hacer commit y parar.
2. **No cambiar comportamiento** salvo lo que la etapa pide. Nada de "mejoras" extra, renombres ni reformateo de código que no se toca.
3. **Buscar por nombre, no por número de línea.** Los números cambian. Usa `grep -n "function nombreFuncion" <archivo>` para ubicar código.
4. **Idioma:** comentarios, textos de UI y mensajes en español, igual que el código actual.
5. **Estilo JS:** el código existente usa `var`, funciones globales y `function nombre() {}`. Mantener ese estilo hasta la Etapa 8.
6. **Librerías solo por CDN** (`cdn.jsdelivr.net`), con versión mayor fijada (`@11`, `@3`…). No usar `npm install` salvo en las etapas 10 y 12.
7. **Prohibido:** descargar audio/video de YouTube, poner claves de API en el frontend, añadir backend o base de datos.
8. **Cómo probar** (en todas las etapas):
   ```bash
   npm start            # sirve en http://localhost:3000
   ```
   Abrir en el navegador, recargar con `Ctrl+Shift+R`, abrir la consola (F12) y comprobar que **no hay errores rojos**. Probar las 3 vistas: Clásica, DJ Hardware y YT Music.
9. **Commit al final de cada etapa**, en una rama propia:
   ```bash
   git checkout -b etapa-N-nombre
   git add -A && git commit -m "etapa N: <resumen>"
   ```

### Datos del proyecto actual (referencia)

- Todo vive en **un único archivo**: `youtube-dj-mixer.html` (~7.550 líneas). `index.html` es un **enlace simbólico** a ese archivo.
- Dentro hay: un bloque `<style>` (~3.700 líneas de CSS), el HTML, un `<script src="https://www.youtube.com/iframe_api">` y un `<script>` grande (~2.900 líneas, 96 funciones).
- El HTML usa **140 manejadores inline** (`onclick="..."`, `oninput="..."`) que llaman a funciones **globales**. Por eso el JS debe seguir siendo global hasta la Etapa 8.
- `onYouTubeIframeAPIReady()` **debe ser global**: la API de YouTube la llama por nombre.
- Variables globales clave: `playerA`, `playerB`, `volumeA`, `volumeB`, `isCrossfading`, `playlists` (`{A:[], B:[]}`), `currentTrackIndex`, `currentStudioViewMode` (`'classic' | 'hardware' | 'ytmusic'`), `ytmCurrentLinearIndex`, `ytmShuffleMode`, `ytmRepeatMode`, `selectedTransitionFX`, `triggerSecondsBeforeEnd`, `fadeDurationSeconds`, `autoDJActive`.
- "Deck activo" se calcula así en todo el código: `(volumeB > volumeA) ? 'B' : 'A'`.
- Claves de `localStorage` ya usadas: `djflow_view_mode`, `djflow_ytm_media_mode`. No cambiarlas.

---

## Resumen de etapas (de simple a complejo)

| # | Etapa | Dificultad | Depende de |
|---|---|---|---|
| 1 | Separar HTML, CSS y JS en archivos | Baja | — |
| 2 | Notificaciones: Toastify + SweetAlert2 | Baja | 1 |
| 3 | Mute por deck y botón Stop | Baja | 1 |
| 4 | Atajos de teclado | Baja-Media | 1 |
| 5 | Guardado en `localStorage` | Media | 1 |
| 6 | Animaciones de entrada con GSAP | Media | 1 |
| 7 | Hot cues y loops | Media | 4, 5 |
| 8 | Dividir el JS en módulos + `store.js` | Alta | 1–7 |
| 9 | Cola propia de YT Music + reordenar (SortableJS) | Alta | 8 |
| 10 | Tailwind CSS (solo para lo nuevo) | Media | 1 |
| 11 | PWA (manifest + service worker) | Media | 1 |
| 12 | Tests con Vitest | Media | 8 |

Fuera de alcance (necesitan backend): búsqueda con YouTube Data API, usuarios, Laravel/PostgreSQL. Mientras tanto, la carga sigue siendo pegando URLs o IDs.

---

## Etapa 1 — Separar HTML, CSS y JS

**Objetivo:** pasar de un archivo único a la estructura del plan, **sin cambiar ni una línea de lógica**.

**Estructura resultante:**
```
src/
├── index.html
├── css/
│   └── style.css
└── js/
    └── app.js
```

**Pasos:**

1. Crear la rama: `git checkout -b etapa-1-separar-archivos`.
2. Ejecutar este script desde la raíz del proyecto (hace la extracción de forma exacta, sin intervención manual):
   ```bash
   python3 - <<'EOF'
   import re, os, textwrap
   src = open('youtube-dj-mixer.html', encoding='utf-8').read()

   # 1) CSS: único bloque <style>...</style>
   m_css = re.search(r'\n[ \t]*<style>\n(.*?)\n[ \t]*</style>\n', src, re.S)
   assert m_css and src.count('<style>') == 1, 'Se esperaba un solo <style>'
   css = textwrap.dedent(m_css.group(1)).strip() + '\n'

   # 2) JS: único <script> sin atributo src
   m_js = re.search(r'\n[ \t]*<script>\n(.*?)\n[ \t]*</script>\n', src, re.S)
   assert m_js and len(re.findall(r'<script>', src)) == 1, 'Se esperaba un solo <script> inline'
   js = textwrap.dedent(m_js.group(1)).strip() + '\n'

   html = src.replace(m_css.group(0), '\n    <link rel="stylesheet" href="css/style.css">\n', 1)
   html = html.replace(m_js.group(0), '\n    <script src="js/app.js"></script>\n', 1)

   os.makedirs('src/css', exist_ok=True)
   os.makedirs('src/js', exist_ok=True)
   open('src/css/style.css', 'w', encoding='utf-8').write(css)
   open('src/js/app.js', 'w', encoding='utf-8').write(js)
   open('src/index.html', 'w', encoding='utf-8').write(html)
   print('OK', len(css.splitlines()), 'líneas CSS,', len(js.splitlines()), 'líneas JS')
   EOF
   ```
3. Verificar la sintaxis del JS: `node --check src/js/app.js` (no debe imprimir nada).
4. Comprobar en `src/index.html` que el orden de scripts al final del `<body>` es:
   ```html
   <script src="https://www.youtube.com/iframe_api"></script>
   <script src="js/app.js"></script>
   ```
   **No** añadir `type="module"` ni `defer` (rompería los `onclick` y el orden de carga).
5. Borrar los archivos viejos: `git rm index.html youtube-dj-mixer.html` (`index.html` es solo un enlace simbólico).
6. Actualizar `package.json`:
   ```json
   "scripts": {
     "start": "python3 -m http.server 3000 -d src",
     "serve": "npx serve src -p 3000"
   }
   ```
7. En `README.md`, sección "Cómo ejecutar localmente": cambiar `python3 -m http.server 3000` por `python3 -m http.server 3000 -d src`.

**Criterios de aceptación:**
- `http://localhost:3000` carga la app igual que antes, con el mismo aspecto en las 3 vistas.
- Cargar canciones, reproducir, mezclar y usar la cola de YT Music funciona igual.
- Consola sin errores. En la pestaña Red (Network), `css/style.css` y `js/app.js` responden 200.

**Commit:** `etapa 1: separar HTML, CSS y JS en src/`

---

## Etapa 2 — Notificaciones: Toastify + SweetAlert2

**Regla del plan:** **SweetAlert2 solo para confirmaciones.** Todo lo demás (avisos, errores, información) con **Toastify**.

**Archivos:** `src/index.html`, nuevo `src/js/ui/notifications.js`, `src/js/app.js`, `src/css/style.css`.

**Pasos:**

1. En `src/index.html`, dentro de `<head>`, **después** del `<link>` de `css/style.css`:
   ```html
   <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/toastify-js@1/src/toastify.min.css">
   ```
   Y antes de `<script src="js/app.js">`:
   ```html
   <script src="https://cdn.jsdelivr.net/npm/toastify-js@1"></script>
   <script src="https://cdn.jsdelivr.net/npm/sweetalert2@11"></script>
   <script src="js/ui/notifications.js"></script>
   ```
2. Crear `src/js/ui/notifications.js` (script clásico, funciones globales):
   ```js
   /* =========================================================================
      NOTIFICACIONES (Toastify) Y CONFIRMACIONES (SweetAlert2)
      ========================================================================= */
   // tipo: 'info' | 'exito' | 'error' | 'aviso'
   function notificar(mensaje, tipo) {
       if (!mensaje) return;
       var colores = {
           info:  'linear-gradient(135deg, #2b2b2b, #1c1c1c)',
           exito: 'linear-gradient(135deg, #00b35f, #00e676)',
           error: 'linear-gradient(135deg, #c62828, #ff5252)',
           aviso: 'linear-gradient(135deg, #ef6c00, #ffb300)'
       };
       Toastify({
           text: mensaje,
           duration: 2600,
           gravity: 'bottom',
           position: 'center',
           stopOnFocus: true,
           style: { background: colores[tipo] || colores.info, borderRadius: '9999px', fontSize: '13px' }
       }).showToast();
   }

   // Devuelve una Promise<boolean>. true = el usuario confirmó.
   function confirmar(titulo, texto, textoBoton) {
       return Swal.fire({
           title: titulo,
           text: texto || '',
           icon: 'warning',
           showCancelButton: true,
           confirmButtonText: textoBoton || 'Sí, continuar',
           cancelButtonText: 'Cancelar',
           reverseButtons: true,
           background: '#1c1c1c',
           color: '#ffffff',
           confirmButtonColor: '#ff5252',
           cancelButtonColor: '#3a3a3a'
       }).then(function (r) { return r.isConfirmed === true; });
   }
   ```
3. En `src/js/app.js`, reemplazar el **cuerpo** de `mostrarNotificacionFeedback(mensaje)` por:
   ```js
   notificar(mensaje, 'info');
   ```
   (Se mantiene el nombre de la función porque se llama desde muchos sitios.)
4. Reemplazar **todos** los `alert(...)`. Buscar con `grep -n "alert(" src/index.html src/js/app.js`. Tabla de sustitución:

   | Texto actual (resumido) | Dónde | Reemplazo |
   |---|---|---|
   | "Letras sincronizadas disponibles…" | `index.html`, botón LETRA | `notificar('Letras sincronizadas disponibles en próximas actualizaciones', 'info')` |
   | "Comentarios en vivo activados" | `index.html`, botón COMENTARIOS | `notificar('Comentarios en vivo: próximamente', 'info')` |
   | "Pistas recomendadas para la sesión" | `index.html`, botón RELACIONADO | `notificar('Pistas recomendadas: próximamente', 'info')` |
   | "Debes cargar canciones en ambos Decks…" | `ejecutarCrossfade` | `notificar('…mismo texto…', 'aviso')` |
   | "Por favor ingresa uno o varios enlaces…" | `agregarTrackOLista` | `notificar(…, 'aviso')` |
   | "No se reconoció ningún ID válido…" | `agregarTrackOLista` | `notificar(…, 'error')` |
   | "Por favor ingresa al menos una URL válida…" | `cargarAmbosDecksIniciales` | `notificar(…, 'aviso')` |
   | "Por favor pega al menos un enlace o ID…" | `ytmAgregarTracks` | `notificar(…, 'aviso')` |
   | "No se detectaron enlaces o IDs válidos…" | `ytmAgregarTracks` | `notificar(…, 'error')` |

   Al terminar, `grep -n "alert(" src/` no debe devolver nada.
5. Confirmaciones con SweetAlert2 (patrón: la acción va **dentro** del `.then`):
   - `limpiarPlaylist(deck)`: reemplazar `if (!confirm(...)) return;` por:
     ```js
     confirmar('¿Vaciar la cola del DECK ' + deck + '?', 'Se quitarán todas sus canciones.', 'Sí, vaciar').then(function (ok) {
         if (!ok) return;
         // ...resto del código original de la función...
     });
     ```
   - `eliminarTrackDePlaylist(deck, index, event)` y `ytmEliminarQueueItem(linearIndex, event)`: dejar el `stopPropagation()`/`preventDefault()` y las validaciones iniciales **fuera**, y envolver el resto en `confirmar('¿Eliminar esta canción?', '<título de la canción>', 'Sí, eliminar').then(...)`. Obtener el título desde `playlists[deck][index].title` o `ytmGetUnifiedQueue()[linearIndex].title`.
   - Al terminar, `grep -n "confirm(" src/js/app.js` solo debe encontrar llamadas a `confirmar(`.
6. En `src/css/style.css`, al final, asegurar que los avisos queden por encima de todo:
   ```css
   .toastify { z-index: 100000 !important; }
   .swal2-container { z-index: 100001 !important; }
   ```

**Criterios de aceptación:**
- No aparece ninguna ventana nativa del navegador (`alert`/`confirm`).
- Pulsar "Cargar" con el campo vacío muestra un aviso Toastify naranja.
- Eliminar una canción o vaciar una cola pide confirmación con SweetAlert2; "Cancelar" no borra nada.
- Los avisos de YT Music (modo lineal/aleatorio, etc.) salen como Toastify.

**Commit:** `etapa 2: notificaciones con Toastify y confirmaciones con SweetAlert2`

---

## Etapa 3 — Mute por deck y botón Stop

**Objetivo:** completar el MVP del plan (secciones "Deck A/B" y "Mixer").

**Archivos:** `src/index.html`, `src/js/app.js`.

**Pasos:**

1. En `app.js`, junto a `togglePlayDeck` y `reiniciarDeck` (sección "CONTROLES DE TRANSPORTE"), añadir:
   ```js
   var deckMuted = { 'A': false, 'B': false };

   function toggleMuteDeck(deck) {
       var player = (deck === 'A') ? playerA : playerB;
       if (!player || typeof player.mute !== 'function') {
           mostrarNotificacionFeedback('Carga primero una pista en DECK ' + deck);
           return;
       }
       deckMuted[deck] = !deckMuted[deck];
       if (deckMuted[deck]) player.mute(); else player.unMute();
       var btn = document.getElementById('btnMute' + deck);
       if (btn) {
           btn.classList.toggle('is-muted', deckMuted[deck]);
           btn.setAttribute('aria-pressed', deckMuted[deck] ? 'true' : 'false');
           btn.innerText = deckMuted[deck] ? '🔇 Mute' : '🔊 Mute';
       }
   }

   function stopDeck(deck) {
       var player = (deck === 'A') ? playerA : playerB;
       if (!player) return;
       try {
           if (typeof player.pauseVideo === 'function') player.pauseVideo();
           if (typeof player.seekTo === 'function') player.seekTo(0, true);
       } catch (e) {}
       actualizarBadgeEstado(deck, 'Detenido ⏹');
   }
   ```
   Se usa `pauseVideo + seekTo(0)` en vez de `stopVideo()` porque `stopVideo()` descarga el vídeo y rompe la mezcla posterior.
2. En `index.html`, localizar los botones de transporte de cada deck (buscar `onclick="reiniciarDeck('A')"` y `onclick="reiniciarDeck('B')"`) y añadir al lado, con la misma clase CSS que el botón de reiniciar:
   ```html
   <button type="button" class="<misma clase>" onclick="stopDeck('A')" title="Stop">⏹ Stop</button>
   <button type="button" class="<misma clase>" id="btnMuteA" onclick="toggleMuteDeck('A')" aria-pressed="false" title="Silenciar DECK A">🔊 Mute</button>
   ```
   Repetir para `B`.
3. En `style.css`, añadir: `.is-muted { opacity: 0.6; outline: 2px solid #ff5252; }` (el texto del botón también cambia, así no depende solo del color).

**Criterios de aceptación:** Mute silencia solo ese deck y el crossfader sigue funcionando; Stop detiene y vuelve a 0:00; ninguna otra función cambia.

**Commit:** `etapa 3: mute por deck y botón stop`

---

## Etapa 4 — Atajos de teclado

**Archivos:** nuevo `src/js/core/keyboardController.js`, `src/index.html`.

**Pasos:**

1. En `index.html`, añadir **después** de `js/app.js`:
   ```html
   <script src="js/core/keyboardController.js"></script>
   ```
2. Crear `src/js/core/keyboardController.js`:
   ```js
   /* =========================================================================
      ATAJOS DE TECLADO
      ========================================================================= */
   var deckSeleccionado = 'A'; // Deck al que apuntan ←/→, M y los hot cues

   function deckActivoAudio() {
       return (volumeB > volumeA) ? 'B' : 'A';
   }

   function moverCrossfaderPorTeclado(delta) {
       var slider = document.getElementById('masterCrossfader');
       if (!slider) return;
       var pos = Math.max(0, Math.min(100, parseInt(slider.value, 10) + delta));
       slider.value = pos;
       moverCrossfaderManual(pos);
   }

   document.addEventListener('keydown', function (e) {
       // No interferir cuando se escribe en un campo de texto
       var t = e.target;
       if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
       if (e.ctrlKey || e.metaKey || e.altKey) return;

       switch (e.key) {
           case ' ':
               e.preventDefault();
               if (currentStudioViewMode === 'ytmusic') ytmTogglePlayActiveDeck();
               else togglePlayDeck(deckActivoAudio());
               break;
           case 'a': case 'A':
               deckSeleccionado = 'A'; mostrarNotificacionFeedback('DECK A seleccionado'); break;
           case 'b': case 'B':
               deckSeleccionado = 'B'; mostrarNotificacionFeedback('DECK B seleccionado'); break;
           case 'ArrowLeft':
               e.preventDefault(); adelantarTrack(deckSeleccionado, -5); break;
           case 'ArrowRight':
               e.preventDefault(); adelantarTrack(deckSeleccionado, 5); break;
           case 'q': case 'Q':
               moverCrossfaderPorTeclado(-10); break;
           case 'w': case 'W':
               moverCrossfaderPorTeclado(10); break;
           case 'm': case 'M':
               toggleMuteDeck(deckSeleccionado); break;
           case '1': case '2': case '3': case '4':
               if (typeof dispararHotCue === 'function') dispararHotCue(deckSeleccionado, parseInt(e.key, 10));
               break;
       }
   });
   ```
   Nota: `adelantarTrack(deck, segundos)` ya existe en `app.js`. `dispararHotCue` llegará en la Etapa 7 (hasta entonces las teclas 1-4 no hacen nada).
3. Añadir una ayuda visible: un botón "⌨️" en la barra superior de cada vista que llame a:
   ```js
   function mostrarAyudaAtajos() {
       Swal.fire({ title: 'Atajos de teclado', background: '#1c1c1c', color: '#fff', html:
           '<table style="width:100%;text-align:left">' +
           '<tr><td><b>Espacio</b></td><td>Play/Pausa deck activo</td></tr>' +
           '<tr><td><b>A / B</b></td><td>Seleccionar deck</td></tr>' +
           '<tr><td><b>← / →</b></td><td>Retroceder / adelantar 5 s</td></tr>' +
           '<tr><td><b>Q / W</b></td><td>Crossfader hacia A / B</td></tr>' +
           '<tr><td><b>M</b></td><td>Mute deck seleccionado</td></tr>' +
           '<tr><td><b>1–4</b></td><td>Hot cues</td></tr></table>' });
   }
   ```
   (Es informativo, no una confirmación, pero un modal con tabla no cabe en un toast; es la única excepción permitida.)

**Criterios de aceptación:** cada tecla hace lo indicado; escribir en los campos de URL no dispara atajos; Espacio no hace scroll de la página.

**Commit:** `etapa 4: atajos de teclado`

---

## Etapa 5 — Guardado en `localStorage`

**Qué se guarda** (clave única `djflow_state_v1`, JSON):
```js
{
  playlists: { A: [...], B: [...] },   // solo {id, title, author, thumbnail, duration}
  currentTrackIndex: { A: n, B: n },
  ytmCurrentLinearIndex: n,
  ytmShuffleMode: bool,
  autoDJActive: bool,
  triggerSecondsBeforeEnd: n,
  fadeDurationSeconds: n,
  selectedTransitionFX: 'random' | ...,
  hotCues: { A: {}, B: {} }            // se usa en la Etapa 7
}
```

**Archivos:** nuevo `src/js/utils/storage.js`, `src/index.html`, `src/js/app.js`.

**Pasos:**

1. `index.html`: cargar `js/utils/storage.js` **después** de `js/app.js` y antes de `keyboardController.js`.
2. Crear `storage.js` con:
   ```js
   var STORAGE_KEY = 'djflow_state_v1';
   var guardarTimer = null;

   function leerEstadoGuardado() {
       try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || null; }
       catch (e) { return null; }
   }

   // Llamar tras cualquier cambio. Agrupa guardados en 400 ms para no escribir en cada tick.
   function guardarEstado() {
       clearTimeout(guardarTimer);
       guardarTimer = setTimeout(function () {
           var limpiar = function (lista) {
               return (lista || []).map(function (t) {
                   return { id: t.id, title: t.title, author: t.author, thumbnail: t.thumbnail, duration: t.duration };
               });
           };
           var estado = {
               playlists: { A: limpiar(playlists.A), B: limpiar(playlists.B) },
               currentTrackIndex: currentTrackIndex,
               ytmCurrentLinearIndex: ytmCurrentLinearIndex,
               ytmShuffleMode: ytmShuffleMode,
               autoDJActive: autoDJActive,
               triggerSecondsBeforeEnd: triggerSecondsBeforeEnd,
               fadeDurationSeconds: fadeDurationSeconds,
               selectedTransitionFX: selectedTransitionFX,
               hotCues: (typeof hotCues !== 'undefined') ? hotCues : { A: {}, B: {} }
           };
           try { localStorage.setItem(STORAGE_KEY, JSON.stringify(estado)); } catch (e) {}
       }, 400);
   }
   ```
3. **Restaurar:** en `app.js`, dentro de `onYouTubeIframeAPIReady()`, **antes** de `cambiarModoVista(savedMode)`, añadir `restaurarEstado();` y definir en `storage.js`:
   ```js
   function restaurarEstado() {
       var s = leerEstadoGuardado();
       if (!s) return;
       if (s.playlists) { playlists.A = s.playlists.A || []; playlists.B = s.playlists.B || []; }
       if (s.currentTrackIndex) currentTrackIndex = s.currentTrackIndex;
       if (typeof s.ytmCurrentLinearIndex === 'number') ytmCurrentLinearIndex = s.ytmCurrentLinearIndex;
       ytmShuffleMode = !!s.ytmShuffleMode;
       ytmRepeatMode = !ytmShuffleMode;
       if (typeof s.triggerSecondsBeforeEnd === 'number') setTriggerSeconds(s.triggerSecondsBeforeEnd);
       if (typeof s.fadeDurationSeconds === 'number') setFadeDuration(s.fadeDurationSeconds);
       if (s.selectedTransitionFX) setTransitionFX(s.selectedTransitionFX);
       if (s.hotCues && typeof hotCues !== 'undefined') hotCues = s.hotCues;

       // Cargar en CUE (sin sonar) la pista actual de cada deck
       ['A', 'B'].forEach(function (d) {
           var i = currentTrackIndex[d];
           if (playlists[d].length > 0) {
               if (i < 0 || i >= playlists[d].length) i = currentTrackIndex[d] = 0;
               isCueLoading[d] = true;
               crearOActualizarPlayer(d, playlists[d][i].id, true);
           }
           renderizarPlaylistUI(d);
       });
       renderizarYtmQueue();
       ytmActualizarRepeatShuffleUI();
   }
   ```
   Si `autoDJActive` guardado es `false`, llamar a `toggleAutoDJ()` una vez (revisar antes qué hace esa función con `grep -n "function toggleAutoDJ" -A5 src/js/app.js`).
4. **Disparar el guardado:** añadir `guardarEstado();` como **última línea** de estas funciones en `app.js`:
   `agregarTrackOLista`, `eliminarTrackDePlaylist` (dentro del `.then`), `limpiarPlaylist` (dentro del `.then`), `ytmAgregarTracks`, `ytmEliminarQueueItem` (dentro del `.then`), `finalizarCrossfade`, `ytmSelectQueueTrack`, `ytmToggleRepeat`, `ytmToggleShuffle`, `actualizarTriggerSeconds`, `actualizarFadeDuration`, `seleccionarFX`, `toggleAutoDJ`.
   **No** llamarlo desde `monitorLoop` (se ejecuta cada 300 ms).

**Criterios de aceptación:** añadir canciones, recargar la página → la cola sigue ahí, la canción actual queda cargada en pausa (no suena sola), y los ajustes (FX, tiempos, aleatorio) se conservan. Con `localStorage.clear()` en la consola y recarga, la app arranca vacía sin errores.

**Commit:** `etapa 5: persistencia en localStorage`

---

## Etapa 6 — Animaciones de entrada con GSAP

**Regla del plan:** animaciones **leves y solo de entrada**. Nada en bucle, nada que retrase el uso.

**Archivos:** `src/index.html`, nuevo `src/js/ui/animations.js`, `src/js/app.js`.

**Pasos:**

1. `index.html`: antes de `js/app.js` añadir `<script src="https://cdn.jsdelivr.net/npm/gsap@3/dist/gsap.min.js"></script>`; después de `js/app.js`, `<script src="js/ui/animations.js"></script>`.
2. Crear `animations.js`:
   ```js
   // Respeta usuarios con "reducir movimiento" activado en el sistema
   var animacionesActivas = !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

   function animarEntrada(selector, opciones) {
       if (!animacionesActivas || typeof gsap === 'undefined') return;
       var els = document.querySelectorAll(selector);
       if (!els.length) return;
       gsap.from(els, Object.assign({ opacity: 0, y: 12, duration: 0.35, ease: 'power2.out', stagger: 0.03, clearProps: 'opacity,transform' }, opciones || {}));
   }
   ```
3. Dónde llamarla (una línea al **final** de cada función):
   - `cambiarModoVista(modo)`: `animarEntrada('.deck-card, .ytm-queue-item', { stagger: 0.02 });` (verificar los nombres de clase reales con `grep -n "class=\"deck-card\|ytm-queue-item" src/`).
   - `ytmAgregarTracks` y `agregarTrackOLista`: animar **solo el último elemento añadido** de la lista, por ejemplo `animarEntrada('#ytmQueueList .ytm-queue-item:last-child')`.
   - **No** llamarla en `renderizarYtmQueue` en general: esa función se ejecuta en cada mezcla y haría parpadear toda la lista.
4. Usar `clearProps: 'opacity,transform'` (**no** `'all'`): `'all'` borra todos los estilos inline del elemento, incluidos los `!important` con los que YT Music muestra u oculta los decks.

**Criterios de aceptación:** al cambiar de vista y al añadir canciones hay una entrada suave (≤ 0,4 s); durante una mezcla nada parpadea; con "reducir movimiento" activado no hay animaciones.

**Commit:** `etapa 6: animaciones de entrada con GSAP`

---

## Etapa 7 — Hot cues y loops

**Base técnica:** solo `getCurrentTime()` y `seekTo()` de la API oficial (permitido por el plan). Los loops son por posición (inicio/fin), **sin** BPM.

**Archivos:** nuevo `src/js/dj/hotCues.js`, `src/index.html`, `src/css/style.css`, `src/js/app.js`.

**Pasos:**

1. `index.html`: cargar `js/dj/hotCues.js` después de `js/app.js` y **antes** de `storage.js`.
2. Crear `hotCues.js`:
   ```js
   // Hot cues por deck y por vídeo: hotCues[deck][videoId] = { 1: 12.4, 2: 48.7 }
   var hotCues = { A: {}, B: {} };
   var loops = { A: null, B: null }; // { start, end }

   function playerDe(deck) { return (deck === 'A') ? playerA : playerB; }
   function videoIdDe(deck) {
       var p = playerDe(deck);
       try { return p.getVideoData().video_id; } catch (e) { return null; }
   }

   // Clic normal: si no existe, lo guarda; si existe, salta. Shift+clic: borrar.
   function dispararHotCue(deck, n, borrar) {
       var p = playerDe(deck), vid = videoIdDe(deck);
       if (!p || !vid) { mostrarNotificacionFeedback('Carga una pista en DECK ' + deck); return; }
       hotCues[deck][vid] = hotCues[deck][vid] || {};
       var cues = hotCues[deck][vid];
       if (borrar) { delete cues[n]; }
       else if (cues[n] === undefined) { cues[n] = p.getCurrentTime(); mostrarNotificacionFeedback('Hot cue ' + n + ' guardado'); }
       else { p.seekTo(cues[n], true); }
       pintarHotCues(deck);
       if (typeof guardarEstado === 'function') guardarEstado();
   }

   function pintarHotCues(deck) {
       var cues = hotCues[deck][videoIdDe(deck)] || {};
       for (var n = 1; n <= 4; n++) {
           var btn = document.getElementById('hotCue' + deck + n);
           if (!btn) continue;
           var ok = cues[n] !== undefined;
           btn.classList.toggle('is-set', ok);
           btn.innerText = ok ? (n + ' · ' + formatearSegundos(Math.floor(cues[n]))) : String(n);
       }
   }

   function marcarLoop(deck, extremo) { // extremo: 'in' | 'out'
       var p = playerDe(deck); if (!p) return;
       var t = p.getCurrentTime();
       if (extremo === 'in') loops[deck] = { start: t, end: null };
       else if (loops[deck] && t > loops[deck].start) loops[deck].end = t;
       pintarLoop(deck);
   }

   function salirLoop(deck) { loops[deck] = null; pintarLoop(deck); }

   function pintarLoop(deck) {
       var btn = document.getElementById('loopExit' + deck);
       if (btn) btn.classList.toggle('is-active', !!(loops[deck] && loops[deck].end));
   }

   // Llamar desde monitorLoop (cada 300 ms)
   function comprobarLoops() {
       ['A', 'B'].forEach(function (d) {
           var l = loops[d], p = playerDe(d);
           if (!l || l.end === null || !p || typeof p.getCurrentTime !== 'function') return;
           if (p.getCurrentTime() >= l.end) p.seekTo(l.start, true);
       });
   }
   ```
   `formatearSegundos` ya existe en `app.js`.
3. En `app.js`, primera línea dentro de `monitorLoop()` después de `if (!isApiReady) return;`: `if (typeof comprobarLoops === 'function') comprobarLoops();`.
4. En `app.js`, al final de `onPlayerStateChange`: si `state === YT.PlayerState.CUED` o `PLAYING`, llamar `pintarHotCues(deck)` (cambia de vídeo → se ven sus cues). Al cargar un vídeo nuevo, llamar `salirLoop(deck)` al inicio de `crearOActualizarPlayer`.
5. `index.html`: en cada deck (vista Clásica y Hardware; en Hardware ya hay "pads", reutilizar su contenedor), añadir:
   ```html
   <div class="hotcue-row">
     <button type="button" class="hotcue-btn" id="hotCueA1" onclick="dispararHotCue('A', 1, event.shiftKey)">1</button>
     <!-- … 2, 3, 4 … -->
     <button type="button" class="hotcue-btn" onclick="marcarLoop('A','in')">IN</button>
     <button type="button" class="hotcue-btn" onclick="marcarLoop('A','out')">OUT</button>
     <button type="button" class="hotcue-btn" id="loopExitA" onclick="salirLoop('A')">EXIT</button>
   </div>
   ```
   Repetir para `B`. Estilos en `style.css` (`.hotcue-btn`, `.hotcue-btn.is-set`, `.hotcue-btn.is-active`) reutilizando colores existentes (`var(--...)` del `:root`).

**Criterios de aceptación:** guardar cue 1, avanzar, pulsar 1 → vuelve al punto; Shift+clic lo borra; la tecla `1` hace lo mismo que el botón; IN/OUT repite el tramo hasta EXIT; los cues sobreviven a recargar (Etapa 5).

**Commit:** `etapa 7: hot cues y loops`

---

## Etapa 8 — Dividir el JS en módulos + `store.js`

**Objetivo:** llegar a la estructura de archivos de la sección 4 del plan. Es la etapa más delicada: hacerla en **sub-pasos**, probando y haciendo commit después de cada uno.

**Problema a resolver:** con `type="module"` las funciones dejan de ser globales y los 140 `onclick` del HTML fallarían. Solución en dos fases:

- **Fase A (esta etapa):** módulos ES + exportar a `window` las funciones que usa el HTML.
- **Fase B (opcional, más adelante):** sustituir los `onclick` por `addEventListener`.

**Estructura objetivo** (mover código por secciones; los títulos `/* ===== TÍTULO ===== */` de `app.js` indican los cortes):

| Archivo nuevo | Sección de `app.js` que recibe |
|---|---|
| `js/core/store.js` | "VARIABLES GLOBALES DEL MOTOR DJ" + `playlists`, `currentTrackIndex`, variables `ytm*` |
| `js/dj/effects.js` | "SINTETIZADOR WEB AUDIO API" (`WebAudioFXEngine`) |
| `js/youtube/youtubeApi.js` | "INICIALIZACIÓN DE LA API DE YOUTUBE", "MANEJO DE ESTADOS DE REPRODUCCIÓN" |
| `js/dj/monitor.js` | "MONITOR EN TIEMPO REAL" (reloj, cuenta regresiva y disparo del Auto-DJ) |
| `js/dj/deck.js` | "ADELANTAR, RETROCEDER…", "CONTROLES DE TRANSPORTE…", `toggleMuteDeck`, `stopDeck` (el plan pide `deckA.js`/`deckB.js`; usar **un solo** `deck.js` con parámetro `deck`, evita duplicar código) |
| `js/dj/crossfader.js` | "MOTOR DE CROSSFADE", "CONTROL MANUAL DEL CROSSFADER" |
| `js/dj/mixer.js` | "CONFIGURACIÓN Y SELECTORES", "VÚMETRO DE LEDS" |
| `js/dj/hotCues.js` | ya existe (Etapa 7) |
| `js/ui/playlist.js` | "SISTEMA DE PLAYLIST / COLA CONTINUA" |
| `js/ui/views.js` | "MOTOR DE VISTA DUAL", "ANIMACIÓN DEL CANVAS DE ONDA" |
| `js/ui/ytmusic.js` | "VISTA YOUTUBE MUSIC", "SISTEMA DE COLA UNIFICADA…" |
| `js/ui/notifications.js`, `js/ui/animations.js` | ya existen |
| `js/utils/helpers.js` | "UTILIDADES (PARSER DE YOUTUBE & FORMATO DE TIEMPO)" |
| `js/utils/storage.js`, `js/core/keyboardController.js` | ya existen |
| `js/core/app.js` | punto de entrada: importa todo, publica en `window` y carga la API de YouTube |
| `js/core/avisoFile.js` | aviso de `file://`. **Script clásico, no módulo**: los módulos no cargan desde `file://` |

**Pasos:**

1. **`store.js`**: un único objeto de estado exportado, en lugar de variables sueltas:
   ```js
   export const store = {
       playerA: null, playerB: null, isApiReady: false,
       autoDJActive: true, currentDirection: 'A_to_B', isCrossfading: false, crossfadeInterval: null,
       triggerSecondsBeforeEnd: 20, fadeDurationSeconds: 12,
       selectedTransitionFX: 'random', currentActiveFX: 'smooth',
       volumeA: 100, volumeB: 0,
       playlists: { A: [], B: [] }, currentTrackIndex: { A: -1, B: -1 },
       isCueLoading: { A: false, B: false },
       currentStudioViewMode: 'classic',
       ytmRepeatMode: true, ytmShuffleMode: false, ytmCurrentLinearIndex: 0
       // … resto de variables globales listadas en "Datos del proyecto actual"
   };
   ```
   En cada módulo, sustituir `volumeA` por `store.volumeA`, etc. Hacerlo con búsqueda-reemplazo **por palabra completa** (`\bvolumeA\b`) y revisar cada cambio.
2. Cada módulo: `import { store } from '../core/store.js';` y `export function ...` para lo que otros módulos necesiten.
3. **`js/core/app.js`** (entrada):
   ```js
   import * as deck from '../dj/deck.js';
   import * as crossfader from '../dj/crossfader.js';
   // … resto de módulos …

   // Puente temporal: el HTML usa onclick="funcion()" y la API de YouTube
   // llama a window.onYouTubeIframeAPIReady. Publicar esas funciones en window.
   Object.assign(window, deck, crossfader /* , … */);
   ```
   Para saber qué funciones publicar: `grep -oE 'on[a-z]+="[a-zA-Z]+\(' src/index.html | sed -E 's/.*="//; s/\($//' | sort -u`.
4. `index.html`: sustituir todos los `<script src="js/...">` propios por **uno solo**:
   ```html
   <script type="module" src="js/core/app.js"></script>
   ```
   Mantener los `<script>` de CDN (Toastify, SweetAlert2, GSAP) **antes** del módulo. **Quitar** el `<script>` de `iframe_api` del HTML y cargarlo desde `core/app.js` después de publicar las funciones en `window`; si no, la API (cacheada) puede llamar a `onYouTubeIframeAPIReady` antes de que exista y la app no arranca:
   ```js
   var scriptYouTube = document.createElement('script');
   scriptYouTube.src = 'https://www.youtube.com/iframe_api';
   document.head.appendChild(scriptYouTube);
   ```
5. Orden de sub-pasos recomendado (commit tras cada uno): `helpers` → `effects` → `store` → `deck` → `crossfader` → `mixer` → `playlist` → `views` → `ytmusic` → `youtubeApi` → `app.js` como entrada.

**Criterios de aceptación:** mismas pruebas que la Etapa 1 más las de las etapas 2-7; `window.onYouTubeIframeAPIReady` existe; consola sin `ReferenceError`.

**Commit:** `etapa 8: modularizar JS y centralizar estado en store.js`

---

## Etapa 9 — Cola propia de YT Music + reordenar

**Problema actual:** la cola de YT Music no existe como lista propia. `ytmGetUnifiedQueue()` la **fabrica** intercalando `playlists.A` y `playlists.B` (A0, B0, A1, B1…). Consecuencias: no se puede reordenar de forma natural y cualquier cambio en las playlists de los decks mueve posiciones en la cola.

**Pasos:**

1. En `store.js` añadir `ytmQueue: []` (array de `{id, title, author, thumbnail, duration}`).
2. `ytmAgregarTracks`: añadir a `store.ytmQueue` en vez de repartir entre `playlists.A/B`.
3. `ytmGetUnifiedQueue()`: devolver `store.ytmQueue` (mantener el nombre de la función para no tocar a quienes la llaman).
4. `ytmTransicionarAIndex` y `ytmPreCueFollowingTrack`: ya **no** modifican `playlists` (corregido anteriormente); solo cargan el vídeo por ID en el deck libre. Revisar que siga así.
5. `ytmEliminarQueueItem`: `store.ytmQueue.splice(linearIndex, 1)` y ajustar `ytmCurrentLinearIndex` igual que ahora.
6. Guardar `ytmQueue` en `localStorage` (Etapa 5): añadirlo a `guardarEstado` / `restaurarEstado`.
7. **Reordenar con SortableJS:** CDN `https://cdn.jsdelivr.net/npm/sortablejs@1/Sortable.min.js`. Tras el primer `renderizarYtmQueue`, una sola vez:
   ```js
   Sortable.create(document.getElementById('ytmQueueList'), {
       animation: 150,
       onEnd: function (ev) {
           if (ev.oldIndex === ev.newIndex) return;
           var actual = store.ytmQueue[store.ytmCurrentLinearIndex];
           var item = store.ytmQueue.splice(ev.oldIndex, 1)[0];
           store.ytmQueue.splice(ev.newIndex, 0, item);
           store.ytmCurrentLinearIndex = store.ytmQueue.indexOf(actual); // la canción que suena sigue marcada
           renderizarYtmQueue();
           guardarEstado();
       }
   });
   ```
   Las playlists de las vistas Clásica/Hardware pueden reordenarse igual (una instancia de Sortable por lista, moviendo el elemento en `store.playlists[deck]` y ajustando `store.currentTrackIndex[deck]`).
8. En `onPlayerStateChange`, caso `ENDED`: si `store.currentStudioViewMode === 'ytmusic'`, llamar `ytmAvanzarSiguienteEnCola(false)` en lugar de `avanzarSiguienteTrackEnCola(deck, false)`.

**Criterios de aceptación:** en YT Music, la cola muestra exactamente lo añadido y en ese orden; arrastrar cambia el orden y "Mezclar ahora" respeta el nuevo orden; la canción que suena sigue resaltada tras reordenar; recargar conserva el orden.

**Commit:** `etapa 9: cola propia de YT Music y reordenar con SortableJS`

---

## Etapa 10 — Tailwind CSS (solo para lo nuevo) — HECHA

**Decisión:** **no** reescribir las ~3.700 líneas de CSS existentes (alto riesgo de romper el diseño, mucho coste). Tailwind se usa para componentes nuevos y se migra CSS viejo solo cuando se toque esa parte.

**Cómo quedó** (ver también la sección "Estilos" del README):

1. `npm install -D tailwindcss @tailwindcss/cli` (v4).
2. `src/css/tailwind.css`: solo capas `theme` y `utilities` (**sin preflight**), **prefijo `tw:`** y **`source(none)`** con `@source` explícitos a `../index.html` y `../js`.
   - Sin prefijo, Tailwind generaba `.block`, `.flex`, `.hidden`, `.container`… a partir de palabras del JS y comentarios, y cualquier elemento futuro con esas clases habría recibido estilos sin querer.
   - Sin `source(none)`, escanearía también este plan y el README.
   - `@theme inline` expone la paleta de la app: `tw:bg-surface`, `tw:text-muted`, `tw:border-highlight`, `tw:text-cyan-primary`…
3. En `style.css`, el reset global `* { margin: 0; padding: 0; box-sizing }` pasa a `@layer base`. Las reglas sin capa siempre ganan a las que están en capas, así que sin esto `tw:p-*` y `tw:m-*` no funcionaban. Verificado con comparación píxel a píxel de las 3 vistas: sin cambios visibles.
4. Scripts `css:build` (minificado) y `css:watch`. `src/css/tailwind.out.css` se sube al repo para que `npm start` funcione sin compilar.
5. `index.html` carga `css/tailwind.out.css` **antes** de `css/style.css`.

## Etapa 11 — PWA — HECHA

**Regla del plan:** cachear **solo los archivos de la app**. Nunca contenido de YouTube.

**Cómo quedó:**

1. `src/manifest.json` (nombre, colores, `display: standalone`) e iconos en `src/assets/icons/` (192, 512, *maskable* 512, *apple-touch* 180 y favicon 32), generados con los colores de la app.
2. `src/sw.js`:
   - Archivos de la app: **red primero** (con `cache: 'no-cache'` para revalidar) y copia guardada sin conexión. Con "caché primero" se verían versiones viejas mientras el proyecto cambia.
   - Librerías de CDN y Google Fonts: copia guardada + actualización en segundo plano. Son de la app, no contenido de YouTube, y sin ellas la interfaz sin conexión se vería rota.
   - YouTube, noembed y cualquier otro origen: no se interceptan ni se guardan.
   - Sin lista de archivos a mano: `js/core/pwa.js` envía al service worker la lista de recursos que cargó la página (`performance.getEntriesByType('resource')`).
3. `js/core/pwa.js`: registro del service worker, botón **Instalar app** (primer componente con Tailwind, clases `tw:`), avisos de conexión y vista guardada aunque YouTube no cargue.
   - `navigator.onLine` no es fiable (puede decir "conectado" sin internet): si la API de YouTube no responde en 6 s, se avisa y se aplica la vista igualmente.
4. Arreglos encontrados al probar sin conexión: el `onerror` de las miniaturas reintentaba en bucle infinito si la imagen de respaldo también fallaba (ahora `this.onerror=null`); `tw:hidden` + `tw:inline-flex` a la vez no ocultaban el botón (ahora se intercambian).

## Etapa 12 — Tests con Vitest — HECHA

**Cómo quedó:** `npm test` (ver también la sección "Tests" del README).

1. `npm install -D vitest jsdom`: **Vitest 4 / jsdom 27**, porque Vitest 5 y jsdom 30 exigen Node 22+ y el equipo tiene Node 20. Configuración en `vitest.config.mjs`.
2. `tests/apoyo/`: carga el `<body>` real de `src/index.html`, simula la API de YouTube (reproductor falso con estado), Toastify, SweetAlert2 y `fetch`, añade `innerText` (jsdom no lo implementa) y reinicia el `store` entre tests.
3. 68 tests en 6 archivos: `helpers`, `crossfader`, `ytmQueue` (lineal, aleatorio, fin de canción, borrar con confirmación, reordenar, escape de títulos), `hotCues` (cues y loops), `storage` (ida y vuelta, migración, datos corruptos) y `deck` (Stop/Mute y atajos).
4. Incluyen como regresión los errores corregidos durante el plan (duplicados al pulsar Mezclar, bucle de miniaturas, borrar la canción equivocada con el diálogo abierto...). Comprobado reintroduciéndolos: los tests fallan.

## Etapa 13 — Iniciar sesión con Google y buscar en YouTube — HECHA

**Objetivo:** buscar vídeos directamente en YouTube desde la app, **sin backend y sin clave de API** (regla 7).

**Cómo quedó:**

1. **Google Cloud** (proyecto `djmusicyt`, gratis y sin facturación): YouTube Data API v3 habilitada; pantalla de consentimiento *Externo* en modo **Prueba** con usuarios de prueba; cliente OAuth *Aplicación web* con origen `http://localhost:3000`. Permisos registrados: `openid`, `email`, `profile`, `youtube.readonly` (y `youtube`, reservado para un futuro "Exportar a YouTube").
2. `js/youtube/googleAuth.js`: **Google Identity Services**, flujo de token (`initTokenClient`). El token dura ~1 h, vive solo en memoria y se renueva al caducar. Se pide solo `youtube.readonly` (solo lectura). Si el usuario desmarca el permiso de YouTube, no hay sesión.
   - **Excepción a la regla 6:** la librería se carga desde `accounts.google.com/gsi/client` (no existe en jsDelivr), igual que `iframe_api` de YouTube. Se carga al arrancar para que la ventana de Google se abra en el mismo clic (si no, el navegador la bloquea).
   - Google no siempre avisa cuando el usuario cierra la ventana (Cross-Origin-Opener-Policy): pulsar de nuevo siempre vuelve a abrirla.
3. `js/youtube/busquedaYoutube.js`: `search.list` (100 unidades) con `type=video` y `videoEmbeddable=true` + `videos.list` (1 unidad) para las duraciones. Búsquedas repetidas desde memoria. Errores traducidos a códigos: sesión caducada (401), cuota agotada, sin permiso, red.
4. `js/ui/busqueda.js`: panel de resultados (Tailwind, `tw:`) y botón de sesión en las dos cabeceras (el avatar "H" de ejemplo de YT Music pasa a ser el real). Texto que no es un enlace en el buscador de YT Music, en "Añadir a la cola" o en el campo de un deck → búsqueda. En YT Music: **+ Cola**; en Clásica/Hardware: **+ A / + B**. Pegar enlaces funciona igual que antes y no pide sesión.
   - `ytmAgregarTracks` y `agregarTrackOLista` se dividen: la parte que añade pistas (`ytmAgregarPistasACola`, `agregarPistasADeck`) acepta título y duración ya conocidos y no consulta noembed.
5. Tests: `busquedaYoutube`, `googleAuth` y `busqueda` (44 nuevos, 112 en total), con Google y la API simulados en `tests/apoyo/google.js`.

**Pendiente / ideas:** importar playlists y "Me gusta" de YouTube (1 unidad por página); "Exportar a YouTube" pidiendo `youtube` solo al usarlo (autorización incremental); al publicar, añadir el origen `https://` al cliente OAuth y, para abrirlo a cualquiera, pedir la verificación de Google.

## Checklist final contra `InstruccionesBasicas.md`

- [x] Estructura `src/` con `css/`, `js/core`, `js/dj`, `js/youtube`, `js/ui`, `js/utils`, `assets/` (Etapas 1, 8)
- [x] SweetAlert2 solo para confirmaciones, Toastify para el resto (Etapa 2)
- [x] Mute por deck, Stop (Etapa 3)
- [x] Atajos: Espacio, A, B, ←/→, Q, W, M, 1-3 (Etapas 4, 7)
- [x] localStorage: configuración, playlist, hot cues (Etapa 5)
- [x] GSAP leve y solo de entrada (Etapa 6)
- [x] Hot cues y loops por posición (Etapa 7)
- [x] Estado global en `store.js` (Etapa 8)
- [x] Reordenar playlist (Etapa 9)
- [x] Tailwind (Etapa 10)
- [x] PWA sin cachear contenido de YouTube (Etapa 11)
- [x] Tests unitarios (Etapa 12)
- [x] Sin claves de API en el frontend, sin descargas de YouTube (siempre; verificado al terminar la etapa 12 y de nuevo en la 13: la búsqueda usa el token OAuth del usuario, no una clave)
