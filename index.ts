import * as p from "@clack/prompts";
import { fetchStreams } from "./src/youtube/channel.ts";
import { downloadAll } from "./src/youtube/download.ts";
import { extractSermonTimestamps } from "./src/gemini/extract-sermon.ts";
import { processAudio } from "./src/audio/process.ts";
import { selectStream, confirmTimestamps } from "./src/tui/select-stream.ts";
import { rmSync } from "node:fs";
import { join } from "node:path";

const TMP_DIR = join(import.meta.dir, "tmp");

async function main() {
  p.intro("🎙️  yt-sermon-to-podcast");

  // 1. Streams abrufen
  const fetchSpinner = p.spinner();
  fetchSpinner.start("Lade Livestreams vom YouTube-Kanal...");

  const streams = await fetchStreams().catch((e) => {
    fetchSpinner.stop("Fehler beim Laden der Streams.");
    p.log.error(
      `Konnte Streams nicht laden. Ist yt-dlp installiert?\n${e instanceof Error ? e.message : e}`
    );
    process.exit(1);
  });

  fetchSpinner.stop(`${streams.length} Streams gefunden.`);

  if (streams.length === 0) {
    p.log.warn("Keine Streams gefunden.");
    process.exit(0);
  }

  // 2. Stream auswählen
  const stream = await selectStream(streams);
  p.log.info(`Ausgewählt: ${stream.title} (${stream.date})`);

  // 3. Audio + Transkript herunterladen
  const downloadSpinner = p.spinner();
  downloadSpinner.start("Lade Audio und Transkript herunter...");

  const downloadResult = await downloadAll(stream).catch((e) => {
    downloadSpinner.stop("Fehler beim Download.");
    p.log.error(
      `Download fehlgeschlagen.\n${e instanceof Error ? e.message : e}`
    );
    process.exit(1);
  });

  downloadSpinner.stop("Audio und Transkript heruntergeladen.");

  // 4. Predigt-Timestamps via Gemini extrahieren
  const geminiSpinner = p.spinner();
  geminiSpinner.start("Analysiere Transkript mit Gemini...");

  let timestamps = await extractSermonTimestamps(
    downloadResult.transcriptText
  ).catch((e) => {
    geminiSpinner.stop("Fehler bei der Analyse.");
    p.log.error(
      `Gemini-Analyse fehlgeschlagen.\n${e instanceof Error ? e.message : e}`
    );
    process.exit(1);
  });

  geminiSpinner.stop("Predigt-Timestamps erkannt.");

  // 5. Timestamps bestätigen / korrigieren
  timestamps = await confirmTimestamps(timestamps);

  // 6. Audio zuschneiden & als MP3 exportieren
  const outputFilename = `${stream.date}_predigt.mp3`;
  const processSpinner = p.spinner();
  processSpinner.start("Schneide Audio und erstelle MP3...");

  const outputPath = await processAudio(
    downloadResult.audioPath,
    timestamps,
    outputFilename
  ).catch((e) => {
    processSpinner.stop("Fehler bei der Audioverarbeitung.");
    p.log.error(
      `Audioverarbeitung fehlgeschlagen. Ist ffmpeg installiert?\n${e instanceof Error ? e.message : e}`
    );
    process.exit(1);
  });

  processSpinner.stop("MP3 erstellt.");

  // 7. Cleanup
  try {
    rmSync(TMP_DIR, { recursive: true, force: true });
  } catch {
    // Cleanup-Fehler ignorieren
  }

  p.outro(`✅ Fertig! Datei: ${outputPath}`);
}

main();
