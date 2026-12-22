import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { AppShell } from "./AppShell";
import { apiRequest, setStoredToken } from "@/lib/api";
import { closeWhatsAppSocket } from "@/lib/socket";

const pushMock = jest.fn();

jest.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: pushMock }),
}));

jest.mock("@/lib/api", () => ({
  apiRequest: jest.fn(async (path: string) => {
    if (path === "/api/v1/auth/me") {
      return {
        user: {
          id: "u1",
          email: "alex@synthetix.io",
          fullName: "Alex Rivera",
          role: "Senior Agent",
          initials: "AR",
          status: "Active",
        },
      };
    }
    return { ok: true };
  }),
  setStoredToken: jest.fn(),
}));

jest.mock("@/lib/socket", () => ({
  closeWhatsAppSocket: jest.fn(),
}));

describe("AppShell logout", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("calls backend logout, closes Socket.IO, clears token, and redirects to /login", async () => {
    render(
      <AppShell>
        <div>Content</div>
      </AppShell>,
    );

    const logoutBtn = await screen.findByTitle(/sign out/i);
    fireEvent.click(logoutBtn);

    await waitFor(() => {
      expect(apiRequest).toHaveBeenCalledWith("/api/v1/auth/logout", {
        method: "POST",
      });
      expect(closeWhatsAppSocket).toHaveBeenCalledTimes(1);
      expect(setStoredToken).toHaveBeenCalledWith(null);
      expect(pushMock).toHaveBeenCalledWith("/login");
    });
  });
});
