import type { StreamInfo } from "../types.ts";

const CHANNEL_STREAMS_URL =
  "https://www.youtube.com/@ekg-durmersheim/streams";

export async function fetchStreams(): Promise<StreamInfo[]> {
  const result =
    await Bun.$`yt-dlp --flat-playlist --print id --print title --print upload_date ${CHANNEL_STREAMS_URL}`.text();

  const lines = result.trim().split("\n");
  const streams: StreamInfo[] = [];

  // yt-dlp prints 3 lines per entry: id, title, upload_date
  for (let i = 0; i + 2 < lines.length; i += 3) {
    const id = lines[i]!.trim();
    const title = lines[i + 1]!.trim();
    const rawDate = lines[i + 2]!.trim();

    const date = rawDate.length === 8
      ? `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`
      : rawDate;

    streams.push({
      id,
      title,
      date,
      url: `https://www.youtube.com/watch?v=${id}`,
    });
  }

  return streams;
}
