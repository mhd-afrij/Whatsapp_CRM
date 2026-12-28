import { render, screen } from "@testing-library/react";

import Home from "./page";

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}

global.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver;

jest.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock("@/lib/api", () => ({
  apiRequest: jest.fn(() => new Promise(() => {})),
  getStoredToken: jest.fn(() => null),
  setStoredToken: jest.fn(),
}));

describe("overview page", () => {
  it("renders the CRM Workspace overview dashboard inside AppShell", () => {
    render(<Home />);

    expect(
      screen.getByRole("heading", { name: /Welcome back/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("Active Conversations")).toBeInTheDocument();
    expect(screen.getByText("Pipeline conversion")).toBeInTheDocument();
    expect(screen.getByText("Median first response")).toBeInTheDocument();
    expect(screen.getByText("Pending follow-ups")).toBeInTheDocument();
    expect(screen.getByText("Recent conversations")).toBeInTheDocument();
  });
});
