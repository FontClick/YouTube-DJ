# YouTube DJ Studio Pro 🎧

Mezclador DJ automático para videos de YouTube con control real de audio y crossfade programable.

## Características principales
- **Control Real de Audio**: Modulación precisa de volumen (0% a 100%) mediante la API oficial de YouTube IFrame (`player.setVolume`).
- **Auto-DJ Programable**: Transición automática configurable (ej. 10s antes del final de la pista) con velocidad de fundido personalizable.
- **Selector de Dirección y Modo Continuo**: Mezcla `A ➔ B`, `B ➔ A` y modo Ping-Pong en bucle para sesiones ininterrumpidas.
- **Carga en Modo CUE**: Carga nuevas canciones en pausa y silencio a las `00:00` mientras la otra sigue sonando.
- **Consola DJ y Vúmetros**: Monitoreo visual de niveles de volumen en tiempo real, barras de progreso y crossfader interactivo.

## Cómo ejecutar localmente

Debido a que YouTube requiere un origen web válido (`http://localhost`) para habilitar los reproductores incrustados:

### Opción 1: Con Python
```bash
python3 -m http.server 3000
```

### Opción 2: Con NPM
```bash
npm start
```

Luego abre en tu navegador:
👉 **[http://localhost:3000](http://localhost:3000)**
