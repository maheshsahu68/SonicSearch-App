export interface TimestampEntry {
  word: string;
  start: number;
  end: number;
}

export interface SensitiveWord {
  word: string;
  timestamp: number;
  index: number;
}

export interface MediaItem {
  id: string;
  title: string;
  type: "audio" | "video" | "link";
  sourceUrl?: string;
  fileName?: string;
  fileSize?: number;
  status: "uploading" | "processing" | "completed" | "error";
  transcript?: string;
  summary?: string;
  keywords?: TimestampEntry[];
  sensitiveWords?: SensitiveWord[];
  duration?: number;
  createdAt: string;
  errorMessage?: string;
}

export interface KeywordResult {
  keyword: string;
  occurrences: {
    text: string;
    startIndex: number;
    endIndex: number;
    approximateTimestamp?: number;
  }[];
}
