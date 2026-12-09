"use client";

import { useState } from "react";

interface WhatsAppSettingsProps {
  status: "connected" | "connecting" | "disconnected" | "error";
  phoneNumber: string | null;
  webhookStatus: "configured" | "not_configured" | "error";
  onReconnect: () => void;
  onRefreshSession: () => void;
}

export default function WhatsAppSettings({
  status,
  phoneNumber,
  webhookStatus,
  onReconnect,
  onRefreshSession,
}: WhatsAppSettingsProps) {
  const statusClass =
    status === "connected"
      ? "bg-primary text-primary-container"
      : status === "connecting"
        ? "bg-secondary/20 text-secondary"
        : "bg-error-container text-error";

  const webhookClass =
    webhookStatus === "configured"
      ? "bg-success/20 text-success"
      : webhookStatus === "not_configured"
        ? "bg-secondary/20 text-secondary"
        : "bg-error-container text-error";

  return (
    <div className="bg-surface border border-rounded-xl p-6 shadow-sm">
      <h3 className="text-[16px] font-bold text-on-surface mb-4">WhatsApp Settings</h3>

      <div className="grid grid-cols-1 gap-4 mb-6">
        <div>
          <p className="text-[11px] font-medium text-on-surface mb-1">Account Status</p>
          <span className={statusClass}>
            {status}
          </span>
        </div>

        <div>
          <p className="text-[11px] font-medium text-on-surface mb-1">Webhook Status</p>
          <span className={webhookClass}>
            {webhookStatus}
          </span>
        </div>
      </div>

      {/* Account Information */}
      <div className="mb-4">
        <p className="text-[11px] font-medium text-on-surface mb-1">Connected Phone</p>
        {phoneNumber ? (
          <p className="text-[13px] font-medium text-primary">{phoneNumber}</p>
        ) : (
          <p className="text-[11px] text-error">
            Not connected
          </p>
        )}
      </div>

      {/* Action Buttons */}
      <div className="space-y-3">
        <button
          onClick={onReconnect}
          className="w-full px-4 py-2 bg-warning text-white rounded-lg hover:bg-warning/90 disabled:opacity-60"
        >
          {status === "disconnected" ? "Reconnect WhatsApp" : "Restart Connection"}
        </button>
        <button
          onClick={onRefreshSession}
          className="w-full px-4 py-2 bg-surface/50 text-on-surface rounded-lg hover:bg-surface/80"
        >
          Refresh Session
        </button>
      </div>
    </div>
  );
}