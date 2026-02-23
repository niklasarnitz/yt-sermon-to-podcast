import type { StreamInfo } from "../types.ts";

const CHANNEL_STREAMS_URL =
  "https://www.youtube.com/@ekg-durmersheim/streams";

export async function fetchStreams(): Promise<StreamInfo[]> {
  const result =
    await Bun.$`yt-dlp --flat-playlist --extractor-args youtubetab:approximate_date --print id --print title --print upload_date ${CHANNEL_STREAMS_URL}`.text();

  const lines = result.trim().split("\n");
  const streams: StreamInfo[] = [];
  const today = new Date().toISOString().slice(0, 10);

  // yt-dlp prints 3 lines per entry: id, title, upload_date
  for (let i = 0; i + 2 < lines.length; i += 3) {
    const id = lines[i]!.trim();
    const title = lines[i + 1]!.trim();
    const rawDate = lines[i + 2]!.trim();

    let date: string;

    // Try to extract date from title (e.g. "Gottesdienst am 01.02.2026")
    const titleDateMatch = title.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
    if (titleDateMatch) {
      const [_, day, month, year] = titleDateMatch;
      date = `${year}-${month!.padStart(2, "0")}-${day!.padStart(2, "0")}`;
    } else {
      // Fallback to upload_date from yt-dlp
      if (!/^\d{8}$/.test(rawDate)) continue;
      date = `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`;
    }

    // skip future/planned streams
    if (date > today) continue;

    streams.push({
      id,
      title,
      date,
      url: `https://www.youtube.com/watch?v=${id}`,
    });
  }

  return streams;
}
