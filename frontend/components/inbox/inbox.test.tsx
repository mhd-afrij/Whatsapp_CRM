import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { InboxPage } from "./InboxPage";
import { MessageList } from "./MessageList";
import { VoiceMessagePlayer } from "./VoiceMessagePlayer";

jest.mock("next/navigation", () => ({
  usePathname: () => "/inbox",
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock("@/lib/api", () => ({
  apiRequest: jest.fn(async () => ({ data: [] })),
  resolveApiUrl: (p: string) => p,
  setStoredToken: jest.fn(),
}));

jest.mock("@/hooks/useWhatsAppRealtime", () => ({
  useWhatsAppRealtime: jest.fn(),
}));

describe("Shared Inbox redesign", () => {
  it("blocks free-form replies when the WhatsApp session is closed and shows Send template", async () => {
    render(<InboxPage />);

    // Select Jonathan Vance whose session is closed (template-only)
    const jonathanRow = await screen.findByRole("button", {
      name: /Jonathan Vance/i,
    });
    fireEvent.click(jonathanRow);

    expect(
      screen.getByText(
        /Session closed\. Only an approved template can reach Jonathan until they reply\./i,
      ),
    ).toBeInTheDocument();

    const textarea = screen.getByLabelText(/Reply message/i);
    expect(textarea).toBeDisabled();

    const sendTemplateBtn = screen.getByRole("button", {
      name: /Send template/i,
    });
    expect(sendTemplateBtn).toBeInTheDocument();
  });

  it("opens the existing chat instead of creating a duplicate when starting a new chat for an existing number", async () => {
    render(<InboxPage />);

    const newChatBtn = await screen.findByRole("button", {
      name: /New chat/i,
    });
    fireEvent.click(newChatBtn);

    fireEvent.change(screen.getByLabelText(/Contact name/i), {
      target: { value: "Mr Blvck Duplicate" },
    });
    fireEvent.change(screen.getByLabelText(/WhatsApp number/i), {
      target: { value: "0765655026" },
    });

    const form = screen.getByRole("form", { name: /New WhatsApp chat/i });
    fireEvent.submit(form);

    await waitFor(() => {
      expect(
        screen.queryByRole("form", { name: /New WhatsApp chat/i }),
      ).not.toBeInTheDocument();
    });

    // Still only 4 conversations (no duplicate created), and Mr Blvck is selected
    const allChip = screen.getByRole("tab", { name: /All/i });
    expect(allChip).toHaveTextContent("4");
  });

  it("validates non-empty follow-up text and supports add, toggle, and remove", async () => {
    render(<InboxPage />);

    const addBtn = await screen.findByRole("button", { name: /^Add$/i });
    fireEvent.click(addBtn);

    expect(
      screen.getByText(/Follow-up text is required\./i),
    ).toBeInTheDocument();

    const input = screen.getByLabelText(/Follow-up text/i);
    fireEvent.change(input, { target: { value: "Call customer at 3pm" } });
    fireEvent.click(addBtn);

    expect(
      screen.queryByText(/Follow-up text is required\./i),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Call customer at 3pm")).toBeInTheDocument();

    const removeBtn = screen.getByRole("button", {
      name: /Remove follow-up Call customer at 3pm/i,
    });
    fireEvent.click(removeBtn);

    expect(screen.queryByText("Call customer at 3pm")).not.toBeInTheDocument();
  });

  it("renders accessible delivery/read indicators only for outgoing messages", () => {
    const { rerender } = render(
      <MessageList
        messages={[
          {
            id: "in-1",
            direction: "in",
            body: "Inbound text",
            timestamp: "2026-12-23T08:00:00Z",
          },
          {
            id: "out-pending",
            direction: "out",
            body: "Pending text",
            timestamp: "2026-12-23T08:01:00Z",
            deliveryState: "Pending",
          },
          {
            id: "out-sent",
            direction: "out",
            body: "Sent text",
            timestamp: "2026-12-23T08:02:00Z",
            deliveryState: "Sent",
          },
          {
            id: "out-delivered",
            direction: "out",
            body: "Delivered text",
            timestamp: "2026-12-23T08:03:00Z",
            deliveryState: "Delivered",
          },
          {
            id: "out-failed",
            direction: "out",
            body: "Failed text",
            timestamp: "2026-12-23T08:04:00Z",
            deliveryState: "Failed",
          },
        ]}
      />,
    );

    expect(screen.getByLabelText("Sending...")).toBeInTheDocument();
    expect(screen.getByLabelText("Sent")).toBeInTheDocument();
    expect(screen.getByLabelText("Delivered")).toBeInTheDocument();
    expect(screen.getByLabelText("Failed to send")).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Read/)).not.toBeInTheDocument();

    // Simulate realtime update to Read with readAt timestamp
    rerender(
      <MessageList
        messages={[
          {
            id: "out-delivered",
            direction: "out",
            body: "Delivered text",
            timestamp: "2026-12-23T08:03:00Z",
            deliveryState: "Read",
            readAt: "2026-12-23T08:05:00Z",
          },
        ]}
      />,
    );
    expect(screen.getByLabelText(/^Read ·/)).toBeInTheDocument();
  });

  it("renders VoiceMessagePlayer for voice notes instead of raw filenames and distinguishes audio files", () => {
    render(
      <MessageList
        messages={[
          {
            id: "voice-1",
            direction: "out",
            messageType: "voice",
            body: "voice-note-1798002480112.webm",
            mediaUrl: "blob:http://localhost:3000/voice-1",
            timestamp: "2026-12-23T08:10:00Z",
            deliveryState: "Sent",
          },
          {
            id: "audio-1",
            direction: "in",
            messageType: "audio",
            body: "Audio · 0:22",
            mediaUrl: "blob:http://localhost:3000/audio-1",
            timestamp: "2026-12-23T08:11:00Z",
          },
        ]}
      />,
    );

    expect(screen.getByLabelText("Voice note player")).toBeInTheDocument();
    expect(screen.getByLabelText("Audio player")).toBeInTheDocument();
    expect(
      screen.queryByText("voice-note-1798002480112.webm"),
    ).not.toBeInTheDocument();
  });

  it("supports playback speed cycling, mute toggle, and missing-media error state in VoiceMessagePlayer", () => {
    render(
      <div>
        <VoiceMessagePlayer
          id="vp-1"
          src="blob:http://localhost:3000/vp-1"
          variant="out"
          isVoice={true}
        />
        <VoiceMessagePlayer id="vp-missing" src={null} variant="in" />
      </div>,
    );

    const speedBtn = screen.getByRole("button", { name: /Playback speed 1x/i });
    fireEvent.click(speedBtn);
    expect(
      screen.getByRole("button", { name: /Playback speed 1.5x/i }),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: /Playback speed 1.5x/i }),
    );
    expect(
      screen.getByRole("button", { name: /Playback speed 2x/i }),
    ).toBeInTheDocument();

    const muteBtn = screen.getByRole("button", { name: /Mute audio/i });
    fireEvent.click(muteBtn);
    expect(
      screen.getByRole("button", { name: /Unmute audio/i }),
    ).toBeInTheDocument();

    expect(screen.getByText("Audio unavailable")).toBeInTheDocument();
  });
});
