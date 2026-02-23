import * as p from "@clack/prompts";
import { fetchStreams } from "./src/youtube/channel.ts";
import { downloadAll } from "./src/youtube/download.ts";
import { extractSermonTimestamps } from "./src/gemini/extract-sermon.ts";
import { processAudio } from "./src/audio/process.ts";
import {
  selectStream,
  confirmTimestamps,
  promptMetadata,
  buildFilename,
} from "./src/tui/select-stream.ts";
import {
  addHistoryEntry,
  markUploaded,
  getUnuploadedEntries,
} from "./src/history-store.ts";
import { uploadToWordPress } from "./src/wordpress/upload.ts";
import { rmSync, existsSync } from "node:fs";
import { join } from "node:path";

const TMP_DIR = join(import.meta.dir, "tmp");
const OUTPUT_DIR = join(import.meta.dir, "output");

async function reuploadMode() {
  p.intro("🔄  WordPress Re-Upload");

  const entries = await getUnuploadedEntries();

  if (entries.length === 0) {
    p.log.info("Keine nicht-hochgeladenen Predigten gefunden.");
    process.exit(0);
  }

  const selected = await p.select({
    message: "Welche Predigt hochladen?",
    options: entries.map((e) => ({
      value: e.videoId,
      label: `${e.date}  ${e.outputFilename}`,
    })),
  });

  if (p.isCancel(selected)) {
    p.cancel("Abgebrochen.");
    process.exit(0);
  }

  const entry = entries.find((e) => e.videoId === selected)!;
  const mp3Path = join(OUTPUT_DIR, entry.outputFilename);

  if (!existsSync(mp3Path)) {
    p.log.error(`Datei nicht gefunden: ${mp3Path}`);
    process.exit(1);
  }

  // Parse metadata back from filename: "DATE – Titel – Kirchenjahr (Prediger).mp3"
  const nameWithoutExt = entry.outputFilename.replace(/\.mp3$/, "");
  const predigerMatch = nameWithoutExt.match(/\(([^)]+)\)$/);
  const prediger = predigerMatch?.[1];
  const withoutPrediger = predigerMatch
    ? nameWithoutExt.slice(0, predigerMatch.index).trim()
    : nameWithoutExt;
  const segments = withoutPrediger.split(" – ");
  const kirchenjahr = segments.at(-1) ?? "";
  const titel = segments.length > 2 ? segments.slice(1, -1).join(" – ") : undefined;

  const metadata = { kirchenjahr, prediger, titel };

  // Get duration from ffprobe
  const durationStr =
    await Bun.$`ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 ${mp3Path}`.text();
  const durationSeconds = Math.round(parseFloat(durationStr.trim()));

  const uploadSpinner = p.spinner();
  uploadSpinner.start("Lade Predigt auf WordPress hoch...");

  const postUrl = await uploadToWordPress(
    mp3Path,
    entry.date,
    metadata,
    durationSeconds
  ).catch((e) => {
    uploadSpinner.stop("Fehler beim Upload.");
    p.log.error(
      `WordPress-Upload fehlgeschlagen.\n${e instanceof Error ? e.message : e}`
    );
    process.exit(1);
  });

  uploadSpinner.stop("Podcast-Episode veröffentlicht.");
  await markUploaded(entry.videoId);
  p.outro(`✅ Post: ${postUrl}`);
}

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

  // 6. Metadaten abfragen & Dateiname bauen
  const metadata = await promptMetadata(timestamps);
  const outputFilename = buildFilename(stream.date, metadata);
  p.log.info(`Dateiname: ${outputFilename}`);

  // 7. Audio zuschneiden & als MP3 exportieren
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

  // 8. Optional: WordPress-Upload
  let uploaded = false;
  const durationSeconds = timestamps.endSeconds - timestamps.startSeconds;
  const hasWpConfig = process.env.WP_URL && process.env.WP_USER && process.env.WP_APP_PASSWORD;

  if (hasWpConfig) {
    const shouldUpload = await p.confirm({
      message: "Predigt auf WordPress hochladen?",
      initialValue: true,
    });

    if (!p.isCancel(shouldUpload) && shouldUpload) {
      const uploadSpinner = p.spinner();
      uploadSpinner.start("Lade Predigt auf WordPress hoch...");

      const postUrl = await uploadToWordPress(
        outputPath,
        stream.date,
        metadata,
        durationSeconds
      ).catch((e) => {
        uploadSpinner.stop("Fehler beim Upload.");
        p.log.error(
          `WordPress-Upload fehlgeschlagen.\n${e instanceof Error ? e.message : e}`
        );
        return null;
      });

      if (postUrl) {
        uploadSpinner.stop("Podcast-Episode veröffentlicht.");
        p.log.success(`Post: ${postUrl}`);
        uploaded = true;
      }
    }
  }

  // 9. In History speichern
  await addHistoryEntry({
    videoId: stream.id,
    date: stream.date,
    title: stream.title,
    outputFilename,
    completedAt: new Date().toISOString(),
    uploaded,
  });

  // 10. Cleanup
  try {
    rmSync(TMP_DIR, { recursive: true, force: true });
  } catch {
    // Cleanup-Fehler ignorieren
  }

  p.outro(`✅ Fertig! Datei: ${outputPath}`);
}

const args = process.argv.slice(2);
if (args.includes("--upload")) {
  reuploadMode();
} else {
  main();
}
