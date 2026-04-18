import type { Channel, Category } from "@workspace/api-client-react";

const HEVC_PATTERNS = /\b(4K|UHD|H\.?265|HEVC)\b/i;
const LOW_QUALITY_PATTERNS = /\bLOW\b/i;

export type ChannelCompatibility = "working" | "low-quality" | "needs-transcode";

export function getChannelCompatibility(channel: Channel): ChannelCompatibility {
  if (HEVC_PATTERNS.test(channel.name)) return "needs-transcode";
  if (LOW_QUALITY_PATTERNS.test(channel.name)) return "low-quality";
  return "working";
}

export function needsTranscode(channel: Channel): boolean {
  return HEVC_PATTERNS.test(channel.name);
}

export function sortChannelsByCompatibility(channels: Channel[]): Channel[] {
  const order: Record<ChannelCompatibility, number> = {
    working: 0,
    "low-quality": 1,
    "needs-transcode": 2,
  };
  return [...channels].sort(
    (a, b) => order[getChannelCompatibility(a)] - order[getChannelCompatibility(b)]
  );
}

export function groupChannelsByCompatibility(
  channels: Channel[],
  categories: Category[]
): { categoryId: string; categoryName: string; channels: Channel[] }[] {
  const categoryMap = new Map(categories.map((c) => [c.category_id, c.category_name]));
  const grouped = new Map<string, Channel[]>();

  for (const channel of channels) {
    const catId = channel.category_id ?? "other";
    if (!grouped.has(catId)) grouped.set(catId, []);
    grouped.get(catId)!.push(channel);
  }

  const result: { categoryId: string; categoryName: string; channels: Channel[] }[] = [];
  for (const [catId, chans] of grouped.entries()) {
    result.push({
      categoryId: catId,
      categoryName: categoryMap.get(catId) ?? "Other",
      channels: sortChannelsByCompatibility(chans),
    });
  }

  result.sort((a, b) => a.categoryName.localeCompare(b.categoryName));
  return result;
}
