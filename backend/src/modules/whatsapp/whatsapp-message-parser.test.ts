import {
  formatPhoneDisplay,
  parseBaileysMessage,
  resolveDisplayName,
} from "./whatsapp-message-parser";

describe("whatsapp-message-parser", () => {
  it("parses plain conversation and extendedTextMessage with quoted reply", () => {
    expect(parseBaileysMessage({ conversation: "Hello!" })).toEqual(
      expect.objectContaining({ skip: false, type: "text", content: "Hello!" }),
    );

    const reply = parseBaileysMessage({
      extendedTextMessage: {
        text: "Sounds good",
        contextInfo: {
          stanzaId: "orig-1",
          quotedMessage: { conversation: "Can we meet?" },
        },
      },
    });
    expect(reply).toEqual(
      expect.objectContaining({
        skip: false,
        type: "text",
        content: "Sounds good",
        quotedMessageId: "orig-1",
        quotedContent: "Can we meet?",
      }),
    );
  });

  it("unwraps ephemeralMessage, viewOnceMessage, viewOnceMessageV2, and documentWithCaptionMessage", () => {
    expect(
      parseBaileysMessage({
        ephemeralMessage: {
          message: { conversation: "Disappearing text" },
        },
      }),
    ).toEqual(
      expect.objectContaining({
        skip: false,
        type: "text",
        content: "Disappearing text",
      }),
    );

    expect(
      parseBaileysMessage({
        viewOnceMessage: {
          message: { imageMessage: { caption: "Once photo", mimetype: "image/jpeg" } },
        },
      }),
    ).toEqual(
      expect.objectContaining({
        skip: false,
        type: "image",
        content: "Once photo",
      }),
    );

    expect(
      parseBaileysMessage({
        viewOnceMessageV2: {
          message: { videoMessage: { caption: "Once video", seconds: 5 } },
        },
      }),
    ).toEqual(
      expect.objectContaining({
        skip: false,
        type: "video",
        content: "Once video",
      }),
    );

    expect(
      parseBaileysMessage({
        documentWithCaptionMessage: {
          message: {
            documentMessage: {
              fileName: "quote.pdf",
              caption: "Updated quote",
              mimetype: "application/pdf",
            },
          },
        },
      }),
    ).toEqual(
      expect.objectContaining({
        skip: false,
        type: "document",
        fileName: "quote.pdf",
        content: "quote.pdf — Updated quote",
      }),
    );
  });

  it("parses audio, voice notes, stickers, locations, contacts, reactions, edits, deletes, and unsupported", () => {
    expect(
      parseBaileysMessage({
        audioMessage: { ptt: true, seconds: 14, mimetype: "audio/ogg" },
      }),
    ).toEqual(
      expect.objectContaining({
        skip: false,
        type: "voice",
        content: "Voice note · 0:14",
        durationSeconds: 14,
      }),
    );

    expect(
      parseBaileysMessage({ stickerMessage: { mimetype: "image/webp" } }),
    ).toEqual(expect.objectContaining({ skip: false, type: "sticker", content: "Sticker" }));

    expect(
      parseBaileysMessage({
        locationMessage: {
          name: "Colombo Office",
          degreesLatitude: 6.9271,
          degreesLongitude: 79.8612,
        },
      }),
    ).toEqual(
      expect.objectContaining({ skip: false, type: "location", content: "Colombo Office" }),
    );

    expect(
      parseBaileysMessage({
        contactMessage: { displayName: "Nimal Perera" },
      }),
    ).toEqual(
      expect.objectContaining({
        skip: false,
        type: "contact",
        content: "Contact card: Nimal Perera",
      }),
    );

    expect(
      parseBaileysMessage({
        reactionMessage: { text: "👍", key: { id: "msg-9" } },
      }),
    ).toEqual(
      expect.objectContaining({
        skip: false,
        type: "reaction",
        reactionEmoji: "👍",
        reactionTargetId: "msg-9",
      }),
    );

    expect(
      parseBaileysMessage({
        protocolMessage: {
          type: 14,
          key: { id: "msg-2" },
          editedMessage: { conversation: "Edited hello" },
        },
      }),
    ).toEqual(
      expect.objectContaining({
        skip: false,
        type: "text",
        content: "Edited hello",
        isEdited: true,
        editedTargetId: "msg-2",
      }),
    );

    expect(
      parseBaileysMessage({
        protocolMessage: { type: 0, key: { id: "msg-3" } },
      }),
    ).toEqual(
      expect.objectContaining({
        skip: false,
        isDeleted: true,
        deletedTargetId: "msg-3",
        content: "This message was deleted",
      }),
    );

    expect(
      parseBaileysMessage({ someFutureUnknownType: { foo: 1 } }),
    ).toEqual(
      expect.objectContaining({
        skip: false,
        type: "unsupported",
        content: "This message type is not supported yet",
      }),
    );
  });

  it("skips internal protocol and senderKeyDistribution messages", () => {
    expect(
      parseBaileysMessage({ senderKeyDistributionMessage: { groupId: "g1" } }).skip,
    ).toBe(true);
    expect(
      parseBaileysMessage({ protocolMessage: { type: 5 } }).skip,
    ).toBe(true);
  });

  it("resolves display names in priority order and never exposes @lid as phone", () => {
    expect(formatPhoneDisplay("160507977810006@lid")).toBeNull();
    expect(formatPhoneDisplay("120363174477275073@g.us")).toBeNull();
    expect(formatPhoneDisplay("94771234567@s.whatsapp.net")).toBe("+94771234567");

    expect(
      resolveDisplayName({
        jid: "120363174477275073@g.us",
        groupSubject: "Sales Team",
      }),
    ).toBe("Sales Team");

    expect(
      resolveDisplayName({
        jid: "160507977810006@lid",
        crmName: "Saved CRM Name",
        pushName: "WA Push",
        resolvedPhone: "94771234567",
      }),
    ).toBe("Saved CRM Name");

    expect(
      resolveDisplayName({
        jid: "160507977810006@lid",
        pushName: "Kasun",
      }),
    ).toBe("Kasun");

    expect(
      resolveDisplayName({
        jid: "160507977810006@lid",
        resolvedPhone: "94771234567",
      }),
    ).toBe("+94771234567");

    expect(
      resolveDisplayName({
        jid: "160507977810006@lid",
      }),
    ).toBe("Unknown contact");
  });
});
