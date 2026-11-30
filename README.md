# NetPoint AI

**Análisis táctico de tenis a partir del vídeo de televisión, con visión por computador e IA generativa.**

Trabajo Fin de Máster · Máster en Desarrollo con IA (BIG school) · Álvaro Peris Sempere

| Entregable | Enlace |
|---|---|
| Demo en línea | https://netpoint-web.onrender.com |
| Presentación (slides) | [Google Slides](https://docs.google.com/presentation/d/1ho50HfXAxfxk0zRbid39tT417huIKISVpknla-ue2r0/edit?usp=sharing) |
| Vídeo de presentación | [Google Drive](https://drive.google.com/file/d/1_vZRm0tzlc2b-3jAnUOcTOeOh4-gRsZW/view?usp=sharing) |
| Código fuente | https://github.com/aperisetraid/netpoint-ai |

> La demo está en un alojamiento gratuito que se duerme tras un rato sin visitas. Si al entrar ves
> «Despertando el servidor…», espera unos segundos: la biblioteca aparece sola.

---

## Índice

1. [Descripción general](#1-descripción-general)
2. [Stack tecnológico](#2-stack-tecnológico)
3. [Instalación y ejecución](#3-instalación-y-ejecución)
4. [Estructura del proyecto](#4-estructura-del-proyecto)
5. [Funcionalidades principales](#5-funcionalidades-principales)
6. [Usuario y contraseña de prueba](#6-usuario-y-contraseña-de-prueba)
7. [Calidad y pruebas](#7-calidad-y-pruebas)
8. [Documentación adicional](#8-documentación-adicional)

---

## 1. Descripción general

Una retransmisión de tenis tiene mucha información, pero ningún dato: saber dónde botó la bola o a qué
velocidad iba exige sistemas como el ojo de halcón, con varias cámaras y sensores, al alcance de muy pocos.

**NetPoint AI saca esos datos de un vídeo normal, con una sola cámara.** Subes un clip corto de un punto, tal y
como sale por la tele, y la aplicación:

1. **Lo analiza con visión por computador**: localiza la pista, los jugadores y la bola en cada fotograma.
2. **Reconstruye el punto en 3D con física**: pasa de píxeles a metros y recompone el vuelo de la bola, de
   donde salen los **botes**, los **golpes** (saque, derecha, revés, volea) y sus **velocidades**.
3. **Lo enseña en una web interactiva**: el vídeo con los datos dibujados encima, estadísticas, un mapa de
   la pista y una **repetición en 3D** del punto.
4. **Lo explica con un coach de IA** (Claude, de Anthropic) al que se le pregunta en lenguaje natural sobre el
   partido y que responde con los datos y enlaces al momento exacto del vídeo.

Algunas cifras medidas desde el vídeo: el saque de Zverev en Montecarlo sale a **223 km/h**, y el de Shelton
en el US Open a **158 km/h** frente a los 162,5 km/h del radar oficial (un 3 % de diferencia).

El análisis se hace **una sola vez, de forma asíncrona**, y se guarda en una biblioteca: volver a abrir un
partido es instantáneo.

## 2. Stack tecnológico

El proyecto es un monorepo con tres servicios:

```
apps/web (React)  ──HTTP──▶  apps/api-backend (Fastify, :3000)  ──HTTP──▶  apps/vision-ai (FastAPI, :8000)
        └──────────── vídeo, fotogramas y miniaturas (directo) ──────────────────▲
```

| Pieza | Tecnologías |
|---|---|
| **Web** (`apps/web`) | React 19, TypeScript, Vite, Tailwind CSS 4, three.js (repetición 3D), Canvas 2D (marcas sobre el vídeo), lucide-react |
| **API** (`apps/api-backend`) | Node.js, TypeScript, Fastify 5, OpenAPI 3 + Swagger UI, undici. Arquitectura por capas (*controllers → use-cases → domain + infrastructure*) |
| **Motor de visión** (`apps/vision-ai`) | Python, FastAPI, Ultralytics YOLOv8 (jugadores y pelota), OpenCV (líneas de la pista, color), NumPy (homografía, cámara, física balística con rozamiento), yt-dlp (vídeos por enlace) |
| **Coach de IA** | API de Anthropic (Claude) con herramientas (*tool use*) sobre la telemetría y respuesta en *streaming* (SSE) |
| **Contrato de la API** | `packages/openapi-spec/openapi.yaml` |
| **Despliegue** | Docker (imagen ligera del motor), GitHub Container Registry, Render |
| **Calidad y CI/CD** | `node --test`, `unittest`, ESLint, GitHub Actions (CI), CodeQL, Dependabot |

**No hay base de datos:** cada partido es una carpeta con su vídeo y su telemetría en JSON (ver
[ADR 0001](docs/adr/0001-sin-base-de-datos.md)).

## 3. Instalación y ejecución

### Requisitos

- **Node.js 26** (la versión que usa el despliegue) y npm.
- **Python 3.12 o superior**.
- Opcional: una **clave de la API de Anthropic** para usar el coach.
- Opcional: **Docker**, solo para construir la imagen de la demo pública.

Los pesos de YOLO (`yolov8n.pt`) no están en el repositorio: Ultralytics los descarga solo la primera vez. Los
vídeos de prueba tampoco se versionan; usa cualquier clip corto de un punto grabado con la cámara de TV.

### Instalación

```bash
git clone https://github.com/aperisetraid/netpoint-ai.git
cd netpoint-ai

# Motor de visión (Python)
cd apps/vision-ai
python -m venv .venv
.venv\Scripts\activate          # Windows (PowerShell)
# source .venv/bin/activate     # macOS / Linux
pip install -r requirements.txt
cd ../..

# API y web (Node)
cd apps/api-backend && npm install && cd ../..
cd apps/web && npm install && cd ../..
```

### Ejecución en local

Se arrancan los tres servicios, cada uno en su terminal:

| Servicio | Carpeta | Comando | URL |
|---|---|---|---|
| Motor de visión | `apps/vision-ai` (con `.venv` activo) | `uvicorn server:app --app-dir src --port 8000` | http://localhost:8000 |
| API | `apps/api-backend` | `npm run dev` | http://localhost:3000 · documentación en `/documentation` |
| Web | `apps/web` | `npm run dev` | http://localhost:5173 |

Abre la web, sube un clip (archivo o enlace) y espera a que termine el análisis. Los partidos analizados se
guardan en `apps/vision-ai/temp/matches/` y aparecen en la **Biblioteca**.

### Variables de entorno

Ninguna es obligatoria en local: sin ellas, cada servicio usa los puertos de la tabla anterior.

| Variable | Servicio | Para qué sirve |
|---|---|---|
| `ANTHROPIC_API_KEY` | vision-ai | Activa el coach de IA. Nunca se sube al repositorio. |
| `NETPOINT_COACH_MODEL` / `NETPOINT_COACH_EFFORT` | vision-ai | Modelo y esfuerzo del coach (por defecto `claude-opus-5-5` y `medium`). |
| `NETPOINT_LIBRARY_DIR` | vision-ai | Carpeta de la biblioteca de partidos (por defecto `./temp/matches`). |
| `NETPOINT_READ_ONLY=1` | vision-ai | Modo demo: solo sirve partidos ya analizados. |
| `NETPOINT_PROFILE=1` | vision-ai | Mide el tiempo de cada etapa del análisis. |
| `VISION_BASE_URL` | api-backend | URL del motor de visión (por defecto `http://localhost:8000`). |
| `PORT` | api-backend | Puerto del API (por defecto `3000`). |
| `VITE_API_BASE_URL` / `VITE_VISION_BASE_URL` | web | URLs del API y del motor (por defecto, los de localhost). |
| `VITE_DEMO_MODE=1` | web | Modo demo: oculta la subida de vídeos y el coach. |

### Comandos útiles

| Servicio | Pruebas | Otros |
|---|---|---|
| vision-ai | `python -m unittest discover -s src -p "*_test.py"` | `python src/benchmark.py run VIDEO OUT.json` · `python src/benchmark.py compare GOLD.json OUT.json` |
| api-backend | `npm test` | `npm run build` · `npm start` |
| web | `npm test` | `npm run lint` · `npm run build` |

### Demo pública

La demo de https://netpoint-web.onrender.com es una versión **de solo lectura**: enseña los partidos ya
analizados, pero no analiza vídeos nuevos ni tiene el coach activado (necesitarían una máquina potente y una
clave de pago). Cómo se construye y se publica está en [DEPLOY.md](DEPLOY.md).

## 4. Estructura del proyecto

```
netpoint-ai/
├── apps/
│   ├── web/                      Interfaz web (React + Vite + Tailwind)
│   │   ├── src/components/       Por funcionalidad: landing, ingest, library, video, stats,
│   │   │                         court, replay3d, inspector, coach, loader, layout
│   │   ├── src/hooks/            useMatchAnalysis, useCoachChat, useFullscreen
│   │   ├── src/lib/              Lógica pura y testeable (estadísticas, física del 3D, formatos…)
│   │   ├── src/services/         Cliente HTTP del API
│   │   └── test/                 Pruebas (node --test)
│   ├── api-backend/              API REST (Fastify + TypeScript)
│   │   └── src/
│   │       ├── controllers/      Rutas HTTP, validación, servidor y pruebas
│   │       ├── use-cases/        Casos de uso: procesar, biblioteca, telemetría, coach
│   │       ├── domain/           Entidades
│   │       └── infrastructure/   Acceso al motor de visión
│   └── vision-ai/                Motor de visión (Python + FastAPI)
│       ├── src/
│       │   ├── tracker.py        Detección y seguimiento fotograma a fotograma
│       │   ├── court_detector.py, homography.py, camera.py   Pista, metros y cámara
│       │   ├── ball_tracking.py, trajectory.py              Pelota y vuelo en 3D
│       │   ├── events.py         Botes, golpes y velocidades
│       │   ├── court_colors.py   Colores reales de la pista
│       │   ├── library.py        Biblioteca de partidos en disco
│       │   ├── server.py         API del motor (FastAPI)
│       │   ├── coach/            Coach de IA: agente, herramientas y análisis
│       │   ├── benchmark.py      Comparación con los partidos de referencia
│       │   └── *_test.py         Pruebas junto al código
│       ├── benchmarks/           Partidos de referencia («oro») verificados a mano
│       ├── Dockerfile.serve      Imagen ligera de la demo pública
│       └── requirements*.txt
├── packages/openapi-spec/        Contrato OpenAPI del API
├── docs/adr/                     Decisiones de arquitectura (ADR)
├── .github/                      CI, CodeQL, Dependabot y tarea que mantiene despierta la demo
├── DEPLOY.md                     Despliegue de la demo pública
└── CLAUDE.md                     Reglas del proyecto para el desarrollo con IA
```

## 5. Funcionalidades principales

- **Análisis de un punto a partir del vídeo de TV.** Se sube un archivo o un enlace; el análisis se hace en
  segundo plano con una barra de progreso.
- **Detección de eventos:** botes (con su posición en la pista) y golpes, clasificados en saque, derecha,
  revés y volea, con el jugador que golpea.
- **Velocidad de cada golpe**, calculada reconstruyendo el vuelo de la bola con gravedad y rozamiento.
- **Vídeo con datos superpuestos:** estela de la bola, una marca en cada bote y la etiqueta de cada golpe con
  su velocidad, sincronizados con la reproducción.
- **Repetición en 3D** del punto: trayectorias con física, jugadores que hacen el gesto de cada golpe, altura de
  paso sobre la red y altura del impacto, varias cámaras y pantalla completa. La pista sale con **sus colores
  reales**, medidos del propio vídeo.
- **Estadísticas del partido**, lista de golpes por jugador y **mapa de botes** en la pista.
- **Inspector de fotogramas:** muestra lo que detectó la IA en cada fotograma (pista, jugadores y pelota).
- **Biblioteca de partidos:** búsqueda, orden y reapertura instantánea, sin volver a procesar el vídeo.
- **Coach de IA:** preguntas en lenguaje natural sobre el partido; las cifras las calcula el código y el
  modelo solo las consulta y explica, con enlaces al momento del vídeo
  ([ADR 0003](docs/adr/0003-el-coach-no-calcula.md)). Disponible en local.
- **Modo claro y oscuro**, recordado entre visitas.
- **Exportación** de la telemetría en JSON.

## 6. Usuario y contraseña de prueba

**El proyecto no tiene login**, así que no hacen falta credenciales. La demo pública es abierta y de solo
lectura: basta con entrar en https://netpoint-web.onrender.com y abrir la **Biblioteca**, donde hay tres
partidos ya analizados:

- Zverev vs Sinner · Montecarlo (tierra batida)
- Shelton vs Alcaraz · US Open (pista dura)
- Eala vs Swiatek · Wimbledon (hierba)

## 7. Calidad y pruebas

- **Pruebas automáticas** en los tres servicios: motor de visión (`unittest`), API (`node --test` con
  `fastify.inject`) y web (`node --test` sobre la lógica de `src/lib`).
- **Partidos de referencia («oro»):** cada cambio en el motor de visión se compara con partidos verificados a
  mano y debe acertar los botes con un fotograma de margen
  ([ADR 0002](docs/adr/0002-precision-sobre-velocidad.md)).
- **Integración continua** con GitHub Actions en cada push: lint, pruebas y compilación de los tres servicios.
- **Seguridad:** análisis de código con CodeQL y vigilancia de dependencias con Dependabot.

## 8. Documentación adicional

- [docs/adr/](docs/adr/README.md): decisiones de arquitectura (sin base de datos, precisión sobre velocidad, el
  coach no calcula, demo de solo lectura, no inventar lo que no se ve).
- [DEPLOY.md](DEPLOY.md): despliegue de la demo pública en Render.
- [packages/openapi-spec/openapi.yaml](packages/openapi-spec/openapi.yaml): contrato de la API, también
  navegable en `http://localhost:3000/documentation`.
- [apps/vision-ai/benchmarks/README.md](apps/vision-ai/benchmarks/README.md): partidos de referencia y
  velocidades de saque comparadas con el radar.

## Licencia

[MIT](LICENSE)
