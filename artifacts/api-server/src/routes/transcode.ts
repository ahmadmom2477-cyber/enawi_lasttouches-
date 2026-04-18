import { Router } from "express";
import { spawn, type ChildProcess } from "child_process";
import {
  mkdirSync,
  existsSync,
  readFileSync,
  readdirSync,
  unlinkSync,
  statSync,
} from "fs";
import { join } from "path";
import { streamUrl } from "../lib/sources";
import { logger } from "../lib/logger";

const router = Router();
const TRANSCODE_BASE = "/tmp/enawii-transcode";
const SESSION_TTL_MS = 150_000;
const MAX_SESSIONS = 4;
const MANIFEST_TIMEOUT_MS = 12_000;

interface Session {
  proc: ChildProcess;
  dir: string;
  streamId: string;
  touched: number;
}

const sessions = new Map<string, Session>();

mkdirSync(TRANSCODE_BASE, { recursive: true });

function rmDir(dir: string) {
  try {
    readdirSync(dir).forEach((f) => {
      try { unlinkSync(join(dir, f)); } catch {}
    });
  } catch {}
}

function killSession(streamId: string) {
  const s = sessions.get(streamId);
  if (!s) return;
  try { s.proc.kill("SIGTERM"); } catch {}
  sessions.delete(streamId);
  setTimeout(() => rmDir(s.dir), 2000);
}

setInterval(() => {
  const now = Date.now();
  for (const [id, s] of sessions) {
    if (now - s.touched > SESSION_TTL_MS) {
      logger.info({ streamId: id }, "Transcoding session expired — stopping");
      killSession(id);
    }
  }
}, 20_000);

function ensureCapacity() {
  if (sessions.size < MAX_SESSIONS) return;
  let oldestId = "";
  let oldestTime = Infinity;
  for (const [id, s] of sessions) {
    if (s.touched < oldestTime) { oldestTime = s.touched; oldestId = id; }
  }
  if (oldestId) killSession(oldestId);
}

function startSession(streamId: string): Session {
  ensureCapacity();

  const dir = join(TRANSCODE_BASE, streamId);
  mkdirSync(dir, { recursive: true });
  rmDir(dir);

  const sourceUrl = streamUrl(parseInt(streamId, 10), "ts");

  const args = [
    "-hide_banner", "-loglevel", "warning",
    "-reconnect", "1",
    "-reconnect_streamed", "1",
    "-reconnect_delay_max", "5",
    "-i", sourceUrl,
    // Video: always transcode to H.264 (handles H.265, MPEG-2, VC-1, etc.)
    "-c:v", "libx264",
    "-preset", "ultrafast",
    "-tune", "zerolatency",
    "-crf", "26",
    // Scale to max 1280x720 (handles 4K/1080p), ensure even dimensions
    "-vf", "scale=-2:'min(720,ih)'",
    "-force_key_frames", "expr:gte(t,n_forced*2)",
    // Audio: always transcode to AAC stereo (handles AC3, EAC3, MP3, etc.)
    "-c:a", "aac",
    "-b:a", "128k",
    "-ac", "2",
    "-ar", "44100",
    // HLS output
    "-f", "hls",
    "-hls_time", "3",
    "-hls_list_size", "10",
    "-hls_flags", "delete_segments+append_list+omit_endlist",
    "-hls_start_number_source", "epoch",
    "-hls_segment_filename", join(dir, "seg_%08d.ts"),
    join(dir, "stream.m3u8"),
  ];

  logger.info({ streamId, sourceUrl }, "Starting FFmpeg transcoding session");
  const proc = spawn("ffmpeg", args);

  proc.stderr?.on("data", (d: Buffer) => {
    const msg = d.toString().trim();
    if (msg) logger.debug({ streamId }, `ffmpeg: ${msg}`);
  });

  proc.on("exit", (code, signal) => {
    logger.info({ streamId, code, signal }, "FFmpeg exited");
    sessions.delete(streamId);
  });

  const session: Session = { proc, dir, streamId, touched: Date.now() };
  sessions.set(streamId, session);
  return session;
}

function getOrStart(streamId: string): Session {
  const existing = sessions.get(streamId);
  if (existing) {
    existing.touched = Date.now();
    return existing;
  }
  return startSession(streamId);
}

function waitForFile(path: string, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const deadline = Date.now() + timeoutMs;
    const poll = () => {
      try {
        if (existsSync(path) && statSync(path).size > 20) {
          resolve(true);
          return;
        }
      } catch {}
      if (Date.now() > deadline) { resolve(false); return; }
      setTimeout(poll, 250);
    };
    poll();
  });
}

router.get("/iptv/transcode/:streamId/stream.m3u8", async (req, res): Promise<void> => {
  const { streamId } = req.params;
  if (!/^\d+$/.test(streamId)) {
    res.status(400).json({ error: "invalid stream_id" });
    return;
  }

  const session = getOrStart(streamId);
  const manifestPath = join(session.dir, "stream.m3u8");

  const ready = await waitForFile(manifestPath, MANIFEST_TIMEOUT_MS);
  if (!ready) {
    res.status(503).json({
      error: "not_ready",
      message: "Transcoding is initializing — please retry in a moment",
    });
    return;
  }

  try {
    let content = readFileSync(manifestPath, "utf8");
    content = content.replace(/^(seg_\d+\.ts)$/gm, `/api/iptv/transcode/${streamId}/$1`);
    res.setHeader("Content-Type", "application/vnd.apple.mpegurl; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-store");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.send(content);
  } catch (err) {
    logger.error({ err, streamId }, "Error reading transcode manifest");
    res.status(500).json({ error: "manifest_error" });
  }
});

router.get("/iptv/transcode/:streamId/:segment", (req, res): void => {
  const { streamId, segment } = req.params;

  if (!/^\d+$/.test(streamId) || !/^seg_\d+\.ts$/.test(segment)) {
    res.status(400).json({ error: "invalid_params" });
    return;
  }

  const session = sessions.get(streamId);
  if (!session) {
    res.status(404).json({ error: "session_not_found" });
    return;
  }

  session.touched = Date.now();
  const segPath = join(session.dir, segment);

  if (!existsSync(segPath)) {
    res.status(404).json({ error: "segment_not_found" });
    return;
  }

  res.setHeader("Content-Type", "video/MP2T");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.sendFile(segPath);
});

router.delete("/iptv/transcode/:streamId", (req, res): void => {
  killSession(req.params.streamId);
  res.json({ ok: true });
});

export default router;
