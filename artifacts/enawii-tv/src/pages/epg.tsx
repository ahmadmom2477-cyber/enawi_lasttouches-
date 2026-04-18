import React from "react";
import { useParams, Link } from "wouter";
import { useGetEpg, useGetChannels, getGetEpgQueryKey, getGetChannelsQueryKey } from "@workspace/api-client-react";
import { Layout } from "@/components/layout";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, Calendar, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { format, parseISO } from "date-fns";

export function Epg() {
  const { streamId } = useParams();

  const { data: epg, isLoading: epgLoading } = useGetEpg(
    streamId || "",
    { query: { enabled: !!streamId, queryKey: getGetEpgQueryKey(streamId || "") } }
  );

  const { data: channels } = useGetChannels(
    undefined,
    { query: { queryKey: getGetChannelsQueryKey() } }
  );

  const currentChannel = channels?.find(c => c.stream_id.toString() === streamId);

  return (
    <Layout>
      <div className="container py-8 max-w-4xl">
        <Link href={`/watch/${streamId}`}>
          <Button variant="ghost" className="mb-6 -ml-4 text-muted-foreground hover:text-foreground">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Player
          </Button>
        </Link>

        <div className="flex items-center gap-6 mb-8 bg-card p-6 rounded-xl border border-border">
          {currentChannel?.stream_icon ? (
            <img 
              src={currentChannel.stream_icon} 
              alt={currentChannel.name} 
              className="w-24 h-24 object-contain"
            />
          ) : (
            <div className="w-24 h-24 bg-secondary flex items-center justify-center text-3xl font-bold rounded-lg">
              {currentChannel?.name?.charAt(0) || "TV"}
            </div>
          )}
          <div className="flex-1">
            <h1 className="text-3xl font-bold mb-2">{currentChannel?.name || "Channel Guide"}</h1>
            <div className="flex items-center gap-4">
              <span className="px-3 py-1 bg-primary/20 text-primary rounded-full text-sm font-medium">
                CH {currentChannel?.num}
              </span>
              <Link href={`/watch/${streamId}`}>
                <Button size="sm" className="bg-primary hover:bg-primary/90">
                  <Play className="w-4 h-4 mr-2 fill-current" />
                  Watch Live
                </Button>
              </Link>
            </div>
          </div>
        </div>

        {epgLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-32 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl opacity-50" />
            <Skeleton className="h-24 w-full rounded-xl opacity-30" />
          </div>
        ) : !epg || (!epg.current && (!epg.upcoming || epg.upcoming.length === 0)) ? (
          <div className="text-center py-20 bg-card rounded-xl border border-border">
            <Calendar className="w-12 h-12 text-muted-foreground mx-auto mb-4 opacity-50" />
            <h3 className="text-xl font-medium mb-2">No Schedule Available</h3>
            <p className="text-muted-foreground">Program guide data is currently unavailable for this channel.</p>
          </div>
        ) : (
          <div className="space-y-6">
            {epg.current && (
              <div className="relative">
                <div className="absolute -left-3 top-6 w-1.5 h-1.5 rounded-full bg-destructive animate-pulse" />
                <Card className="border-primary/50 bg-primary/5 shadow-lg shadow-primary/5">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm text-primary font-medium flex items-center gap-2">
                      ON NOW
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div>
                        <h3 className="text-xl font-bold text-foreground mb-1">{epg.current.title}</h3>
                        <p className="text-muted-foreground text-sm line-clamp-2">
                          {epg.current.description || "No description available"}
                        </p>
                      </div>
                      <div className="text-sm font-mono bg-background px-3 py-1.5 rounded-md border border-border whitespace-nowrap">
                        {format(parseISO(epg.current.start), "HH:mm")} - {format(parseISO(epg.current.end), "HH:mm")}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}

            {epg.upcoming && epg.upcoming.length > 0 && (
              <div className="space-y-3 pl-4 border-l-2 border-border/50 ml-[3px]">
                <h3 className="text-sm font-semibold text-muted-foreground mb-4 mt-6">UPCOMING</h3>
                {epg.upcoming.map((program) => (
                  <div key={program.id} className="relative pl-6 py-3 before:absolute before:left-[-5px] before:top-[22px] before:w-2 before:h-2 before:bg-border before:rounded-full">
                    <div className="flex flex-col sm:flex-row sm:items-baseline gap-2 mb-1">
                      <span className="text-sm font-mono text-muted-foreground bg-secondary/50 px-2 py-0.5 rounded">
                        {format(parseISO(program.start), "HH:mm")}
                      </span>
                      <h4 className="font-semibold text-foreground">{program.title}</h4>
                    </div>
                    {program.description && (
                      <p className="text-sm text-muted-foreground line-clamp-2 mt-1">
                        {program.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </Layout>
  );
}
