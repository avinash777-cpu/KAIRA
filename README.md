# Kaira

Kaira is a personal AI assistant that runs on your computer, with an animated 3D core, a HUD-style interface and hands-free voice.

> **Status:** work in progress.

## Features

- Animated 3D AI core with state-based effects
- HUD-style display for replies
- Clock and weather widgets
- Voice pipeline: wake word, speech capture, transcription and spoken replies
- Local backend that streams AI responses

## Tech stack

| Area | Tools |
|---|---|
| Frontend | React, Vite, TypeScript, Three.js (React Three Fiber), Tailwind CSS |
| Backend | Node.js built-in HTTP server |
| AI replies | NVIDIA API (Nemotron by default) |
| Wake word | Vosk, running in the browser |
| Speech-to-text | Groq (Whisper) |
| Text-to-speech | Microsoft Edge voices through `node-edge-tts` |
| Weather | Open-Meteo |
| Tests | Vitest |

Replies, transcription and spoken audio use online services, so your text or recorded speech is sent to those providers.

## Setup

You need Node.js (developed with v26), an NVIDIA API key and a Groq API key.

### 1. Install

```bash
git clone <repository-url>
cd <repository-folder>
npm install
```

### 2. Add your keys

```bash
cp .env.example .env
```

Open `.env` and fill in:

| Variable | Purpose |
|---|---|
| `NVIDIA_API_KEY` | AI replies |
| `GROQ_API_KEY` | Speech-to-text |

Never commit `.env`. It is ignored by Git.

### 3. Download the wake word model

The model is too large to keep in this repository.

```bash
mkdir -p public/models
curl -L -o public/models/vosk-model-small-en-us-0.15.tar.gz \
  https://ccoreilly.github.io/vosk-browser/models/vosk-model-small-en-us-0.15.tar.gz
```

## Run

Start the backend in one terminal:

```bash
HOST=127.0.0.1 PORT=8787 npx tsx src/backend/server.ts
```

Start the app in a second terminal:

```bash
npm run dev
```

The app opens at `http://localhost:5173`.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Build for production |
| `npm run preview` | Preview the production build |
| `npm run typecheck` | Check TypeScript types |
| `npm test` | Run the tests |
| `npm run verify` | Type check, test and build |

## Project structure

```
src/
  backend/     AI response, speech-to-text and text-to-speech services
  components/  3D core, widgets and shared UI
  core/        State controller and animation logic
  hud/         HUD frame and messages
  services/    Assistant, weather and system metrics clients
  shared/      Code used by both frontend and backend
  store/       App state
  voice2/      Voice pipeline
  worldmap/    World map widget
```

## Data credits

- IP Geolocation by DB-IP (https://db-ip.com)
- Weather by Open-Meteo (https://open-meteo.com). City name by BigDataCloud (https://www.bigdatacloud.com).
- Aircraft data by adsb.fi (https://adsb.fi), personal non-commercial use.

## Security

Keep the backend bound to `127.0.0.1`. If you bind it to `0.0.0.0`, other devices on your network may be able to use it, and your API quota with it.

## Known issues

- The voice follow-up behaviour and its core animation are due for a rework.
