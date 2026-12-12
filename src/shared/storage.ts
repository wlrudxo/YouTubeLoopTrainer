import { SCHEMA_VERSION, STORAGE_KEY } from "./constants";
import { createEmptyData, type VideoMetadata } from "./data";
import type { Loop, PhraseLoopData, VideoLoops } from "./types";

class PhraseLoopStorageError extends Error {
  constructor(message = "Stored PhraseLoop data is invalid.") {
    super(message);
    this.name = "PhraseLoopStorageError";
  }
}

export async function readData(): Promise<PhraseLoopData> {
  const result = await chrome.storage.local.get(STORAGE_KEY);
  const raw = result[STORAGE_KEY];

  if (!raw) {
    return createEmptyData();
  }

  const parsed = parseStoredData(raw);
  if (!parsed) {
    console.warn("[PhraseLoop] Failed to parse stored data");
    throw new PhraseLoopStorageError();
  }
  return parsed;
}

async function writeData(data: PhraseLoopData): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEY]: data });
}

export async function insertLoop(videoId: string, title: string, url: string, loop: Loop, metadata: VideoMetadata = {}): Promise<VideoLoops> {
  const data = await readData();
  const video = data.videos[videoId] ?? { videoId, title, url, loops: [] };
  video.title = title || video.title;
  video.url = url || video.url;
  video.channelTitle = metadata.channelTitle || video.channelTitle;
  video.channelAvatarUrl = metadata.channelAvatarUrl || video.channelAvatarUrl;
  video.loops = [...video.loops.filter(entry => entry.id !== loop.id), loop].sort((a, b) => a.start - b.start);
  data.videos[videoId] = video;
  await writeData(data);
  return video;
}

export async function removeLoops(ids: string[]) {
  const data = await readData();
  const removed = new Set(ids);
  for (const video of Object.values(data.videos)) {
    video.loops = video.loops.filter(loop => !removed.has(loop.id));
    if (!video.loops.length) delete data.videos[video.videoId];
  }
  await writeData(data);
}

async function mutate(operation: object) {
  const reply = await chrome.runtime.sendMessage({ type: "queue", ...operation });
  if (reply.error) throw new Error(reply.error);
  return reply.value;
}

export function addLoop(...args: Parameters<typeof insertLoop>): Promise<VideoLoops> {
  return mutate({ args });
}

export function deleteLoops(ids: string[]): Promise<void> {
  return mutate({ ids });
}

export function deleteLoop(_videoId: string, id: string) {
  return deleteLoops([id]);
}

function parseStoredData(input: unknown): PhraseLoopData | null {
  if (!isRecord(input) || input.schemaVersion !== SCHEMA_VERSION || !isRecord(input.videos)) return null;

  const videos: Record<string, VideoLoops> = {};
  for (const value of Object.values(input.videos)) {
    if (!isVideoLoops(value)) return null;
    videos[value.videoId] = {
      videoId: value.videoId,
      title: value.title,
      ...(typeof value.channelTitle === "string" ? { channelTitle: value.channelTitle } : {}),
      ...(typeof value.channelAvatarUrl === "string" ? { channelAvatarUrl: value.channelAvatarUrl } : {}),
      url: value.url,
      loops: value.loops
        .map((loop) => ({
          id: loop.id,
          start: loop.start,
          end: loop.end,
          label: loop.label,
          createdAt: loop.createdAt,
          updatedAt: loop.updatedAt
        }))
        .sort((a, b) => a.start - b.start)
    };
  }

  return { schemaVersion: SCHEMA_VERSION, videos };
}

function isVideoLoops(value: unknown): value is VideoLoops {
  if (!isRecord(value)) return false;
  if (typeof value.videoId !== "string") return false;
  if (typeof value.title !== "string") return false;
  if (typeof value.url !== "string") return false;
  if (!Array.isArray(value.loops)) return false;

  return value.loops.every(isLoop);
}

function isLoop(value: unknown): value is Loop {
  if (!isRecord(value)) return false;

  return (
    typeof value.id === "string" &&
    typeof value.start === "number" &&
    typeof value.end === "number" &&
    typeof value.label === "string" &&
    typeof value.createdAt === "string" &&
    typeof value.updatedAt === "string"
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
