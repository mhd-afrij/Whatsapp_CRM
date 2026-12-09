"use client";

import { useState } from "react";

interface WhatsAppConnectionCardProps {
  status: "connected" | "connecting" | "disconnected" | "disconnecting" | "error";
  qrCode: string | null;
  phoneNumber: string | null;
  lastSync: Date | null;
  onConnect: () => void;
  onDisconnect: () => void;
  onRefreshQR: () => void;
}

export default function WhatsAppConnectionCard({
  status,
  qrCode,
  phoneNumber,
  lastSync,
  onConnect,
  onDisconnect,
  onRefreshQR,
}: WhatsAppConnectionCardProps) {
  const [showQR, setShowQR] = useState(false);

  const statusClass =
    status === "connected"
      ? "bg-primary text-primary-container"
      : status === "connecting"
        ? "bg-secondary/20 text-secondary"
        : "bg-error-container text-error";

  return (
    <div className="bg-surface border border-rounded-xl p-8 max-w-2xl shadow-sm">
      <div className="flex items-center space-x-3 mb-4">
        <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
          <svg
            className="w-5 h-5 text-primary"
            viewBox="0 0 24 24"
            fill="currentColor"
          >
            <path d="M2.1 2.1h4.2v4.2H2.1zM4.8 11.9h6.5v5.4h-6.5zM8.7 18.6h5.5v2.6h-5.5zM.6 6.5c0-.8.7-1.5 1.5-1.5h17c.8 0 1.5.7 1.5 1.5v17c0 .8-.7 1.5-1.5 1.5h-17c-.8 0-1.5-.7-1.5-1.5v-17zm17.4 2.9h-9.1v5.7h9.1zM4.8 11.8h6.4v3.7H4.8z" />
          </svg>
        </div>
        <div>
          <h3 className="text-[18px] font-bold text-on-surface">WhatsApp CRM</h3>
          <p className="text-[12px] text-secondary-text">Customer messaging platform</p>
        </div>
      </div>

      <div className="mb-6">
        <p className="text-[12px] font-medium text-on-surface">Status</p>
        <span className={statusClass + " inline-block mt-1 px-2 py-0.5 rounded text-[11px] font-medium"}>{status}</span>
      </div>

      {status === "connected" && phoneNumber ? (
        <div className="mb-4">
          <p className="text-[12px] font-medium text-on-surface">Phone Number</p>
          <p className="text-[14px] font-medium text-primary">{phoneNumber}</p>
          <p className="text-[11px] text-secondary-text mt-1">Last synced: {lastSync ? lastSync.toLocaleString() : "Never"}</p>
          <button onClick={onDisconnect} className="mt-3 px-3 py-1.5 bg-error/10 text-error text-sm rounded hover:bg-error/20">Disconnect</button>
        </div>
      ) : (
        <div className="mb-4">
          {status === "connecting" || status === "disconnecting" ? (
            <p className="text-[12px] text-secondary-text">{status === "connecting" ? "Connecting to WhatsApp..." : "Disconnecting..."}</p>
          ) : (
            <button onClick={onConnect} className="mt-2 px-3 py-1.5 bg-primary text-sm text-white rounded hover:bg-primary-hover">Connect WhatsApp</button>
          )}
          {status === "error" ? <p className="text-[12px] text-error mt-2">Connection error. Try connecting again.</p> : null}
        </div>
      )}

      {status !== "connected" && qrCode ? (
        <div className="mb-2">
          <div className="flex items-center gap-2">
            <button onClick={onRefreshQR} className="px-2 py-1 bg-primary/10 text-primary rounded hover:bg-primary/20 text-[11px]">Refresh QR</button>
            <button onClick={() => setShowQR((v) => !v)} className="text-[11px] text-secondary underline">{showQR ? "Hide QR" : "View QR"}</button>
          </div>
          {showQR ? <img src={qrCode} alt="WhatsApp QR Code" className="mt-2 w-full max-w-xs h-48 object-contain border rounded-lg bg-white" /> : null}
        </div>
      ) : status !== "connected" ? (
        <p className="text-[11px] text-secondary-text">Click Connect to generate a QR code.</p>
      ) : null}
    </div>
  );
}