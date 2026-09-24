  YouTube DJ - Plan de Proyecto body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; line-height: 1.6; color: #333; max-width: 900px; margin: 0 auto; padding: 2rem; background-color: #f9fafb; } .container { background-color: #ffffff; padding: 2rem 3rem; border-radius: 8px; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1); } h1 { border-bottom: 2px solid #eaecef; padding-bottom: 0.3em; color: #111; } h2 { border-bottom: 1px solid #eaecef; padding-bottom: 0.3em; margin-top: 1.5em; color: #222; } h3 { margin-top: 1.2em; color: #444; } ul { padding-left: 1.5em; } li { margin-bottom: 0.25em; } pre { background-color: #2d2d2d; color: #f8f8f2; padding: 1rem; border-radius: 6px; overflow-x: auto; font-family: "Courier New", Courier, monospace; font-size: 0.9em; } table { width: 100%; border-collapse: collapse; margin: 1rem 0; } th, td { border: 1px solid #dfe2e5; padding: 8px 12px; text-align: left; } th { background-color: #f6f8fa; } hr { border: 0; border-top: 1px solid #eaecef; margin: 2rem 0; }

YouTube DJ Web App — Plan de Proyecto
=====================================

1\. Visión del proyecto
-----------------------

Crear una aplicación web tipo DJ que utilice los reproductores oficiales de YouTube como fuente de música/video y agregue una interfaz de mezcla encima.

La aplicación **no descargará ni extraerá el audio de YouTube**. La reproducción se realizará mediante los mecanismos oficiales disponibles para insertar y controlar videos de YouTube.

### Objetivo principal

Permitir al usuario:

*   Buscar o cargar videos de YouTube.
*   Utilizar dos decks independientes.
*   Reproducir dos canciones/videos.
*   Mezclar ambos decks mediante un crossfader.
*   Controlar volumen, reproducción y posición.
*   Crear loops y hot cues cuando sea técnicamente viable.
*   Incorporar efectos DJ progresivamente.
*   Utilizar teclado y controles visuales para realizar mezclas.

* * *

2\. Alcance del MVP
-------------------

La primera versión debe concentrarse en una experiencia DJ funcional, sin intentar construir desde el inicio un clon completo de VirtualDJ, Serato o rekordbox.

### MVP — Funcionalidades

#### Deck A

*   Cargar video de YouTube.
*   Play / Pause.
*   Stop.
*   Seek.
*   Control de volumen.
*   Mostrar título.
*   Mostrar miniatura.
*   Mostrar duración.
*   Mostrar tiempo actual.
*   Estado de reproducción.

#### Deck B

Mismas funcionalidades que Deck A.

#### Mixer

*   Volumen Deck A.
*   Volumen Deck B.
*   Crossfader A ↔ B.
*   Master volume.
*   Botón de mute para cada deck.
*   Botón de sincronización básica.

#### Búsqueda

*   Campo de búsqueda.
*   Resultados de YouTube.
*   Seleccionar resultado.
*   Enviar resultado a Deck A.
*   Enviar resultado a Deck B.

#### Playlist

*   Agregar canciones/videos.
*   Reordenar.
*   Eliminar.
*   Cargar siguiente canción.
*   Diferenciar playlist de Deck A y Deck B si resulta necesario.

#### Atajos

Tecla

Acción

Space

Play/Pause deck activo

A

Deck A

B

Deck B

← / →

Seek

Q

Crossfader hacia A

W

Crossfader hacia B

M

Mute

1

Hot Cue 1

2

Hot Cue 2

3

Hot Cue 3

Los atajos podrán modificarse posteriormente.

* * *

3\. Arquitectura propuesta
--------------------------

### Frontend

#### Stack recomendado

*   HTML5
*   Tailwind CSS
*   JavaScript ES6+
*   YouTube IFrame Player API
*   GSAP (Animaciones UI)
*   SweetAlert2 (Confirmaciones)
*   Toastify JS (Notificaciones)

**Notas importantes sobre la interfaz:**

*   **Animaciones (GSAP):** Las animaciones deben ser leves y aplicarse solo para la entrada de elementos, con el objetivo de que la aplicación no se vea tan seca sin llegar a sobrecargar la experiencia.
*   **Alertas (SweetAlert2 y Toastify):** El uso de SweetAlert2 queda destinado para usos exclusivos de confirmaciones (ej. "¿Estás seguro de eliminar esta canción?"). Para los demás mensajes y notificaciones generales, se utilizará Toastify JS.

La primera versión puede ser completamente frontend.

#### Estructura de la aplicación

YouTube DJ
│
├── HTML5
│
├── Tailwind CSS
│
├── JavaScript ES6+
│   │
│   ├── YouTube API
│   ├── Deck A
│   ├── Deck B
│   ├── Mixer
│   ├── Crossfader
│   ├── Playlist
│   ├── Hot Cues
│   └── Keyboard Controller
│
├── GSAP
│   └── Animaciones UI (leves, solo de entrada)
│
├── SweetAlert2
│   └── Mensajes / confirmaciones (uso exclusivo)
│
└── Toastify JS
    └── Notificaciones rápidas

* * *

4\. Arquitectura de archivos
----------------------------

src/
│
├── index.html
│
├── css/
│   └── style.css (Directivas de Tailwind)
│
├── js/
│   │
│   ├── core/
│   │   ├── app.js
│   │   ├── store.js (Estado global)
│   │   └── keyboardController.js
│   │
│   ├── dj/
│   │   ├── deckA.js
│   │   ├── deckB.js
│   │   ├── mixer.js
│   │   ├── crossfader.js
│   │   ├── hotCues.js
│   │   └── effects.js
│   │
│   ├── youtube/
│   │   ├── youtubeApi.js
│   │   └── search.js
│   │
│   ├── ui/
│   │   ├── playlist.js
│   │   ├── animations.js (Configuración GSAP)
│   │   └── notifications.js (SweetAlert2 & Toastify)
│   │
│   └── utils/
│       ├── helpers.js
│       └── storage.js
│
└── assets/
    ├── img/
    └── icons/

* * *

5\. Modelo conceptual
---------------------

La aplicación debe tratar cada reproductor como un **Deck**.

Deck
│
├── id
├── youtubeVideoId
├── title
├── thumbnail
├── duration
├── currentTime
├── volume
├── muted
├── playing
├── playbackRate
├── loop
├── loopStart
├── loopEnd
├── hotCues\[\]
└── state

Ejemplo:

{
  id: "A",
  youtubeVideoId: "xxxxxxxxxxx",
  title: "Song",
  volume: 100,
  muted: false,
  playing: true,
  playbackRate: 1,
  loop: false,
  hotCues: \[\]
}

* * *

6\. Estado global
-----------------

Se recomienda implementar un módulo de estado global en Vanilla JS (store.js).

Global Store
│
├── deckA
├── deckB
├── activeDeck
├── crossfader
├── masterVolume
├── effects
├── playlist
└── settings

Esto permitirá que los controles de la interfaz puedan modificar los decks sin crear dependencias innecesarias entre módulos.

* * *

7\. YouTube
-----------

### Reproductores

Cada Deck utilizará un reproductor oficial de YouTube.

Deck A
   ↓
YouTube Player API

Deck B
   ↓
YouTube Player API

Funciones principales:

*   loadVideoById()
*   playVideo()
*   pauseVideo()
*   stopVideo()
*   seekTo()
*   setVolume()
*   mute()
*   unMute()
*   setPlaybackRate()
*   getCurrentTime()
*   getDuration()

La implementación debe mantenerse dentro de las capacidades permitidas por la API oficial.

* * *

8\. Búsqueda de videos
----------------------

La aplicación necesitará una capa de búsqueda.

### Primera opción

Utilizar la API oficial de YouTube Data API cuando sea necesario realizar búsquedas desde la aplicación.

Usuario
   ↓
Busca canción
   ↓
YouTube API
   ↓
Resultados
   ↓
Selecciona canción
   ↓
Deck A / Deck B

### Alternativa

Permitir que el usuario pegue directamente una URL de YouTube.  
Esto reduce dependencias y puede utilizarse desde el MVP.

* * *

9\. Crossfader
--------------

El crossfader será uno de los elementos centrales.

A                         B
|-------------------------|
              ●

Conceptualmente:

crossfader = 0
→ Deck A máximo
→ Deck B mínimo

crossfader = 0.5
→ ambos decks

crossfader = 1
→ Deck B máximo
→ Deck A mínimo

Importante: El comportamiento exacto dependerá de las capacidades del reproductor y del método utilizado para controlar el volumen.

* * *

10\. Mixer
----------

El mixer debe tener una apariencia similar a una consola DJ.

        DECK A             DECK B

       ┌───────┐          ┌───────┐
GAIN   │   ●   │     GAIN │   ●   │
       │       │          │       │
LOW    │   ●   │     LOW  │   ●   │
MID    │   ●   │     MID  │   ●   │
HIGH   │   ●   │     HIGH │   ●   │
       │       │          │       │
VOL    │   ●   │     VOL  │   ●   │
       └───────┘          └───────┘

             CROSS FADER

       A ───────●─────── B

* * *

11\. EQ
-------

La ecualización debe considerarse una funcionalidad avanzada.

Controles: LOW, MID, HIGH.

Antes de implementarla se debe validar técnicamente si el audio procedente de los reproductores oficiales puede pasar por la cadena de procesamiento requerida.  
No se debe asumir que la Web Audio API puede capturar directamente el audio interno del reproductor de YouTube.  
Si la arquitectura oficial no permite procesar directamente ese audio, el proyecto deberá limitar los controles a las capacidades expuestas por YouTube.

* * *

12\. Efectos
------------

Los efectos serán una segunda etapa.

Posibles efectos: Echo, Delay, Filter, Reverb, Flanger, Phaser, Bitcrusher.

Arquitectura conceptual:

Deck
 ↓
Audio Processing
 ↓
FX
 ↓
Mixer
 ↓
Master

Pero esta arquitectura solo podrá implementarse si la fuente de audio puede ser procesada legítimamente y técnicamente mediante APIs web compatibles.

* * *

13\. Hot Cues
-------------

Cada deck podrá almacenar posiciones.

HOT CUES

\[1\] Intro
\[2\] Beat
\[3\] Chorus
\[4\] Drop

Datos:

hotCues: \[
  { id: 1, time: 12.42 },
  { id: 2, time: 48.73 }
\]

Al pulsar un hot cue:

Hot Cue
   ↓
seekTo(time)

* * *

14\. Loops
----------

Sistema básico:

\[ 1 \] \[ 2 \] \[ 4 \] \[ 8 \] \[ 16 \]

Representan la cantidad de beats o una duración determinada.  
Sin embargo, la implementación de loops sincronizados con BPM debe considerarse una funcionalidad avanzada porque YouTube no proporciona necesariamente toda la información necesaria para un sistema DJ profesional.

Primera versión:

Loop Start
Loop End

mediante posiciones de reproducción.

* * *

15\. BPM y sincronización
-------------------------

### No implementar inicialmente

El análisis automático de BPM, beat detection y beat matching debe quedar fuera del MVP.  
Posteriormente se puede estudiar:

Deck A BPM = 124
Deck B BPM = 126

       ↓

Sync

Deck B → 124 BPM

Esto requeriría determinar qué controles de velocidad están disponibles y cómo afectan la reproducción de YouTube.

* * *

16\. Interfaz
-------------

La interfaz debe estar pensada para escritorio.

### Distribución

┌─────────────────────────────────────────────────────────────┐
│ YouTube DJ                          Settings   Fullscreen   │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│ ┌───────────────────────┐   ┌─────────────────────────────┐ │
│ │       DECK A          │   │          DECK B             │ │
│ │                       │   │                             │ │
│ │   YouTube Player      │   │       YouTube Player        │ │
│ │                       │   │                             │ │
│ │ ────────────────────  │   │  ───────────────────────── │ │
│ │      Controls         │   │          Controls           │ │
│ └───────────────────────┘   └─────────────────────────────┘ │
│                                                             │
│                 ┌─────────────────────┐                     │
│                 │      MIXER          │                     │
│                 │                     │                     │
│                 │   A ─────●──── B   │                     │
│                 └─────────────────────┘                     │
│                                                             │
├─────────────────────────────────────────────────────────────┤
│ Search YouTube                                             │
│ \[\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\] \[SEARCH\]            │
├─────────────────────────────────────────────────────────────┤
│ Playlist                                                   │
└─────────────────────────────────────────────────────────────┘

* * *

17\. Modo oscuro
----------------

La aplicación debe utilizar un diseño oscuro inspirado en equipos DJ.

Características:

*   Fondo oscuro.
*   Controles grandes.
*   Indicadores de estado.
*   Alta legibilidad.
*   Diseño pensado para uso prolongado.
*   Interfaz adaptable a diferentes resoluciones (usando Tailwind).

No debe depender exclusivamente del color para indicar estados.

* * *

18\. Responsive
---------------

Prioridad: Desktop, Laptop, Tablet, Móvil.

La experiencia DJ completa estará optimizada para pantallas grandes.  
En móvil se puede utilizar una interfaz simplificada.

* * *

19\. PWA
--------

Una vez establecida la aplicación:

*   Manifest.
*   Service Worker.
*   Instalación como aplicación.
*   Cache de assets.
*   Funcionamiento parcial offline.

Importante: La reproducción de contenido de YouTube seguirá dependiendo de YouTube y de la conexión a Internet.  
La PWA no debe intentar almacenar contenido de YouTube offline.

* * *

20\. Persistencia
-----------------

Primera versión:

localStorage

Guardar: Configuración, Últimos decks, Playlist, Hot cues, Preferencias, Atajos.

Posteriormente:

Frontend
   ↓
Laravel API
   ↓
PostgreSQL

Esto permitirá cuentas de usuario y sincronización entre dispositivos.

* * *

21\. Backend futuro
-------------------

No es necesario para el MVP. Cuando sea necesario:

### Laravel

Responsabilidades: Autenticación, Usuarios, Playlists, Favoritos, Configuración, Hot cues, Historial, Sesiones, Estadísticas.

### PostgreSQL

Tablas iniciales:

users
playlists
playlist\_items
favorites
dj\_sessions
hot\_cues
settings

* * *

22\. Seguridad
--------------

Nunca colocar claves privadas en el frontend.  
Si se utiliza una API que requiere una clave:

Frontend
    ↓
Backend
    ↓
API externa

No:

Frontend
    ↓
API KEY privada

También se deben validar: URLs, IDs de YouTube, Parámetros recibidos, Peticiones al backend, Autenticación.

* * *

23\. Restricciones de YouTube
-----------------------------

El proyecto debe diseñarse alrededor del uso autorizado de YouTube.

### No hacer

*   Descargar videos.
*   Extraer archivos de audio.
*   Descargar MP3.
*   Interceptar streams para guardarlos.
*   Eliminar mecanismos obligatorios del reproductor.
*   Crear una infraestructura paralela para distribuir contenido de YouTube.

### Sí hacer

*   Utilizar el reproductor oficial.
*   Utilizar la API oficial cuando corresponda.
*   Controlar las funciones expuestas por el reproductor.
*   Construir una interfaz de usuario propia alrededor de la experiencia permitida.

Antes del lanzamiento público se debe revisar la versión vigente de los términos y políticas de YouTube.

* * *

24\. Roadmap
------------

### Fase 0 — Investigación técnica

Objetivo: Validar qué puede hacer realmente la API de YouTube dentro del proyecto.

Pruebas: Dos reproductores simultáneos, Control de volumen, Play/Pause, Seek, Cambio de velocidad, Eventos, Crossfader básico, Compatibilidad con navegadores.

Resultado esperado: Documento de capacidades y limitaciones.

### Fase 1 — MVP

Implementar: HTML5 y Tailwind CSS, Layout DJ, Deck A, Deck B, YouTube IFrame API, Play/Pause, Seek, Volumen, Crossfader, Master volume, Carga mediante URL, Playlist básica, Atajos de teclado.

### Fase 2 — UI y Feedback

Implementar: Animaciones con GSAP, Confirmaciones con SweetAlert2, Notificaciones con Toastify JS.

### Fase 3 — YouTube Search

Implementar: Búsqueda, Resultados, Miniaturas, Selección de Deck A/B, Historial de búsquedas, Playlist.

### Fase 4 — Herramientas DJ

Implementar las funciones que sean técnicamente compatibles: Hot cues, Loops, Playback rate, Cue points, Sync básica, Auto-play, Transiciones.

### Fase 5 — Mixer avanzado

Investigar e implementar, cuando sea posible: EQ, Gain, Filtros, FX, Master processing, Medidores.  
Esta fase depende especialmente de las limitaciones de procesamiento del audio proveniente de YouTube.

### Fase 6 — Persistencia

Implementar: Login, Usuarios, Playlists guardadas, Configuración, Hot cues, Historial, Sesiones.

Stack:

JavaScript ES6+
+
Laravel
+
PostgreSQL

### Fase 7 — PWA

Implementar: Instalación, Manifest, Service Worker, Cache, Pantalla de instalación, Experiencia tipo aplicación.

* * *

25\. Estructura de desarrollo
-----------------------------

### Sprint 1

*   Crear proyecto HTML5.
*   Configurar Tailwind CSS.
*   Crear layout de UI.
*   Integrar librerías de UI (GSAP, Toastify, SweetAlert).

### Sprint 2

*   Integrar YouTube IFrame API.
*   Crear módulo Deck A.
*   Crear módulo Deck B.
*   Crear controles.

### Sprint 3

*   Crear módulo Mixer.
*   Lógica de Crossfader.
*   Master.
*   Atajos de teclado.

### Sprint 4

*   URL loader.
*   Playlist.
*   Estado global de JS.

### Sprint 5

*   Búsqueda.
*   Resultados.
*   Integración con YouTube Data API si procede.

### Sprint 6

*   Hot cues.
*   Loops.
*   Playback controls avanzados.

* * *

26\. Testing
------------

### Unit testing

Probar: Crossfader logic, Estado del deck en store.js, Playlist, Hot cues, Atajos.

### Integration testing

Probar: Carga de YouTube, Dos decks, Cambios de canción, Crossfader, Playlists.

### Browser testing

Mínimo: Chrome, Edge, Firefox.  
Safari se evaluará posteriormente debido a diferencias de APIs y políticas de reproducción.

* * *

27\. Performance
----------------

La aplicación debe evitar:

*   Manipulaciones del DOM innecesarias.
*   Timers excesivos.
*   Consultas repetitivas.
*   Sobrecarga de animaciones (mantener GSAP ligero).

Los eventos de tiempo del reproductor deben manejarse cuidadosamente.  
La interfaz debe mantenerse fluida incluso con:

2 YouTube Players
+
Mixer
+
Animaciones UI
+
Notificaciones
+
Controles DJ

* * *

28\. Métricas de éxito del MVP
------------------------------

El MVP se considerará exitoso si puede:

*   Cargar dos videos.
*   Reproducirlos independientemente.
*   Controlar volumen.
*   Cambiar posición.
*   Realizar crossfade.
*   Buscar videos.
*   Enviar videos a ambos decks.
*   Mantener una playlist.
*   Operarse principalmente con teclado.
*   Funcionar de manera estable durante una sesión prolongada.

* * *

29\. Principio de desarrollo
----------------------------

El proyecto debe seguir esta regla:

> Primero validar la capacidad técnica; después construir la interfaz.

Especialmente con: procesamiento de audio, EQ, efectos, BPM, sincronización, acceso al audio del reproductor.  
No se debe diseñar una funcionalidad suponiendo que una API permite algo que todavía no ha sido comprobado.

* * *

30\. Stack final recomendado
----------------------------

### MVP

HTML5
Tailwind CSS
JavaScript ES6+
YouTube IFrame Player API
YouTube Data API (si se requiere búsqueda)
GSAP
SweetAlert2
Toastify JS
LocalStorage

### Versión completa

Frontend
├── HTML5 / Vanilla JS
├── Tailwind CSS
└── PWA

Backend
├── Laravel
├── PostgreSQL
└── Redis (opcional)

Infraestructura
├── Docker
├── Nginx
└── Dokploy

* * *

31\. Arquitectura final
-----------------------

                         ┌───────────────────┐
                         │      Usuario      │
                         └─────────┬─────────┘
                                   │
                                   ▼
                         ┌───────────────────┐
                         │    Web App JS     │
                         │                   │
                         │    DJ Console     │
                         └─────────┬─────────┘
                                   │
             ┌─────────────────────┼─────────────────────┐
             │                     │                     │
             ▼                     ▼                     ▼
        ┌─────────┐          ┌───────────┐        ┌──────────┐
        │ Deck A  │          │   Mixer   │        │  Deck B  │
        └────┬────┘          └─────┬─────┘        └────┬─────┘
             │                     │                   │
             ▼                     │                   ▼
      ┌─────────────┐              │            ┌─────────────┐
      │   YouTube   │              │            │   YouTube   │
      │   Player    │              │            │   Player    │
      └─────────────┘              │            └─────────────┘
                                   │
                                   ▼
                             ┌───────────┐
                             │   Master  │
                             └───────────┘

                     Búsqueda / Playlists
                              │
                              ▼
                       YouTube APIs

                     Futuro:
                              │
                              ▼
                     ┌─────────────────┐
                     │ Laravel + PGSQL │
                     └─────────────────┘

* * *

32\. Primera versión recomendada
--------------------------------

La primera versión no debe intentar tener: BPM automático, Inteligencia artificial, Reverb, Scratching avanzado, Beat matching profesional, Streaming propio, Descarga de YouTube, Sistema de usuarios, Aplicación móvil nativa.

Debe concentrarse en demostrar esta experiencia:

          YOUTUBE DJ

       ┌───────────┐       ┌───────────┐
       │   DECK A  │       │   DECK B  │
       │           │       │           │
       │ YouTube   │       │ YouTube   │
       │           │       │           │
       │ ▶  🔊    │       │ ▶  🔊    │
       └─────┬─────┘       └─────┬─────┘
             │                   │
             └─────────┬─────────┘
                       │
                 CROSS FADER
                       │
                       ▼
                     🔊

       \[ Buscar en YouTube \]

       \[ Playlist / Queue \]

Ese MVP permitirá comprobar rápidamente si la experiencia resulta útil y, sobre todo, descubrir las limitaciones reales de YouTube antes de invertir tiempo en un motor de DJ mucho más complejo.