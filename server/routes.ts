import type { Express, Request, Response } from "express";
import { createServer, type Server } from "node:http";
import multer from "multer";
import path from "path";
import { mediaStorage } from "./storage";
import { transcribeAudio, generateSummary, detectSensitiveContent, searchKeywords } from "./ai";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowedTypes = [
      "audio/mpeg", "audio/wav", "audio/mp3", "audio/x-wav", "audio/ogg",
      "audio/flac", "audio/aac", "audio/m4a", "audio/x-m4a", "audio/webm",
      "video/mp4", "video/mpeg", "video/webm", "video/quicktime",
      "video/x-msvideo", "video/x-matroska",
    ];
    if (allowedTypes.includes(file.mimetype) || file.mimetype.startsWith("audio/") || file.mimetype.startsWith("video/")) {
      cb(null, true);
    } else {
      cb(new Error("Invalid file type. Only audio and video files are allowed."));
    }
  },
});

export async function registerRoutes(app: Express): Promise<Server> {
  app.get("/api/media", async (_req: Request, res: Response) => {
    try {
      const items = await mediaStorage.getAll();
      res.json(items);
    } catch (error) {
      console.error("Error fetching media:", error);
      res.status(500).json({ error: "Failed to fetch media" });
    }
  });

  app.get("/api/media/:id", async (req: Request, res: Response) => {
    try {
      const item = await mediaStorage.get(req.params.id);
      if (!item) {
        return res.status(404).json({ error: "Media not found" });
      }
      res.json(item);
    } catch (error) {
      console.error("Error fetching media:", error);
      res.status(500).json({ error: "Failed to fetch media" });
    }
  });

  app.post("/api/media/upload", upload.single("file"), async (req: Request, res: Response) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: "No file uploaded" });
      }

      const file = req.file;
      const isVideo = file.mimetype.startsWith("video/");
      const title = path.parse(file.originalname).name;

      const item = await mediaStorage.create({
        title,
        type: isVideo ? "video" : "audio",
        fileName: file.originalname,
        fileSize: file.size,
      });

      await mediaStorage.update(item.id, { status: "processing" });

      res.json(item);

      processMedia(item.id, file.buffer, file.originalname).catch((err) => {
        console.error("Background processing error:", err);
      });
    } catch (error) {
      console.error("Upload error:", error);
      res.status(500).json({ error: "Failed to upload file" });
    }
  });

  app.post("/api/media/link", async (req: Request, res: Response) => {
    try {
      const { url, title } = req.body;

      if (!url) {
        return res.status(400).json({ error: "URL is required" });
      }

      const item = await mediaStorage.create({
        title: title || extractTitleFromUrl(url),
        type: "link",
        sourceUrl: url,
      });

      await mediaStorage.update(item.id, { status: "processing" });

      res.json(item);

      processLink(item.id, url).catch((err) => {
        console.error("Link processing error:", err);
      });
    } catch (error) {
      console.error("Link error:", error);
      res.status(500).json({ error: "Failed to process link" });
    }
  });

  app.post("/api/media/:id/search", async (req: Request, res: Response) => {
    try {
      const item = await mediaStorage.get(req.params.id);
      if (!item) {
        return res.status(404).json({ error: "Media not found" });
      }
      if (!item.transcript) {
        return res.status(400).json({ error: "No transcript available" });
      }

      const { keyword } = req.body;
      if (!keyword || keyword.trim().length === 0) {
        return res.status(400).json({ error: "Keyword is required" });
      }

      const results = searchKeywords(item.transcript, keyword.trim());
      res.json(results);
    } catch (error) {
      console.error("Search error:", error);
      res.status(500).json({ error: "Failed to search" });
    }
  });

  app.delete("/api/media/:id", async (req: Request, res: Response) => {
    try {
      const deleted = await mediaStorage.delete(req.params.id);
      if (!deleted) {
        return res.status(404).json({ error: "Media not found" });
      }
      res.json({ success: true });
    } catch (error) {
      console.error("Delete error:", error);
      res.status(500).json({ error: "Failed to delete media" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}

async function processMedia(id: string, buffer: Buffer, fileName: string) {
  try {
    console.log(`Processing media ${id}: transcribing...`);
    const transcript = await transcribeAudio(buffer, fileName);

    console.log(`Processing media ${id}: generating summary...`);
    const summary = await generateSummary(transcript);

    console.log(`Processing media ${id}: detecting sensitive content...`);
    const sensitiveResults = detectSensitiveContent(transcript);
    const sensitiveWords = sensitiveResults.map((s) => ({
      word: s.word,
      timestamp: 0,
      index: s.index,
    }));

    await mediaStorage.update(id, {
      status: "completed",
      transcript,
      summary,
      sensitiveWords,
    });

    console.log(`Media ${id} processing complete`);
  } catch (error) {
    console.error(`Processing failed for ${id}:`, error);
    await mediaStorage.update(id, {
      status: "error",
      errorMessage: error instanceof Error ? error.message : "Processing failed",
    });
  }
}

async function processLink(id: string, url: string) {
  try {
    await mediaStorage.update(id, {
      status: "completed",
      transcript: `Link submitted: ${url}\n\nDirect link processing requires downloading the media first. This feature processes the URL and stores it for reference. For full transcription, please download the media and upload the audio/video file directly.`,
      summary: `Media link submitted for ${extractTitleFromUrl(url)}. The URL has been saved for reference. Upload the downloaded audio/video file for full AI transcription and analysis.`,
      sensitiveWords: [],
    });
  } catch (error) {
    console.error(`Link processing failed for ${id}:`, error);
    await mediaStorage.update(id, {
      status: "error",
      errorMessage: error instanceof Error ? error.message : "Link processing failed",
    });
  }
}

function extractTitleFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const hostname = parsed.hostname.replace("www.", "");
    return `Media from ${hostname}`;
  } catch {
    return "External Media";
  }
}
