import { logger } from "./logger";

// Virtual ID encoding:
// source 1 channels → 1_000_000 + real_id
// source 2 channels → 2_000_000 + real_id
export const SOURCE_OFFSET = 1_000_000;

export interface XtreamSource {
  id: number;
  host: string;
  username: string;
  password: string;
  label: string;
}

export const SOURCES: XtreamSource[] = [
  {
    id: 1,
    host: process.env["XTREAM1_HOST"] ?? "http://g-tv.cx:1991",
    username: process.env["XTREAM1_USERNAME"] ?? "HAMIDI-NOUREDINE2",
    password: process.env["XTREAM1_PASSWORD"] ?? "8Jma2rUQvw",
    label: "Main",
  },
  {
    id: 2,
    host: process.env["XTREAM2_HOST"] ?? "http://zngma.com:80",
    username: process.env["XTREAM2_USERNAME"] ?? "fererrachidmousaif",
    password: process.env["XTREAM2_PASSWORD"] ?? "00:c3:f4:90:cd:29",
    label: "Extra",
  },
];

export function toVirtualId(sourceId: number, realId: number): number {
  return sourceId * SOURCE_OFFSET + realId;
}

export function fromVirtualId(virtualId: number): { source: XtreamSource; realId: number } {
  const sid = Math.floor(virtualId / SOURCE_OFFSET);
  const realId = virtualId % SOURCE_OFFSET;
  const source = SOURCES.find((s) => s.id === sid);
  if (!source) {
    // Legacy: bare IDs (no offset) → default to source 1
    return { source: SOURCES[0]!, realId: virtualId };
  }
  return { source, realId };
}

export function streamUrl(virtualId: number | string, ext: "m3u8" | "ts" = "m3u8"): string {
  const vid = typeof virtualId === "string" ? parseInt(virtualId, 10) : virtualId;
  const { source, realId } = fromVirtualId(vid);
  return `${source.host}/live/${source.username}/${source.password}/${realId}.${ext}`;
}

// ─── Xtream API fetch ────────────────────────────────────────────────────────

async function fetchSource<T>(
  source: XtreamSource,
  action: string,
  params: Record<string, string> = {}
): Promise<T> {
  const base = `${source.host}/player_api.php?username=${source.username}&password=${encodeURIComponent(source.password)}`;
  const qs = new URLSearchParams({ ...params, action });
  const url = `${base}&${qs.toString()}`;

  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`Xtream ${source.label} error: ${res.status}`);
  return res.json() as Promise<T>;
}

// ─── Types ───────────────────────────────────────────────────────────────────

interface RawCategory {
  category_id: string;
  category_name: string;
  parent_id: number;
}

interface RawChannel {
  num: number;
  name: string;
  stream_type: string;
  stream_id: number;
  stream_icon: string;
  epg_channel_id: string;
  added: string;
  category_id: string;
  custom_sid: string;
  tv_archive: number;
  direct_source: string;
  tv_archive_duration: number;
}

export interface MergedCategory {
  category_id: string;
  category_name: string;
  parent_id: number;
  source_id?: number;
}

export interface MergedChannel {
  num: number;
  name: string;
  stream_type: string;
  stream_id: number; // virtual ID
  stream_icon: string;
  epg_channel_id: string;
  added: string;
  category_id: string;
  custom_sid: string;
  tv_archive: number;
  direct_source: string;
  tv_archive_duration: number;
  source_id: number;
}

// ─── Cache ───────────────────────────────────────────────────────────────────

interface Cache {
  categories: MergedCategory[];
  channels: MergedChannel[];
  ts: number;
}

let _cache: Cache | null = null;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\|/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export async function getMergedData(): Promise<{ categories: MergedCategory[]; channels: MergedChannel[] }> {
  if (_cache && Date.now() - _cache.ts < CACHE_TTL_MS) {
    return { categories: _cache.categories, channels: _cache.channels };
  }

  logger.info("Fetching merged data from all sources");

  // Fetch both sources concurrently, don't fail if one is down
  const [result1, result2] = await Promise.allSettled([
    fetchSource<RawCategory[]>(SOURCES[0]!, "get_live_categories").then((cats) =>
      fetchSource<RawChannel[]>(SOURCES[0]!, "get_live_streams").then((chs) => ({
        cats,
        chs,
        source: SOURCES[0]!,
      }))
    ),
    fetchSource<RawCategory[]>(SOURCES[1]!, "get_live_categories").then((cats) =>
      fetchSource<RawChannel[]>(SOURCES[1]!, "get_live_streams").then((chs) => ({
        cats,
        chs,
        source: SOURCES[1]!,
      }))
    ),
  ]);

  const src1 = result1.status === "fulfilled" ? result1.value : null;
  const src2 = result2.status === "fulfilled" ? result2.value : null;

  if (result1.status === "rejected") logger.warn({ err: result1.reason }, "Source 1 fetch failed");
  if (result2.status === "rejected") logger.warn({ err: result2.reason }, "Source 2 fetch failed");

  // ── Build unified category map ──────────────────────────────────────────
  const categoryMap = new Map<string, MergedCategory>(); // virtual_cat_id → category

  // Source 1 categories (primary)
  const s1NormalizedCatNames = new Map<string, string>(); // normalized_name → virtual_cat_id
  if (src1) {
    for (const cat of src1.cats) {
      const vid = `1_${cat.category_id}`;
      categoryMap.set(vid, { ...cat, category_id: vid, source_id: 1 });
      s1NormalizedCatNames.set(normalizeName(cat.category_name), vid);
    }
  }

  // Source 2 categories (add new ones, map duplicates to source 1)
  const s2CatIdToVirtual = new Map<string, string>(); // source2 real id → virtual_cat_id
  if (src2) {
    for (const cat of src2.cats) {
      const norm = normalizeName(cat.category_name);
      const existingVid = s1NormalizedCatNames.get(norm);
      if (existingVid) {
        // Map to existing source 1 category
        s2CatIdToVirtual.set(cat.category_id, existingVid);
      } else {
        const vid = `2_${cat.category_id}`;
        s2CatIdToVirtual.set(cat.category_id, vid);
        categoryMap.set(vid, { ...cat, category_id: vid, source_id: 2 });
      }
    }
  }

  // ── Merge channels with deduplication ─────────────────────────────────
  const allChannels: MergedChannel[] = [];
  const src1NamesNorm = new Set<string>();

  if (src1) {
    for (const ch of src1.chs) {
      const virtualId = toVirtualId(1, ch.stream_id);
      const virtualCatId = `1_${ch.category_id}`;
      allChannels.push({
        ...ch,
        stream_id: virtualId,
        category_id: virtualCatId,
        source_id: 1,
      });
      src1NamesNorm.add(normalizeName(ch.name));
    }
  }

  if (src2) {
    let addedFromSrc2 = 0;
    let deduped = 0;
    for (const ch of src2.chs) {
      if (src1NamesNorm.has(normalizeName(ch.name))) {
        deduped++;
        continue; // skip duplicate
      }
      const virtualId = toVirtualId(2, ch.stream_id);
      const virtualCatId = s2CatIdToVirtual.get(ch.category_id) ?? `2_${ch.category_id}`;
      allChannels.push({
        ...ch,
        stream_id: virtualId,
        category_id: virtualCatId,
        source_id: 2,
      });
      addedFromSrc2++;
    }
    logger.info(
      { addedFromSrc2, deduped },
      "Source 2 channels merged"
    );
  }

  const categories = Array.from(categoryMap.values());
  _cache = { categories, channels: allChannels, ts: Date.now() };

  logger.info(
    { categories: categories.length, channels: allChannels.length },
    "Merged data ready"
  );

  return { categories, channels: allChannels };
}

// EPG fetch — routes to the correct source based on virtual ID
export async function getShortEpgByVirtualId(
  virtualId: number | string
): Promise<import("./xtream").XtreamEpgProgram[]> {
  const vid = typeof virtualId === "string" ? parseInt(virtualId, 10) : virtualId;
  const { source, realId } = fromVirtualId(vid);

  try {
    const data = await fetchSource<{ epg_listings?: import("./xtream").XtreamEpgProgram[] }>(
      source,
      "get_short_epg",
      { stream_id: String(realId), limit: "5" }
    );
    return data.epg_listings ?? [];
  } catch (err) {
    logger.warn({ virtualId, err }, "Failed to fetch EPG");
    return [];
  }
}
