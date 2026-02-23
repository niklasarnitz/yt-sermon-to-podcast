export interface StreamInfo {
  id: string;
  title: string;
  date: string;
  url: string;
}

export interface DownloadResult {
  audioPath: string;
  transcriptText: string;
}

export interface SermonTimestamps {
  startSeconds: number;
  endSeconds: number;
  preacherName?: string;
  sermonTitle?: string;
}

export interface SermonMetadata {
  kirchenjahr: string;
  prediger?: string;
  titel?: string;
}
