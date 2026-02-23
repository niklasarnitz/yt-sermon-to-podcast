import { basename } from "node:path";
import type { SermonMetadata } from "../types.ts";

interface WpConfig {
  url: string;
  user: string;
  appPassword: string;
}

function getConfig(): WpConfig {
  const url = process.env.WP_URL;
  const user = process.env.WP_USER;
  const appPassword = process.env.WP_APP_PASSWORD;

  if (!url || !user || !appPassword) {
    throw new Error(
      "WordPress-Zugangsdaten fehlen. Bitte WP_URL, WP_USER und WP_APP_PASSWORD in .env setzen."
    );
  }

  return { url: url.replace(/\/$/, ""), user, appPassword };
}

function authHeader(config: WpConfig): string {
  return (
    "Basic " +
    Buffer.from(`${config.user}:${config.appPassword}`).toString("base64")
  );
}

async function uploadMedia(
  config: WpConfig,
  filePath: string
): Promise<{ id: number; url: string }> {
  const file = Bun.file(filePath);
  const filename = basename(filePath);

  // WordPress requires filename="..." with ASCII-safe characters
  const safeFilename = filename
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // strip diacritics (ä→a, ü→u)
    .replace(/[–—]/g, "-")           // typographic dashes to ASCII
    .replace(/[^\x20-\x7E]/g, "_");  // remaining non-ASCII to underscore

  const response = await fetch(
    `${config.url}/wp-json/wp/v2/media`,
    {
      method: "POST",
      headers: {
        Authorization: authHeader(config),
        "Content-Disposition": `attachment; filename="${safeFilename}"`,
        "Content-Type": "audio/mpeg",
      },
      body: file,
    }
  );

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Media-Upload fehlgeschlagen (${response.status}): ${body}`);
  }

  const data = await response.json();
  return { id: data.id, url: data.source_url };
}

function buildPostTitle(date: string, metadata: SermonMetadata): string {
  const parts = [date];
  if (metadata.titel) parts.push(metadata.titel);
  parts.push(metadata.kirchenjahr);
  if (metadata.prediger) {
    return parts.join(" – ") + ` (${metadata.prediger})`;
  }
  return parts.join(" – ");
}

function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${m}:${String(s).padStart(2, "0")}`;
}

export async function uploadToWordPress(
  mp3Path: string,
  streamDate: string,
  metadata: SermonMetadata,
  durationSeconds: number
): Promise<string> {
  const config = getConfig();

  // 1. Upload MP3 to media library
  const media = await uploadMedia(config, mp3Path);

  // 2. Get file size for meta
  const fileSize = Bun.file(mp3Path).size;
  const fileSizeFormatted =
    fileSize > 1024 * 1024
      ? `${(fileSize / (1024 * 1024)).toFixed(1)} MB`
      : `${(fileSize / 1024).toFixed(0)} KB`;

  // 3. Create podcast episode post with stream date
  const title = buildPostTitle(streamDate, metadata);

  const postData = {
    title,
    status: "publish",
    date: `${streamDate}T10:00:00`,
    meta: {
      audio_file: media.url,
      episode_type: "audio",
      duration: formatDuration(durationSeconds),
      filesize: fileSizeFormatted,
      filesize_raw: String(fileSize),
      date_recorded: streamDate,
    },
  };

  const response = await fetch(
    `${config.url}/wp-json/wp/v2/podcast`,
    {
      method: "POST",
      headers: {
        Authorization: authHeader(config),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(postData),
    }
  );

  if (!response.ok) {
    const body = await response.text();
    throw new Error(
      `Podcast-Post fehlgeschlagen (${response.status}): ${body}`
    );
  }

  const post = await response.json();
  return post.link;
}
