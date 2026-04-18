import { Router, type IRouter } from "express";
import { Readable } from "stream";
import { logger } from "../lib/logger";

const router: IRouter = Router();

const PROXY_PATH = "/api/iptv/proxy";

export function makeProxyUrl(absoluteUrl: string): string {
  return `${PROXY_PATH}?url=${encodeURIComponent(absoluteUrl)}`;
}

function resolveUrl(relative: string, base: string): string {
  try {
    return new URL(relative, base).toString();
  } catch {
    return relative;
  }
}

function rewriteM3U8(manifest: string, baseUrl: string): string {
  return manifest
    .split("\n")
    .map((line) => {
      const trimmed = line.trim();
      if (trimmed === "" || trimmed.startsWith("#")) {
        // Rewrite URI="..." attributes in tags like #EXT-X-KEY
        return line.replace(/URI="([^"]+)"/g, (_match, uri: string) => {
          const absolute = uri.startsWith("http") ? uri : resolveUrl(uri, baseUrl);
          return `URI="${makeProxyUrl(absolute)}"`;
        });
      }
      // URI line (segment or sub-manifest)
      const absolute = trimmed.startsWith("http") ? trimmed : resolveUrl(trimmed, baseUrl);
      return makeProxyUrl(absolute);
    })
    .join("\n");
}

function isM3U8ContentType(contentType: string): boolean {
  return (
    contentType.includes("mpegurl") ||
    contentType.includes("m3u8") ||
    contentType.includes("x-mpegURL")
  );
}

router.get("/iptv/proxy", async (req, res): Promise<void> => {
  const rawUrl = req.query["url"];
  if (!rawUrl || typeof rawUrl !== "string") {
    res.status(400).json({ error: "url query param required" });
    return;
  }

  let targetUrl: string;
  try {
    targetUrl = decodeURIComponent(rawUrl);
    new URL(targetUrl); // validate
  } catch {
    res.status(400).json({ error: "invalid url" });
    return;
  }

  try {
    const upstream = await fetch(targetUrl, {
      signal: AbortSignal.timeout(15_000),
      headers: {
        "User-Agent": "HLS/1.0",
      },
      redirect: "follow",
    });

    if (!upstream.ok) {
      res.status(upstream.status).json({ error: "upstream error", status: upstream.status });
      return;
    }

    const finalUrl = upstream.url;
    const contentType = upstream.headers.get("content-type") ?? "";

    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Cache-Control", "no-store");

    // Check if it's an M3U8 manifest (by content-type or URL)
    if (isM3U8ContentType(contentType) || finalUrl.includes(".m3u8") || targetUrl.includes(".m3u8")) {
      const text = await upstream.text();
      const rewritten = rewriteM3U8(text, finalUrl);
      res.setHeader("Content-Type", "application/vnd.apple.mpegurl; charset=utf-8");
      res.send(rewritten);
      return;
    }

    // Binary content (video segments etc.) — stream through
    res.setHeader("Content-Type", contentType || "video/MP2T");

    const cl = upstream.headers.get("content-length");
    if (cl) res.setHeader("Content-Length", cl);

    if (upstream.body) {
      // Web ReadableStream → Node Readable
      const nodeStream = Readable.fromWeb(upstream.body as import("stream/web").ReadableStream);
      nodeStream.pipe(res);
      nodeStream.on("error", (err) => {
        logger.warn({ err, url: targetUrl }, "HLS proxy stream error");
        if (!res.headersSent) res.status(502).end();
        else res.end();
      });
    } else {
      const buf = await upstream.arrayBuffer();
      res.send(Buffer.from(buf));
    }
  } catch (err) {
    logger.error({ err, url: targetUrl }, "HLS proxy error");
    if (!res.headersSent) {
      res.status(502).json({ error: "proxy error" });
    }
  }
});

export default router;
