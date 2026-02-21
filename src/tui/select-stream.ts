import * as p from "@clack/prompts";
import type { StreamInfo, SermonTimestamps } from "../types.ts";

export async function selectStream(streams: StreamInfo[]): Promise<StreamInfo> {
  const selected = await p.select({
    message: "Welchen Gottesdienst-Stream möchtest du verarbeiten?",
    options: streams.map((s) => ({
      value: s.id,
      label: `${s.date}  ${s.title}`,
    })),
  });

  if (p.isCancel(selected)) {
    p.cancel("Abgebrochen.");
    process.exit(0);
  }

  const stream = streams.find((s) => s.id === selected);
  if (!stream) throw new Error("Stream nicht gefunden.");
  return stream;
}

export async function confirmTimestamps(
  timestamps: SermonTimestamps
): Promise<SermonTimestamps> {
  const formatTime = (s: number) => {
    const min = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${min}:${String(sec).padStart(2, "0")}`;
  };

  p.note(
    [
      `Start:    ${formatTime(timestamps.startSeconds)} (${timestamps.startSeconds}s)`,
      `Ende:     ${formatTime(timestamps.endSeconds)} (${timestamps.endSeconds}s)`,
      `Dauer:    ${formatTime(timestamps.endSeconds - timestamps.startSeconds)}`,
      timestamps.preacherName ? `Prediger: ${timestamps.preacherName}` : "",
      timestamps.sermonTitle ? `Thema:    ${timestamps.sermonTitle}` : "",
    ]
      .filter(Boolean)
      .join("\n"),
    "Erkannte Predigt-Timestamps"
  );

  const correct = await p.confirm({
    message: "Stimmen die Timestamps?",
    initialValue: true,
  });

  if (p.isCancel(correct)) {
    p.cancel("Abgebrochen.");
    process.exit(0);
  }

  if (correct) return timestamps;

  const startInput = await p.text({
    message: "Start (in Sekunden):",
    defaultValue: String(timestamps.startSeconds),
    validate: (v) => (isNaN(Number(v)) ? "Bitte eine Zahl eingeben." : undefined),
  });

  if (p.isCancel(startInput)) {
    p.cancel("Abgebrochen.");
    process.exit(0);
  }

  const endInput = await p.text({
    message: "Ende (in Sekunden):",
    defaultValue: String(timestamps.endSeconds),
    validate: (v) => (isNaN(Number(v)) ? "Bitte eine Zahl eingeben." : undefined),
  });

  if (p.isCancel(endInput)) {
    p.cancel("Abgebrochen.");
    process.exit(0);
  }

  return {
    ...timestamps,
    startSeconds: Number(startInput),
    endSeconds: Number(endInput),
  };
}
