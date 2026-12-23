"use client";

import * as React from "react";
import {
  Download,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from "lucide-react";
import { getStoredToken, resolveApiUrl } from "@/lib/api";
import { cn } from "@/lib/utils";

const SPEEDS = [1, 1.5, 2] as const;
const BAR_COUNT = 28;

// Global single-playback coordinator: pauses any active player when another starts.
let activeStop: (() => void) | null = null;

// In-memory cache of authenticated blob URLs so large audio files are not re-fetched repeatedly.
const audioBlobCache = new Map<string, { url: string; mimeType: string }>();

function extensionForMime(mimeType: string): string {
  const base = mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (base === "audio/webm" || base === "video/webm") return "webm";
  if (base === "audio/mpeg" || base === "audio/mp3") return "mp3";
  if (base === "audio/mp4" || base === "audio/x-m4a") return "m4a";
  if (base === "audio/wav" || base === "audio/x-wav") return "wav";
  return "ogg";
}

function buildWaveformBars(seedKey: string): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seedKey.length; i += 1) {
    hash ^= seedKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < BAR_COUNT; i += 1) {
    const step = Math.imul(hash ^ (i * 37), 2654435761) >>> 0;
    const heightPct = 28 + (step % 68);
    bars.push(heightPct);
  }
  return bars;
}

function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function VoiceMessagePlayer({
  id,
  src,
  variant = "in",
  isVoice = true,
  compact = false,
}: {
  id: string;
  src: string | null | undefined;
  variant?: "in" | "out";
  isVoice?: boolean;
  compact?: boolean;
}) {
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const probingDurationRef = React.useRef(false);
  const [loadedAudio, setLoadedAudio] = React.useState<{
    src: string;
    url: string;
    mimeType: string;
  } | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [playing, setPlaying] = React.useState(false);
  const [currentTime, setCurrentTime] = React.useState(0);
  const [duration, setDuration] = React.useState(0);
  const [speedIndex, setSpeedIndex] = React.useState(0);
  const [muted, setMuted] = React.useState(false);
  const [reloadNonce, setReloadNonce] = React.useState(0);

  const isInlineSrc = Boolean(
    src && (src.startsWith("blob:") || src.startsWith("data:")),
  );
  const cachedEntry =
    src && !isInlineSrc && reloadNonce === 0
      ? audioBlobCache.get(src)
      : undefined;
  const objectUrl = !src
    ? null
    : isInlineSrc
      ? src
      : loadedAudio && loadedAudio.src === src
        ? loadedAudio.url
        : (cachedEntry?.url ?? null);
  const resolvedMime =
    loadedAudio && loadedAudio.src === src
      ? loadedAudio.mimeType
      : (cachedEntry?.mimeType ?? "audio/webm");

  const bars = React.useMemo(() => buildWaveformBars(id || "voice"), [id]);
  const speed = SPEEDS[speedIndex] ?? 1;
  const displayError = !src ? "Audio unavailable" : error;

  React.useEffect(() => {
    if (!src) return;
    if (src.startsWith("blob:") || src.startsWith("data:")) {
      return;
    }

    const cached = reloadNonce === 0 ? audioBlobCache.get(src) : undefined;
    if (cached) {
      return;
    }

    const controller = new AbortController();
    let active = true;

    const fetchAudio = async () => {
      setLoading(true);
      setError(null);
      try {
        const token = getStoredToken();
        const headers: Record<string, string> = {};
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }
        const response = await fetch(resolveApiUrl(src), {
          credentials: "include",
          headers,
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const blob = await response.blob();
        if (blob.size === 0) {
          throw new Error("Empty audio");
        }
        const headerMime = response.headers.get("content-type") ?? "";
        const mimeType = (blob.type || headerMime || "audio/ogg")
          .split(";")[0]
          ?.trim() || "audio/ogg";
        const typedBlob =
          blob.type && blob.type !== "application/octet-stream"
            ? blob
            : new Blob([blob], { type: mimeType });
        const url = URL.createObjectURL(typedBlob);
        audioBlobCache.set(src, { url, mimeType });
        if (active) {
          setLoadedAudio({ src, url, mimeType });
        }
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        if (active) {
          setError("Unable to load audio");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void fetchAudio();
    return () => {
      active = false;
      controller.abort();
    };
  }, [src, reloadNonce]);

  const stopSelf = React.useCallback(() => {
    const audio = audioRef.current;
    if (audio && !audio.paused) {
      audio.pause();
    }
    setPlaying(false);
  }, []);

  React.useEffect(() => {
    const audioEl = audioRef.current;
    return () => {
      if (audioEl) {
        audioEl.pause();
        audioEl.removeAttribute("src");
      }
      if (activeStop === stopSelf) {
        activeStop = null;
      }
    };
  }, [stopSelf]);

  React.useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
      audioRef.current.muted = muted;
    }
  }, [speed, muted]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || !objectUrl) return;

    if (playing) {
      audio.pause();
      setPlaying(false);
      if (activeStop === stopSelf) activeStop = null;
      return;
    }

    if (activeStop && activeStop !== stopSelf) {
      activeStop();
    }
    activeStop = stopSelf;

    try {
      if (
        probingDurationRef.current ||
        audio.ended ||
        (Number.isFinite(audio.duration) &&
          audio.duration > 0 &&
          audio.currentTime >= audio.duration - 0.05)
      ) {
        probingDurationRef.current = false;
        audio.currentTime = 0;
      }
      audio.volume = 1;
      audio.muted = muted;
      await audio.play();
      setPlaying(true);
      setError(null);
    } catch {
      setPlaying(false);
      setError("Audio format unsupported or blocked");
    }
  };

  const seekToRatio = (ratio: number) => {
    const audio = audioRef.current;
    if (!audio || !duration) return;
    const clamped = Math.max(0, Math.min(1, ratio));
    const next = clamped * duration;
    audio.currentTime = next;
    setCurrentTime(next);
  };

  const handleWaveformClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    seekToRatio((e.clientX - rect.left) / rect.width);
  };

  const handleWaveformKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!duration) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      seekToRatio((currentTime + 2) / duration);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      seekToRatio((currentTime - 2) / duration);
    }
  };

  const handleRetry = () => {
    if (src) {
      audioBlobCache.delete(src);
    }
    setLoadedAudio(null);
    setError(null);
    setReloadNonce((n) => n + 1);
  };

  const handleDownload = () => {
    if (!objectUrl) return;
    const ext = extensionForMime(resolvedMime);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = isVoice ? `voice-note-${id}.${ext}` : `audio-${id}.${ext}`;
    link.click();
  };

  const progressRatio = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  return (
    <div
      aria-label={isVoice ? "Voice note player" : "Audio player"}
      className={cn(
        "flex min-w-[230px] max-w-[320px] flex-col gap-1.5 rounded-[10px] px-2.5 py-2",
        variant === "out"
          ? "bg-black/20 text-[#EAF0F6]"
          : "bg-[#0E151C] text-[#EAF0F6]",
        compact && "max-w-full flex-1",
      )}
    >
      {objectUrl && (
        <audio
          ref={audioRef}
          src={objectUrl}
          preload="metadata"
          onLoadedMetadata={(e) => {
            const el = e.currentTarget;
            if (el.duration === Infinity && !probingDurationRef.current) {
              probingDurationRef.current = true;
              el.currentTime = 1e101;
              return;
            }
            if (Number.isFinite(el.duration) && el.duration > 0) {
              setDuration(el.duration);
            }
          }}
          onDurationChange={(e) => {
            const el = e.currentTarget;
            if (Number.isFinite(el.duration) && el.duration > 0) {
              setDuration(el.duration);
              if (probingDurationRef.current) {
                probingDurationRef.current = false;
                el.currentTime = 0;
              }
            }
          }}
          onSeeked={(e) => {
            const el = e.currentTarget;
            if (probingDurationRef.current) {
              probingDurationRef.current = false;
              el.currentTime = 0;
              setCurrentTime(0);
            }
          }}
          onTimeUpdate={(e) => {
            if (probingDurationRef.current) return;
            setCurrentTime(e.currentTarget.currentTime);
          }}
          onEnded={() => {
            setPlaying(false);
            setCurrentTime(0);
            if (activeStop === stopSelf) activeStop = null;
          }}
          onError={() => {
            setPlaying(false);
            setError("Unsupported or unreadable audio");
          }}
        />
      )}

      {displayError ? (
        <div className="flex items-center justify-between gap-2 text-xs text-[#f87171]">
          <span>{displayError}</span>
          {src && (
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-1 rounded-md border border-[#f87171]/40 px-2 py-0.5 text-[11px] font-medium text-[#F1F5F9] hover:bg-[#f87171]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34d399]"
            >
              <RotateCcw className="size-3" />
              Retry
            </button>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={loading || !objectUrl}
            onClick={() => void togglePlay()}
            aria-label={playing ? "Pause audio" : "Play audio"}
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34d399] disabled:opacity-50",
              variant === "out"
                ? "bg-[#34d399] text-zinc-950 hover:bg-[#10b981]"
                : "bg-[#182330] text-[#34d399] hover:bg-[#1E2B3B]",
            )}
          >
            {playing ? (
              <Pause className="size-4" />
            ) : (
              <Play className="size-4 translate-x-0.5" />
            )}
          </button>

          <div className="min-w-0 flex-1 space-y-1">
            <div
              role="slider"
              tabIndex={0}
              aria-label="Seek audio"
              aria-valuemin={0}
              aria-valuemax={Math.round(duration || 0)}
              aria-valuenow={Math.round(currentTime)}
              onClick={handleWaveformClick}
              onKeyDown={handleWaveformKeyDown}
              className="flex h-6 cursor-pointer items-center gap-[2px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34d399]"
            >
              {bars.map((heightPct, idx) => {
                const filled = idx / BAR_COUNT <= progressRatio;
                return (
                  <span
                    key={idx}
                    style={{ height: `${heightPct}%` }}
                    className={cn(
                      "w-1 flex-1 rounded-full transition-colors",
                      filled
                        ? "bg-[#34d399]"
                        : "bg-white/20 hover:bg-white/35",
                    )}
                  />
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 text-[10px] text-[#93A1B0] tabular-nums">
              <span>
                {loading
                  ? "Loading audio..."
                  : `${formatAudioTime(currentTime)} / ${formatAudioTime(duration)}`}
              </span>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setSpeedIndex((idx) => (idx + 1) % SPEEDS.length)
                  }
                  aria-label={`Playback speed ${speed}x`}
                  className="rounded px-1.5 py-0.5 font-semibold text-[#E2E8F0] hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34d399]"
                >
                  {speed}x
                </button>
                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  aria-label={muted ? "Unmute audio" : "Mute audio"}
                  className="rounded p-0.5 text-[#93A1B0] hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34d399]"
                >
                  {muted ? (
                    <VolumeX className="size-3" />
                  ) : (
                    <Volume2 className="size-3" />
                  )}
                </button>
                {objectUrl && (
                  <button
                    type="button"
                    onClick={handleDownload}
                    aria-label="Download audio"
                    title="Download audio"
                    className="rounded p-0.5 text-[#93A1B0] hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34d399]"
                  >
                    <Download className="size-3" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
