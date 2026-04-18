import React, { useState, useEffect } from "react";
import { useParams, Link, useLocation } from "wouter";
import {
  useFetchStreamById,
  useGetChannels,
  useGetCategories,
  getFetchStreamByIdQueryKey,
  getGetChannelsQueryKey,
  getGetCategoriesQueryKey,
  type Channel,
  type Category,
} from "@workspace/api-client-react";
import { HlsPlayer } from "@/components/hls-player";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ArrowLeft,
  AlertCircle,
  Tv,
  Calendar,
  Search,
  ChevronDown,
  Heart,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { sortChannelsByCompatibility, needsTranscode } from "@/lib/channel-utils";
import { useFavorites, useRecents } from "@/lib/favorites";

function ChannelListItem({
  channel,
  isActive,
}: {
  channel: Channel;
  isActive: boolean;
}) {
  const transcodes = needsTranscode(channel);
  return (
    <Link href={`/watch/${channel.stream_id}`}>
      <div
        className={`flex items-center gap-3 px-3 py-2.5 rounded-lg cursor-pointer transition-colors ${
          isActive
            ? "bg-primary/20 border border-primary/40 text-white"
            : "hover:bg-secondary text-muted-foreground hover:text-foreground"
        }`}
      >
        {channel.stream_icon ? (
          <img
            src={channel.stream_icon}
            alt={channel.name}
            className="w-10 h-10 object-contain bg-black/50 rounded shrink-0"
            onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
          />
        ) : (
          <div className="w-10 h-10 bg-black/50 rounded flex items-center justify-center text-base font-bold shrink-0">
            {channel.name.charAt(0)}
          </div>
        )}
        <div className="flex-1 min-w-0">
          <div className="font-medium text-sm truncate leading-tight">{channel.name}</div>
          <div className="flex items-center gap-1.5 mt-0.5">
            <span className="text-xs opacity-60">CH {channel.num}</span>
            {transcodes && (
              <span className="text-[10px] font-semibold text-orange-400 flex items-center gap-0.5">
                <Zap className="w-2.5 h-2.5" />4K
              </span>
            )}
          </div>
        </div>
        {isActive && <div className="w-2 h-2 rounded-full bg-destructive animate-pulse shrink-0" />}
      </div>
    </Link>
  );
}

function CategorySection({
  category,
  channels,
  activeStreamId,
  defaultOpen,
}: {
  category: Category;
  channels: Channel[];
  activeStreamId: string | undefined;
  defaultOpen: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger className="flex items-center justify-between w-full px-3 py-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider hover:text-foreground transition-colors">
        <span>{category.category_name}</span>
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-normal normal-case bg-secondary px-1.5 py-0.5 rounded">
            {channels.length}
          </span>
          <ChevronDown className={`w-3 h-3 transition-transform ${open ? "rotate-180" : ""}`} />
        </div>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="px-1 pb-2 space-y-0.5">
          {channels.map((ch) => (
            <ChannelListItem
              key={ch.stream_id}
              channel={ch}
              isActive={ch.stream_id.toString() === activeStreamId}
            />
          ))}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

export function Watch() {
  const { streamId } = useParams();
  const [, navigate] = useLocation();
  const [sidebarSearch, setSidebarSearch] = useState("");
  const { toggle, isFavorite } = useFavorites();
  const { push: pushRecent } = useRecents();

  const { data: streamInfo, isLoading: streamLoading, error: streamError } = useFetchStreamById(
    streamId || "",
    { query: { enabled: !!streamId, queryKey: getFetchStreamByIdQueryKey(streamId || "") } }
  );

  const { data: channels, isLoading: channelsLoading } = useGetChannels(
    undefined,
    { query: { queryKey: getGetChannelsQueryKey() } }
  );

  const { data: categories } = useGetCategories({
    query: { queryKey: getGetCategoriesQueryKey() },
  });

  const currentChannel = channels?.find((c) => c.stream_id.toString() === streamId);
  const isFav = currentChannel ? isFavorite(currentChannel.stream_id) : false;
  const forceTranscode = currentChannel ? needsTranscode(currentChannel) : false;

  // Track recents
  useEffect(() => {
    if (streamId && channels) pushRecent(parseInt(streamId, 10));
  }, [streamId, channels, pushRecent]);

  // Keyboard channel navigation
  useEffect(() => {
    if (!channels || !streamId) return;
    const idx = channels.findIndex((c) => c.stream_id.toString() === streamId);
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.code === "ArrowUp" && idx > 0) {
        navigate(`/watch/${channels[idx - 1].stream_id}`);
      }
      if (e.code === "ArrowDown" && idx < channels.length - 1) {
        navigate(`/watch/${channels[idx + 1].stream_id}`);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [channels, streamId, navigate]);

  const filteredChannels = sidebarSearch
    ? channels?.filter((c) => c.name.toLowerCase().includes(sidebarSearch.toLowerCase()))
    : channels;

  const groupedForSidebar = React.useMemo(() => {
    if (!filteredChannels || !categories) return [];
    const catMap = new Map(categories.map((c) => [c.category_id, c]));
    const grouped = new Map<string, { category: Category; channels: Channel[] }>();

    for (const ch of filteredChannels) {
      const catId = ch.category_id ?? "other";
      const cat = catMap.get(catId);
      if (!cat) continue;
      if (!grouped.has(catId)) grouped.set(catId, { category: cat, channels: [] });
      grouped.get(catId)!.channels.push(ch);
    }

    return Array.from(grouped.values())
      .map((g) => ({ ...g, channels: sortChannelsByCompatibility(g.channels) }))
      .sort((a, b) => a.category.category_name.localeCompare(b.category.category_name));
  }, [filteredChannels, categories]);

  const activeCategory = currentChannel?.category_id ?? undefined;

  // Prev / next channel in the full list
  const allChannels = channels ?? [];
  const currentIdx = allChannels.findIndex((c) => c.stream_id.toString() === streamId);
  const prevChannel = currentIdx > 0 ? allChannels[currentIdx - 1] : null;
  const nextChannel = currentIdx >= 0 && currentIdx < allChannels.length - 1 ? allChannels[currentIdx + 1] : null;

  return (
    <div className="h-[100dvh] w-full bg-black text-foreground flex flex-col md:flex-row overflow-hidden">

      {/* Player area */}
      <div className="h-[58dvh] md:h-full md:flex-1 flex flex-col relative bg-black">
        {/* Top overlay */}
        <div className="absolute top-0 left-0 right-0 z-20 p-3 md:p-4 bg-gradient-to-b from-black/90 to-transparent flex items-center gap-2">
          <Link href="/">
            <Button variant="ghost" size="icon" className="text-white hover:bg-white/20 rounded-full h-9 w-9 shrink-0">
              <ArrowLeft className="w-5 h-5" />
            </Button>
          </Link>

          {currentChannel && (
            <div className="flex items-center gap-2 flex-1 min-w-0">
              {currentChannel.stream_icon && (
                <img
                  src={currentChannel.stream_icon}
                  alt={currentChannel.name}
                  className="w-7 h-7 object-contain bg-black/40 rounded shrink-0"
                  onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                />
              )}
              <h1 className="text-sm md:text-base font-semibold text-white drop-shadow truncate flex-1">
                {currentChannel.name}
              </h1>

              {forceTranscode && (
                <span className="bg-orange-500/90 text-white text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 shrink-0">
                  <Zap className="w-2.5 h-2.5" />4K
                </span>
              )}

              {/* Favorite toggle */}
              <Button
                variant="ghost"
                size="icon"
                onClick={() => toggle(currentChannel.stream_id)}
                className={`h-8 w-8 shrink-0 transition-colors ${isFav ? "text-red-500 hover:bg-white/20" : "text-white/60 hover:text-red-400 hover:bg-white/20"}`}
                title={isFav ? "Remove from favorites" : "Add to favorites"}
              >
                <Heart className={`w-4 h-4 ${isFav ? "fill-current" : ""}`} />
              </Button>

              {currentChannel.epg_channel_id && (
                <Link href={`/epg/${streamId}`}>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="bg-primary/20 text-primary border border-primary/50 hover:bg-primary hover:text-white text-xs h-7 shrink-0"
                  >
                    <Calendar className="w-3 h-3 mr-1" />
                    Guide
                  </Button>
                </Link>
              )}
            </div>
          )}

          {/* Prev / Next channel buttons */}
          <div className="flex gap-1 shrink-0">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-white/60 hover:text-white hover:bg-white/20"
              disabled={!prevChannel}
              onClick={() => prevChannel && navigate(`/watch/${prevChannel.stream_id}`)}
              title={prevChannel ? `Previous: ${prevChannel.name}` : "No previous channel"}
            >
              <ChevronUp className="w-4 h-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-white/60 hover:text-white hover:bg-white/20"
              disabled={!nextChannel}
              onClick={() => nextChannel && navigate(`/watch/${nextChannel.stream_id}`)}
              title={nextChannel ? `Next: ${nextChannel.name}` : "No next channel"}
            >
              <ChevronDown className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {/* Video player */}
        <div className="flex-1 relative flex items-center justify-center">
          {streamLoading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/60 z-10">
              <div className="w-10 h-10 rounded-full border-4 border-primary border-t-transparent animate-spin" />
              <p className="text-muted-foreground text-sm animate-pulse">Connecting to stream…</p>
            </div>
          )}

          {streamError && !streamLoading && (
            <Alert variant="destructive" className="max-w-sm bg-destructive/10 border-destructive/50 text-white mx-4">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Stream Unavailable</AlertTitle>
              <AlertDescription className="text-sm">
                Unable to load this channel. It may be offline.
              </AlertDescription>
            </Alert>
          )}

          {streamInfo?.url && (
            <HlsPlayer
              url={streamInfo.url}
              transcodeUrl={streamInfo.transcode_url}
              forceTranscode={forceTranscode}
              poster={currentChannel?.stream_icon ?? undefined}
            />
          )}
        </div>
      </div>

      {/* Channel sidebar */}
      <div className="h-[42dvh] md:h-full md:w-72 lg:w-80 bg-sidebar border-t md:border-t-0 md:border-l border-sidebar-border flex flex-col shrink-0">
        <div className="p-3 border-b border-sidebar-border space-y-2 shrink-0">
          <h2 className="font-semibold text-sm flex items-center gap-2">
            <Tv className="w-4 h-4 text-primary" />
            Live Channels
          </h2>
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Filter channels..."
              className="pl-8 h-8 text-xs bg-secondary/50 border-none"
              value={sidebarSearch}
              onChange={(e) => setSidebarSearch(e.target.value)}
            />
          </div>
        </div>

        <ScrollArea className="flex-1">
          <div className="py-1">
            {channelsLoading ? (
              <div className="p-2 space-y-1">
                {Array.from({ length: 12 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full rounded-lg" />
                ))}
              </div>
            ) : sidebarSearch ? (
              <div className="p-1 space-y-0.5">
                {(filteredChannels ?? []).map((ch) => (
                  <ChannelListItem
                    key={ch.stream_id}
                    channel={ch}
                    isActive={ch.stream_id.toString() === streamId}
                  />
                ))}
              </div>
            ) : (
              groupedForSidebar.map((g) => (
                <CategorySection
                  key={g.category.category_id}
                  category={g.category}
                  channels={g.channels}
                  activeStreamId={streamId}
                  defaultOpen={g.category.category_id === activeCategory}
                />
              ))
            )}
          </div>
        </ScrollArea>

        {/* Quick channel navigation at the bottom */}
        {(prevChannel || nextChannel) && (
          <div className="shrink-0 border-t border-sidebar-border p-2 grid grid-cols-2 gap-1.5">
            {prevChannel ? (
              <Link href={`/watch/${prevChannel.stream_id}`}>
                <div className="flex items-center gap-1.5 px-2 py-1.5 rounded-md hover:bg-secondary transition-colors cursor-pointer text-xs text-muted-foreground hover:text-foreground">
                  <ChevronLeft className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{prevChannel.name}</span>
                </div>
              </Link>
            ) : <div />}
            {nextChannel ? (
              <Link href={`/watch/${nextChannel.stream_id}`}>
                <div className="flex items-center justify-end gap-1.5 px-2 py-1.5 rounded-md hover:bg-secondary transition-colors cursor-pointer text-xs text-muted-foreground hover:text-foreground">
                  <span className="truncate">{nextChannel.name}</span>
                  <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                </div>
              </Link>
            ) : <div />}
          </div>
        )}
      </div>
    </div>
  );
}
