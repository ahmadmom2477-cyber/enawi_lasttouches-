import { Router, type IRouter } from "express";
import {
  GetCategoriesResponse,
  GetChannelsQueryParams,
  GetChannelsResponse,
  FetchStreamByIdParams,
  FetchStreamByIdResponse,
  GetEpgParams,
  GetEpgResponse,
  GetFeaturedChannelsResponse,
} from "@workspace/api-zod";
import {
  getMergedData,
  getShortEpgByVirtualId,
  streamUrl,
  fromVirtualId,
} from "../lib/sources";
import { makeProxyUrl } from "./hls-proxy";

const router: IRouter = Router();

const FEATURED_KEYWORDS = [
  "BBC", "CNN", "Al Jazeera", "Fox", "Sky", "ESPN", "beIN",
  "MBC", "Dubai", "Abu Dhabi", "Saudi", "France", "RT",
  "Euronews", "DW", "CNBC", "Bloomberg",
];

router.get("/iptv/categories", async (req, res): Promise<void> => {
  try {
    const { categories } = await getMergedData();
    res.json(GetCategoriesResponse.parse(categories));
  } catch (err) {
    req.log.error({ err }, "Failed to fetch categories");
    res.status(500).json({ error: "upstream_error", message: "Failed to fetch categories" });
  }
});

router.get("/iptv/channels", async (req, res): Promise<void> => {
  const parsed = GetChannelsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_params", message: parsed.error.message });
    return;
  }

  try {
    const { channels } = await getMergedData();
    let result = channels;

    if (parsed.data.category_id) {
      const catId = parsed.data.category_id;
      result = result.filter((ch) => ch.category_id === catId);
    }

    if (parsed.data.search) {
      const search = parsed.data.search.toLowerCase();
      result = result.filter((ch) => ch.name.toLowerCase().includes(search));
    }

    res.json(GetChannelsResponse.parse(result));
  } catch (err) {
    req.log.error({ err }, "Failed to fetch channels");
    res.status(500).json({ error: "upstream_error", message: "Failed to fetch channels" });
  }
});

router.get("/iptv/stream/:stream_id", async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.stream_id)
    ? req.params.stream_id[0]
    : req.params.stream_id;

  const parsed = FetchStreamByIdParams.safeParse({ stream_id: rawId });
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_params", message: parsed.error.message });
    return;
  }

  try {
    const streamId = parsed.data.stream_id;
    const virtualId = parseInt(streamId, 10);

    const rawM3u8 = streamUrl(virtualId, "m3u8");
    const rawTs = streamUrl(virtualId, "ts");

    const url = makeProxyUrl(rawM3u8);
    const directUrl = makeProxyUrl(rawTs);
    const transcodeUrl = `/api/iptv/transcode/${virtualId}/stream.m3u8`;

    res.json(
      FetchStreamByIdResponse.parse({
        stream_id: virtualId,
        name: `Channel ${streamId}`,
        url,
        direct_url: directUrl,
        transcode_url: transcodeUrl,
        container: "m3u8",
      })
    );
  } catch (err) {
    req.log.error({ err }, "Failed to get stream URL");
    res.status(500).json({ error: "upstream_error", message: "Failed to get stream URL" });
  }
});

router.get("/iptv/epg/:stream_id", async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.stream_id)
    ? req.params.stream_id[0]
    : req.params.stream_id;

  const parsed = GetEpgParams.safeParse({ stream_id: rawId });
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_params", message: parsed.error.message });
    return;
  }

  try {
    const programs = await getShortEpgByVirtualId(parsed.data.stream_id);
    const current = programs[0] ?? null;
    const upcoming = programs.slice(1);

    res.json(
      GetEpgResponse.parse({
        stream_id: parseInt(parsed.data.stream_id, 10),
        current: current ?? undefined,
        upcoming: upcoming.length > 0 ? upcoming : undefined,
      })
    );
  } catch (err) {
    req.log.error({ err }, "Failed to fetch EPG");
    res.status(500).json({ error: "upstream_error", message: "Failed to fetch EPG" });
  }
});

router.get("/iptv/featured", async (req, res): Promise<void> => {
  try {
    const { channels } = await getMergedData();
    const featured = channels
      .filter((ch) =>
        FEATURED_KEYWORDS.some((kw) => ch.name.toLowerCase().includes(kw.toLowerCase()))
      )
      .slice(0, 20);
    const result =
      featured.length >= 10
        ? featured
        : [...featured, ...channels.filter((c) => !featured.includes(c)).slice(0, 20 - featured.length)];

    res.json(GetFeaturedChannelsResponse.parse(result));
  } catch (err) {
    req.log.error({ err }, "Failed to fetch featured channels");
    res.status(500).json({ error: "upstream_error", message: "Failed to fetch featured channels" });
  }
});

// Source-info endpoint — useful for debugging / future source management UI
router.get("/iptv/sources", async (_req, res): Promise<void> => {
  try {
    const { categories, channels } = await getMergedData();
    const s1 = channels.filter((c) => c.source_id === 1).length;
    const s2 = channels.filter((c) => c.source_id === 2).length;
    res.json({
      sources: [
        { id: 1, label: "Main (g-tv.cx)", channels: s1 },
        { id: 2, label: "Extra (zngma.com)", channels: s2 },
      ],
      total_channels: channels.length,
      total_categories: categories.length,
    });
  } catch (err) {
    res.status(500).json({ error: "error" });
  }
});

export default router;
