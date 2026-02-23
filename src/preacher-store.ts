import { join } from "node:path";

const STORE_PATH = join(import.meta.dir, "../preachers.json");

export async function loadPreachers(): Promise<string[]> {
  const file = Bun.file(STORE_PATH);
  if (!(await file.exists())) return [];
  return await file.json();
}

export async function savePreachers(preachers: string[]): Promise<void> {
  await Bun.write(STORE_PATH, JSON.stringify(preachers, null, 2) + "\n");
}

export async function addPreacher(name: string): Promise<void> {
  const preachers = await loadPreachers();
  if (!preachers.includes(name)) {
    preachers.push(name);
    preachers.sort((a, b) => a.localeCompare(b, "de"));
    await savePreachers(preachers);
  }
}
