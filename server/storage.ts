import { randomUUID } from "crypto";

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

class MediaStorage {
  private items: Map<string, MediaItem> = new Map();

  async create(data: Partial<MediaItem>): Promise<MediaItem> {
    const id = randomUUID();
    const item: MediaItem = {
      id,
      title: data.title || "Untitled",
      type: data.type || "audio",
      sourceUrl: data.sourceUrl,
      fileName: data.fileName,
      fileSize: data.fileSize,
      status: "uploading",
      createdAt: new Date().toISOString(),
    };
    this.items.set(id, item);
    return item;
  }

  async get(id: string): Promise<MediaItem | undefined> {
    return this.items.get(id);
  }

  async getAll(): Promise<MediaItem[]> {
    return Array.from(this.items.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  async update(id: string, data: Partial<MediaItem>): Promise<MediaItem | undefined> {
    const item = this.items.get(id);
    if (!item) return undefined;
    const updated = { ...item, ...data };
    this.items.set(id, updated);
    return updated;
  }

  async delete(id: string): Promise<boolean> {
    return this.items.delete(id);
  }
}

export const mediaStorage = new MediaStorage();
