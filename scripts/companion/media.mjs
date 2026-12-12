import { spawn } from "node:child_process";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { getItem, updateProcessing } from "./storage.mjs";

const activeJobs = new Map();
const lanes = [Promise.resolve(), Promise.resolve()];

export function enqueueMediaProcessing(dataDir, videoId, loopId, options = {}) {
  const key = JSON.stringify([dataDir, videoId, loopId, options.hash]);
  const existing = activeJobs.get(key);
  if (existing) return existing;

  const lane = lanes.shift();
  const job = lane.then(() => processItemMedia(dataDir, videoId, loopId, options));
  lanes.push(job.catch(() => {}));
  activeJobs.set(key, job);
  const cleanup = () => {
    if (activeJobs.get(key) === job) activeJobs.delete(key);
  };
  void job.then(cleanup, cleanup);
  return job;
}

export async function processItemMedia(dataDir, videoId, loopId, options = {}) {
  const item = await getItem(dataDir, videoId, loopId);
  if (!item) throw new Error("Item not found.");

  if (options.hash && options.hash !== item.captureHash) return null;
  const attempts = (item.processing?.attempts ?? 0) + 1;
  const update = (status, error = null, audio) =>
    updateProcessing(dataDir, videoId, loopId, { status, error, attempts }, undefined, item.captureHash, audio);
  let tempDir;
  try {
    if (!await update("processing")) return null;
    tempDir = await mkdtemp(join(dataDir, "tmp", `${loopId}-`));
    const downloader = options.downloadSection ?? downloadAudioSection;
    const downloadedPath = await downloader({
      url: item.sourceUrl,
      start: item.start,
      end: item.end,
      outputDir: tempDir
    });
    return await update("complete", null, downloadedPath);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await update("error", message.slice(0, 2000));
    throw error;
  } finally {
    if (tempDir) await rm(tempDir, { recursive: true, force: true });
  }
}

export async function downloadAudioSection({ url, start, end, outputDir }) {
  const outputTemplate = join(outputDir, "audio.%(ext)s");
  const args = buildYtDlpAudioArgs({ url, start, end, outputTemplate });
  await runCommand("yt-dlp", args);
  const files = await readdir(outputDir);
  const mp3 = files.find((file) => file.toLowerCase().endsWith(".mp3"));
  if (!mp3) throw new Error("yt-dlp completed without creating an MP3 file.");
  return join(outputDir, mp3);
}

export function buildYtDlpAudioArgs({ url, start, end, outputTemplate }) {
  return [
    "--no-playlist",
    "-f",
    "bestaudio*/bestaudio/best",
    "--download-sections",
    `*${formatTimestamp(start)}-${formatTimestamp(end)}`,
    "--force-keyframes-at-cuts",
    "-x",
    "--audio-format",
    "mp3",
    "--audio-quality",
    "0",
    "-o",
    outputTemplate,
    url
  ];
}

function runCommand(command, args) {
  return new Promise((resolveRun, rejectRun) => {
    const child = spawn(command, args, { stdio: "ignore", shell: false, windowsHide: true });
    child.once("error", rejectRun);
    child.once("exit", (code) => {
      if (code === 0) resolveRun();
      else rejectRun(new Error(`${command} exited with code ${code}.`));
    });
  });
}

function formatTimestamp(seconds) {
  const milliseconds = Math.max(0, Math.round(seconds * 1000));
  const hours = Math.floor(milliseconds / 3_600_000);
  const minutes = Math.floor((milliseconds % 3_600_000) / 60_000);
  const wholeSeconds = Math.floor((milliseconds % 60_000) / 1000);
  const millis = milliseconds % 1000;
  return [hours, minutes, wholeSeconds]
    .map((value) => String(value).padStart(2, "0"))
    .join(":") + `.${String(millis).padStart(3, "0")}`;
}
