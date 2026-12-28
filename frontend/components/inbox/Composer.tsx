"use client";

import * as React from "react";
import { Lock, Mic, Paperclip, Send, Square, X } from "lucide-react";
import {
  APPROVED_TEMPLATES,
  type ApprovedTemplate,
  type SessionWindowState,
} from "@/lib/inbox-data";
import { Button } from "@/components/ui/button";
import { VoiceMessagePlayer } from "@/components/inbox/VoiceMessagePlayer";
import { cn } from "@/lib/utils";

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function Composer({
  draft,
  onDraftChange,
  sessionWindow,
  onSendMessage,
  onSendTemplate,
  onAddNote,
}: {
  draft: string;
  onDraftChange: (value: string) => void;
  sessionWindow: SessionWindowState;
  onSendMessage: (
    body: string,
    attachment?: { file: File; isVoice?: boolean } | null,
  ) => Promise<{ ok: boolean; error?: string }>;
  onSendTemplate: (
    template: ApprovedTemplate,
  ) => Promise<{ ok: boolean; error?: string }>;
  onAddNote: (body: string) => Promise<{ ok: boolean; error?: string }>;
}) {
  const [mode, setMode] = React.useState<"reply" | "note">("reply");
  const [selectedTemplateId, setSelectedTemplateId] = React.useState(
    APPROVED_TEMPLATES[0]?.id ?? "tpl-greeting",
  );
  const [attachment, setAttachment] = React.useState<{
    file: File;
    isVoice?: boolean;
    previewUrl?: string;
  } | null>(null);
  const [sending, setSending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [recording, setRecording] = React.useState(false);
  const [recordSeconds, setRecordSeconds] = React.useState(0);
  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const chunksRef = React.useRef<Blob[]>([]);
  const timerRef = React.useRef<ReturnType<typeof setInterval> | null>(null);

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const isSessionClosed =
    !sessionWindow.open || Boolean(sessionWindow.templateOnly);
  const isReplyBlocked = mode === "reply" && isSessionClosed;

  const stopTracks = React.useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    return () => {
      stopTracks();
    };
  }, [stopTracks]);

  const startRecording = async () => {
    setError(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setError("Voice recording is not supported in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const preferredMime = MediaRecorder.isTypeSupported("audio/ogg;codecs=opus")
        ? "audio/ogg;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
          ? "audio/webm;codecs=opus"
          : "audio/webm";
      const recorder = new MediaRecorder(stream, { mimeType: preferredMime });
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const mime = recorder.mimeType || "audio/webm";
        const ext = mime.includes("ogg") ? "ogg" : "webm";
        const blob = new Blob(chunksRef.current, { type: mime.split(";")[0] });
        stopTracks();
        setRecording(false);
        setRecordSeconds(0);
        if (blob.size > 0) {
          const file = new File([blob], `voice-note-${Date.now()}.${ext}`, {
            type: mime.split(";")[0] || "audio/webm",
          });
          const previewUrl =
            typeof URL !== "undefined" && typeof URL.createObjectURL === "function"
              ? URL.createObjectURL(file)
              : undefined;
          setAttachment({
            file,
            isVoice: true,
            ...(previewUrl ? { previewUrl } : {}),
          });
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setRecordSeconds(0);
      timerRef.current = setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      stopTracks();
      setRecording(false);
      setError("Microphone permission denied or unavailable.");
    }
  };

  const stopRecording = () => {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    } else {
      stopTracks();
      setRecording(false);
    }
  };

  const cancelRecording = () => {
    chunksRef.current = [];
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.onstop = null;
      mediaRecorderRef.current.stop();
    }
    stopTracks();
    setRecording(false);
    setRecordSeconds(0);
  };

  const submitText = async () => {
    setError(null);
    setSending(true);
    const res =
      mode === "note"
        ? await onAddNote(draft)
        : await onSendMessage(draft, attachment);
    setSending(false);
    if (!res.ok) {
      setError(res.error ?? "Failed to send.");
      return;
    }
    setAttachment(null);
  };

  const handleSendTemplate = async () => {
    const tpl =
      APPROVED_TEMPLATES.find((t) => t.id === selectedTemplateId) ??
      APPROVED_TEMPLATES[0];
    if (!tpl) return;
    setError(null);
    setSending(true);
    const res = await onSendTemplate(tpl);
    setSending(false);
    if (!res.ok) {
      setError(res.error ?? "Failed to send template.");
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!isReplyBlocked && !sending) {
        void submitText();
      }
    }
  };

  return (
    <div className="border-t border-white/[0.08] bg-[#0B111A] p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Composer mode"
          className="inline-flex rounded-[10px] border border-white/[0.08] bg-[#111923] p-0.5"
        >
          <button
            type="button"
            aria-pressed={mode === "reply"}
            onClick={() => {
              setMode("reply");
              setError(null);
            }}
            className={cn(
              "rounded-lg px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34d399]",
              mode === "reply"
                ? "bg-[#34d399] text-zinc-950"
                : "text-[#8996A8] hover:text-[#F1F5F9]",
            )}
          >
            Reply
          </button>
          <button
            type="button"
            aria-pressed={mode === "note"}
            onClick={() => {
              setMode("note");
              setError(null);
            }}
            className={cn(
              "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34d399]",
              mode === "note"
                ? "bg-amber-500/20 text-amber-300"
                : "text-[#8996A8] hover:text-[#F1F5F9]",
            )}
          >
            <Lock className="size-3" aria-hidden="true" />
            Internal note
          </button>
        </div>

        {mode === "note" && (
          <span className="text-[11px] text-amber-300">
            Visible to your team only — never sent to WhatsApp
          </span>
        )}
      </div>

      {attachment && mode === "reply" && (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#111923] px-2.5 py-1.5 text-xs text-[#F1F5F9]">
          {attachment.isVoice && attachment.previewUrl ? (
            <VoiceMessagePlayer
              id="composer-preview"
              src={attachment.previewUrl}
              variant="out"
              isVoice={true}
              compact={true}
            />
          ) : (
            <span className="truncate">{attachment.file.name}</span>
          )}
          <button
            type="button"
            aria-label="Remove attachment"
            onClick={() => {
              if (attachment.previewUrl) {
                URL.revokeObjectURL(attachment.previewUrl);
              }
              setAttachment(null);
            }}
            className="shrink-0 text-[#8996A8] hover:text-[#F1F5F9]"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {recording && (
        <div className="mb-2 flex items-center justify-between rounded-lg border border-[#f87171]/40 bg-[#f87171]/10 px-3 py-1.5 text-xs text-[#F1F5F9]">
          <span className="inline-flex items-center gap-2">
            <span className="size-2 rounded-full bg-[#f87171]" />
            <span>Recording voice note · {formatDuration(recordSeconds)}</span>
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={cancelRecording}
              className="rounded px-2 py-0.5 text-[11px] text-[#8996A8] hover:text-[#F1F5F9]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={stopRecording}
              aria-label="Stop recording"
              className="inline-flex items-center gap-1 rounded bg-[#f87171] px-2 py-0.5 text-[11px] font-semibold text-zinc-950"
            >
              <Square className="size-3" />
              Stop
            </button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="mb-2 text-xs text-[#f87171]">
          {error}
        </p>
      )}

      <div className="space-y-2">
        <label htmlFor="inbox-composer-textarea" className="sr-only">
          {mode === "note" ? "Internal note" : "Reply message"}
        </label>
        <textarea
          id="inbox-composer-textarea"
          rows={2}
          disabled={isReplyBlocked}
          value={draft}
          onChange={(e) => onDraftChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            isReplyBlocked
              ? "Session closed. Free-form replies are blocked until the contact replies — use Send template below."
              : mode === "note"
                ? "Write an internal note for your team (Enter to save, Shift+Enter for new line)..."
                : "Write a WhatsApp reply (Enter to send, Shift+Enter for new line)..."
          }
          className={cn(
            "w-full resize-none rounded-[10px] border px-3 py-2 text-xs text-[#F1F5F9] placeholder:text-[#8996A8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34d399] disabled:cursor-not-allowed disabled:opacity-60",
            mode === "note"
              ? "border-amber-500/40 bg-amber-950/20"
              : "border-white/[0.08] bg-[#111923]",
          )}
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          {isReplyBlocked ? (
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <label htmlFor="closed-template-select" className="sr-only">
                Approved template
              </label>
              <select
                id="closed-template-select"
                value={selectedTemplateId}
                onChange={(e) => setSelectedTemplateId(e.target.value)}
                className="h-8 rounded-[10px] border border-white/[0.08] bg-[#111923] px-2.5 text-xs text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34d399]"
              >
                {APPROVED_TEMPLATES.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                size="sm"
                disabled={sending}
                onClick={() => void handleSendTemplate()}
                className="h-8 bg-[#34d399] px-3 text-xs font-semibold text-zinc-950 hover:bg-[#10b981]"
              >
                {sending ? "Sending..." : "Send template"}
              </Button>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-1.5">
                {mode === "reply" && (
                  <>
                    <input
                      ref={fileInputRef}
                      type="file"
                      className="hidden"
                      aria-label="Attach media file"
                      onChange={(e) => {
                        const file = e.target.files?.[0] ?? null;
                        setAttachment(file ? { file } : null);
                        e.target.value = "";
                      }}
                    />
                    <button
                      type="button"
                      aria-label="Attach file"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex size-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#111923] text-[#8996A8] hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34d399]"
                    >
                      <Paperclip className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={
                        recording ? "Stop voice recording" : "Record voice note"
                      }
                      onClick={() => {
                        if (recording) {
                          stopRecording();
                        } else {
                          void startRecording();
                        }
                      }}
                      className={cn(
                        "inline-flex size-8 items-center justify-center rounded-lg border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34d399]",
                        recording
                          ? "border-[#f87171]/50 bg-[#f87171]/20 text-[#f87171]"
                          : "border-white/[0.08] bg-[#111923] text-[#8996A8] hover:text-[#F1F5F9]",
                      )}
                    >
                      {recording ? (
                        <Square className="size-3.5" />
                      ) : (
                        <Mic className="size-3.5" />
                      )}
                    </button>
                  </>
                )}
              </div>

              <Button
                type="button"
                size="sm"
                disabled={sending || (!draft.trim() && !attachment)}
                onClick={() => void submitText()}
                className="h-8 bg-[#34d399] px-3 text-xs font-semibold text-zinc-950 hover:bg-[#10b981]"
              >
                <Send className="size-3.5" />
                {sending
                  ? "Sending..."
                  : mode === "note"
                    ? "Save note"
                    : "Send"}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
