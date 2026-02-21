import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import type { DownloadResult, StreamInfo } from "../types.ts";

const TMP_DIR = join(import.meta.dir, "../../tmp");

function ensureTmpDir() {
  if (!existsSync(TMP_DIR)) {
    mkdirSync(TMP_DIR, { recursive: true });
  }
}

export async function downloadAudio(stream: StreamInfo): Promise<string> {
  ensureTmpDir();
  const outputTemplate = join(TMP_DIR, `${stream.id}.%(ext)s`);

  await Bun.$`yt-dlp -x --audio-format wav -o ${outputTemplate} ${stream.url}`;

  return join(TMP_DIR, `${stream.id}.wav`);
}

export async function downloadTranscript(stream: StreamInfo): Promise<string> {
  ensureTmpDir();
  const outputTemplate = join(TMP_DIR, stream.id);

  await Bun.$`yt-dlp --write-auto-sub --sub-lang de --skip-download -o ${outputTemplate} ${stream.url}`;

  // yt-dlp creates files like <id>.de.vtt or <id>.de.srv3 etc.
  const possibleExtensions = [".de.vtt", ".de.srv3", ".de.json3", ".de.ttml"];
  for (const ext of possibleExtensions) {
    const path = join(TMP_DIR, `${stream.id}${ext}`);
    if (existsSync(path)) {
      return await Bun.file(path).text();
    }
  }

  throw new Error(
    `Kein Transkript gefunden für ${stream.id}. Mögliche Ursache: Keine automatischen Untertitel verfügbar.`
  );
}

export async function downloadAll(stream: StreamInfo): Promise<DownloadResult> {
  const [audioPath, transcriptText] = await Promise.all([
    downloadAudio(stream),
    downloadTranscript(stream),
  ]);

  return { audioPath, transcriptText };
}
