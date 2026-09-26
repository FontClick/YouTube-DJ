# DjFlow Studio 🎧

Mezclador DJ continuo con Auto-DJ, control real de audio y colas de reproducción (playlists) por Deck para YouTube.

## Características principales
- **Colas Continuas por Deck (Playlists)**: Agrega uno o múltiples enlaces a cada deck para que se toquen uno detrás del otro de forma continua y automatizada.
- **Control Real de Audio**: Modulación precisa de volumen (0% a 100%) mediante la API oficial de YouTube IFrame (`player.setVolume`).
- **Auto-DJ Programable**: Transición automática configurable (ej. 20s antes del final de la pista) con velocidad de fundido personalizable (ej. Club 12s).
- **Efectos de Transición (FX)**: Sintetizador Web Audio API con 6 efectos profesionales (Suave, Freno Vinilo, Ruido Riser, Drop Slam, Stutter Gate y Aleatorio).
- **Selector de Dirección y Modo Continuo**: Mezcla `A ➔ B`, `B ➔ A` y modo Ping-Pong en bucle para alternar canciones entre Decks sin interrupción.
- **Consola Cyberpunk Cockpit**: Monitoreo visual de niveles de volumen en tiempo real, HUD digital de cuenta regresiva, vúmetros y crossfader maestro interactivo.
- **Buscar en YouTube**: con **Iniciar sesión con Google**, escribe texto en cualquier campo de añadir pistas y elige el resultado (a la cola de YT Music o al DECK A/B).

## Estructura del proyecto

```
src/
├── index.html
├── css/style.css
└── js/                      (módulos ES; entrada: js/core/app.js)
    ├── core/     app.js · store.js (estado global) · keyboardController.js · avisoFile.js
    ├── dj/       deck.js · crossfader.js · mixer.js · monitor.js · effects.js · hotCues.js
    ├── youtube/  youtubeApi.js · googleAuth.js (sesión con Google) · busquedaYoutube.js (YouTube Data API)
    ├── ui/       playlist.js · ytmusic.js · views.js · notifications.js · animations.js · busqueda.js (panel de resultados)
    └── utils/    helpers.js · storage.js
```

El estado compartido vive en `store` (por ejemplo `store.volumeA`, `store.playlists`). Para depurar desde la consola del navegador: `store`.

## Estilos: CSS propio + Tailwind

- `src/css/style.css`: todo el diseño existente.
- **Tailwind** solo para componentes nuevos, con **prefijo `tw:`** para no chocar nunca con las clases existentes:
  `class="tw:flex tw:gap-2 tw:p-4 tw:rounded-lg tw:bg-surface tw:text-muted tw:hover:bg-elevated"`.
- Colores de la app disponibles como utilidades: `base`, `surface`, `elevated`, `input`, `subtle`, `highlight`,
  `cyan-primary`, `magenta-primary`, `green-accent`, `amber-accent`, `main`, `muted`, `dim`
  (p. ej. `tw:bg-surface`, `tw:text-cyan-primary`, `tw:border-highlight`). Fuentes: `tw:font-sans` (Outfit), `tw:font-mono`.
- Tras añadir o cambiar clases `tw:` en el HTML o el JS, recompila (el resultado `src/css/tailwind.out.css` se sube al repo,
  así `npm start` funciona sin compilar):

```bash
npm install          # solo la primera vez
npm run css:build    # compilar una vez
npm run css:watch    # o recompilar automáticamente mientras editas
```

## Diseño recreado con Tailwind (predeterminado)

El diseño completo existe en dos versiones **idénticas**; **Tailwind es el predeterminado** y un botón temporal **🎨 Diseño** (borde izquierdo de la pantalla) permite volver al CSS original; la elección se recuerda:

- **CSS**: `src/css/style.css`, el original, sin cambios.
- **Tailwind**: entrada `src/css/diseno-tailwind.css` → compilada a `diseno-tailwind.out.css`. Importa dos partes:
  - `diseno-tailwind.generado.css`: **generado** desde `style.css` (no editar). Mismos selectores y orden, cada declaración como utilidad de Tailwind con `@apply` (≈63 % escala/tokens, ≈26 % valor arbitrario tipo `tw:text-[13px]`, ≈10 % propiedad arbitraria para sombras, transiciones y animaciones).
  - `diseno-tailwind.responsive.css`: **diseño adaptable, solo en la versión Tailwind** (escrito a mano). En escritorio (≥ 1280px) no cambia nada; por debajo, variantes propias `media` (< 1280), `compacta` (< 1024), `movil` (< 768), `estrecha` (< 640), `vertical` (móvil/tablet en vertical) y `baja` (móvil en horizontal). Norma: **un solo `@apply` por regla**, para que Tailwind ordene las variantes y siempre gane la más estrecha.
- Si cambias `style.css`, regenera la parte generada (el diseño adaptable no se toca):

```bash
npm run diseno:generar   # herramientas/traducir-a-tailwind.js + compilación
```

- Verificado: estilo calculado de todos los elementos (y `::before/::after`) idéntico en las 3 vistas, vacías y en uso, más `:hover`/`:focus`/`:active` forzados; capturas iguales píxel a píxel.
- Cuando elijas una versión: para quedarte con Tailwind, borra `style.css`, el botón y `js/core/modoEstilos.js`, y edita `diseno-tailwind.css` directamente (deja de regenerarlo). Para quedarte con CSS, borra los archivos `diseno-tailwind*`, el botón y `modoEstilos.js`.

## Buscar en YouTube (Iniciar sesión con Google)

- Botón **Iniciar sesión** (logo de Google) en la barra superior de todas las vistas. Sin sesión, la app funciona igual pegando enlaces.
- Escribe texto (no un enlace) en el buscador de YT Music, en el campo de añadir a la cola o en el de un deck y pulsa Enter: si no hay sesión, se abre la ventana de Google en ese momento.
- **Sin backend y sin clave de API**: se usa [Google Identity Services](https://developers.google.com/identity/oauth2/web/guides/use-token-model) (flujo de token en el navegador) y cada petición a la YouTube Data API v3 la autoriza el token del usuario, con permiso **de solo lectura** (`youtube.readonly`). El token dura una hora y solo vive en memoria.
- El **Client ID** (`src/js/youtube/googleAuth.js`) es público por diseño. El secreto del cliente no se usa.
- Configuración en Google Cloud (proyecto `djmusicyt`): pantalla de consentimiento en modo **Prueba** (solo entran los usuarios de prueba añadidos allí, máx. 100) y **orígenes autorizados de JavaScript**: `http://localhost:3000`. Otro puerto, `127.0.0.1` o el dominio donde se publique hay que añadirlos al cliente de OAuth (en producción, con `https://`).
- **Cuota**: 10.000 unidades al día para toda la app; cada búsqueda cuesta 100 (≈100 búsquedas/día). Por eso solo se busca al pulsar Enter y las búsquedas repetidas se sirven de memoria. Si se agota, el panel lo explica y se renueva a medianoche (hora del Pacífico).
- Solo se muestran vídeos **insertables** (`videoEmbeddable=true`), los únicos que se pueden reproducir en el reproductor oficial.

## App instalable (PWA)

- Se puede **instalar** como aplicación: botón **⬇ Instalar app** en la barra superior (aparece cuando el navegador lo permite) o el icono de instalar de la barra de direcciones.
- **Sin conexión** la interfaz abre con la cola y los ajustes guardados; **reproducir necesita internet** (YouTube). Nunca se guarda contenido de YouTube.
- `src/sw.js`: los archivos de la app se piden **primero a la red** (siempre la última versión) y la copia guardada solo se usa sin conexión. Si cambias `sw.js`, sube `VERSION` para limpiar las copias antiguas.
- Para ver o borrar lo guardado: DevTools → Application → Service workers / Cache storage.

## Tests

```bash
npm test             # ejecutar todos los tests una vez
npm run test:watch   # re-ejecutarlos al guardar cambios
```

- **Vitest + jsdom**, en `tests/`. Cargan el HTML real de la app y simulan YouTube, Toastify, SweetAlert2 y la red (`tests/apoyo/`), así que no necesitan internet ni navegador.
- Cubren utilidades, crossfader, cola de YT Music (lineal, aleatorio, borrar, reordenar), hot cues y loops, guardado/restauración de la sesión, Stop/Mute, atajos de teclado y la búsqueda en YouTube con sesión de Google (Google y la API simulados en `tests/apoyo/google.js`). Incluyen como regresión los errores corregidos (p. ej. que pulsar **Mezclar** varias veces duplicaba canciones).
- Versiones fijadas a **Vitest 4 / jsdom 27** porque las más nuevas exigen Node 22+; con Node 22 se pueden actualizar.

## Cómo ejecutar localmente

Debido a que YouTube requiere un origen web válido (`http://localhost`) para habilitar los reproductores incrustados:

### Opción 1: Con Python
```bash
python3 -m http.server 3000 -d src
```

### Opción 2: Con NPM
```bash
npm start
```

Luego abre en tu navegador:
👉 **[http://localhost:3000](http://localhost:3000)**
