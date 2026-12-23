import request from "supertest";

import { createApp } from "../../app";
import * as supabaseConfig from "../../config/supabase";
import { signSessionToken } from "../auth/auth.service";
import { InMemoryAccountLockProvider } from "./whatsapp.lock";
import {
  MAX_WHATSAPP_MEDIA_BYTES,
  WHATSAPP_MEDIA_BUCKET,
  WhatsAppMediaService,
} from "./whatsapp-media.service";
import { webmToOggOpus } from "./webm-to-ogg";
import { whatsappRepository } from "./whatsapp.repository";

const ALEX = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "alex@synthetix.io",
  fullName: "Alex Rivera",
  role: "Senior Agent",
  initials: "AR",
  status: "Active",
};

const SARAH = {
  id: "00000000-0000-4000-8000-000000000002",
  email: "sarah@synthetix.io",
  fullName: "Sarah Jenkins",
  role: "Team Lead",
  initials: "SJ",
  status: "Active",
};

const bearer = (user: typeof ALEX) => ({
  Authorization: `Bearer ${signSessionToken(user)}`,
});

describe("WhatsApp Infrastructure: Account Locks & Private Media Storage", () => {
  const app = createApp();

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("AccountLockProvider (single-instance ownership & expiry)", () => {
    it("prevents duplicate acquisition, blocks wrong-token release, and expires stale locks", async () => {
      const locks = new InMemoryAccountLockProvider();

      const first = await locks.acquire("acc-1", 5_000);
      expect(first).not.toBeNull();
      expect(locks.isLocked("acc-1")).toBe(true);

      // Duplicate acquisition while locked fails
      const duplicate = await locks.acquire("acc-1", 5_000);
      expect(duplicate).toBeNull();

      // Another process with wrong token cannot release the lock
      expect(await locks.release("acc-1", "wrong-token")).toBe(false);
      expect(locks.isLocked("acc-1")).toBe(true);

      // Owner can release safely
      expect(await first!.release()).toBe(true);
      expect(locks.isLocked("acc-1")).toBe(false);

      // Expired lock can be re-acquired
      const shortLock = await locks.acquire("acc-2", 100);
      expect(shortLock).not.toBeNull();
      await new Promise((r) => setTimeout(r, 120));
      const reacquired = await locks.acquire("acc-2", 5_000);
      expect(reacquired).not.toBeNull();
      await reacquired!.release();
    });
  });

  describe("Private whatsapp-media bucket & signed URLs", () => {
    it("validates MIME types, size limits, and rejects unauthorized/cross-org access", async () => {
      const created = await request(app)
        .post("/api/whatsapp/accounts")
        .set(bearer(ALEX))
        .send({ name: "Media Line" })
        .expect(201);
      const accountId = created.body.data.id as string;

      // Unauthenticated upload -> 401
      await request(app)
        .post("/api/whatsapp/media")
        .send({ accountId, fileName: "pic.png", mimeType: "image/png", size: 100 })
        .expect(401);

      // Foreign user upload -> 404
      await request(app)
        .post("/api/whatsapp/media")
        .set(bearer(SARAH))
        .send({ accountId, fileName: "pic.png", mimeType: "image/png", size: 100 })
        .expect(404);

      // Invalid MIME -> 400
      await request(app)
        .post("/api/whatsapp/media")
        .set(bearer(ALEX))
        .send({
          accountId,
          fileName: "script.exe",
          mimeType: "application/x-msdownload",
          size: 100,
        })
        .expect(400);

      // Oversized file -> 400
      await request(app)
        .post("/api/whatsapp/media")
        .set(bearer(ALEX))
        .send({
          accountId,
          fileName: "huge.mp4",
          mimeType: "video/mp4",
          size: MAX_WHATSAPP_MEDIA_BYTES + 1,
        })
        .expect(400);

      // Authorized upload -> 201 with org/account/chat/mediaId.ext path
      const uploaded = await request(app)
        .post("/api/whatsapp/media")
        .set(bearer(ALEX))
        .send({
          accountId,
          chatId: "chat-123",
          fileName: "invoice.pdf",
          mimeType: "application/pdf",
          contentBase64: Buffer.from("PDFDATA").toString("base64"),
        })
        .expect(201);

      const mediaId = uploaded.body.data.id as string;
      expect(uploaded.body.data.storagePath).toContain(`/${accountId}/chat-123/${mediaId}.pdf`);

      // Cross-organization download rejected -> 404
      const mediaService = new WhatsAppMediaService();
      await expect(
        mediaService.getSignedAccess({
          mediaId,
          organizationId: "00000000-0000-4000-8000-000000000999",
        }),
      ).rejects.toMatchObject({ status: 404 });

      await request(app)
        .delete(`/api/whatsapp/accounts/${accountId}`)
        .set(bearer(ALEX))
        .expect(200);
    });

    it("cleans up orphaned storage object when metadata persistence fails and issues bounded signed URLs", async () => {
      const removeMock = jest.fn(async () => ({ data: [], error: null }));
      const uploadMock = jest.fn(async () => ({ data: { path: "p" }, error: null }));
      const createSignedUrlMock = jest.fn(async (_path: string, ttl: number) => ({
        data: { signedUrl: `https://signed.example/object?ttl=${ttl}` },
        error: null,
      }));

      jest
        .spyOn(supabaseConfig, "isSupabaseAdminConfigured")
        .mockReturnValue(true);
      jest.spyOn(supabaseConfig, "getSupabaseAdminClient").mockReturnValue({
        storage: {
          from: (bucket: string) => {
            expect(bucket).toBe(WHATSAPP_MEDIA_BUCKET);
            return {
              upload: uploadMock,
              remove: removeMock,
              createSignedUrl: createSignedUrlMock,
            };
          },
        },
      } as unknown as ReturnType<typeof supabaseConfig.getSupabaseAdminClient>);

      const saveSpy = jest
        .spyOn(whatsappRepository, "saveMediaRecord")
        .mockRejectedValueOnce(new Error("db failure"));

      const svc = new WhatsAppMediaService();
      await expect(
        svc.uploadMedia({
          organizationId: "org-1",
          accountId: "acc-1",
          chatId: "chat-1",
          userId: ALEX.id,
          fileName: "photo.jpg",
          mimeType: "image/jpeg",
          buffer: Buffer.from("jpeg-bytes"),
        }),
      ).rejects.toThrow("db failure");

      expect(uploadMock).toHaveBeenCalledTimes(1);
      expect(removeMock).toHaveBeenCalledTimes(1);

      saveSpy.mockRestore();

      const stored = await svc.uploadMedia({
        organizationId: "org-1",
        accountId: "acc-1",
        chatId: "chat-1",
        userId: ALEX.id,
        fileName: "photo.jpg",
        mimeType: "image/jpeg",
        buffer: Buffer.from("jpeg-bytes"),
      });

      const signed = await svc.getSignedAccess({
        mediaId: stored.id,
        organizationId: "org-1",
        expiresInSeconds: 180,
      });
      expect(signed.expiresIn).toBe(180);
      expect(signed.signedUrl).toContain("ttl=180");
    });

    it("normalizes parameterized audio MIME types such as audio/ogg; codecs=opus", async () => {
      const svc = new WhatsAppMediaService();
      const stored = await svc.uploadMedia({
        organizationId: "org-1",
        accountId: "acc-1",
        chatId: "inbound",
        userId: ALEX.id,
        fileName: "voice-1",
        mimeType: "audio/ogg; codecs=opus",
        buffer: Buffer.from("opus-bytes"),
      });
      expect(stored.mimeType).toBe("audio/ogg");
      expect(stored.storagePath).toMatch(/\.ogg$/);
    });

    it("remuxes WebM Opus audio into Ogg Opus and returns null for non-WebM input", () => {
      expect(webmToOggOpus(Buffer.from("not-webm"))).toBeNull();

      const el = (idBytes: number[], payload: Buffer): Buffer => {
        const len = payload.length;
        const sizeByte = 0x80 | len;
        return Buffer.concat([Buffer.from(idBytes), Buffer.from([sizeByte]), payload]);
      };
      const ebmlHeader = el([0x1a, 0x45, 0xdf, 0xa3], el([0x42, 0x82], Buffer.from("webm")));
      const codecId = el([0x86], Buffer.from("A_OPUS"));
      const channels = el([0x9f], Buffer.from([1]));
      const audioEl = el([0xe1], channels);
      const trackEntry = el([0xae], Buffer.concat([codecId, audioEl]));
      const tracks = el([0x16, 0x54, 0xae, 0x6b], trackEntry);
      const simpleBlock = el(
        [0xa3],
        Buffer.from([0x81, 0x00, 0x00, 0x80, 0xf8, 0x01, 0x02, 0x03]),
      );
      const cluster = el([0x1f, 0x43, 0xb6, 0x75], simpleBlock);
      const segment = el([0x18, 0x53, 0x80, 0x67], Buffer.concat([tracks, cluster]));
      const webm = Buffer.concat([ebmlHeader, segment]);

      const ogg = webmToOggOpus(webm);
      expect(ogg).not.toBeNull();
      expect(ogg!.subarray(0, 4).toString("ascii")).toBe("OggS");
      expect(ogg!.includes(Buffer.from("OpusHead"))).toBe(true);
      expect(ogg!.includes(Buffer.from("OpusTags"))).toBe(true);
    });
  });
});
