import React, { useEffect, useRef, useState, useCallback } from "react";
import Hls from "hls.js";
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Subtitles,
  AlertTriangle,
  Loader2,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";

interface HlsPlayerProps {
  url: string;
  transcodeUrl?: string;
  forceTranscode?: boolean;
  poster?: string;
  autoPlay?: boolean;
}

type PlayerMode = "normal" | "transcoding" | "error";

export function HlsPlayer({
  url,
  transcodeUrl,
  forceTranscode = false,
  poster,
  autoPlay = true,
}: HlsPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const modeRef = useRef<PlayerMode>(forceTranscode ? "transcoding" : "normal");

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isBuffering, setIsBuffering] = useState(true);
  const [showTapToPlay, setShowTapToPlay] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [mode, setMode] = useState<PlayerMode>(forceTranscode ? "transcoding" : "normal");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleHide = useCallback(() => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (videoRef.current && !videoRef.current.paused) setControlsVisible(false);
    }, 3000);
  }, []);

  const bringUpControls = useCallback(() => {
    setControlsVisible(true);
    scheduleHide();
  }, [scheduleHide]);

  const tryTranscode = useCallback(() => {
    if (!transcodeUrl) return false;
    modeRef.current = "transcoding";
    setMode("transcoding");
    return true;
  }, [transcodeUrl]);

  const loadSource = useCallback(
    (sourceUrl: string) => {
      const video = videoRef.current;
      if (!video) return;

      hlsRef.current?.destroy();
      hlsRef.current = null;

      setErrorMsg(null);
      setIsBuffering(true);
      setShowTapToPlay(false);

      const attemptPlay = () => {
        video.muted = true;
        video
          .play()
          .then(() => {
            setIsPlaying(true);
            setShowTapToPlay(false);
            scheduleHide();
          })
          .catch(() => {
            setShowTapToPlay(true);
            setIsPlaying(false);
          });
      };

      if (Hls.isSupported()) {
        const hls = new Hls({
          maxBufferLength: 30,
          maxMaxBufferLength: 300,
          enableWorker: true,
          lowLatencyMode: false,
          fragLoadingRetryDelay: 1000,
          manifestLoadingMaxRetry: 3,
        });
        hlsRef.current = hls;
        hls.loadSource(sourceUrl);
        hls.attachMedia(video);

        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          if (autoPlay) attemptPlay();
        });

        hls.on(Hls.Events.FRAG_BUFFERED, () => {
          setIsBuffering(false);
        });

        hls.on(Hls.Events.ERROR, (_e, data) => {
          if (!data.fatal) return;

          // Codec not supported → auto-fallback to FFmpeg transcoding
          const isCodecError =
            data.type === Hls.ErrorTypes.MEDIA_ERROR &&
            (data.details === Hls.ErrorDetails.BUFFER_ADD_CODEC_ERROR ||
              data.details === Hls.ErrorDetails.BUFFER_INCOMPATIBLE_CODECS_ERROR ||
              String(data.details).toLowerCase().includes("codec"));

          if (isCodecError && modeRef.current === "normal") {
            hls.destroy();
            if (tryTranscode()) return;
          }

          if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError();
            return;
          }

          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            hls.startLoad();
            return;
          }

          hls.destroy();
          setErrorMsg("Stream failed to load. The channel may be offline.");
          modeRef.current = "error";
          setMode("error");
        });
      } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
        video.src = sourceUrl;
        video.addEventListener("loadedmetadata", () => {
          setIsBuffering(false);
          if (autoPlay) attemptPlay();
        }, { once: true });
      } else {
        setErrorMsg("HLS playback is not supported in this browser.");
        setMode("error");
      }
    },
    [autoPlay, scheduleHide, tryTranscode]
  );

  // Reload when URL or mode changes
  useEffect(() => {
    const activeUrl = mode === "transcoding" && transcodeUrl ? transcodeUrl : url;
    loadSource(activeUrl);

    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
      hlsRef.current?.destroy();
      hlsRef.current = null;
    };
  }, [url, mode, transcodeUrl, loadSource]);

  // Sync fullscreen state — covers standard + WebKit (iOS Safari)
  useEffect(() => {
    const onFsChange = () => {
      const isFs =
        !!document.fullscreenElement ||
        !!(document as unknown as { webkitFullscreenElement: Element | null }).webkitFullscreenElement;
      setIsFullscreen(isFs);
    };
    const onVideoFsBegin = () => setIsFullscreen(true);
    const onVideoFsEnd = () => setIsFullscreen(false);

    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("webkitfullscreenchange", onFsChange);

    const vid = videoRef.current;
    if (vid) {
      vid.addEventListener("webkitbeginfullscreen", onVideoFsBegin);
      vid.addEventListener("webkitendfullscreen", onVideoFsEnd);
    }
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      document.removeEventListener("webkitfullscreenchange", onFsChange);
      if (vid) {
        vid.removeEventListener("webkitbeginfullscreen", onVideoFsBegin);
        vid.removeEventListener("webkitendfullscreen", onVideoFsEnd);
      }
    };
  }, []);

  // Sync play/pause
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const onPlay = () => { setIsPlaying(true); setShowTapToPlay(false); };
    const onPause = () => { setIsPlaying(false); setControlsVisible(true); };
    const onWaiting = () => setIsBuffering(true);
    const onPlaying = () => setIsBuffering(false);
    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);
    video.addEventListener("waiting", onWaiting);
    video.addEventListener("playing", onPlaying);
    return () => {
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("waiting", onWaiting);
      video.removeEventListener("playing", onPlaying);
    };
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === "Space") { e.preventDefault(); togglePlay(); }
      if (e.code === "KeyM") toggleMute();
      if (e.code === "KeyF") toggleFullscreen();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, isMuted]);

  const handleTapToPlay = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = true;
    setIsMuted(true);
    video.play().then(() => {
      setIsPlaying(true);
      setShowTapToPlay(false);
      scheduleHide();
    }).catch(console.error);
  };

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    bringUpControls();
    if (isPlaying) video.pause();
    else video.play().catch(console.error);
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    bringUpControls();
    const next = !isMuted;
    video.muted = next;
    setIsMuted(next);
  };

  const toggleFullscreen = () => {
    bringUpControls();
    const container = containerRef.current;
    const video = videoRef.current;
    if (!container || !video) return;

    const isCurrentlyFs =
      !!document.fullscreenElement ||
      !!(document as unknown as { webkitFullscreenElement: Element | null }).webkitFullscreenElement;

    if (isCurrentlyFs) {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      } else if ((document as unknown as { webkitExitFullscreen: () => void }).webkitExitFullscreen) {
        (document as unknown as { webkitExitFullscreen: () => void }).webkitExitFullscreen();
      }
    } else {
      // iOS Safari: fullscreen must be triggered on the video element itself
      if ((video as unknown as { webkitEnterFullscreen?: () => void }).webkitEnterFullscreen) {
        (video as unknown as { webkitEnterFullscreen: () => void }).webkitEnterFullscreen();
      } else if (container.requestFullscreen) {
        container.requestFullscreen().catch(console.error);
      } else if ((container as unknown as { webkitRequestFullscreen?: () => void }).webkitRequestFullscreen) {
        (container as unknown as { webkitRequestFullscreen: () => void }).webkitRequestFullscreen();
      }
    }
  };

  const handleSubtitleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !videoRef.current) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result;
      if (typeof text !== "string") return;
      const vtt = "WEBVTT\n\n" + text.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2");
      const blob = new Blob([vtt], { type: "text/vtt" });
      const objUrl = URL.createObjectURL(blob);
      videoRef.current?.querySelectorAll("track").forEach((t) => t.remove());
      const track = document.createElement("track");
      track.kind = "subtitles";
      track.label = "Custom";
      track.srclang = "en";
      track.src = objUrl;
      track.default = true;
      videoRef.current?.appendChild(track);
    };
    reader.readAsText(file);
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full bg-black flex items-center justify-center cursor-pointer select-none"
      onMouseMove={bringUpControls}
      onTouchStart={bringUpControls}
      onClick={() => { if (!showTapToPlay && mode !== "error") togglePlay(); }}
    >
      <video
        ref={videoRef}
        poster={poster}
        muted={isMuted}
        className="w-full h-full object-contain"
        playsInline
      />

      {/* Buffering spinner */}
      {isBuffering && !showTapToPlay && mode !== "error" && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
          <Loader2 className="w-10 h-10 text-white/80 animate-spin" />
        </div>
      )}

      {/* Transcoding badge */}
      {mode === "transcoding" && (
        <div className="absolute top-14 right-3 z-20 flex items-center gap-1.5 bg-orange-500/90 text-white text-xs font-semibold px-2.5 py-1 rounded-full shadow">
          <Zap className="w-3 h-3" />
          Transcoding
        </div>
      )}

      {/* Tap to play overlay */}
      {showTapToPlay && mode !== "error" && (
        <div
          className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/60 z-20"
          onClick={(e) => { e.stopPropagation(); handleTapToPlay(); }}
        >
          <div className="w-20 h-20 rounded-full bg-primary/90 flex items-center justify-center shadow-2xl">
            <Play className="w-10 h-10 text-white fill-white ml-1" />
          </div>
          <p className="text-white/80 text-sm">Tap to play</p>
        </div>
      )}

      {/* Error overlay */}
      {mode === "error" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/80 px-6 text-center z-20">
          <AlertTriangle className="w-12 h-12 text-yellow-500" />
          <p className="text-white font-medium text-sm max-w-xs">
            {errorMsg ?? "This channel is unavailable."}
          </p>
          {transcodeUrl && modeRef.current !== "transcoding" && (
            <button
              className="mt-2 px-4 py-2 bg-orange-500 hover:bg-orange-400 text-white text-sm rounded-lg font-medium transition-colors"
              onClick={(e) => { e.stopPropagation(); tryTranscode(); }}
            >
              Try with Transcoding
            </button>
          )}
        </div>
      )}

      {/* Controls bar */}
      <div
        className={`absolute bottom-0 left-0 right-0 z-10 transition-opacity duration-300 ${
          controlsVisible || !isPlaying ? "opacity-100" : "opacity-0"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-3 pb-3 pt-12 bg-gradient-to-t from-black/90 to-transparent flex items-center gap-1.5">
          {/* Play/Pause */}
          <Button variant="ghost" size="icon" onClick={togglePlay}
            className="text-white hover:bg-white/20 h-9 w-9 shrink-0">
            {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
          </Button>

          {/* Mute */}
          <Button variant="ghost" size="icon" onClick={toggleMute}
            className={`h-9 w-9 shrink-0 ${isMuted ? "text-yellow-400 hover:bg-white/20" : "text-white hover:bg-white/20"}`}>
            {isMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </Button>

          {isMuted && (
            <span className="text-yellow-400 text-xs font-medium cursor-pointer hover:text-yellow-300 mr-1"
              onClick={toggleMute}>
              Tap to unmute
            </span>
          )}

          <div className="flex-1" />

          {/* Manual transcode toggle */}
          {transcodeUrl && mode !== "transcoding" && (
            <button
              className="text-xs text-orange-400 hover:text-orange-300 font-medium px-2 py-1 rounded hover:bg-white/10 transition-colors"
              onClick={() => tryTranscode()}
              title="Force transcode (fixes H.265/4K channels)"
            >
              <Zap className="w-3.5 h-3.5 inline mr-1" />
              Transcode
            </button>
          )}

          {/* Subtitle upload */}
          <div className="relative">
            <input type="file" accept=".srt" onChange={handleSubtitleUpload}
              className="absolute inset-0 opacity-0 cursor-pointer w-full h-full z-10"
              title="Upload subtitles (.srt)" />
            <Button variant="ghost" size="icon" className="text-white hover:bg-white/20 pointer-events-none h-9 w-9">
              <Subtitles className="w-4 h-4" />
            </Button>
          </div>

          {/* Fullscreen */}
          <Button variant="ghost" size="icon" onClick={toggleFullscreen}
            className="text-white hover:bg-white/20 h-9 w-9 shrink-0">
            {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
          </Button>
        </div>
      </div>
    </div>
  );
}
