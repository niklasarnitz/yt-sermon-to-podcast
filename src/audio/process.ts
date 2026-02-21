import { join, dirname } from "node:path";
import { existsSync, mkdirSync } from "node:fs";
import type { SermonTimestamps } from "../types.ts";

const OUTPUT_DIR = join(import.meta.dir, "../../output");

function formatTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export async function processAudio(
  audioPath: string,
  timestamps: SermonTimestamps,
  outputFilename: string
): Promise<string> {
  if (!existsSync(OUTPUT_DIR)) {
    mkdirSync(OUTPUT_DIR, { recursive: true });
  }

  const outputPath = join(OUTPUT_DIR, outputFilename);
  const start = formatTime(timestamps.startSeconds);
  const duration = timestamps.endSeconds - timestamps.startSeconds;

  await Bun.$`ffmpeg -y -i ${audioPath} -ss ${start} -t ${String(duration)} -ac 1 -b:a 96k -ar 44100 ${outputPath}`;

  return outputPath;
}
