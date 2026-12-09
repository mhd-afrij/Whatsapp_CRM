"use client";

import { useState, useEffect } from "react";

interface WhatsAppQRCodeProps {
  qrCode: string | null;
  onRefresh: () => void;
  isConnecting: boolean;
  expirationSeconds?: number;
}

export default function WhatsAppQRCode({
  qrCode,
  onRefresh,
  isConnecting,
  expirationSeconds,
}: WhatsAppQRCodeProps) {
  const [expires, setExpires] = useState(expirationSeconds ?? 0);

  // Countdown timer
  useEffect(() => {
    if (expirationSeconds && expires > 0) {
      const timer = setTimeout(() => {
        setExpires((prev) => prev - 1);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [expirationSeconds]);

  return (
    <div className="bg-surface border border-rounded-xl p-6 max-w-md shadow-sm">
      <h3 className="text-[16px] font-bold text-on-surface mb-3">WhatsApp QR Code</h3>

      {isConnecting ? (
        <p className="text-[12px] text-secondary-text mb-3">
          Generating QR code...
        </p>
      ) : qrCode ? (
        <div className="relative">
          <img
            src={qrCode}
            alt="WhatsApp QR Code"
            className="border rounded-lg w-full h-64 object-contain"
          />
          {expirationSeconds && expires > 0 ? (
            <div className="absolute top-2 right-2 bg-error/90 text-white text-[10px] rounded px-2 py-1">
              expires in {expires}s
            </div>
          ) : null}
        </div>
      ) : (
        <p className="text-[12px] text-secondary-text">
          QR code not available
        </p>
      )}

      <button
        onClick={onRefresh}
        className="mt-3 w-full px-3 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover text-[11px] disabled:opacity-60"
        disabled={isConnecting}
      >
        {isConnecting ? "Generating..." : "Refresh QR Code"}
      </button>

      {expirationSeconds !== undefined && expires <= 0 && (
        <p className="mt-2 text-[11px] text-error">
          QR code expired. Please refresh.
        </p>
      )}
    </div>
  );
}