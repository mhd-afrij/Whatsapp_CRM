"use client";

import { useState } from "react";

interface WhatsAppMessage {
  id: string;
  from: string;
  to: string;
  body: string;
  type: string;
  timestamp: Date;
}

interface WhatsAppMessagePanelProps {
  onSend: (phone: string, text: string) => void;
  initialMessages?: WhatsAppMessage[];
}

export default function WhatsAppMessagePanel({
  onSend,
  initialMessages = [],
}: WhatsAppMessagePanelProps) {
  const [messages, setMessages] = useState<WhatsAppMessage[]>(initialMessages);
  const [input, setInput] = useState<{ phone: string; text: string }>({
    phone: "",
    text: "",
  });

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInput({
      ...input,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (input.phone.trim() && input.text.trim()) {
      onSend(input.phone, input.text);
      setInput({ phone: "", text: "" });
    }
  };

  return (
    <div className="bg-surface border border-rounded-xl p-6 shadow-sm">
      <h3 className="text-[16px] font-bold text-on-surface mb-4">Message Panel</h3>

      {/* Conversation History */}
      <div className="h-96 overflow-y-auto mb-4">
        {messages.length === 0 && (
          <p className="text-[11px] text-secondary-text text-center py-8">
            No messages yet
          </p>
        )}
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={
              msg.from.startsWith("555")
                ? "bg-primary/10 text-primary p-2 rounded mb-2"
                : "bg-surface/50 text-on-surface p-2 rounded mb-2"
            }
          >
            <p className="text-[11px]">{msg.body}</p>
            <p className="text-[10px] text-secondary-text mt-1">
              {msg.timestamp.toLocaleTimeString()} • {msg.from}
            </p>
          </div>
        ))}
      </div>

      {/* Message Input Form */}
      <form onSubmit={handleSubmit} className="pt-4 border-t border-rounded-xl">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="text-[10px] font-medium text-on-surface mb-1">
              Phone
            </label>
            <input
              type="text"
              name="phone"
              value={input.phone}
              onChange={handleInputChange}
              placeholder="Recipient phone"
              className="w-full px-2 py-1 bg-surface border-rounded-xl text-[11px] focus:outline-none focus:border-primary"
              required
            />
          </div>
          <div>
            <label className="text-[10px] font-medium text-on-surface mb-1">
              Message
            </label>
            <input
              type="text"
              name="text"
              value={input.text}
              onChange={handleInputChange}
              placeholder="Type your message..."
              className="w-full px-2 py-1 bg-surface border-rounded-xl text-[11px] focus:outline-none focus:border-primary"
              required
            />
          </div>
        </div>

        <button
          type="submit"
          className="mt-3 col-span-2 px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-hover disabled:opacity-60"
          disabled={!input.phone.trim() || !input.text.trim()}
        >
          {input.phone.trim() && input.text.trim() ? "Send Message" : "Enter phone and message"}
        </button>
      </form>
    </div>
  );
}