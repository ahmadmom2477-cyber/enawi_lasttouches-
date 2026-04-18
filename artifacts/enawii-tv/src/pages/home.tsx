import React, { useState } from "react";
import { Layout } from "@/components/layout";
import { ChannelCard } from "@/components/channel-card";
import {
  useGetChannels,
  useGetCategories,
  getGetChannelsQueryKey,
  getGetCategoriesQueryKey,
  type Channel,
  type Category,
} from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Tv, Search, ChevronRight, Menu, Heart, Clock, Zap } from "lucide-react";
import {
  groupChannelsByCompatibility,
  sortChannelsByCompatibility,
} from "@/lib/channel-utils";
import { useFavorites, useRecents } from "@/lib/favorites";

function CategoryList({
  categories,
  selected,
  onSelect,
  loading,
}: {
  categories?: Category[];
  selected: string | undefined;
  onSelect: (id: string | undefined) => void;
  loading: boolean;
}) {
  return (
    <div className="flex flex-col gap-0.5 p-2">
      <button
        onClick={() => onSelect(undefined)}
        className={`flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors text-left w-full ${
          !selected
            ? "bg-primary text-primary-foreground"
            : "text-muted-foreground hover:text-foreground hover:bg-secondary"
        }`}
      >
        <Tv className="w-4 h-4 shrink-0" />
        <span className="flex-1 truncate">All Channels</span>
      </button>
      {loading
        ? Array.from({ length: 12 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-full rounded-lg" />
          ))
        : categories?.map((cat) => (
            <button
              key={cat.category_id}
              onClick={() => onSelect(cat.category_id)}
              className={`flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm transition-colors text-left w-full ${
                selected === cat.category_id
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground hover:bg-secondary"
              }`}
            >
              <span className="flex-1 truncate">{cat.category_name}</span>
              {selected === cat.category_id && (
                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
              )}
            </button>
          ))}
    </div>
  );
}

function ChannelRow({ channels }: { channels: Channel[] }) {
  return (
    <div
      className="flex gap-3 overflow-x-auto pb-1"
      style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
    >
      {channels.map((ch) => (
        <div key={ch.stream_id} className="w-36 sm:w-44 shrink-0">
          <ChannelCard channel={ch} compact />
        </div>
      ))}
    </div>
  );
}

function GroupedView({
  channels,
  categories,
  onCategoryClick,
}: {
  channels: Channel[];
  categories: Category[];
  onCategoryClick: (id: string) => void;
}) {
  const groups = groupChannelsByCompatibility(channels, categories);

  if (groups.length === 0) return null;

  return (
    <div className="space-y-8">
      {groups.map((group) => (
        <div key={group.categoryId}>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <span className="w-1 h-4 rounded-full bg-primary inline-block" />
              {group.categoryName}
              <span className="text-xs font-normal text-muted-foreground">
                ({group.channels.length})
              </span>
            </h2>
            <button
              onClick={() => onCategoryClick(group.categoryId)}
              className="text-xs text-primary hover:underline flex items-center gap-0.5"
            >
              See all <ChevronRight className="w-3 h-3" />
            </button>
          </div>
          <ChannelRow channels={group.channels} />
        </div>
      ))}
    </div>
  );
}

function CategoryGridView({ channels }: { channels: Channel[] }) {
  const sorted = sortChannelsByCompatibility(channels);

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
      {sorted.map((ch) => (
        <ChannelCard key={ch.stream_id} channel={ch} />
      ))}
    </div>
  );
}

function FavoritesRow({
  channels,
  favoriteIds,
}: {
  channels: Channel[];
  favoriteIds: Set<number>;
}) {
  const favChannels = channels.filter((c) => favoriteIds.has(c.stream_id));
  if (favChannels.length === 0) return null;

  return (
    <div className="mb-8">
      <h2 className="text-sm font-semibold flex items-center gap-2 mb-3">
        <Heart className="w-4 h-4 text-red-500 fill-red-500" />
        Favorites
        <span className="text-xs font-normal text-muted-foreground">({favChannels.length})</span>
      </h2>
      <ChannelRow channels={favChannels} />
    </div>
  );
}

function RecentsRow({
  channels,
  recentIds,
}: {
  channels: Channel[];
  recentIds: number[];
}) {
  const recentChannels = recentIds
    .map((id) => channels.find((c) => c.stream_id === id))
    .filter(Boolean) as Channel[];

  if (recentChannels.length === 0) return null;

  return (
    <div className="mb-8">
      <h2 className="text-sm font-semibold flex items-center gap-2 mb-3">
        <Clock className="w-4 h-4 text-muted-foreground" />
        Recently Watched
        <span className="text-xs font-normal text-muted-foreground">({recentChannels.length})</span>
      </h2>
      <ChannelRow channels={recentChannels.slice(0, 20)} />
    </div>
  );
}

export function Home() {
  const [selectedCategory, setSelectedCategory] = useState<string | undefined>();
  const [searchQuery, setSearchQuery] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const { favorites } = useFavorites();
  const { recents } = useRecents();

  const { data: categories, isLoading: categoriesLoading } = useGetCategories({
    query: { queryKey: getGetCategoriesQueryKey() },
  });

  const { data: channels, isLoading: channelsLoading } = useGetChannels(
    { category_id: selectedCategory, search: searchQuery || undefined },
    {
      query: {
        queryKey: getGetChannelsQueryKey({
          category_id: selectedCategory,
          search: searchQuery || undefined,
        }),
      },
    }
  );

  const { data: allChannels } = useGetChannels(
    undefined,
    { query: { queryKey: getGetChannelsQueryKey(), enabled: favorites.size > 0 || recents.length > 0 } }
  );

  const handleCategorySelect = (id: string | undefined) => {
    setSelectedCategory(id);
    setSearchQuery("");
    setSidebarOpen(false);
  };

  const selectedCategoryName = categories?.find(
    (c) => c.category_id === selectedCategory
  )?.category_name;

  const isGrouped = !selectedCategory && !searchQuery;
  const showPersonalized = isGrouped && (favorites.size > 0 || recents.length > 0);

  return (
    <Layout
      searchQuery={searchQuery}
      onSearchChange={(q) => {
        setSearchQuery(q);
        setSelectedCategory(undefined);
      }}
    >
      <div className="flex" style={{ height: "calc(100dvh - 64px)" }}>
        {/* Desktop sidebar */}
        <aside className="hidden md:flex flex-col w-56 lg:w-64 border-r border-border bg-background shrink-0">
          <div className="px-4 py-3 border-b border-border">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Categories
            </p>
          </div>
          <ScrollArea className="flex-1">
            <CategoryList
              categories={categories}
              selected={selectedCategory}
              onSelect={handleCategorySelect}
              loading={categoriesLoading}
            />
          </ScrollArea>
        </aside>

        {/* Main content area */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          {/* Mobile toolbar */}
          <div className="md:hidden flex items-center gap-2 px-3 py-2.5 border-b border-border bg-background">
            <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
              <SheetTrigger asChild>
                <Button variant="outline" size="icon" className="h-9 w-9 shrink-0">
                  <Menu className="w-4 h-4" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-64 p-0">
                <SheetHeader className="px-4 py-3 border-b border-border">
                  <SheetTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider text-left">
                    Categories
                  </SheetTitle>
                </SheetHeader>
                <ScrollArea className="h-[calc(100dvh-56px)]">
                  <CategoryList
                    categories={categories}
                    selected={selectedCategory}
                    onSelect={handleCategorySelect}
                    loading={categoriesLoading}
                  />
                </ScrollArea>
              </SheetContent>
            </Sheet>
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                type="search"
                placeholder="Search channels..."
                className="pl-8 bg-secondary/50 border-none h-9 text-sm"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSelectedCategory(undefined);
                }}
              />
            </div>
          </div>

          {/* Content header */}
          <div className="px-4 md:px-6 py-4 flex items-center gap-3">
            <h1 className="text-base font-bold flex items-center gap-2">
              {searchQuery ? (
                <>
                  <Search className="w-4 h-4 text-primary" />
                  Results for &ldquo;{searchQuery}&rdquo;
                </>
              ) : selectedCategory ? (
                <>
                  <span className="w-1 h-5 rounded-full bg-primary inline-block" />
                  {selectedCategoryName}
                </>
              ) : (
                <>
                  <span className="w-2 h-2 rounded-full bg-destructive animate-pulse inline-block" />
                  Live Now
                </>
              )}
            </h1>
            {channels && (
              <span className="text-xs text-muted-foreground bg-secondary px-2 py-0.5 rounded-full">
                {channels.length} channels
              </span>
            )}
            {isGrouped && (
              <span className="ml-auto text-xs text-orange-400 flex items-center gap-1 bg-orange-500/10 px-2 py-0.5 rounded-full">
                <Zap className="w-3 h-3" />4K/H.265 channels auto-transcoded
              </span>
            )}
          </div>

          {/* Channel content */}
          <ScrollArea className="flex-1">
            <div className="px-4 md:px-6 pb-10">
              {channelsLoading || (isGrouped && categoriesLoading) ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
                  {Array.from({ length: 18 }).map((_, i) => (
                    <Skeleton key={i} className="aspect-video w-full rounded-xl" />
                  ))}
                </div>
              ) : !channels || channels.length === 0 ? (
                <div className="py-20 text-center text-muted-foreground bg-card rounded-xl border border-border">
                  <Tv className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p>No channels found.</p>
                </div>
              ) : isGrouped ? (
                <>
                  {showPersonalized && allChannels && (
                    <>
                      <FavoritesRow channels={allChannels} favoriteIds={favorites} />
                      <RecentsRow channels={allChannels} recentIds={recents} />
                    </>
                  )}
                  <GroupedView
                    channels={channels}
                    categories={categories ?? []}
                    onCategoryClick={(id) => setSelectedCategory(id)}
                  />
                </>
              ) : (
                <CategoryGridView channels={channels} />
              )}
            </div>
          </ScrollArea>
        </div>
      </div>
    </Layout>
  );
}
