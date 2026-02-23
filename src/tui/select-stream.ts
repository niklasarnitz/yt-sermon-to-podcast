import * as p from "@clack/prompts";
import type {
  StreamInfo,
  SermonTimestamps,
  SermonMetadata,
} from "../types.ts";
import { loadPreachers, addPreacher } from "../preacher-store.ts";
import { getCompletedIds } from "../history-store.ts";

function formatTime(s: number): string {
  const min = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${min}:${String(sec).padStart(2, "0")}`;
}

function parseMinSec(input: string): number | null {
  const match = input.match(/^(\d+):(\d{1,2})$/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function validateMinSec(v: string): string | undefined {
  if (!v.match(/^\d+:\d{1,2}$/)) {
    return "Format: min:ss (z.B. 23:45)";
  }
}

function cancelGuard<T>(value: T | symbol): T {
  if (p.isCancel(value)) {
    p.cancel("Abgebrochen.");
    process.exit(0);
  }
  return value;
}

export async function selectStream(streams: StreamInfo[]): Promise<StreamInfo> {
  const completedIds = await getCompletedIds();

  const available = streams.filter((s) => !completedIds.has(s.id));

  if (available.length === 0) {
    p.log.warn("Alle Streams wurden bereits verarbeitet.");
    process.exit(0);
  }

  const selected = cancelGuard(
    await p.select({
      message: "Welchen Gottesdienst-Stream möchtest du verarbeiten?",
      options: available.map((s) => ({
        value: s.id,
        label: `${s.date}  ${s.title}`,
      })),
    })
  );

  const stream = available.find((s) => s.id === selected);
  if (!stream) throw new Error("Stream nicht gefunden.");
  return stream;
}

export async function confirmTimestamps(
  timestamps: SermonTimestamps
): Promise<SermonTimestamps> {
  p.note(
    [
      `Start:    ${formatTime(timestamps.startSeconds)}`,
      `Ende:     ${formatTime(timestamps.endSeconds)}`,
      `Dauer:    ${formatTime(timestamps.endSeconds - timestamps.startSeconds)}`,
      timestamps.preacherName ? `Prediger: ${timestamps.preacherName}` : "",
      timestamps.sermonTitle ? `Thema:    ${timestamps.sermonTitle}` : "",
    ]
      .filter(Boolean)
      .join("\n"),
    "Erkannte Predigt-Timestamps"
  );

  const correct = cancelGuard(
    await p.confirm({
      message: "Stimmen die Timestamps?",
      initialValue: true,
    })
  );

  if (correct) return timestamps;

  const startInput = cancelGuard(
    await p.text({
      message: "Start (min:ss):",
      defaultValue: formatTime(timestamps.startSeconds),
      validate: validateMinSec,
    })
  );

  const endInput = cancelGuard(
    await p.text({
      message: "Ende (min:ss):",
      defaultValue: formatTime(timestamps.endSeconds),
      validate: validateMinSec,
    })
  );

  return {
    ...timestamps,
    startSeconds: parseMinSec(startInput)!,
    endSeconds: parseMinSec(endInput)!,
  };
}

const NEW_ENTRY = "__new__";
const SKIP_ENTRY = "__skip__";

async function promptPreacher(
  suggestion?: string
): Promise<string | undefined> {
  const known = await loadPreachers();

  const options = [
    { value: SKIP_ENTRY, label: "(Überspringen)", hint: "kein Prediger" },
    ...known.map((name) => ({ value: name, label: name })),
    { value: NEW_ENTRY, label: "Neu eingeben…" },
  ];

  const selected = cancelGuard(
    await p.autocomplete({
      message: "Prediger:",
      options,
      placeholder: suggestion ?? "Suchen oder auswählen…",
    })
  );

  if (selected === SKIP_ENTRY) return undefined;

  if (selected === NEW_ENTRY) {
    const name = cancelGuard(
      await p.text({
        message: "Name des Predigers:",
        defaultValue: suggestion ?? "",
      })
    );
    if (name) await addPreacher(name);
    return name || undefined;
  }

  return selected;
}

export async function promptMetadata(
  timestamps: SermonTimestamps
): Promise<SermonMetadata> {
  const kirchenjahr = cancelGuard(
    await p.text({
      message: "Sonntag im Kirchenjahr:",
      placeholder: "z.B. 2. Sonntag nach Trinitatis",
    })
  );

  const prediger = await promptPreacher(timestamps.preacherName);

  const titel = cancelGuard(
    await p.text({
      message: "Titel (optional, Enter zum Überspringen):",
      defaultValue: timestamps.sermonTitle ?? "",
    })
  );

  return {
    kirchenjahr,
    prediger: prediger || undefined,
    titel: titel || undefined,
  };
}

export function buildFilename(
  date: string,
  metadata: SermonMetadata
): string {
  // Format: 2025-06-25 – Titel – Kirchenjahr (Prediger).mp3
  const parts = [date];
  if (metadata.titel) parts.push(metadata.titel);
  parts.push(metadata.kirchenjahr);

  let name = parts.join(" – ");
  if (metadata.prediger) {
    name += ` (${metadata.prediger})`;
  }
  return `${name}.mp3`;
}
