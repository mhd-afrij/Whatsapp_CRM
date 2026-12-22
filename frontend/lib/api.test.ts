import { apiRequest, getStoredToken, setStoredToken } from "./api";
import { closeWhatsAppSocket } from "./socket";

jest.mock("./socket", () => ({
  closeWhatsAppSocket: jest.fn(),
  getWhatsAppSocket: jest.fn(() => null),
}));

function mockResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

describe("frontend apiRequest session reliability", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    setStoredToken("expired-token");
    document.cookie = "crm_csrf=csrf-test-token; path=/";
  });

  afterEach(() => {
    global.fetch = originalFetch;
    window.localStorage.clear();
  });

  it("attaches X-CSRF-Token on state-changing requests and deduplicates concurrent 401 refreshes", async () => {
    let refreshCalls = 0;
    const fetchMock = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/api/v1/auth/refresh")) {
        refreshCalls += 1;
        return mockResponse(200, { accessToken: "fresh-token" });
      }

      const authHeader = new Headers(init?.headers).get("Authorization");
      if (authHeader === "Bearer expired-token") {
        return mockResponse(401, { error: "Session expired" });
      }

      return mockResponse(200, {
        ok: true,
        csrf: new Headers(init?.headers).get("X-CSRF-Token"),
      });
    });

    global.fetch = fetchMock as unknown as typeof fetch;

    const [res1, res2] = await Promise.all([
      apiRequest<{ ok: boolean; csrf: string | null }>("/api/v1/leads", {
        method: "POST",
        body: JSON.stringify({ title: "A" }),
      }),
      apiRequest<{ ok: boolean; csrf: string | null }>("/api/v1/leads", {
        method: "POST",
        body: JSON.stringify({ title: "B" }),
      }),
    ]);

    expect(refreshCalls).toBe(1);
    expect(res1.ok).toBe(true);
    expect(res1.csrf).toBe("csrf-test-token");
    expect(res2.ok).toBe(true);
    expect(getStoredToken()).toBe("fresh-token");
  });

  it("clears token and closes socket when refresh fails", async () => {
    global.fetch = jest.fn(async () =>
      mockResponse(401, { error: "Unauthorized" }),
    ) as unknown as typeof fetch;

    await expect(apiRequest("/api/v1/auth/me")).rejects.toThrow();

    expect(getStoredToken()).toBeNull();
    expect(closeWhatsAppSocket).toHaveBeenCalledTimes(1);
  });
});
