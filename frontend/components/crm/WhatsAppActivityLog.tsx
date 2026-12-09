"use client";

import { useState } from "react";

interface WhatsAppActivityEvent {
  id: string;
  type: "connection" | "message_sent" | "message_received" | "error";
  status: "success" | "failed";
  timestamp: Date;
  message?: string;
  metadata?: {
    phone?: string;
    messageId?: string;
    errorCode?: string;
  };
}

interface WhatsAppActivityLogProps {
  events: WhatsAppActivityEvent[];
  refreshEvents: () => void;
}

export default function WhatsAppActivityLog({
  events,
  refreshEvents,
}: WhatsAppActivityLogProps) {
  const [showMore, setShowMore] = useState(false);

  return (
    <div className="bg-surface border border-rounded-xl p-6 shadow-sm">
      <h3 className="text-[16px] font-bold text-on-surface mb-3">Activity Log</h3>

      <div className="h-48 overflow-y-auto mb-3">
        {events.length === 0 && (
          <p className="text-[11px] text-secondary-text text-center py-4">
            No activity yet
          </p>
        )}
        {events
          .slice(0, showMore ? events.length : 5)
          .map((event) => {
            const time = event.timestamp.toLocaleTimeString();
            const statusClass =
              event.status === "success"
                ? "bg-success/20 text-success"
                : "bg-error/20 text-error";

            return (
              <div
                key={event.id}
                className={`p-2 rounded mb-1 ${statusClass}`}
              >
                <p className="text-[10px] font-medium text-on-surface">
                  {event.type}
                </p>
                <p className="text-[10px] text-secondary-text mt-0.5">
                  {time}
                </p>
                {event.message && (
                  <p className="text-[10px] text-success mt-0.5">
                    {event.message}
                  </p>
                )}
              </div>
            );
          })}
        {events.length > 5 && (
          <button
            onClick={() => setShowMore(true)}
            className="mt-2 text-[10px] text-primary hover:underline"
          >
            Show all {events.length} events
          </button>
        )}
      </div>

      <button
        onClick={refreshEvents}
        className="mt-2 w-full px-3 py-2 bg-primary/10 text-primary rounded text-[10px] hover:bg-primary/20"
      >
        Refresh Log
      </button>
    </div>
  );
}