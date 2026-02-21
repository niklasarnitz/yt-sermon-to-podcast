# yt-sermon-to-podcast — Implementierungsplan

Aus einem Livestream eines evangelischen Gottesdienstes automatisch eine Mono-MP3 der Predigt erstellen, die als Podcast hochgeladen werden kann.

## Architektur

```
index.ts                     → Einstiegspunkt, orchestriert den Flow
src/
  youtube/
    channel.ts               → Livestreams vom Kanal abrufen
    download.ts              → Audio + Transkript herunterladen
  gemini/
    extract-sermon.ts        → Predigt-Timestamps via Gemini extrahieren
  audio/
    process.ts               → Audio zuschneiden & als Mono-MP3 komprimieren
  tui/
    select-stream.ts         → TUI: Stream-Auswahl
    progress.ts              → TUI: Fortschrittsanzeige
  types.ts                   → Gemeinsame Typen
```

## Module

- [x] **1. `src/types.ts`** — Gemeinsame Typen (`StreamInfo`, `DownloadResult`, `SermonTimestamps`)
- [x] **2. `src/youtube/channel.ts`** — Streams abrufen via `yt-dlp --flat-playlist`
- [x] **3. `src/youtube/download.ts`** — Audio (WAV) + Transkript (VTT) herunterladen
- [x] **4. `src/gemini/extract-sermon.ts`** — Predigt-Timestamps via Gemini + Zod extrahieren
- [x] **5. `src/audio/process.ts`** — Audio zuschneiden & Mono-MP3 komprimieren via `ffmpeg`
- [x] **6. `src/tui/select-stream.ts`** — TUI: Stream-Auswahl + Timestamp-Bestätigung
- [x] **7. `index.ts`** — Orchestrator (gesamter Flow)

## Dependencies

| Package                  | Zweck                                    |
| ------------------------ | ---------------------------------------- |
| `@clack/prompts`         | TUI (Auswahl, Spinner, Bestätigungen)    |
| `@google/generative-ai`  | Gemini API SDK                           |
| `zod` *(bereits vorhanden)* | Validierung der Gemini-Antwort        |

## Externe Tools (müssen installiert sein)

| Tool     | Zweck                                        |
| -------- | -------------------------------------------- |
| `yt-dlp` | YouTube-Streams auflisten, Audio + Untertitel laden |
| `ffmpeg` | Audio schneiden & MP3-Encoding               |

## Env-Variablen (`.env`)

```
GEMINI_API_KEY=...
```

## Ablauf

```
User startet `bun run index.ts`
  → yt-dlp: Streams vom Kanal laden
  → TUI: User wählt Stream aus
  → yt-dlp: Audio + Transkript herunterladen
  → Gemini: Transkript analysieren → Start/End Timestamps
  → TUI: User bestätigt/korrigiert Timestamps
  → ffmpeg: Zuschneiden + Mono MP3
  → Fertige Datei in output/
```
