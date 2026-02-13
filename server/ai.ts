import OpenAI, { toFile } from "openai";
import { Buffer } from "node:buffer";

const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

const SENSITIVE_KEYWORDS = [
  "password", "secret", "confidential", "classified", "private",
  "ssn", "social security", "credit card", "bank account", "pin number",
  "top secret", "restricted", "sensitive", "proprietary", "nda",
  "api key", "access token", "encryption key", "passphrase",
];

export async function transcribeAudio(audioBuffer: Buffer, fileName: string): Promise<string> {
  const ext = fileName.split(".").pop() || "wav";
  const file = await toFile(audioBuffer, `audio.${ext}`);
  const response = await openai.audio.transcriptions.create({
    file,
    model: "gpt-4o-mini-transcribe",
  });
  return response.text;
}

export async function generateSummary(transcript: string): Promise<string> {
  const response = await openai.chat.completions.create({
    model: "gpt-5-mini",
    messages: [
      {
        role: "system",
        content: "You are a concise summarizer. Generate a clear, well-structured summary of the following transcript. Include the main topics discussed, key points, and any important conclusions. Keep it to 3-5 sentences.",
      },
      {
        role: "user",
        content: transcript,
      },
    ],
    max_completion_tokens: 500,
  });
  return response.choices[0]?.message?.content || "Unable to generate summary.";
}

export function detectSensitiveContent(transcript: string): { word: string; index: number }[] {
  const lowerTranscript = transcript.toLowerCase();
  const results: { word: string; index: number }[] = [];

  for (const keyword of SENSITIVE_KEYWORDS) {
    let searchFrom = 0;
    while (true) {
      const idx = lowerTranscript.indexOf(keyword, searchFrom);
      if (idx === -1) break;
      results.push({ word: keyword, index: idx });
      searchFrom = idx + keyword.length;
    }
  }

  return results.sort((a, b) => a.index - b.index);
}

export function searchKeywords(transcript: string, keyword: string): {
  keyword: string;
  occurrences: { text: string; startIndex: number; endIndex: number; approximateTimestamp: number }[];
} {
  const lowerTranscript = transcript.toLowerCase();
  const lowerKeyword = keyword.toLowerCase();
  const occurrences: { text: string; startIndex: number; endIndex: number; approximateTimestamp: number }[] = [];

  let searchFrom = 0;
  while (true) {
    const idx = lowerTranscript.indexOf(lowerKeyword, searchFrom);
    if (idx === -1) break;

    const contextStart = Math.max(0, idx - 40);
    const contextEnd = Math.min(transcript.length, idx + keyword.length + 40);
    const text = transcript.substring(contextStart, contextEnd);

    const totalChars = transcript.length;
    const charPosition = idx / totalChars;
    const approximateTimestamp = Math.round(charPosition * 100);

    occurrences.push({
      text: (contextStart > 0 ? "..." : "") + text + (contextEnd < transcript.length ? "..." : ""),
      startIndex: idx,
      endIndex: idx + keyword.length,
      approximateTimestamp,
    });

    searchFrom = idx + keyword.length;
  }

  return { keyword, occurrences };
}
