"use client";

import * as React from "react";
import {
  AlertCircle,
  Check,
  CheckCheck,
  Clock,
  FileText,
} from "lucide-react";
import type { DeliveryState, InboxMessage } from "@/lib/inbox-data";
import { VoiceMessagePlayer } from "@/components/inbox/VoiceMessagePlayer";
import { cn } from "@/lib/utils";

function formatDayLabel(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function formatMessageTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

function DeliveryReceiptIndicator({ msg }: { msg: InboxMessage }) {
  const state: DeliveryState = msg.deliveryState ?? "Sent";

  let label = "Sent";
  let detailTime: string | null = null;
  let icon = (
    <Check className="size-3.5 text-zinc-400" aria-hidden="true" />
  );

  if (state === "Pending") {
    label = "Sending...";
    icon = <Clock className="size-3 text-zinc-400" aria-hidden="true" />;
  } else if (state === "Delivered") {
    label = "Delivered";
    detailTime = msg.deliveredAt ? formatMessageTime(msg.deliveredAt) : null;
    icon = <CheckCheck className="size-3.5 text-zinc-400" aria-hidden="true" />;
  } else if (state === "Read") {
    label = "Read";
    detailTime = msg.readAt ? formatMessageTime(msg.readAt) : null;
    icon = <CheckCheck className="size-3.5 text-sky-400" aria-hidden="true" />;
  } else if (state === "Failed") {
    label = "Failed to send";
    icon = (
      <AlertCircle className="size-3.5 text-[#f87171]" aria-hidden="true" />
    );
  } else {
    detailTime = msg.sentAt ? formatMessageTime(msg.sentAt) : null;
  }

  const tooltip = detailTime ? `${label} · ${detailTime}` : label;

  return (
    <span
      title={tooltip}
      aria-label={tooltip}
      className={cn(
        "inline-flex items-center",
        state === "Failed" && "text-[#f87171]",
      )}
    >
      {icon}
    </span>
  );
}

export function MessageList({ messages }: { messages: InboxMessage[] }) {
  const bottomRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    bottomRef.current?.scrollIntoView?.({ block: "end" });
  }, [messages.length]);

  if (messages.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center p-6 text-xs text-[#8996A8]">
        No messages in this conversation yet.
      </div>
    );
  }

  return (
    <div
      aria-label="Conversation messages"
      className="flex-1 space-y-3 overflow-y-auto bg-[#080C12] p-4"
    >
      {messages.map((msg, index) => {
        const dayLabel = formatDayLabel(msg.timestamp);
        const prevMsg = index > 0 ? messages[index - 1] : undefined;
        const showDivider =
          !prevMsg || formatDayLabel(prevMsg.timestamp) !== dayLabel;

        return (
          <React.Fragment key={`${msg.id}-${index}`}>
            {showDivider && (
              <div className="flex items-center justify-center py-1">
                <span className="rounded-full border border-white/[0.08] bg-[#111923] px-2.5 py-0.5 text-[11px] font-medium text-[#8996A8]">
                  {dayLabel}
                </span>
              </div>
            )}

            {msg.direction === "note" ? (
              <div className="w-full rounded-[10px] border border-dashed border-amber-500/60 bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-100">
                <div className="mb-1 text-[11px] font-medium text-amber-300">
                  Internal note · {msg.author ?? "Agent"} ·{" "}
                  {formatMessageTime(msg.timestamp)}
                </div>
                <p className="whitespace-pre-wrap leading-relaxed">
                  {msg.body}
                </p>
              </div>
            ) : (
              <div
                className={cn(
                  "flex",
                  msg.direction === "out" ? "justify-end" : "justify-start",
                )}
              >
                <div
                  className={cn(
                    "max-w-[78%] rounded-[12px] border px-3.5 py-2 text-sm",
                    msg.direction === "out"
                      ? "border-[#34d399]/30 bg-[#0F3B30] text-[#EAF0F6]"
                      : "border-white/[0.08] bg-[#16202A] text-[#EAF0F6]",
                  )}
                >
                  {msg.template && (
                    <span className="mb-1 inline-block rounded border border-[#34d399]/35 bg-[#34d399]/15 px-1.5 py-0.5 text-[10px] font-medium text-[#34d399]">
                      Template
                    </span>
                  )}

                  {msg.mediaUrl &&
                    (msg.messageType === "image" ||
                      msg.messageType === "sticker") && (
                      <div className="mb-2 overflow-hidden rounded-lg">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={msg.mediaUrl}
                          alt={
                            msg.messageType === "sticker"
                              ? "WhatsApp sticker"
                              : "WhatsApp image"
                          }
                          width={msg.messageType === "sticker" ? 144 : 240}
                          height={msg.messageType === "sticker" ? 144 : 240}
                          loading="lazy"
                          decoding="async"
                          className={cn(
                            "max-h-60 w-auto rounded-lg object-contain",
                            msg.messageType === "sticker" && "max-h-36",
                          )}
                        />
                      </div>
                    )}

                  {(msg.messageType === "audio" ||
                    msg.messageType === "voice") && (
                    <div className="mb-1.5">
                      <VoiceMessagePlayer
                        id={msg.id}
                        src={msg.mediaUrl}
                        variant={msg.direction === "out" ? "out" : "in"}
                        isVoice={msg.messageType === "voice"}
                      />
                    </div>
                  )}

                  {msg.mediaUrl && msg.messageType === "document" && (
                    <a
                      href={msg.mediaUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mb-2 inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-black/20 px-2.5 py-1.5 text-xs text-[#34d399] hover:underline"
                    >
                      <FileText className="size-3.5" />
                      Download document
                    </a>
                  )}

                  {msg.body &&
                    !(
                      (msg.messageType === "voice" ||
                        msg.messageType === "audio") &&
                      (/^(voice-note-|audio-).*\.(webm|ogg|mp3|m4a|wav)$/i.test(
                        msg.body.trim(),
                      ) ||
                        msg.body.trim().startsWith("Voice note") ||
                        msg.body.trim().startsWith("Audio"))
                    ) && (
                      <p className="whitespace-pre-wrap text-[13px] leading-relaxed">
                        {msg.body}
                      </p>
                    )}

                  <div className="mt-1 flex items-center justify-end gap-2 text-[10px] text-[#93A1B0] tabular-nums">
                    <span>{formatMessageTime(msg.timestamp)}</span>
                    {msg.direction === "out" && (
                      <DeliveryReceiptIndicator msg={msg} />
                    )}
                  </div>
                </div>
              </div>
            )}
          </React.Fragment>
        );
      })}
      <div ref={bottomRef} />
    </div>
  );
}
