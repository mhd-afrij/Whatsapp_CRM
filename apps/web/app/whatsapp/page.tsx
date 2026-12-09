"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { apiRequest } from "@/lib/api";
import { AppShell } from "@/components/crm/AppShell";

export default function WhatsAppConnectionPage() {
  const [status, setStatus] = useState<
    "disconnected" | "connecting" | "connected" | "disconnecting"
  >("disconnected");
  const [qrCode, setQRCode] = useState<string | null>(null);
  const [phoneNumber, setPhoneNumber] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<Date | null>(null);

  useEffect(() => {
    async function fetchStatus() {
      try {
        const data = await apiRequest<{
          status: string;
          ready: boolean;
          qrCode: string | null;
          phoneNumber: string | null;
        }>("/whatsapp/status");
        setStatus(data.status as typeof status);
        setQRCode(data.qrCode ?? null);
        setPhoneNumber(data.phoneNumber ?? null);
        if (data.phoneNumber) {
          setLastSync(new Date());
        }
      } catch (err) {
        console.error("Failed to fetch WhatsApp status:", err);
      }
    }

    fetchStatus();
    const interval = setInterval(fetchStatus, 3000);
    return () => clearInterval(interval);
  }, []);

  const refreshQR = async () => {
    try {
      await apiRequest("/whatsapp/qr/refresh", {
        method: "POST",
      });
    } catch (err) {
      console.error("Failed to refresh QR:", err);
    }
  };

  const connectWhatsApp = async () => {
    try {
      await apiRequest("/whatsapp/connect", {
        method: "POST",
      });
    } catch (err) {
      console.error("Failed to initiate connection:", err);
    }
  };

  const disconnectWhatsApp = async () => {
    try {
      await apiRequest("/whatsapp/disconnect", {
        method: "POST",
      });
    } catch (err) {
      console.error("Failed to disconnect:", err);
    }
  };

  const sendMessage = async (phone: string, text: string) => {
    if (!phone || !text) return;
    try {
      await apiRequest("/whatsapp/message", {
        method: "POST",
        body: JSON.stringify({ phone, text }),
      });
    } catch (err) {
      console.error("Failed to send message:", err);
    }
  };

  return (
    <AppShell>
      <div className="max-w-3xl">
        <h1 className="text-[30px] leading-[38px] font-bold text-on-surface">
          WhatsApp Connection
        </h1>
        <p className="text-[14px] text-secondary-text mt-1">
          Connect your WhatsApp account, scan the QR code, and test messaging
        </p>

        <section className="bg-surface border border-border rounded-xl p-8 max-w-2xl shadow-sm mt-8 space-y-6">
          <h2 className="text-[22px] font-bold text-on-surface">
            WhatsApp Integration
          </h2>

          <div className="space-y-4">
            <p>Status: {status}</p>
            {phoneNumber ? <p>Connected number: {phoneNumber}</p> : null}
            {lastSync ? <p>Last synced: {lastSync.toLocaleTimeString()}</p> : null}
            {status === "connected" ? (
              <button type="button" onClick={disconnectWhatsApp}>
                Disconnect
              </button>
            ) : (
              <button type="button" onClick={connectWhatsApp}>
                Connect WhatsApp
              </button>
            )}
            <button type="button" onClick={refreshQR}>
              Refresh QR code
            </button>
          </div>

          {status !== "connected" ? (
            qrCode ? (
              <Image
                src={qrCode}
                alt="WhatsApp connection QR code"
                width={256}
                height={256}
                unoptimized
              />
            ) : (
              <p>{status === "connecting" ? "Preparing QR code…" : "QR code unavailable"}</p>
            )
          ) : null}

          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const formData = new FormData(event.currentTarget);
              void sendMessage(
                String(formData.get("phone") ?? ""),
                String(formData.get("message") ?? ""),
              );
              event.currentTarget.reset();
            }}
          >
            <input name="phone" aria-label="Phone number" placeholder="Phone number" />
            <input name="message" aria-label="Message" placeholder="Message" />
            <button type="submit">Send message</button>
          </form>
        </section>
      </div>
    </AppShell>
  );
}
