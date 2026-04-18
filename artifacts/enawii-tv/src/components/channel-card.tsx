import React from "react";
import { Link } from "wouter";
import { Play, Zap, Heart } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { type Channel } from "@workspace/api-client-react";
import { needsTranscode } from "@/lib/channel-utils";
import { useFavorites } from "@/lib/favorites";
import { cn } from "@/lib/utils";

interface ChannelCardProps {
  channel: Channel;
  compact?: boolean;
}

export function ChannelCard({ channel, compact = false }: ChannelCardProps) {
  const transcodes = needsTranscode(channel);
  const { isFavorite, toggle } = useFavorites();
  const fav = isFavorite(channel.stream_id);

  return (
    <Card className={cn(
      "group relative overflow-hidden bg-card border-card-border transition-all duration-200 hover:border-primary/50 hover:-translate-y-0.5",
    )}>
      <CardContent className="p-0">
        <Link
          href={`/watch/${channel.stream_id}`}
          className="block h-full"
          data-testid={`link-channel-${channel.stream_id}`}
        >
          <div className={cn(
            "relative bg-black/50 flex flex-col items-center justify-center",
            compact ? "aspect-[16/9] p-3" : "aspect-video p-4 md:p-6",
          )}>
            {channel.stream_icon ? (
              <img
                src={channel.stream_icon}
                alt={channel.name}
                className="w-full h-full object-contain group-hover:brightness-110 transition-all"
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = "none";
                }}
              />
            ) : (
              <div className={cn(
                "font-bold text-muted-foreground",
                compact ? "text-2xl" : "text-3xl md:text-4xl",
              )}>
                {channel.name.charAt(0)}
              </div>
            )}

            {/* 4K / transcode badge */}
            {transcodes && (
              <div className="absolute top-1.5 left-1.5 bg-orange-500/90 text-white rounded px-1.5 py-0.5 flex items-center gap-1 text-[10px] font-bold leading-none">
                <Zap className="w-2.5 h-2.5" />
                4K
              </div>
            )}

            {/* Watch hover overlay */}
            <div className="absolute inset-0 bg-black/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200">
              <div className="flex items-center gap-1.5 bg-primary text-primary-foreground px-3 py-1.5 rounded-full font-medium text-sm">
                <Play className="w-3.5 h-3.5 fill-current" />
                Watch
              </div>
            </div>
          </div>

          <div className={cn(
            "border-t border-card-border",
            compact ? "px-2.5 py-2" : "p-3",
          )}>
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-mono text-muted-foreground bg-secondary px-1.5 py-0.5 rounded shrink-0">
                {channel.num}
              </span>
              <h3 className={cn(
                "font-medium line-clamp-1 flex-1 leading-tight",
                compact ? "text-xs" : "text-sm",
              )}>
                {channel.name}
              </h3>
            </div>
          </div>
        </Link>

        {/* Favorite button (outside link to avoid navigation) */}
        <button
          className={cn(
            "absolute top-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center transition-all z-10",
            "opacity-0 group-hover:opacity-100",
            fav ? "opacity-100 bg-red-500/90 text-white" : "bg-black/50 text-white/80 hover:text-red-400",
          )}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            toggle(channel.stream_id);
          }}
          title={fav ? "Remove from favorites" : "Add to favorites"}
        >
          <Heart className={cn("w-3 h-3", fav ? "fill-current" : "")} />
        </button>
      </CardContent>
    </Card>
  );
}
