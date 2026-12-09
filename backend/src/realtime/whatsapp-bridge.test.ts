import { whatsappManager } from "../modules/whatsapp/whatsapp.manager";
import { attachWhatsAppBridge, userRoom } from "./whatsapp-bridge";

describe("whatsapp realtime bridge", () => {
  it("builds user-scoped room names", () => {
    expect(userRoom("abc")).toBe("user:abc");
  });

  it("forwards events only to the owner room and strips the userId", () => {
    const emitted: Array<{ room: string; event: string; payload: unknown }> = [];
    const io = {
      to: (room: string) => ({
        emit: (event: string, payload: unknown) => {
          emitted.push({ room, event, payload });
        },
      }),
    };

    attachWhatsAppBridge(io as unknown as Parameters<typeof attachWhatsAppBridge>[0]);
    whatsappManager.emit("whatsapp:connection:status", {
      accountId: "account-1",
      userId: "owner-1",
      status: "CONNECTED",
    });
    whatsappManager.emit("whatsapp:connection:status", {
      accountId: "account-2",
      status: "CONNECTED",
    });

    expect(emitted).toHaveLength(1);
    expect(emitted[0]!.room).toBe(userRoom("owner-1"));
    expect(emitted[0]!.event).toBe("whatsapp:connection:status");
    expect(emitted[0]!.payload).toEqual({
      accountId: "account-1",
      status: "CONNECTED",
    });
  });
});
