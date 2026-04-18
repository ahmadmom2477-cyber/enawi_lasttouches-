import { logger } from "./logger";

const XTREAM_HOST = "http://g-tv.cx:1991";
const XTREAM_USERNAME = "HAMIDI-NOUREDINE2";
const XTREAM_PASSWORD = "8Jma2rUQvw";

export interface XtreamCategory {
  category_id: string;
  category_name: string;
  parent_id: number;
}

export interface XtreamChannel {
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

export interface XtreamEpgProgram {
  id: string;
  epg_id: string;
  title: string;
  lang: string;
  start: string;
  end: string;
  description: string;
  channel_id: string;
}

const BASE_URL = `${XTREAM_HOST}/player_api.php?username=${XTREAM_USERNAME}&password=${XTREAM_PASSWORD}`;

async function fetchXtream<T>(action: string, params: Record<string, string> = {}): Promise<T> {
  const queryParams = new URLSearchParams({ ...params, action });
  const url = `${BASE_URL}&${queryParams.toString()}`;
  
  logger.debug({ action, params }, "Fetching from Xtream API");
  
  const response = await fetch(url, {
    signal: AbortSignal.timeout(15000),
  });
  
  if (!response.ok) {
    throw new Error(`Xtream API error: ${response.status} ${response.statusText}`);
  }
  
  const data = await response.json() as T;
  return data;
}

export async function getLiveCategories(): Promise<XtreamCategory[]> {
  return fetchXtream<XtreamCategory[]>("get_live_categories");
}

export async function getLiveStreams(categoryId?: string): Promise<XtreamChannel[]> {
  const params: Record<string, string> = {};
  if (categoryId) {
    params.category_id = categoryId;
  }
  return fetchXtream<XtreamChannel[]>("get_live_streams", params);
}

export function getStreamUrl(streamId: number | string): string {
  return `${XTREAM_HOST}/live/${XTREAM_USERNAME}/${XTREAM_PASSWORD}/${streamId}.m3u8`;
}

export function getDirectStreamUrl(streamId: number | string): string {
  return `${XTREAM_HOST}/live/${XTREAM_USERNAME}/${XTREAM_PASSWORD}/${streamId}.ts`;
}

export interface XtreamEpgResponse {
  epg_listings?: XtreamEpgProgram[];
}

export async function getShortEpg(streamId: string): Promise<XtreamEpgProgram[]> {
  try {
    const data = await fetchXtream<XtreamEpgResponse>("get_short_epg", {
      stream_id: streamId,
      limit: "5",
    });
    return data.epg_listings ?? [];
  } catch (err) {
    logger.warn({ streamId, err }, "Failed to fetch EPG data");
    return [];
  }
}

const FEATURED_KEYWORDS = [
  "BBC", "CNN", "Al Jazeera", "Fox", "Sky", "ESPN", "beIN",
  "MBC", "Dubai", "Abu Dhabi", "Saudi", "France", "RT",
  "Euronews", "DW", "CNBC", "Bloomberg"
];

export function selectFeaturedChannels(channels: XtreamChannel[], limit = 20): XtreamChannel[] {
  const featured = channels.filter(ch =>
    FEATURED_KEYWORDS.some(kw => ch.name.toLowerCase().includes(kw.toLowerCase()))
  );
  
  if (featured.length >= limit) {
    return featured.slice(0, limit);
  }
  
  const remaining = channels.filter(ch => !featured.includes(ch));
  return [...featured, ...remaining.slice(0, limit - featured.length)];
}
