# DjFlow Studio 🎧

Mezclador DJ continuo con Auto-DJ, control real de audio y colas de reproducción (playlists) por Deck para YouTube.

## Características principales
- **Colas Continuas por Deck (Playlists)**: Agrega uno o múltiples enlaces a cada deck para que se toquen uno detrás del otro de forma continua y automatizada.
- **Control Real de Audio**: Modulación precisa de volumen (0% a 100%) mediante la API oficial de YouTube IFrame (`player.setVolume`).
- **Auto-DJ Programable**: Transición automática configurable (ej. 20s antes del final de la pista) con velocidad de fundido personalizable (ej. Club 12s).
- **Efectos de Transición (FX)**: Sintetizador Web Audio API con 6 efectos profesionales (Suave, Freno Vinilo, Ruido Riser, Drop Slam, Stutter Gate y Aleatorio).
- **Selector de Dirección y Modo Continuo**: Mezcla `A ➔ B`, `B ➔ A` y modo Ping-Pong en bucle para alternar canciones entre Decks sin interrupción.
- **Consola Cyberpunk Cockpit**: Monitoreo visual de niveles de volumen en tiempo real, HUD digital de cuenta regresiva, vúmetros y crossfader maestro interactivo.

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
