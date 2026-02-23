import { join } from "node:path";

export interface HistoryEntry {
  videoId: string;
  date: string;
  title: string;
  outputFilename: string;
  completedAt: string;
  uploaded?: boolean;
}

const STORE_PATH = join(import.meta.dir, "../history.json");

export async function loadHistory(): Promise<HistoryEntry[]> {
  const file = Bun.file(STORE_PATH);
  if (!(await file.exists())) return [];
  return await file.json();
}

export async function addHistoryEntry(entry: HistoryEntry): Promise<void> {
  const history = await loadHistory();
  history.push(entry);
  await Bun.write(STORE_PATH, JSON.stringify(history, null, 2) + "\n");
}

export async function getCompletedIds(): Promise<Set<string>> {
  const history = await loadHistory();
  return new Set(history.map((e) => e.videoId));
}

export async function markUploaded(videoId: string): Promise<void> {
  const history = await loadHistory();
  const entry = history.find((e) => e.videoId === videoId);
  if (entry) {
    entry.uploaded = true;
    await Bun.write(STORE_PATH, JSON.stringify(history, null, 2) + "\n");
  }
}

export async function getUnuploadedEntries(): Promise<HistoryEntry[]> {
  const history = await loadHistory();
  return history.filter((e) => !e.uploaded);
}
